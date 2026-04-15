import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import os from 'os';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PORT = process.env.PORT || 3002;

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(express.static(join(__dirname, '../public')));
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

// ——— Quiz Game State ———
const QUESTIONS_FILE = join(__dirname, 'games', 'questions.json');

function loadQuestions() {
  try {
    let raw = fs.readFileSync(QUESTIONS_FILE, 'utf-8');
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    return JSON.parse(raw);
  } catch {
    return { rounds: [] };
  }
}

const game = {
  state: 'idle', // idle | lobby | playing | ended
  players: [],
  questions: null,
  topics: [],
  currentRound: 0,
  currentQuestion: null,
  currentPlayerIdx: 0,
  timerInterval: null,
  questionLocked: false,
  timeLimit: 60,
};

function initGame() {
  game.state = 'lobby';
  game.players = [];
  game.questions = loadQuestions();
  game.currentRound = 0;
  game.currentQuestion = null;
  game.currentPlayerIdx = 0;
  loadRound();
}

function loadRound() {
  const round = game.questions.rounds[game.currentRound];
  if (!round) return;
  game.topics = JSON.parse(JSON.stringify(round.categories));
  for (const cat of game.topics) {
    for (const q of (cat.questions || [])) {
      q.played = false;
    }
  }
  io.emit('updateTopics', game.topics);
  io.emit('updateRound', game.currentRound + 1);
}

function broadcastPlayers() {
  io.emit('updatePlayers', game.players.map(p => ({ name: p.name, score: p.score, id: p.id })));
}

function startTimer(duration) {
  stopTimer();
  let remaining = duration;
  io.emit('updateTimer', remaining);
  game.timerInterval = setInterval(() => {
    remaining--;
    io.emit('updateTimer', remaining);
    if (remaining <= 0) handleTimeUp();
  }, 1000);
}

function stopTimer() {
  if (game.timerInterval) {
    clearInterval(game.timerInterval);
    game.timerInterval = null;
  }
  io.emit('updateTimer', -1);
}

function handleTimeUp() {
  stopTimer();
  if (game.currentQuestion && !game.questionLocked) {
    io.emit('timeIsUp', { question: game.currentQuestion.data, selectedIndex: -1 });
    setTimeout(() => {
      io.emit('questionClosed');
      setTimeout(() => nextPlayer(), 500);
    }, 5000);
  }
}

function nextPlayer() {
  if (game.players.length === 0) return;
  game.currentPlayerIdx = (game.currentPlayerIdx + 1) % game.players.length;
  io.emit('updateCurrentPlayer', game.players[game.currentPlayerIdx].name);
  checkRoundComplete();
}

function checkRoundComplete() {
  let allPlayed = true;
  for (const cat of game.topics) {
    for (const q of (cat.questions || [])) {
      if (!q.played) { allPlayed = false; break; }
    }
    if (!allPlayed) break;
  }
  if (allPlayed && game.currentRound < game.questions.rounds.length - 1) {
    game.currentRound++;
    io.emit('roundStart', game.currentRound + 1);
    loadRound();
  }
}

// Init on start
initGame();

// ——— Routes ———
app.get('/', (_req, res) => res.sendFile(join(__dirname, '../public/lobby.html')));
app.get('/game', (_req, res) => res.sendFile(join(__dirname, '../public/games/quiz/game.html')));
app.get('/player', (_req, res) => res.sendFile(join(__dirname, '../public/games/quiz/player.html')));
app.get('/health', (_req, res) => res.json({ ok: true }));
app.get('/meta', (_req, res) => res.json({ baseUrl: `http://${LOCAL_IP}:${PORT}/`, localIp: LOCAL_IP, port: PORT }));
app.get('/api/games', (_req, res) => res.json({ games: [{ id: 'quiz', name: 'Вікторина', description: 'Класична вікторина', minPlayers: 2, maxPlayers: 8 }] }));
app.post('/api/rooms', (req, res) => {
  initGame();
  res.json({ ok: true, game: 'quiz', gameView: '/game', playerView: '/player' });
});

