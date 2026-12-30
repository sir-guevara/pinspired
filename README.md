# Pinspired

Pinspired helps you track what you own from Pinterest boards and collect pins from different boards into named looks. Add a board, refresh its pins, tick off what you have, and curate a look from your favorites.

## Development

Install dependencies with `bun install`, then start the app with `bun run dev`. Build it with `bun run build` and serve the result with `bun run start` (the Bun server listens on port 3000 by default; set `PORT` or `HOST` to change it). `package.json` pins Bun as the package manager and declares Bun as the supported runtime.

The app stores users, sessions, boards, and pins in a local SQLite database. By default, it creates `.data/pinspired.sqlite`; set `SQLITE_PATH` to use another file. Back up that file to preserve account and board data.

Accounts use email and password and are stored locally. Pinterest board reads still use Pinterest's public web endpoints.
