import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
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

// Скануємо ігри при старті
scanner.scan();

// === ROUTES ===
app.get('/', (_req, res) => res.sendFile(join(__dirname, '../electron/launcher/index.html')));
app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/meta', (_req, res) => {
  res.json({
    baseUrl: `http://${LOCAL_IP}:${PORT}/`,
    localIp: LOCAL_IP,
    port: PORT,
  });
});

// API: список ігор (динамічне сканування)
app.get('/api/games', (_req, res) => {
  const games = scanner.scan();
  const activeGames = gameHost.getActiveGames();
  
  res.json({
    games: games.map(g => ({
      ...g,
      running: gameHost.isRunning(g.id),
      port: gameHost.isRunning(g.id) ? gameHost.getGameStatus(g.id).port : null,
    })),
  });
});

// API: запустити гру
app.post('/api/games/:id/start', (req, res) => {
  const game = scanner.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'game_not_found' });
  
  if (game.type === 'simple') {
    return res.json({ status: 'simple_game', gameViewPath: game.gameViewPath });
  }
  
  const result = gameHost.startGame(game);
  res.json(result);
});

// API: зупинити гру
app.post('/api/games/:id/stop', (req, res) => {
  const success = gameHost.stopGame(req.params.id);
  res.json({ ok: success });
});

// API: статус гри
app.get('/api/games/:id/status', (req, res) => {
  const game = scanner.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'game_not_found' });
  
  res.json({
    ...game,
    running: gameHost.isRunning(req.params.id),
    port: gameHost.isRunning(req.params.id) ? gameHost.getGameStatus(req.params.id).port : null,
  });
});

// Проксі: якщо гра запущена, проксуємо до неї
app.use('/games/:gameId', (req, res) => {
  const gameId = req.params.gameId;
  const game = scanner.getGame(gameId);
  
  if (!game) return res.status(404).send('Game not found');
  
  if (game.type === 'simple') {
    // Прості ігри обслуговуються напряму
    const filePath = join(game.dir, req.path === '/' ? game.gameViewPath : req.path);
    return res.sendFile(filePath);
  }
  
  if (!gameHost.isRunning(gameId)) {
    return res.status(400).send('Game not running. Start it first via /api/games/:id/start');
  }
  
  const { port } = gameHost.getGameStatus(gameId);
  const targetUrl = `http://localhost:${port}${req.path}`;
  
  // Простий проксі через fetch
  fetch(targetUrl)
    .then(r => r.text())
    .then(body => res.send(body))
    .catch(() => res.status(502).send('Game server error'));
});

// === Static: launcher UI ===
app.use(express.static(join(__dirname, '../electron/launcher')));

// === Static: game assets (covers, etc) ===
app.use('/games', express.static(join(__dirname, '../games')));

// === Static: simple games ===
app.use('/simple', express.static(join(__dirname, '../simple-games')));

// === Socket.IO: основний хаб ===
io.on('connection', (socket) => {
  console.log(`[Hub] Підключення: ${socket.id}`);

  socket.on('rescanGames', () => {
    const games = scanner.scan();
    socket.emit('gamesList', games);
  });

  socket.on('disconnect', () => {
    console.log(`[Hub] Відключення: ${socket.id}`);
  });
});

// === Shutdown ===
process.on('SIGINT', () => {
  console.log('\n[Hub] Зупинка всіх ігор...');
  gameHost.stopAll();
  process.exit(0);
});

process.on('SIGTERM', () => {
  gameHost.stopAll();
  process.exit(0);
});

// === START ===
httpServer.listen(PORT, () => {
  console.log(``);
  console.log(`🎮 YP Games Hub`);
  console.log(`═══════════════════════════════`);
  console.log(`  Local:  http://localhost:${PORT}`);
  console.log(`  Network: http://${LOCAL_IP}:${PORT}`);
  console.log(`  Games found: ${scanner.getAll().length}`);
  console.log(`═══════════════════════════════`);
});
