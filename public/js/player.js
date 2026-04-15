// ====== Shared Player Client ======

const socket = io();

// ——— Device ID persistence ———
function getDeviceId() {
  let id = localStorage.getItem('yp:deviceId');
  if (!id) {
    // Simple UUID v4
    id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
    localStorage.setItem('yp:deviceId', id);
  }
  return id;
}

const deviceId = getDeviceId();

// ——— State ———
const state = {
  registered: false,
  name: '',
};

// ——— UI Elements ———
const registerScreen = document.getElementById('registerScreen');
const gameScreen = document.getElementById('gameScreen');
const nameInput = document.getElementById('nameInput');
const joinBtn = document.getElementById('joinBtn');
const playerNameEl = document.getElementById('playerName');
const gameContent = document.getElementById('gameContent');
const toastContainer = document.getElementById('toastContainer');

// ——— Toast Notifications ———
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);
  
  setTimeout(() => toast.remove(), 3000);
}

// ——— Register ———
function register(name) {
  if (!name || !name.trim()) {
    showToast('Введи імʼя', 'error');
    return;
  }

  socket.emit('registerPlayer', {
    name: name.trim(),
    deviceId,
  });
}

joinBtn.addEventListener('click', () => {
  register(nameInput.value);
});

nameInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') register(nameInput.value);
});

// ——— Socket Events ———
socket.on('registerSuccess', ({ name, deviceId }) => {
  state.registered = true;
  state.name = name;
  
  // Switch screens
  registerScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
  playerNameEl.textContent = name;
  
  showToast(`Привіт, ${name}!`, 'success');
});

socket.on('error', ({ message }) => {
  showToast(message, 'error');
});

socket.on('message', ({ text }) => {
  showToast(text, 'info');
});

// Auto-reconnect
socket.on('connect', () => {
  if (state.registered) {
    socket.emit('registerPlayer', {
      name: state.name,
      deviceId,
    });
  }
});

// ——— Export helpers for game-specific scripts ———
window.playerState = state;
window.socket = socket;
window.showToast = showToast;
window.deviceId = deviceId;
