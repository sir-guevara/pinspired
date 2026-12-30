import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const path = resolve(process.env["SQLITE_PATH"] ?? ".data/pinspired.sqlite");
mkdirSync(dirname(path), { recursive: true });

const db = new Database(path, { create: true });
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS boards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pinterest_path TEXT NOT NULL,
    name TEXT NOT NULL,
    source_pin_count INTEGER NOT NULL DEFAULT 0,
    last_synced_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    archived_at TEXT,
    UNIQUE(user_id, pinterest_path)
  );
  CREATE INDEX IF NOT EXISTS boards_user_created_idx ON boards(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS board_items (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    pin_id TEXT NOT NULL,
    image_key TEXT NOT NULL,
    title TEXT NOT NULL,
    image_url TEXT NOT NULL,
    color TEXT,
    link TEXT,
    domain TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    acquired_at TEXT,
    hidden_at TEXT,
    price_cents INTEGER CHECK(price_cents IS NULL OR price_cents BETWEEN 0 AND 999999999),
    shop TEXT CHECK(shop IS NULL OR length(shop) <= 200),
    created_at TEXT NOT NULL,
    UNIQUE(board_id, pin_id)
  );
  CREATE INDEX IF NOT EXISTS items_board_position_idx ON board_items(board_id, position, id);
  CREATE TABLE IF NOT EXISTS looks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS looks_user_updated_idx ON looks(user_id, updated_at DESC);
  CREATE TABLE IF NOT EXISTS look_items (
    look_id TEXT NOT NULL REFERENCES looks(id) ON DELETE CASCADE,
    board_item_id TEXT NOT NULL REFERENCES board_items(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    x REAL CHECK(x IS NULL OR x BETWEEN 0 AND 100),
    y REAL CHECK(y IS NULL OR y BETWEEN 0 AND 10000),
    PRIMARY KEY(look_id, board_item_id)
  );
  CREATE INDEX IF NOT EXISTS look_items_order_idx ON look_items(look_id, position, created_at);
`);

const lookItemColumns = db.prepare("PRAGMA table_info(look_items)").all() as {
  name: string;
}[];
if (!lookItemColumns.some((column) => column.name === "x")) {
  db.exec("ALTER TABLE look_items ADD COLUMN x REAL CHECK(x IS NULL OR x BETWEEN 0 AND 100)");
}
if (!lookItemColumns.some((column) => column.name === "y")) {
  db.exec("ALTER TABLE look_items ADD COLUMN y REAL CHECK(y IS NULL OR y BETWEEN 0 AND 10000)");
}

export { db };
