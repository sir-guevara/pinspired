// Pure rules for reading Pinterest links and pins. No network calls here.

export type BoardLink =
  | { kind: "board"; username: string; slug: string }
  | { kind: "short"; url: string }
  | { kind: "invalid"; message: string };

export interface ImportedPin {
  pinId: string;
  imageKey: string;
  title: string;
  imageUrl: string;
  color: string | null;
  link: string | null;
  domain: string | null;
}

const PINTEREST_HOST = /^(?:[a-z0-9-]+\.)*pinterest\.(?:[a-z]{2,3})(?:\.[a-z]{2})?$/;

// First path segments that are Pinterest's own pages, not usernames.
const RESERVED = new Set([
  "pin",
  "ideas",
  "search",
  "today",
  "settings",
  "business",
  "login",
  "categories",
  "explore",
  "resource",
  "videos",
  "shopping",
]);

const NOT_A_BOARD =
  "That doesn't look like a Pinterest board link. It should look like pinterest.com/name/board-name.";

function invalid(message: string): BoardLink {
  return { kind: "invalid", message };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseBoardLink(raw: string): BoardLink {
  // The phone app shares a sentence with the link inside it.
  const candidate =
    raw.match(/https?:\/\/\S+/i)?.[0] ??
    raw.match(/(?:[\w-]+\.)*(?:pinterest\.[a-z.]+|pin\.it)\/\S+/i)?.[0] ??
    raw.trim();
  if (!candidate) return invalid("Paste a link to a Pinterest board first.");

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
  } catch {
    return invalid(NOT_A_BOARD);
  }

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean).map(safeDecode);
  const [first, second] = segments;

  if (host === "pin.it") {
    return first && /^[\w-]+$/.test(first)
      ? { kind: "short", url: `https://pin.it/${first}` }
      : invalid(NOT_A_BOARD);
  }
  if (!PINTEREST_HOST.test(host)) return invalid(NOT_A_BOARD);
  if (first === "pin") {
    return invalid(
      "That link opens a single pin. Open the board it's saved on and copy that link.",
    );
  }
  if (!first || RESERVED.has(first)) return invalid(NOT_A_BOARD);
  if (!second || second.startsWith("_") || second === "boards" || second === "pins") {
    return invalid("That link opens a profile. Open one of its boards and copy that link instead.");
  }
  if (!/^[\w.-]{1,100}$/.test(first) || second.length > 200) return invalid(NOT_A_BOARD);
  return { kind: "board", username: first, slug: second };
}

function text(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/&#(\d+);/g, (_, code: string) => {
      const point = Number(code);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function shorten(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function pinImage(raw: Record<string, unknown>): string | null {
  const images = record(raw["images"]);
  for (const size of ["474x", "564x", "736x", "236x", "orig"]) {
    const url = record(images[size])["url"];
    if (typeof url === "string" && url.startsWith("https://i.pinimg.com/")) return url;
  }
  return null;
}

/** Turns one Pinterest feed entry into an item, or null when the entry is not a pin. */
export function toImportedPin(entry: unknown): ImportedPin | null {
  const raw = record(entry);
  // Pinterest mixes suggestion modules in with the board's own pins.
  if (raw["type"] !== undefined && raw["type"] !== "pin") return null;
  const pinId = raw["id"];
  const imageUrl = pinImage(raw);
  if (typeof pinId !== "string" || !/^[\w-]+$/.test(pinId) || !imageUrl) return null;

  const rawLink = raw["link"];
  const link = typeof rawLink === "string" && /^https?:\/\//i.test(rawLink) ? rawLink : null;
  const domain = text(raw["domain"]);
  const isUpload = !domain || domain.toLowerCase() === "uploaded by user";

  const title =
    text(raw["title"]) ||
    text(raw["grid_title"]) ||
    text(raw["description"]) ||
    text(raw["auto_alt_text"]) ||
    (isUpload ? "" : `Pin from ${domain}`) ||
    "Untitled pin";
  const color = raw["dominant_color"];

  return {
    pinId,
    imageKey: imageUrl.split("/").at(-1)?.split(".")[0] ?? imageUrl,
    title: shorten(title.charAt(0).toUpperCase() + title.slice(1), 160),
    imageUrl,
    color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : null,
    link,
    domain: isUpload ? null : domain,
  };
}

/**
 * The pins a refresh should add. Pins already tracked are matched by id, then by picture,
 * because Pinterest can hand out a different id for the same pin.
 */
export function selectNewPins(
  existing: { pinId: string; imageKey: string }[],
  incoming: ImportedPin[],
): ImportedPin[] {
  const incomingIds = new Set(incoming.map((pin) => pin.pinId));
  const existingIds = new Set(existing.map((pin) => pin.pinId));
  const spareByImage = new Map<string, number>();
  for (const pin of existing) {
    if (incomingIds.has(pin.pinId)) continue;
    spareByImage.set(pin.imageKey, (spareByImage.get(pin.imageKey) ?? 0) + 1);
  }
  return incoming.filter((pin) => {
    if (existingIds.has(pin.pinId)) return false;
    const spare = spareByImage.get(pin.imageKey) ?? 0;
    if (spare > 0) {
      spareByImage.set(pin.imageKey, spare - 1);
      return false;
    }
    return true;
  });
}
