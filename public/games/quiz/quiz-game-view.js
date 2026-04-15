// ====== Quiz Game View (Projection) ======

const socket = io('/quiz-room');

// ——— State ———
let topics = [];
let currentQuestion = null;
let currentPlayerName = '';

// ——— Render Topics Grid ———
function renderTopics(topicsData) {
  topics = topicsData;
  const grid = document.getElementById('topicsGrid');
  if (!grid) return;
  
  grid.innerHTML = '';
  
  for (let catIdx = 0; catIdx < topics.length; catIdx++) {
    const cat = topics[catIdx];
    if (!cat.name || cat.name.trim() === '') continue; // Skip empty categories
    
    const column = document.createElement('div');
    column.className = 'topic-column';
    
    const header = document.createElement('div');
    header.className = 'topic-header';
    header.textContent = cat.name;
    column.appendChild(header);
    
    const questionsDiv = document.createElement('div');
    questionsDiv.className = 'topic-questions';
    
    for (let qIdx = 0; qIdx < (cat.questions || []).length; qIdx++) {
      const q = cat.questions[qIdx];
      const btn = document.createElement('button');
      btn.className = `topic-question-btn${q.played ? ' played' : ''}`;
      btn.textContent = q.value || (qIdx + 1) * 100;
      btn.disabled = q.played;
      btn.addEventListener('click', () => {
        socket.emit('showQuestion', { categoryIndex: catIdx, questionIndex: qIdx });
      });
      questionsDiv.appendChild(btn);
    }
    
    column.appendChild(questionsDiv);
    grid.appendChild(column);
  }
}

// ——— Display Question ———
function displayQuestion({ question, categoryIndex, questionIndex, currentPlayerName }) {
  currentQuestion = { categoryIndex, questionIndex, data: question };
  currentPlayerName = currentPlayerName || '';
  
  const overlay = document.getElementById('questionOverlay');
  const catEl = document.getElementById('qCategory');
  const textEl = document.getElementById('qText');
  const imageEl = document.getElementById('qImage');
  const hintEl = document.querySelector('.question-hint');
  
  const cat = topics[categoryIndex];
  catEl.textContent = cat ? cat.name : '';
  textEl.textContent = question.text || '';
  
  // Image
  if (question.questionImageUrl) {
    imageEl.innerHTML = `<img src="${question.questionImageUrl}" alt="">`;
  } else {
    imageEl.innerHTML = '';
  }
  
  hintEl.textContent = currentPlayerName ? `${currentPlayerName} думає...` : 'Гравець думає...';
  
  overlay.classList.remove('hidden');
}

// ——— Timer ———
function updateTimer(seconds) {
  const timerEl = document.getElementById('timerDisplay');
  if (seconds < 0) {
    timerEl.classList.add('hidden');
    return;
  }
  
  timerEl.textContent = seconds;
  timerEl.classList.remove('hidden');
  
  if (seconds <= 10) {
    timerEl.classList.add('danger');
  } else if (seconds <= 30) {
    timerEl.classList.add('warning');
  } else {
    timerEl.classList.remove('danger', 'warning');
  }
}

// ——— Time's Up / Answer Reveal ———
function showAnswerReveal({ question, selectedIndex }) {
  hideOverlay('questionOverlay');
  
  const overlay = document.getElementById('answerOverlay');
  const resultEl = document.getElementById('answerResult');
  const textEl = document.getElementById('aText');
  const imageEl = document.getElementById('aImage');
  
  const correctIndices = question.correctIndices || [];
  const isCorrect = selectedIndex >= 0 && correctIndices.includes(selectedIndex);
  
  resultEl.innerHTML = isCorrect 
    ? '<div style="font-size:3rem;">✅</div><h3 style="color:var(--success)">Правильно!</h3>'
    : '<div style="font-size:3rem;">❌</div><h3 style="color:var(--accent)">Неправильно</h3>';
  
  textEl.textContent = question.answerText || '';
  
  if (question.answerImageUrl) {
    imageEl.innerHTML = `<img src="${question.answerImageUrl}" alt="">`;
  } else {
    imageEl.innerHTML = '';
  }
  
  overlay.classList.remove('hidden');
  
  // Auto-hide after 5 seconds
  setTimeout(() => {
    hideOverlay('answerOverlay');
  }, 5000);
}

// ——— Helpers ———
function hideOverlay(id) {
  document.getElementById(id)?.classList.add('hidden');
}

function showToast(message) {
  window.showToast && window.showToast(message);
}

// ——— Current Player ———
function updateCurrentPlayer(name) {
  currentPlayerName = name;
  const container = document.getElementById('currentPlayer');
  const nameEl = document.getElementById('currentPlayerName');
  
  if (name) {
    container.classList.remove('hidden');
    nameEl.textContent = name;
  } else {
    container.classList.add('hidden');
  }
}

// ——— Final Scoreboard ———
function showFinalScoreboard(players) {
  const overlay = document.getElementById('scoreboardOverlay');
  const list = document.getElementById('scoreboardList');
  
  list.innerHTML = '';
  const sorted = [...players].sort((a, b) => b.score - a.score);
  
  sorted.forEach((player, idx) => {
    const item = document.createElement('div');
    item.className = `scoreboard-item${idx === 0 ? ' rank-1' : ''}`;
    item.innerHTML = `
      <span class="rank">${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}</span>
      <span class="name">${player.name}</span>
      <span class="score">${player.score}</span>
    `;
    list.appendChild(item);
  });
  
  overlay.classList.remove('hidden');
}

// ——— Floating Reactions ———
function showFloatingReaction({ playerName, emoji }) {
  const el = document.createElement('div');
  el.className = 'floating-reaction';
  el.textContent = emoji;
  el.style.left = `${Math.random() * 60 + 20}%`;
  el.style.bottom = '10%';
  document.body.appendChild(el);
  
  setTimeout(() => el.remove(), 2000);
}

// ——— Socket Events ———
socket.on('updateTopics', (data) => renderTopics(data));
socket.on('updatePlayers', (data) => updatePlayersSidebar(data));
socket.on('updateCurrentPlayer', (name) => updateCurrentPlayer(name));
socket.on('displayQuestion', (data) => displayQuestion(data));
socket.on('updateTimer', (sec) => updateTimer(sec));
socket.on('timeIsUp', (data) => showAnswerReveal(data));
socket.on('questionClosed', () => hideOverlay('questionOverlay'));
socket.on('finalScoreboardOverlay', (data) => showFinalScoreboard(data));
socket.on('showReaction', (data) => showFloatingReaction(data));
socket.on('message', ({ text }) => showToast(text));
socket.on('updateRound', (num) => {
  document.getElementById('roundNum').textContent = num;
});
socket.on('gameStarted', () => {
  showToast('Гра почалась!');
});
socket.on('gameReset', () => {
  location.reload();
});
