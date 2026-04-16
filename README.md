# YP Games Launcher

Electron launcher for local multiplayer games.

Current model:

- launcher code is fixed
- games are external folders in `games/`
- dev utilities live in `tools/` and are not scanned as games
- each game integrates through `manifest.json`

See `docs/DEVELOPMENT_GUIDE.md` for the current integration contract.
