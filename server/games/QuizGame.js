import { GameEngine } from '../core/GameEngine.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const QUESTIONS_FILE = path.join(__dirname, 'questions.json');
const DEFAULT_TIME_LIMIT = 60;

function safeJSONRead(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    let raw = fs.readFileSync(filePath, 'utf-8');
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * QuizGame — вікторина у стилі "Своя гра" (Jeopardy-style)
 * Гравці по черзі обирають категорії + питання, відповідають з телефону.
 */
export class QuizGame extends GameEngine {
  constructor(id, io) {
    super(id, io);
    this.players = [];
    this.questionsData = { rounds: [] };
    this.topics = [];
    this.currentRoundIndex = 0;
    this.currentQuestion = null;
    this.currentPlayerIndex = 0;
    this.timerInterval = null;
    this.questionLocked = false;
    this.timeLimit = DEFAULT_TIME_LIMIT;
  }

  get name() { return '🧠 Вікторина'; }
  get description() { return 'Класична вікторина з категоріями. Обери питання, відповідай з телефону!'; }
  get minPlayers() { return 2; }
  get maxPlayers() { return 8; }
  get gameViewPath() { return '/games/quiz/game.html'; }
  get playerViewPath() { return '/games/quiz/player.html'; }

  init() {
    this.state = 'lobby';
    this.questionsData = safeJSONRead(QUESTIONS_FILE, { rounds: [] });
    this.initializeRound();
  }

  initializeRound() {
    if (!this.questionsData.rounds || this.questionsData.rounds.length === 0) {
      console.log('[Quiz] No questions loaded');
      return;
    }
    const round = this.questionsData.rounds[this.currentRoundIndex];
    if (!round) return;
    
    // Deep copy topics, mark all questions as not played
    this.topics = JSON.parse(JSON.stringify(round.categories));
    for (const cat of this.topics) {
      for (const q of (cat.questions || [])) {
        q.played = false;
      }
    }
    this.io.to('quiz-room').emit('updateTopics', this.topics);
    this.io.to('quiz-room').emit('updateRound', this.currentRoundIndex + 1);
  }

  onPlayerJoin(player) {
    if (this.state !== 'lobby') return false;
    if (this.players.length >= this.maxPlayers) return false;
    
    this.players.push({
      name: player.name,
      score: 0,
      id: player.socketId,
      deviceId: player.deviceId,
    });
    
    this.io.to('quiz-room').emit('updatePlayers', this.players);
    this.io.to('quiz-room').emit('message', `${player.name} приєднується!`);
    return true;
  }

  onPlayerLeave(player) {
    this.players = this.players.filter(p => p.id !== player.socketId);
    this.io.to('quiz-room').emit('updatePlayers', this.players);
  }

  start() {
    if (this.players.length < this.minPlayers) return false;
    this.state = 'playing';
    this.currentPlayerIndex = 0;
    this.io.to('quiz-room').emit('gameStarted');
    this.io.to('quiz-room').emit('updateCurrentPlayer', this.players[0]?.name || '');
    this.io.to('quiz-room').emit('message', 'Гра починається!');
    return true;
  }

  handlePlayerEvent(event, data, player) {
    switch (event) {
      case 'showQuestion':
        this.showQuestion(data.categoryIndex, data.questionIndex, player);
        break;
      case 'adminSelectAnswer':
        this.evaluateAnswer(data.selectedIndex);
        break;
      case 'adminStartTimer':
        this.startTimer(data.duration || this.timeLimit);
        break;
      case 'adminStopTimer':
        this.stopTimer();
        break;
      case 'adminSkipTurn':
        this.moveNextPlayer();
        break;
      case 'adminEndGame':
        this.endGame();
        break;
      case 'adminResetGame':
        this.reset();
        break;
      case 'sendReaction':
        this.io.to('quiz-room').emit('showReaction', { playerName: player.name, emoji: data.emoji });
        break;
    }
  }

  showQuestion(categoryIndex, questionIndex, player) {
    const cat = this.topics[categoryIndex];
    if (!cat) return;
    const q = cat.questions?.[questionIndex];
    if (!q || q.played) return;

    q.played = true;
    this.currentQuestion = { categoryIndex, questionIndex, data: q };
    this.questionLocked = false;

    const currentPlayer = this.players[this.currentPlayerIndex];
    this.io.to('quiz-room').emit('displayQuestion', {
      question: q,
      categoryIndex,
      questionIndex,
      currentPlayerName: currentPlayer?.name || '',
    });

    this.io.to('quiz-room').emit('updateTopics', this.topics);
    this.startTimer(q.timeLimit || this.timeLimit);
  }

  evaluateAnswer(selectedIndex) {
    if (!this.currentQuestion || this.questionLocked) return;
    this.questionLocked = true;
    this.stopTimer();

    const q = this.currentQuestion.data;
    const correctIndices = q.correctIndices || [];
    const isCorrect = correctIndices.includes(selectedIndex);
    const currentPlayer = this.players[this.currentPlayerIndex];

    if (currentPlayer) {
      const points = q.value || 100;
      if (isCorrect) {
        currentPlayer.score += points;
      } else {
        currentPlayer.score -= points;
      }
      
      // Result to player
      this.io.to(currentPlayer.id).emit('playerAnswerResult', {
        correct: isCorrect,
        selectedIndex,
        points: isCorrect ? points : -points,
      });
    }

    this.io.to('quiz-room').emit('timeIsUp', { question: q, selectedIndex });
    this.io.to('quiz-room').emit('updatePlayers', this.players);

    // Move to next player after delay
    setTimeout(() => {
      this.io.to('quiz-room').emit('questionClosed');
      setTimeout(() => this.moveNextPlayer(), 500);
    }, 5000);
  }

  startTimer(durationSec) {
    this.stopTimer();
    let remaining = durationSec;
    
    this.io.to('quiz-room').emit('updateTimer', remaining);
    
    this.timerInterval = setInterval(() => {
      remaining--;
      this.io.to('quiz-room').emit('updateTimer', remaining);
      
      if (remaining <= 0) {
        this.handleTimeUp();
      }
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    this.io.to('quiz-room').emit('updateTimer', -1);
  }

  handleTimeUp() {
    this.stopTimer();
    if (this.currentQuestion && !this.questionLocked) {
      this.io.to('quiz-room').emit('timeIsUp', { question: this.currentQuestion.data, selectedIndex: -1 });
      
      setTimeout(() => {
        this.io.to('quiz-room').emit('questionClosed');
        setTimeout(() => this.moveNextPlayer(), 500);
      }, 5000);
    }
  }

  moveNextPlayer() {
    if (this.players.length === 0) return;
    this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
    const nextPlayer = this.players[this.currentPlayerIndex];
    this.io.to('quiz-room').emit('updateCurrentPlayer', nextPlayer.name);
    this.checkAndLoadNextRound();
  }

  checkAndLoadNextRound() {
    // Check if all questions played
    let allPlayed = true;
    for (const cat of this.topics) {
      for (const q of (cat.questions || [])) {
        if (!q.played) { allPlayed = false; break; }
      }
      if (!allPlayed) break;
    }

    if (allPlayed && this.currentRoundIndex < this.questionsData.rounds.length - 1) {
      this.currentRoundIndex++;
      this.io.to('quiz-room').emit('roundStart', this.currentRoundIndex + 1);
      this.initializeRound();
    }
  }

  endGame() {
    this.stopTimer();
    this.state = 'ended';
    const sorted = [...this.players].sort((a, b) => b.score - a.score);
    this.io.to('quiz-room').emit('finalScoreboardOverlay', sorted);
    this.io.to('quiz-room').emit('message', '🏆 Гра завершена!');
  }

  reset() {
    this.stopTimer();
    this.state = 'idle';
    this.players = [];
    this.currentRoundIndex = 0;
    this.currentQuestion = null;
    this.currentPlayerIndex = 0;
    this.topics = [];
    this.io.to('quiz-room').emit('gameReset');
  }

  getState() {
    return {
      ...super.getState(),
      players: this.players.map(p => ({ name: p.name, score: p.score })),
      currentRound: this.currentRoundIndex + 1,
      currentPlayer: this.players[this.currentPlayerIndex]?.name || '',
    };
  }
}
