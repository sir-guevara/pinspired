import { randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/integrations/auth/auth-middleware";
import { db } from "./sqlite.server";

export type LookSummary = {
  id: string;
  name: string;
  itemCount: number;
  previews: string[];
  updatedAt: string;
};

export type LookItem = {
  id: string;
  boardId: string;
  boardName: string;
  title: string;
  imageUrl: string;
  color: string | null;
  link: string | null;
  domain: string | null;
  x: number | null;
  y: number | null;
};

const uuid = z.string().uuid();
const lookName = z
  .string()
  .trim()
  .min(1, "Give your look a name.")
  .max(80, "Keep the name under 80 characters.");

export const listLooks = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(({ context }): LookSummary[] => {
    const rows = db
      .prepare(
        `
      SELECT l.id, l.name, l.updated_at, count(li.board_item_id) AS item_count
      FROM looks l LEFT JOIN look_items li ON li.look_id = l.id
      WHERE l.user_id = ?
      GROUP BY l.id
      ORDER BY l.updated_at DESC, l.id
    `,
      )
      .all(context.userId) as {
      id: string;
      name: string;
      updated_at: string;
      item_count: number;
    }[];
    return rows.map((row) => {
      const previews = db
        .prepare(
          `
        SELECT i.image_url FROM look_items li
        JOIN board_items i ON i.id = li.board_item_id
        JOIN boards b ON b.id = i.board_id
        WHERE li.look_id = ? AND b.user_id = ?
        ORDER BY li.position, li.created_at LIMIT 4
      `,
        )
        .all(row.id, context.userId) as { image_url: string }[];
      return {
        id: row.id,
        name: row.name,
        itemCount: row.item_count,
        previews: previews.map((item) => item.image_url),
        updatedAt: row.updated_at,
      };
    });
  });

export const getLook = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .validator((input) => z.object({ lookId: uuid }).parse(input))
  .handler(({ data, context }): { look: LookSummary; items: LookItem[] } | null => {
    const look = db
      .prepare("SELECT id, name, updated_at FROM looks WHERE id = ? AND user_id = ?")
      .get(data.lookId, context.userId) as
      { id: string; name: string; updated_at: string } | undefined;
    if (!look) return null;
    const rows = db
      .prepare(
        `
      SELECT i.id, b.id AS board_id, b.name AS board_name, i.title, i.image_url, i.color, i.link, i.domain, li.x, li.y
      FROM look_items li
      JOIN board_items i ON i.id = li.board_item_id
      JOIN boards b ON b.id = i.board_id
      WHERE li.look_id = ? AND b.user_id = ?
      ORDER BY li.position, li.created_at
    `,
      )
      .all(data.lookId, context.userId) as {
      id: string;
      board_id: string;
      board_name: string;
      title: string;
      image_url: string;
      color: string | null;
      link: string | null;
      domain: string | null;
      x: number | null;
      y: number | null;
    }[];
    const previews = rows.slice(0, 4).map((item) => item.image_url);
    return {
      look: {
        id: look.id,
        name: look.name,
        itemCount: rows.length,
        previews,
        updatedAt: look.updated_at,
      },
      items: rows.map((item) => ({
        id: item.id,
        boardId: item.board_id,
        boardName: item.board_name,
        title: item.title,
        imageUrl: item.image_url,
        color: item.color,
        link: item.link,
        domain: item.domain,
        x: item.x,
        y: item.y,
      })),
    };
  });

export const createLook = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ name: lookName }).parse(input))
  .handler(({ data, context }) => {
    const id = randomUUID();
    const timestamp = new Date().toISOString();
    db.prepare(
      "INSERT INTO looks (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    ).run(id, context.userId, data.name, timestamp, timestamp);
    return { id, name: data.name };
  });

export const renameLook = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ lookId: uuid, name: lookName }).parse(input))
  .handler(({ data, context }) => {
    const result = db
      .prepare("UPDATE looks SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?")
      .run(data.name, new Date().toISOString(), data.lookId, context.userId);
    if (!result.changes) throw new Error("That look wasn't found.");
    return { id: data.lookId, name: data.name };
  });

export const deleteLook = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ lookId: uuid }).parse(input))
  .handler(({ data, context }) => {
    db.prepare("DELETE FROM looks WHERE id = ? AND user_id = ?").run(data.lookId, context.userId);
    return { id: data.lookId };
  });