// ——— Socket.IO ———
io.on('connection', (socket) => {
  console.log(`[+] ${socket.id}`);

  socket.on('registerPlayer', ({ name, deviceId }) => {
    if (!deviceId) { socket.emit('error', { message: 'no deviceId' }); return; }
    
    // Check reconnect
    const existing = game.players.find(p => p.deviceId === deviceId);
    if (existing) {
      existing.id = socket.id;
      socket.emit('registerSuccess', { name: existing.name, deviceId });
      broadcastPlayers();
      return;
    }

    if (game.state !== 'lobby') {
      socket.emit('error', { message: 'Гра вже почалась' });
      return;
    }

    const player = { name: name || 'Гравець', deviceId, id: socket.id, score: 0 };
    game.players.push(player);
    socket.emit('registerSuccess', { name: player.name, deviceId });
    broadcastPlayers();
    io.emit('message', { text: `${player.name} приєднався!` });
    console.log(`  ${player.name} joined (${game.players.length} players)`);
  });

  socket.on('disconnect', () => {
    const idx = game.players.findIndex(p => p.id === socket.id);
    if (idx >= 0) {
      const name = game.players[idx].name;
      game.players.splice(idx, 1);
      broadcastPlayers();
      console.log(`  ${name} left`);
    }
  });

  // Admin/Game view events
  socket.on('startGame', () => {
    if (game.players.length < 2) {
      socket.emit('error', { message: 'Потрібно мінімум 2 гравці' });
      return;
    }
    game.state = 'playing';
    game.currentPlayerIdx = 0;
    io.emit('gameStarted');
    io.emit('updateCurrentPlayer', game.players[0]?.name || '');
    io.emit('message', { text: 'Гра почалась!' });
  });

  socket.on('showQuestion', ({ categoryIndex, questionIndex }) => {
    const cat = game.topics[categoryIndex];
    if (!cat) return;
    const q = cat.questions?.[questionIndex];
    if (!q || q.played) return;

    q.played = true;
    game.currentQuestion = { categoryIndex, questionIndex, data: q };
    game.questionLocked = false;

    io.emit('displayQuestion', {
      question: q,
      categoryIndex,
      questionIndex,
      currentPlayerName: game.players[game.currentPlayerIdx]?.name || '',
    });
    io.emit('updateTopics', game.topics);
    startTimer(q.timeLimit || game.timeLimit);
  });

  socket.on('adminSelectAnswer', ({ selectedIndex }) => {
    if (!game.currentQuestion || game.questionLocked) return;
    game.questionLocked = true;
    stopTimer();

    const q = game.currentQuestion.data;
    const correctIndices = q.correctIndices || [];
    const isCorrect = correctIndices.includes(selectedIndex);
    const player = game.players[game.currentPlayerIdx];

    if (player) {
      const points = q.value || 100;
      player.score += isCorrect ? points : -points;
      io.to(player.id).emit('playerAnswerResult', { correct: isCorrect, selectedIndex, points: isCorrect ? points : -points });
    }

    io.emit('timeIsUp', { question: q, selectedIndex });
    broadcastPlayers();

    setTimeout(() => {
      io.emit('questionClosed');
      setTimeout(() => nextPlayer(), 500);
    }, 5000);
  });

  socket.on('adminSkipTurn', () => nextPlayer());

  socket.on('adminEndGame', () => {
    stopTimer();
    game.state = 'ended';
    const sorted = [...game.players].sort((a, b) => b.score - a.score);
    io.emit('finalScoreboard', sorted);
  });

  socket.on('adminResetGame', () => {
    stopTimer();
    initGame();
    io.emit('gameReset');
  });

  socket.on('sendReaction', ({ emoji }) => {
    const player = game.players.find(p => p.id === socket.id);
    if (player) io.emit('showReaction', { playerName: player.name, emoji });
  });

  // Send state to newcomers
  if (game.state === 'lobby') {
    socket.emit('updatePlayers', game.players.map(p => ({ name: p.name, score: p.score, id: p.id })));
    socket.emit('updateTopics', game.topics);
    socket.emit('updateRound', game.currentRound + 1);
  }
});

httpServer.listen(PORT, () => {
  console.log(``);
  console.log(`🎮 YP Games Launcher`);
  console.log(`═══════════════════════════════`);
  console.log(`  Локально:  http://localhost:${PORT}`);
  console.log(`  По мережі: http://${LOCAL_IP}:${PORT}`);
  console.log(``);
  console.log(`  Екран (ТВ):  http://${LOCAL_IP}:${PORT}/game`);
  console.log(`  Гравці:      http://${LOCAL_IP}:${PORT}/player`);
  console.log(`  Lobby:       http://${LOCAL_IP}:${PORT}/`);
  console.log(`═══════════════════════════════`);
});
