# YP Games Launcher Development Guide

Last updated: 2026-04-16

## Goal

The launcher is treated as a stable shell.

- The Electron app and hub live inside the launcher build.
- Games live outside the launcher in a sibling `games/` directory.
- A new game should integrate by dropping one folder with `manifest.json`.

Target packaged layout:

```text
YP Games/
├── YP Games.exe
├── games/
│   ├── quiz/
│   │   ├── manifest.json
│   │   ├── cover.svg
│   │   ├── public/
│   │   │   ├── game.html
│   │   │   └── player.html
│   │   └── server/
│   │       └── index.js
│   └── my-html-game/
│       ├── manifest.json
│       ├── cover.png
│       └── index.html
└── resources/
    └── ...
```

## How Discovery Works

The launcher scans these locations in order:

1. `games/` next to the launcher executable.
2. `resources/games/` if present.
3. Local dev fallback inside the repo.
4. Legacy `simple-games/` only as migration fallback.

For long-term use, keep everything in `games/<game-id>/`.

Legacy fallback is disabled by default.
Enable it only for migration via `YP_ENABLE_LEGACY_SIMPLE_GAMES=1`.

## Tools

Development utilities belong in `tools/`, not in `games/`.

- `tools/` is never scanned by the launcher.
- Editors, generators, and content-prep pages go there.
- Current example: `крд/tools/topics-editor/index.html`

## Required Game Contract

Each game folder must contain:

1. `manifest.json`
2. A unique `id`
3. A readable `name`
4. A `type`: `server` or `html`
5. An entry point for that type

Minimal server game:

```json
{
  "manifestVersion": 1,
  "id": "quiz",
  "name": "Quiz",
  "type": "server",
  "description": "Classic quiz for local parties",
  "version": "1.0.0",
  "minPlayers": 2,
  "maxPlayers": 8,
  "cover": "cover.svg",
  "serverScript": "server/index.js",
  "gameViewPath": "public/game.html",
  "playerViewPath": "public/player.html"
}
```

Minimal HTML game:

```json
{
  "manifestVersion": 1,
  "id": "alias",
  "name": "Alias",
  "type": "html",
  "description": "Fast local word game",
  "version": "1.0.0",
  "minPlayers": 2,
  "maxPlayers": 12,
  "cover": "cover.png",
  "gameViewPath": "index.html"
}
```

## Recommended Manifest Fields

These are worth standardizing now so the launcher does not need future rewrites:

```json
{
  "manifestVersion": 1,
  "id": "spy",
  "name": "Spy",
  "tagline": "One player lies, everyone else hunts",
  "description": "Social deduction party game for phones and TV",
  "author": "conrys",
  "version": "0.3.0",
  "type": "server",
  "genre": "party",
  "tags": ["social", "bluff", "local-multiplayer"],
  "minPlayers": 4,
  "maxPlayers": 12,
  "cover": "cover.svg",
  "icon": "icon.png",
  "logo": "logo.svg",
  "banner": "banner.png",
  "entry": {
    "server": "server/index.js",
    "gameView": "public/game.html",
    "playerView": "public/player.html"
  }
}
```

### What each field is for

- `manifestVersion`: schema version for launcher compatibility.
- `id`: stable identifier used by the launcher and URLs.
- `name`: title shown in the launcher.
- `tagline`: short card subtitle.
- `description`: full card description.
- `author`: ownership and attribution.
- `version`: game version.
- `type`: `server` or `html`.
- `genre`: one primary category for filtering.
- `tags`: secondary categories for search/filtering later.
- `minPlayers`, `maxPlayers`: lobby and UX hints.
- `cover`: portrait cover for the grid.
- `icon`: small square icon for compact views.
- `logo`: transparent branding asset if you later want richer cards.
- `banner`: optional wide hero art for a details screen.
- `entry.server`: server bootstrap for server games.
- `entry.gameView`: TV/projector page.
- `entry.playerView`: phone page if the game supports it.

## What Else You Should Add

If you want the launcher to stay untouched later, add these now even if the first UI does not use them yet:

1. `manifestVersion`
2. `author`
3. `genre`
4. `tags`
5. `icon`
6. `logo`
7. `banner`
8. `tagline`

If you want the launcher to eventually validate compatibility, also add:

```json
{
  "launcher": {
    "minVersion": "0.1.0"
  }
}
```

If you want to show runtime requirements later, reserve:

```json
{
  "capabilities": {
    "playerView": true,
    "internet": false,
    "audio": true,
    "microphone": false
  }
}
```

## Rules For New Games

1. Keep every game self-contained inside its own folder.
2. Do not require launcher-side hardcoded registration.
3. Do not put game metadata in launcher code.
4. Prefer relative paths inside the manifest.
5. Keep server games bootable with `node server/index.js`.
6. Keep asset filenames stable. The launcher should not guess.

## Current Runtime Notes

- The launcher hub serves `/games/<game-id>/...` from the external library.
- Legacy `/simple/...` exists only for migration.
- Server games are spawned as child processes.
- HTML games are opened directly by the launcher.

## Commands

```bash
npm install
npm run dev:hub
npm run dev:electron
npm run build:win
npm run test:smoke
```