export const addItemToLook = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ lookId: uuid, itemId: uuid }).parse(input))
  .handler(({ data, context }) => {
    const ownsBoth = db
      .prepare(
        `
      SELECT l.id FROM looks l
      JOIN board_items i ON i.id = ?
      JOIN boards b ON b.id = i.board_id AND b.user_id = l.user_id
      WHERE l.id = ? AND l.user_id = ?
    `,
      )
      .get(data.itemId, data.lookId, context.userId);
    if (!ownsBoth) throw new Error("That item or look wasn't found.");
    const position = db
      .prepare("SELECT coalesce(max(position) + 1, 0) AS next FROM look_items WHERE look_id = ?")
      .get(data.lookId) as { next: number };
    const result = db
      .prepare(
        "INSERT OR IGNORE INTO look_items (look_id, board_item_id, position, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(data.lookId, data.itemId, position.next, new Date().toISOString());
    if (result.changes)
      db.prepare("UPDATE looks SET updated_at = ? WHERE id = ? AND user_id = ?").run(
        new Date().toISOString(),
        data.lookId,
        context.userId,
      );
    return { added: result.changes > 0 };
  });

export const removeItemFromLook = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) => z.object({ lookId: uuid, itemId: uuid }).parse(input))
  .handler(({ data, context }) => {
    const result = db
      .prepare(
        `
      DELETE FROM look_items WHERE look_id = ? AND board_item_id = ?
      AND EXISTS (SELECT 1 FROM looks WHERE id = look_items.look_id AND user_id = ?)
    `,
      )
      .run(data.lookId, data.itemId, context.userId);
    if (result.changes)
      db.prepare("UPDATE looks SET updated_at = ? WHERE id = ? AND user_id = ?").run(
        new Date().toISOString(),
        data.lookId,
        context.userId,
      );
    return { removed: result.changes > 0 };
  });

export const saveLookItemPosition = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) =>
    z
      .object({
        lookId: uuid,
        itemId: uuid,
        x: z.number().finite().min(0).max(100),
        y: z.number().finite().min(0).max(10000),
      })
      .parse(input),
  )
  .handler(({ data, context }) => {
    const result = db
      .prepare(
        `
      UPDATE look_items SET x = ?, y = ?
      WHERE look_id = ? AND board_item_id = ?
      AND EXISTS (SELECT 1 FROM looks WHERE id = look_items.look_id AND user_id = ?)
    `,
      )
      .run(data.x, data.y, data.lookId, data.itemId, context.userId);
    if (!result.changes) throw new Error("That pin wasn't found in this look.");
    db.prepare("UPDATE looks SET updated_at = ? WHERE id = ? AND user_id = ?").run(
      new Date().toISOString(),
      data.lookId,
      context.userId,
    );
    return { saved: true };
  });

export const addItemsToLook = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .validator((input) =>
    z.object({ lookId: uuid, itemIds: z.array(uuid).min(1).max(250) }).parse(input),
  )
  .handler(({ data, context }) => {
    const look = db
      .prepare("SELECT id FROM looks WHERE id = ? AND user_id = ?")
      .get(data.lookId, context.userId);
    if (!look) throw new Error("That look wasn't found.");
    const itemIds = [...new Set(data.itemIds)];
    const placeholders = itemIds.map(() => "?").join(", ");
    const owned = db
      .prepare(
        `
      SELECT i.id FROM board_items i JOIN boards b ON b.id = i.board_id
      WHERE i.id IN (${placeholders}) AND b.user_id = ?
    `,
      )
      .all(...itemIds, context.userId) as { id: string }[];
    if (owned.length !== itemIds.length)
      throw new Error("One or more selected pins weren't found.");

    let nextPosition = (
      db
        .prepare("SELECT coalesce(max(position) + 1, 0) AS next FROM look_items WHERE look_id = ?")
        .get(data.lookId) as { next: number }
    ).next;
    let added = 0;
    const insert = db.prepare(
      "INSERT OR IGNORE INTO look_items (look_id, board_item_id, position, created_at) VALUES (?, ?, ?, ?)",
    );
    const timestamp = new Date().toISOString();
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const itemId of itemIds) {
        const result = insert.run(data.lookId, itemId, nextPosition, timestamp);
        if (result.changes) {
          added += 1;
          nextPosition += 1;
        }
      }
      if (added)
        db.prepare("UPDATE looks SET updated_at = ? WHERE id = ? AND user_id = ?").run(
          timestamp,
          data.lookId,
          context.userId,
        );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return { added };
  });
