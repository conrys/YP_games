import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';
import os from 'os';
import { GameScanner } from './core/GameScanner.js';
import { GameHost } from './core/GameHost.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PORT = process.env.PORT || 3002;

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(express.json());

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return 'localhost';
}

const LOCAL_IP = getLocalIP();
const scanner = new GameScanner();
const gameHost = new GameHost();

scanner.scan();

function resolveLauncherUiPath() {
  const candidates = [
    join(__dirname, '../electron/launcher'),
    join(process.resourcesPath || '', 'electron/launcher'),
    join(process.resourcesPath || '', 'app.asar/electron/launcher'),
  ].filter(Boolean);

  return candidates.find(candidate => fs.existsSync(candidate)) || candidates[0];
}

function getLibraryPaths() {
  return scanner.getLibraryPaths();
}

function serializeGame(game) {
  const status = gameHost.getGameStatus(game.id);
  return {
    id: game.id,
    name: game.name,
    description: game.description,
    tagline: game.tagline,
    author: game.author,
    genre: game.genre,
    tags: game.tags,
    type: game.type,
    minPlayers: game.minPlayers,
    maxPlayers: game.maxPlayers,
    version: game.version,
    manifestVersion: game.manifestVersion,
    cover: game.cover,
    icon: game.icon,
    logo: game.logo,
    banner: game.banner,
    hasCover: game.hasCover,
    gameViewPath: game.gameViewPath,
    playerViewPath: game.playerViewPath,
    running: gameHost.isRunning(game.id),
    port: status.port,
  };
}

const launcherUiPath = resolveLauncherUiPath();

app.use(express.static(launcherUiPath));

app.use('/games', (req, res, next) => {
  const { gamesDir } = getLibraryPaths();
  if (!gamesDir) return res.status(404).send('Games library not found');
  return express.static(gamesDir)(req, res, next);
});

app.use('/simple', (req, res, next) => {
  const { legacySimpleGamesDir } = getLibraryPaths();
  if (!legacySimpleGamesDir) return res.status(404).send('Legacy simple-games library not found');
  return express.static(legacySimpleGamesDir)(req, res, next);
});

app.get('/', (_req, res) => res.sendFile(join(launcherUiPath, 'index.html')));
app.get('/health', (_req, res) => res.json({ ok: true }));
app.get('/favicon.ico', (_req, res) => res.status(204).end());

app.get('/meta', (_req, res) => {
  const { gamesDir, legacySimpleGamesDir } = getLibraryPaths();
  res.json({
    baseUrl: `http://${LOCAL_IP}:${PORT}/`,
    localIp: LOCAL_IP,
    port: PORT,
    gamesDir,
    legacySimpleGamesDir,
  });
});

app.get('/api/games', (_req, res) => {
  const games = scanner.scan();
  res.json({ games: games.map(serializeGame) });
});

app.post('/api/games/:id/start', (req, res) => {
  const game = scanner.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'game_not_found' });

  if (game.type === 'html') {
    return res.json({ status: 'simple_game', gameViewPath: game.gameViewPath });
  }

  const result = gameHost.startGame(game);
  return res.json(result);
});

app.post('/api/games/:id/stop', (req, res) => {
  const success = gameHost.stopGame(req.params.id);
  res.json({ ok: success });
});

app.get('/api/games/:id/status', (req, res) => {
  const game = scanner.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'game_not_found' });

  res.json(serializeGame(game));
});

app.use('/proxy/:gameId', (req, res) => {
  const { gameId } = req.params;

  if (!gameHost.isRunning(gameId)) {
    return res.status(400).send('Game not running');
  }

  const { port } = gameHost.getGameStatus(gameId);
  const targetUrl = `http://localhost:${port}${req.path}`;

  fetch(targetUrl)
    .then(response => {
      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));
      return response.text();
    })
    .then(body => res.send(body))
    .catch(() => res.status(502).send('Game server error'));
});

io.on('connection', socket => {
  console.log(`[Hub] +${socket.id}`);

  socket.on('rescanGames', () => {
    const games = scanner.scan();
    socket.emit('gamesList', games.map(serializeGame));
  });

  socket.on('disconnect', () => {
    console.log(`[Hub] -${socket.id}`);
  });
});

process.on('SIGINT', () => {
  gameHost.stopAll();
  process.exit(0);
});

process.on('SIGTERM', () => {
  gameHost.stopAll();
  process.exit(0);
});

httpServer.listen(PORT, () => {
  console.log('');
  console.log('YP Games Hub');
  console.log('===================================');
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Network: http://${LOCAL_IP}:${PORT}`);
  console.log(`  Games:   ${scanner.getAll().length} (${scanner.getServerGames().length} server, ${scanner.getSimpleGames().length} html)`);
  console.log(`  Library: ${getLibraryPaths().gamesDir || 'not found'}`);
  console.log(`  UI:      ${launcherUiPath}`);
  console.log('===================================');
});
