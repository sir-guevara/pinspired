import { randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/integrations/auth/auth-middleware";
import { db } from "./sqlite.server";
import { addNewPins } from "./boards.server";
import { BoardReadError, fetchBoard } from "./pinterest.server";
import { priceToCents, purchaseSchema } from "./purchases";

export interface BoardSummary {
  id: string;
  name: string;
  pinterestPath: string;
  sourcePinCount: number;
  lastSyncedAt: string;
  total: number;
  acquired: number;
  imported: number;
  previews: string[];
  archivedAt: string | null;
  spentCents: number;
  pricedItems: number;
}
export interface BoardItem {
  id: string;
  pinId: string;
  title: string;
  imageUrl: string;
  color: string | null;
  link: string | null;
  domain: string | null;
  acquiredAt: string | null;
  hiddenAt: string | null;
  priceCents: number | null;
  shop: string | null;
}
export type ImportResult =
  | { ok: true; boardId: string; added: number; alreadyTracked: boolean }
  | { ok: false; message: string };
export type RefreshResult = { ok: true; added: number } | { ok: false; message: string };
const SAVE_FAILED = "We read the board but couldn't save it. Please try again.";
const uuid = z.string().uuid();

type SummaryRow = {
  id: string;
  name: string;
  pinterest_path: string;
  source_pin_count: number;
  last_synced_at: string;
  total: number;
  acquired: number;
  imported: number;
  archived_at: string | null;
  spent_cents: number;
  priced_items: number;
};
const summarySelect = `SELECT b.id, b.name, b.pinterest_path, b.source_pin_count, b.last_synced_at, b.archived_at,
 (SELECT count(*) FROM board_items i WHERE i.board_id=b.id AND i.hidden_at IS NULL) AS total,
 (SELECT count(*) FROM board_items i WHERE i.board_id=b.id AND i.hidden_at IS NULL AND i.acquired_at IS NOT NULL) AS acquired,
 (SELECT count(*) FROM board_items i WHERE i.board_id=b.id) AS imported,
 (SELECT coalesce(sum(i.price_cents),0) FROM board_items i WHERE i.board_id=b.id AND i.hidden_at IS NULL AND i.acquired_at IS NOT NULL) AS spent_cents,
 (SELECT count(*) FROM board_items i WHERE i.board_id=b.id AND i.hidden_at IS NULL AND i.acquired_at IS NOT NULL AND i.price_cents IS NOT NULL) AS priced_items FROM boards b`;
function toSummary(row: SummaryRow): BoardSummary {
  const previews = db
    .prepare(
      "SELECT image_url FROM board_items WHERE board_id = ? AND hidden_at IS NULL ORDER BY position, id LIMIT 4",
    )
    .all(row.id) as { image_url: string }[];
  return {
    id: row.id,
    name: row.name,
    pinterestPath: row.pinterest_path,
    sourcePinCount: row.source_pin_count,
    lastSyncedAt: row.last_synced_at,
    total: row.total,
    acquired: row.acquired,
    imported: row.imported,
    previews: previews.map((p) => p.image_url),
    archivedAt: row.archived_at,
    spentCents: row.spent_cents,
    pricedItems: row.priced_items,
  };
}

export const listBoards = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(({ context }) => {
    const rows = db
      .prepare(`${summarySelect} WHERE b.user_id = ? ORDER BY b.created_at DESC, b.id`)
      .all(context.userId) as SummaryRow[];
    return rows.map(toSummary);
  });

export const getBoard = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .validator((input) => z.object({ boardId: z.string() }).parse(input))
  .handler(({ data, context }): { board: BoardSummary; items: BoardItem[] } | null => {
    if (!uuid.safeParse(data.boardId).success) return null;
    const row = db
      .prepare(`${summarySelect} WHERE b.id = ? AND b.user_id = ?`)
      .get(data.boardId, context.userId) as SummaryRow | undefined;
    if (!row) return null;
    const items = db
      .prepare(
        "SELECT id, pin_id, title, image_url, color, link, domain, acquired_at, hidden_at, price_cents, shop FROM board_items WHERE board_id = ? ORDER BY position, id",
      )
      .all(data.boardId) as {
      id: string;
      pin_id: string;
      title: string;
      image_url: string;
      color: string | null;
      link: string | null;
      domain: string | null;
      acquired_at: string | null;
      hidden_at: string | null;
      price_cents: number | null;
      shop: string | null;
    }[];
    return {
      board: toSummary(row),
      items: items.map((i) => ({
        id: i.id,
        pinId: i.pin_id,
        title: i.title,
        imageUrl: i.image_url,
        color: i.color,
        link: i.link,
        domain: i.domain,
        acquiredAt: i.acquired_at,
        hiddenAt: i.hidden_at,
        priceCents: i.price_cents,
        shop: i.shop,
      })),
    };
  });

export const importBoard = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ link: z.string().trim().max(1000) }).parse(input))
  .handler(async ({ data, context }): Promise<ImportResult> => {
    try {
      const board = await fetchBoard(data.link);
      const known = db
        .prepare("SELECT id FROM boards WHERE user_id = ? AND pinterest_path = ?")
        .get(context.userId, board.path) as { id: string } | undefined;
      if (known)
        return {
          ok: true,
          boardId: known.id,
          added: addNewPins(context.userId, known.id, board),
          alreadyTracked: true,
        };
      const boardId = randomUUID();
      db.prepare(
        "INSERT INTO boards (id,user_id,pinterest_path,name,source_pin_count,last_synced_at,created_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        boardId,
        context.userId,
        board.path,
        board.name,
        board.pinCount,
        new Date().toISOString(),
        new Date().toISOString(),
      );
      try {
        return {
          ok: true,
          boardId,
          added: addNewPins(context.userId, boardId, board),
          alreadyTracked: false,
        };
      } catch (error) {
        db.prepare("DELETE FROM boards WHERE id = ? AND user_id = ?").run(boardId, context.userId);
        throw error;
      }
    } catch (error) {
      if (error instanceof BoardReadError) return { ok: false, message: error.message };
      console.error("Board import failed", error);
      return { ok: false, message: SAVE_FAILED };
    }
  });

