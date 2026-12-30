import { readFileSync, readdirSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

// Upgrade the SQLite schema before loading the SSR server or accepting requests.
const { db } = await import("../src/lib/sqlite.server.ts");
const lookItemColumns = db.prepare("PRAGMA table_info(look_items)").all() as { name: string }[];
if (
  !lookItemColumns.some((column) => column.name === "x") ||
  !lookItemColumns.some((column) => column.name === "y")
) {
  throw new Error("SQLite look-position columns are missing after startup migration.");
}

const serverAssets = resolve("dist/server/assets");
const resolverFiles = readdirSync(serverAssets).filter(
  (file) => file.includes("server-fn-resolver") && file.endsWith(".js"),
);
const hasPositionSaveHandler = resolverFiles.some((file) =>
  readFileSync(resolve(serverAssets, file), "utf8").includes(
    "saveLookItemPosition_createServerFn_handler",
  ),
);
if (!hasPositionSaveHandler) {
  throw new Error("Production build is stale: run `bun run build` before starting the server.");
}

const { default: server } = await import("../dist/server/server.js");

const clientRoot = resolve("dist/client");
const port = Number(process.env["PORT"] ?? 3000);
const hostname = process.env["HOST"] ?? "0.0.0.0";

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error("PORT must be an integer from 0 to 65535.");
}

const running = Bun.serve({
  hostname,
  port,
  async fetch(request) {
    if (request.method === "GET" || request.method === "HEAD") {
      let pathname: string;
      try {
        pathname = decodeURIComponent(new URL(request.url).pathname);
      } catch {
        return new Response("Bad request", { status: 400 });
      }
      const requestedPath = pathname.replace(/^\/+/, "");
      if (requestedPath) {
        const path = resolve(clientRoot, requestedPath);
        const fromRoot = relative(clientRoot, path);
        if (
          fromRoot &&
          !fromRoot.startsWith(`..${sep}`) &&
          fromRoot !== ".." &&
          !isAbsolute(fromRoot)
        ) {
          const file = Bun.file(path);
          if (await file.exists()) return new Response(file);
        }
      }
    }
    return server.fetch(request, undefined, undefined);
  },
});

console.log(`Pinspired listening at http://${hostname}:${running.port}`);
