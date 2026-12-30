import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { promisify } from "node:util";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { db } from "./sqlite.server";

const scrypt = promisify(scryptCallback);
const COOKIE = "pinspired_session";
const SESSION_DAYS = 30;
export type CurrentUser = { id: string; email: string };

type UserRow = { id: string; email: string; password_hash: string };

function now() {
  return new Date().toISOString();
}
function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function cookieToken(request: Request) {
  const raw = request.headers.get("cookie") ?? "";
  const found = raw
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  return found ? decodeURIComponent(found.slice(COOKIE.length + 1)) : null;
}
function cookie(value: string, maxAge: number) {
  const secure = process.env["NODE_ENV"] === "production" ? "; Secure" : "";
  setResponseHeader(
    "Set-Cookie",
    `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
  );
}

export async function getCurrentUser(request = getRequest()): Promise<CurrentUser | null> {
  const token = cookieToken(request);
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
    )
    .get(hashToken(token), now()) as CurrentUser | undefined;
  return row ?? null;
}

export async function createAccount(email: string, password: string): Promise<CurrentUser> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) throw new Error("Enter a valid email address.");
  if (password.length < 8 || password.length > 200)
    throw new Error("Password must be at least 8 characters.");
  const salt = randomBytes(16).toString("hex");
  const digest = (await scrypt(password, salt, 64)) as Buffer;
  const user = { id: randomUUID(), email: normalizedEmail };
  try {
    db.prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
      user.id,
      user.email,
      `${salt}:${digest.toString("hex")}`,
      now(),
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE"))
      throw new Error("An account with that email already exists.");
    throw error;
  }
  await startSession(user);
  return user;
}

export async function signIn(email: string, password: string): Promise<CurrentUser> {
  const row = db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as UserRow | undefined;
  if (!row) throw new Error("Email or password is incorrect.");
  const [salt, expectedHex] = row.password_hash.split(":");
  if (!salt || !expectedHex) throw new Error("Email or password is incorrect.");
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw new Error("Email or password is incorrect.");
  const user = { id: row.id, email: row.email };
  await startSession(user);
  return user;
}

async function startSession(user: CurrentUser) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
  ).run(hashToken(token), user.id, expires, now());
  cookie(token, SESSION_DAYS * 86400);
}

export function signOut(request = getRequest()) {
  const token = cookieToken(request);
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  cookie("", 0);
}
