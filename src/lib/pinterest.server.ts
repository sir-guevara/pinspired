import { parseBoardLink, toImportedPin, type ImportedPin } from "./pinterest";

const ORIGIN = "https://www.pinterest.com";
const PAGE_SIZE = 100;
const MAX_PAGES = 40;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";

export interface FetchedBoard {
  path: string;
  name: string;
  pinCount: number;
  pins: ImportedPin[];
}

/** A failure whose message is written for the person using the site. */
export class BoardReadError extends Error {}

const NOT_FOUND =
  "We couldn't find that board. Check the link, and make sure the board isn't set to secret on Pinterest.";
const UNAVAILABLE = "Pinterest isn't answering right now. Please try again in a minute.";
const SHORT_NOT_A_BOARD =
  "That short link doesn't open a board. Open the board on Pinterest and copy its full link instead.";

interface BoardMeta {
  id?: string;
  name?: string;
  url?: string;
  pin_count?: number;
}

function request(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "en-US,en", ...init.headers },
    signal: AbortSignal.timeout(20_000),
  });
}

async function resource<T>(
  name: string,
  sourceUrl: string,
  options: Record<string, unknown>,
): Promise<{ data: T; bookmark?: string }> {
  const query = new URLSearchParams({
    source_url: sourceUrl,
    data: JSON.stringify({ options, context: {} }),
  });
  const response = await request(`${ORIGIN}/resource/${name}/get/?${query.toString()}`, {
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      "X-Pinterest-PWS-Handler": "www/[username]/[slug].js",
    },
  });
  if (response.status === 404) throw new BoardReadError(NOT_FOUND);
  if (!response.ok) throw new Error(`Pinterest ${name} answered ${response.status}`);
  const body = (await response.json()) as { resource_response: { data: T; bookmark?: string } };
  return body.resource_response;
}

async function resolveLink(raw: string): Promise<{ username: string; slug: string }> {
  let link = parseBoardLink(raw);
  if (link.kind === "short") {
    let next = link.url;
    for (let hop = 0; hop < 5 && link.kind !== "board"; hop++) {
      const response = await request(next, { redirect: "manual" });
      const location = response.headers.get("location");
      if (!location) break;
      const target = new URL(location, next);
      // Only ever follow Pinterest's own addresses.
      const trusted =
        target.protocol === "https:" &&
        (target.hostname === "pin.it" || /(^|\.)pinterest\.com$/.test(target.hostname));
      if (!trusted) break;
      next = target.href;
      if (target.hostname !== "api.pinterest.com") link = parseBoardLink(next);
    }
    // A dead short link can land on a Pinterest error page, whose address parses as
    // "not a board link". Say the truth instead of blaming the person's paste.
    if (link.kind !== "board") throw new BoardReadError(SHORT_NOT_A_BOARD);
  }
  if (link.kind === "invalid") throw new BoardReadError(link.message);
  return link;
}

async function readFullBoard(username: string, slug: string): Promise<FetchedBoard> {
  const requestedPath = `/${encodeURIComponent(username)}/${encodeURIComponent(slug)}/`;
  const { data: board } = await resource<BoardMeta>("BoardResource", requestedPath, {
    username,
    slug,
    field_set_key: "detailed",
  });
  if (!board.id) throw new Error("Pinterest returned a board without an id");
  const path = board.url ?? requestedPath;

  const pins = new Map<string, ImportedPin>();
  let bookmark: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await resource<unknown[]>("BoardFeedResource", path, {
      board_id: board.id,
      board_url: path,
      page_size: PAGE_SIZE,
      currentFilter: -1,
      field_set_key: "react_grid_pin",
      filter_section_pins: false,
      sort: "default",
      layout: "default",
      redux_normalize_feed: true,
      ...(bookmark ? { bookmarks: [bookmark] } : {}),
    });
    for (const entry of result.data) {
      const pin = toImportedPin(entry);
      if (pin) pins.set(pin.pinId, pin);
    }
    bookmark = result.bookmark;
    if (!bookmark || bookmark === "-end-" || result.data.length === 0) break;
  }

  return {
    path,
    name: board.name ?? slug,
    pinCount: board.pin_count ?? pins.size,
    pins: [...pins.values()],
  };
}

/** Pinterest's embed widget: steadier, but it only ever lists the newest 50 pins. */
async function readRecentPins(username: string, slug: string): Promise<FetchedBoard> {
  const path = `/${encodeURIComponent(username)}/${encodeURIComponent(slug)}/`;
  const response = await request(`https://widgets.pinterest.com/v3/pidgets/boards${path}pins/`);
  if (response.status === 404) throw new BoardReadError(NOT_FOUND);
  if (!response.ok) throw new Error(`Pinterest widget answered ${response.status}`);
  const body = (await response.json()) as { data: { board: BoardMeta; pins: unknown[] } };
  const pins = body.data.pins.map(toImportedPin).filter((pin) => pin !== null);
  return {
    path: body.data.board.url ?? path,
    name: body.data.board.name ?? slug,
    pinCount: body.data.board.pin_count ?? pins.length,
    pins,
  };
}

export async function fetchBoard(rawLink: string): Promise<FetchedBoard> {
  try {
    const { username, slug } = await resolveLink(rawLink);
    let board: FetchedBoard;
    try {
      board = await readFullBoard(username, slug);
    } catch (error) {
      if (error instanceof BoardReadError) throw error;
      console.error("Full board read failed, using the embed widget", error);
      board = await readRecentPins(username, slug);
    }
    if (board.pins.length === 0) {
      throw new BoardReadError("That board has no pins we can see yet. Add some and try again.");
    }
    return board;
  } catch (error) {
    if (error instanceof BoardReadError) throw error;
    console.error("Pinterest board read failed", error);
    throw new BoardReadError(UNAVAILABLE);
  }
}
