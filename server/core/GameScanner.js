import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..', '..');

function uniquePaths(paths) {
  return [...new Set(paths.filter(Boolean).map(candidate => path.resolve(candidate)))];
}

function firstExistingPath(paths) {
  const normalized = uniquePaths(paths);
  return normalized.find(candidate => fs.existsSync(candidate)) || normalized[0] || null;
}

function normalizeGameType(type) {
  return type === 'simple' || type === 'html' ? 'html' : 'server';
}

function resolveLibraryPaths() {
  const launcherRoot = process.env.YP_LAUNCHER_ROOT || ROOT_DIR;
  const legacyEnabled = process.env.YP_ENABLE_LEGACY_SIMPLE_GAMES === '1';

  // Priority: games/ next to exe > resources/games (packaged) > dev fallback (крд)
  const gamesCandidates = [
    path.join(launcherRoot, 'games'),
    path.join(launcherRoot, 'resources', 'games'),
    path.join(ROOT_DIR, 'крд', 'games'),
  ];

  const legacySimpleGamesCandidates = [
    process.env.YP_SIMPLE_GAMES_DIR,
    path.join(launcherRoot, 'simple-games'),
    path.join(ROOT_DIR, 'simple-games'),
    path.join(ROOT_DIR, 'крд', 'simple-games'),
  ];

  return {
    launcherRoot: path.resolve(launcherRoot),
    gamesDir: firstExistingPath(gamesCandidates),
    legacySimpleGamesDir: legacyEnabled ? firstExistingPath(legacySimpleGamesCandidates) : null,
  };
}

export class GameScanner {
  constructor() {
    this.games = new Map();
    this.paths = resolveLibraryPaths();
  }

  scan() {
    this.games.clear();
    this.paths = resolveLibraryPaths();
    this._scanManifestGames();
    this._scanLegacySimpleGames();
    console.log(
      `[Scanner] Found ${this.games.size} games`,
      [...this.games.keys()],
      `| games=${this.paths.gamesDir}`,
    );
    return this.getAll();
  }

  _scanManifestGames() {
    const { gamesDir } = this.paths;
    if (!gamesDir || !fs.existsSync(gamesDir)) {
      console.log(`[Scanner] games dir not found: ${gamesDir}`);
      return;
    }

    const entries = fs.readdirSync(gamesDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;

      const gameDir = path.join(gamesDir, entry.name);
      const manifestPath = path.join(gameDir, 'manifest.json');
      if (!fs.existsSync(manifestPath)) continue;

      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        const gameId = manifest.id || entry.name;
        const type = normalizeGameType(manifest.type);
        const cover = manifest.cover || manifest.assets?.cover || this._findAsset(gameDir, [
          'cover.svg',
          'cover.png',
          'cover.jpg',
          'cover.webp',
        ]);

        const game = {
          id: gameId,
          name: manifest.name || entry.name,
          description: manifest.description || manifest.tagline || '',
          tagline: manifest.tagline || '',
          author: manifest.author || '',
          genre: manifest.genre || '',
          tags: Array.isArray(manifest.tags) ? manifest.tags : [],
          type,
          minPlayers: manifest.minPlayers || 1,
          maxPlayers: manifest.maxPlayers || (type === 'html' ? 12 : 8),
          version: manifest.version || '1.0.0',
          manifestVersion: manifest.manifestVersion || 1,
          serverScript: manifest.serverScript || manifest.entry?.server || null,
          gameViewPath: this._toLibraryPath(
            gameId,
            manifest.gameViewPath || manifest.entry?.gameView || (type === 'html' ? 'index.html' : null),
          ),
          playerViewPath: this._toLibraryPath(
            gameId,
            manifest.playerViewPath || manifest.entry?.playerView || null,
          ),
          cover,
          icon: manifest.icon || manifest.assets?.icon || null,
          logo: manifest.logo || manifest.assets?.logo || null,
          banner: manifest.banner || manifest.assets?.banner || null,
          dir: gameDir,
          hasCover: cover ? fs.existsSync(path.join(gameDir, cover)) : false,
          manifestPath,
        };

        this.games.set(game.id, game);
      } catch (error) {
        console.error(`[Scanner] Invalid manifest for "${entry.name}":`, error.message);
      }
    }
  }

  _scanLegacySimpleGames() {
    const { legacySimpleGamesDir } = this.paths;
    if (!legacySimpleGamesDir || !fs.existsSync(legacySimpleGamesDir)) {
      return;
    }

    const entries = fs.readdirSync(legacySimpleGamesDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;

      let gameId;
      let gameName;
      let gameViewPath;
      let dir;
      let cover = null;
      let hasCover = false;

      if (entry.isDirectory()) {
        const indexPath = path.join(legacySimpleGamesDir, entry.name, 'index.html');
        if (!fs.existsSync(indexPath)) continue;
        gameId = entry.name;
        gameName = entry.name;
        gameViewPath = `/simple/${entry.name}/index.html`;
        dir = path.join(legacySimpleGamesDir, entry.name);
      } else if (entry.isFile() && entry.name.endsWith('.html')) {
        const baseName = entry.name.replace(/\.html$/, '');
        gameId = baseName;
        gameName = baseName;
        gameViewPath = `/simple/${entry.name}`;
        dir = legacySimpleGamesDir;
      } else {
        continue;
      }

      const manifestPath = path.join(dir, 'manifest.json');
      let manifest = {};
      if (fs.existsSync(manifestPath)) {
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        } catch {
          manifest = {};
        }
      }

      for (const candidate of ['cover.svg', 'cover.png', 'cover.jpg', 'cover.webp']) {
        if (fs.existsSync(path.join(dir, candidate))) {
          cover = candidate;
          hasCover = true;
          break;
        }
      }

      const game = {
        id: manifest.id || gameId,
        name: manifest.name || this._prettify(gameName),
        description: manifest.description || '',
        tagline: manifest.tagline || '',
        author: manifest.author || '',
        genre: manifest.genre || '',
        tags: Array.isArray(manifest.tags) ? manifest.tags : [],
        type: 'html',
        minPlayers: manifest.minPlayers || 2,
        maxPlayers: manifest.maxPlayers || 12,
        version: manifest.version || '1.0.0',
        manifestVersion: manifest.manifestVersion || 1,
        serverScript: null,
        gameViewPath,
        playerViewPath: null,
        cover,
        icon: manifest.icon || null,
        logo: manifest.logo || null,
        banner: manifest.banner || null,
        dir,
        hasCover,
        manifestPath,
      };

      if (!this.games.has(game.id)) {
        this.games.set(game.id, game);
      }
    }
  }

  _findAsset(dir, filenames) {
    for (const filename of filenames) {
      if (fs.existsSync(path.join(dir, filename))) {
        return filename;
      }
    }
    return null;
  }

  _toLibraryPath(gameId, relativePath) {
    if (!relativePath) return null;
    const normalized = String(relativePath).replace(/\\/g, '/').replace(/^\/+/, '');
    return `/games/${gameId}/${normalized}`;
  }

  _prettify(name) {
    return name.replace(/[-_]/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  }

  getLibraryPaths() {
    return { ...this.paths };
  }

  getAll() { return Array.from(this.games.values()); }
  getGame(id) { return this.games.get(id) || null; }
  hasGame(id) { return this.games.has(id); }

  getServerGames() { return this.getAll().filter(game => game.type === 'server'); }
  getSimpleGames() { return this.getAll().filter(game => game.type === 'html'); }
}
