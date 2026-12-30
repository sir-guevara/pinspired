import { randomUUID } from "node:crypto";
import { db } from "./sqlite.server";
import { selectNewPins } from "./pinterest";
import type { FetchedBoard } from "./pinterest.server";

export function addNewPins(userId: string, boardId: string, board: FetchedBoard): number {
  const owner = db
    .prepare("SELECT id FROM boards WHERE id = ? AND user_id = ?")
    .get(boardId, userId);
  if (!owner) throw new Error("Board not found");
  const existing = db
    .prepare(
      "SELECT pin_id, image_key, position FROM board_items WHERE board_id = ? ORDER BY position, id",
    )
    .all(boardId) as { pin_id: string; image_key: string; position: number }[];
  const fresh = selectNewPins(
    existing.map((item) => ({ pinId: item.pin_id, imageKey: item.image_key })),
    board.pins,
  );
  const start = (existing[0]?.position ?? fresh.length) - fresh.length;
  const insert = db.prepare(
    `INSERT OR IGNORE INTO board_items (id, board_id, pin_id, image_key, title, image_url, color, link, domain, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const current = new Date().toISOString();
  const transaction = db.transaction(() => {
    fresh.forEach((pin, index) =>
      insert.run(
        randomUUID(),
        boardId,
        pin.pinId,
        pin.imageKey,
        pin.title,
        pin.imageUrl,
        pin.color,
        pin.link,
        pin.domain,
        start + index,
        current,
      ),
    );
    db.prepare(
      "UPDATE boards SET name = ?, source_pin_count = ?, last_synced_at = ? WHERE id = ? AND user_id = ?",
    ).run(board.name, board.pinCount, current, boardId, userId);
  });
  transaction();
  return fresh.length;
}
