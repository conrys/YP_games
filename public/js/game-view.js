// ====== Shared Game View Client (Projection) ======

const socket = io();

// ——— State ———
const state = {
  currentGame: null,
  players: [],
  gameActive: false,
};

// ——— UI Elements ———
const gameTitle = document.getElementById('gameTitle');
const gameStatus = document.getElementById('gameStatus');
const gameArea = document.getElementById('gameArea');
const sidebarPlayers = document.getElementById('sidebarPlayers');
const overlay = document.getElementById('overlay');
const overlayContent = document.getElementById('overlayContent');
const toastContainer = document.getElementById('toastContainer');

// ——— Toast ———
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ——— Update Players Sidebar ———
function updatePlayersSidebar(players) {
  state.players = players;
  
  if (!players || players.length === 0) {
    sidebarPlayers.innerHTML = '<p class="empty">Ще немає гравців</p>';
    return;
  }

  sidebarPlayers.innerHTML = '';
  for (const player of players) {
    const el = document.createElement('div');
    el.className = 'sidebar-player';
    el.innerHTML = `
      <span class="name">${player.name}</span>
      <span class="score">${player.score || 0}</span>
    `;
    sidebarPlayers.appendChild(el);
  }
}

// ——— Show/Hide Overlay ———
function showOverlay(html) {
  overlayContent.innerHTML = html;
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

// ——— Socket Events ———
socket.on('connect', () => {
  console.log('Game view connected');
});

socket.on('playersUpdate', ({ players }) => {
  updatePlayersSidebar(players);
});

socket.on('message', ({ text }) => {
  showToast(text, 'info');
});

// ——— Export helpers for game-specific scripts ———
window.gameState = state;
window.socket = socket;
window.showToast = showToast;
window.showOverlay = showOverlay;
window.hideOverlay = hideOverlay;
window.updatePlayersSidebar = updatePlayersSidebar;
