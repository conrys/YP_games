// ====== Quiz Game Player Client ======

const socket = io('/quiz-room');

// ——— State ———
let myName = '';
let myScore = 0;
let isMyTurn = false;
let currentQuestion = null;

// ——— Override register to use quiz namespace ———
const originalJoinBtn = document.getElementById('joinBtn');
const originalNameInput = document.getElementById('nameInput');

originalJoinBtn.replaceWith(originalJoinBtn.cloneNode(true));
const joinBtn = document.getElementById('joinBtn');

joinBtn.addEventListener('click', () => {
  const name = originalNameInput.value.trim();
  if (!name) {
    showToast('Введи імʼя', 'error');
    return;
  }
  
  socket.emit('registerPlayer', { name, deviceId });
});

originalNameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    joinBtn.click();
  }
});

// ——— Socket Events ———
socket.on('registerSuccess', ({ name, deviceId }) => {
  myName = name;
  window.playerState.registered = true;
  window.playerState.name = name;
  
  registerScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
  playerNameEl.textContent = name;
  
  document.getElementById('reactionsBar').classList.remove('hidden');
  
  showToast(`Привіт, ${name}!`, 'success');
});

socket.on('error', ({ message }) => {
  showToast(message, 'error');
});

// ——— Game Updates ———
socket.on('updatePlayers', (players) => {
  const me = players.find(p => p.name === myName);
  if (me) {
    myScore = me.score || 0;
    document.getElementById('playerScore').textContent = myScore;
  }
});

socket.on('updateCurrentPlayer', (name) => {
  isMyTurn = (name === myName);
  
  const questionPanel = document.getElementById('questionPanel');
  const waiting = document.querySelector('.waiting');
  
  if (isMyTurn) {
    if (waiting) waiting.textContent = 'Твоя черга! Обери питання на екрані.';
  } else {
    if (waiting) waiting.textContent = name ? `Хід гравця: ${name}` : 'Очікування...';
  }
});

socket.on('displayQuestion', ({ question, currentPlayerName }) => {
  currentQuestion = question;
  isMyTurn = (currentPlayerName === myName);
  
  const questionPanel = document.getElementById('questionPanel');
  const resultPanel = document.getElementById('resultPanel');
  const waiting = document.querySelector('.waiting');
  
  resultPanel.classList.add('hidden');
  questionPanel.classList.remove('hidden');
  
  if (waiting) waiting.classList.add('hidden');
  
  document.getElementById('questionCategory').textContent = '';
  document.getElementById('questionValue').textContent = question.value || '';
  document.getElementById('questionBody').textContent = question.text || '';
  
  // Answer Options
  const optionsContainer = document.getElementById('answerOptions');
  optionsContainer.innerHTML = '';
  
  if (question.options && question.options.length > 0) {
    question.options.forEach((option, idx) => {
      const btn = document.createElement('button');
      btn.className = 'answer-btn';
      btn.textContent = option;
      btn.disabled = !isMyTurn;
      btn.addEventListener('click', () => selectAnswer(idx));
      optionsContainer.appendChild(btn);
    });
  }
});

socket.on('updateTimer', (seconds) => {
  // Timer is shown on main screen, not player
});

socket.on('playerAnswerResult', ({ correct, selectedIndex, points }) => {
  const questionPanel = document.getElementById('questionPanel');
  const resultPanel = document.getElementById('resultPanel');
  
  questionPanel.classList.add('hidden');
  resultPanel.classList.remove('hidden');
  
  const iconEl = document.getElementById('resultIcon');
  const textEl = document.getElementById('resultText');
  const pointsEl = document.getElementById('resultPoints');
  
  iconEl.textContent = correct ? '✅' : '❌';
  textEl.textContent = correct ? 'Правильно!' : 'Неправильно!';
  textEl.style.color = correct ? 'var(--success)' : 'var(--accent)';
  pointsEl.textContent = points > 0 ? `+${points} очків` : `${points} очків`;
  
  // Update score
  myScore += points;
  document.getElementById('playerScore').textContent = myScore;
});

socket.on('questionClosed', () => {
  const questionPanel = document.getElementById('questionPanel');
  const resultPanel = document.getElementById('resultPanel');
  const waiting = document.querySelector('.waiting');
  
  questionPanel.classList.add('hidden');
  resultPanel.classList.add('hidden');
  
  if (waiting) {
    waiting.classList.remove('hidden');
    waiting.textContent = 'Очікування наступного гравця...';
  }
});

socket.on('message', ({ text }) => {
  showToast(text);
});

socket.on('gameStarted', () => {
  const waiting = document.querySelector('.waiting');
  if (waiting) waiting.textContent = 'Гра почалась!';
});

socket.on('gameReset', () => {
  location.reload();
});

// ——— Answer Selection ———
function selectAnswer(index) {
  if (!isMyTurn) return;
  
  // Disable all buttons
  document.querySelectorAll('.answer-btn').forEach(btn => btn.disabled = true);
  
  // Highlight selected
  document.querySelectorAll('.answer-btn')[index]?.classList.add('selected');
  
  // Send to server
  socket.emit('adminSelectAnswer', { selectedIndex: index });
}

// ——— Reactions ———
document.querySelectorAll('.reaction-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const emoji = btn.dataset.emoji;
    socket.emit('sendReaction', { emoji });
  });
});

// ——— Auto-reconnect ———
socket.on('connect', () => {
  if (window.playerState.registered) {
    socket.emit('registerPlayer', {
      name: window.playerState.name,
      deviceId,
    });
  }
});