export const refreshBoard = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ boardId: uuid }).parse(input))
  .handler(async ({ data, context }): Promise<RefreshResult> => {
    try {
      const board = db
        .prepare("SELECT pinterest_path FROM boards WHERE id = ? AND user_id = ?")
        .get(data.boardId, context.userId) as { pinterest_path: string } | undefined;
      if (!board) return { ok: false, message: "That board is no longer in your tracker." };
      const latest = await fetchBoard(`https://www.pinterest.com${board.pinterest_path}`);
      return { ok: true, added: addNewPins(context.userId, data.boardId, latest) };
    } catch (error) {
      if (error instanceof BoardReadError) return { ok: false, message: error.message };
      console.error("Board refresh failed", error);
      return { ok: false, message: SAVE_FAILED };
    }
  });

export const updateItem = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) =>
    z
      .object({ itemId: uuid, field: z.enum(["acquired_at", "hidden_at"]), on: z.boolean() })
      .parse(input),
  )
  .handler(({ data, context }) => {
    const column = data.field === "acquired_at" ? "acquired_at" : "hidden_at";
    const result = db
      .prepare(
        `UPDATE board_items SET ${column} = ? WHERE id = ? AND board_id IN (SELECT id FROM boards WHERE user_id = ?)`,
      )
      .run(data.on ? new Date().toISOString() : null, data.itemId, context.userId);
    if (result.changes === 0) throw new Error("The change wasn't saved.");
    return { id: data.itemId };
  });

export const deleteBoard = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ boardId: uuid }).parse(input))
  .handler(({ data, context }) => {
    db.prepare("DELETE FROM boards WHERE id = ? AND user_id = ?").run(data.boardId, context.userId);
    return { id: data.boardId };
  });

export const savePurchase = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => purchaseSchema.parse(input))
  .handler(({ data, context }) => {
    const result = db
      .prepare(
        "UPDATE board_items SET price_cents = ?, shop = ? WHERE id = ? AND board_id IN (SELECT id FROM boards WHERE user_id = ?)",
      )
      .run(priceToCents(data.price), data.shop || null, data.itemId, context.userId);
    if (result.changes === 0) throw new Error("Purchase details weren't saved. Please try again.");
    return { id: data.itemId };
  });

export const archiveBoard = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ boardId: uuid, archive: z.boolean() }).parse(input))
  .handler(({ data, context }) => {
    const board = db
      .prepare("SELECT id FROM boards WHERE id = ? AND user_id = ?")
      .get(data.boardId, context.userId);
    if (!board) throw new Error("The board wasn't restored. Please try again.");
    if (data.archive) {
      const status = db
        .prepare(
          "SELECT count(*) AS total, sum(CASE WHEN acquired_at IS NOT NULL THEN 1 ELSE 0 END) AS acquired FROM board_items WHERE board_id = ? AND hidden_at IS NULL",
        )
        .get(data.boardId) as { total: number; acquired: number | null };
      if (status.total === 0 || (status.acquired ?? 0) !== status.total)
        throw new Error("Finish the board before archiving it, then try again.");
    }
    db.prepare("UPDATE boards SET archived_at = ? WHERE id = ? AND user_id = ?").run(
      data.archive ? new Date().toISOString() : null,
      data.boardId,
      context.userId,
    );
    return { id: data.boardId };
  });
