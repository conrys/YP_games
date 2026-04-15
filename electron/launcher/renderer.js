// ====== Launcher Renderer ======

let games = [];
let activeGameId = null;

// DOM
const grid = document.getElementById('gameGrid');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const modalGoBtn = document.getElementById('modalGoBtn');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const hubDot = document.getElementById('hubDot');
const hubStatusText = document.getElementById('hubStatusText');

// Перевірити чи працюємо в Electron
const isElectron = typeof window.electronAPI !== 'undefined';

// Завантажити ігри
async function loadGames() {
  if (!isElectron) {
    // Fallback: fetch напряму з сервера
    try {
      const res = await fetch('/api/games');
      const data = await res.json();
      games = data.games || [];
    } catch {
      games = [];
    }
  } else {
    games = await window.electronAPI.getGames();
  }
  renderGames();
}

// Рескан
async function rescanGames() {
  if (isElectron) {
    await window.electronAPI.rescanGames();
  }
  await loadGames();
}

// Рендер сітки ігор
function renderGames() {
  if (!games.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1;">
        <div class="icon">📦</div>
        <p>Ігор не знайдено</p>
        <p style="font-size:0.85rem;">Додай папку гри в games/ з manifest.json</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = '';
  for (const game of games) {
    const card = document.createElement('div');
    card.className = 'game-card' + (game.running ? ' running' : '');
    
    const coverContent = game.hasCover 
      ? `<img src="/games/${game.id}/${game.cover}" alt="${game.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="placeholder" style="display:none"><span>${game.name[0]?.toUpperCase() || '?'}</span><span>Обкладинка</span></div>`
      : `<div class="placeholder"><span>${game.name[0]?.toUpperCase() || '?'}</span><span>${game.name}</span></div>`;

    card.innerHTML = `
      ${game.running ? '<span class="running-badge">● АКТИВНА</span>' : ''}
      <div class="game-cover">${coverContent}</div>
      <div class="game-info">
        <h3>${game.name}</h3>
        <p class="desc">${game.description || ''}</p>
        <div class="meta">
          <span class="players">👥 ${game.minPlayers}–${game.maxPlayers}</span>
          <span class="type-badge ${game.type}">${game.type === 'server' ? 'Сервер' : 'HTML'}</span>
        </div>
      </div>
    `;

    card.addEventListener('click', () => launchGame(game));
    grid.appendChild(card);
  }
}

// Запустити гру
async function launchGame(game) {
  if (game.running) {
    // Гра вже запущена — показати модалку
    showRunningModal(game);
    return;
  }

  let result;
  if (isElectron) {
    result = await window.electronAPI.launchGame(game.id);
  } else {
    const res = await fetch(`/api/games/${game.id}/start`, { method: 'POST' });
    result = await res.json();
  }

  if (result.status === 'error') {
    alert('Помилка: ' + result.message);
    return;
  }

  if (result.type === 'simple') {
    // Проста HTML гра вже відкрита
    return;
  }

  // Гра з сервером — показати модалку
  activeGameId = game.id;
  modalTitle.textContent = `${game.name} активна`;
  modalDesc.textContent = `Сервер запущено на порту ${result.port || '?'}`;
  modalGoBtn.onclick = () => {
    window.open(`http://localhost:${result.port}/`, '_blank');
    hideModal();
  };
  modalCloseBtn.onclick = async () => {
    if (isElectron) {
      await window.electronAPI.stopGame(game.id);
    } else {
      await fetch(`/api/games/${game.id}/stop`, { method: 'POST' });
    }
    hideModal();
    await loadGames();
  };
  showModal();

  // Оновити список через 2 сек
  setTimeout(loadGames, 2000);
}

// Модалка для вже запущеної гри
function showRunningModal(game) {
  activeGameId = game.id;
  modalTitle.textContent = `${game.name} вже активна`;
  modalDesc.textContent = 'Гра вже запущена. Відкрити чи зупинити?';
  modalGoBtn.onclick = () => {
    const status = games.find(g => g.id === game.id);
    if (status?.port) {
      window.open(`http://localhost:${status.port}/`, '_blank');
    }
    hideModal();
  };
  modalCloseBtn.onclick = async () => {
    if (isElectron) {
      await window.electronAPI.stopGame(game.id);
    } else {
      await fetch(`/api/games/${game.id}/stop`, { method: 'POST' });
    }
    hideModal();
    await loadGames();
  };
  showModal();
}

function showModal() { modal.classList.add('show'); }
function hideModal() { modal.classList.remove('show'); }

// Hub статус
function updateHubStatus(online) {
  hubDot.className = 'hub-dot ' + (online ? 'online' : 'offline');
  hubStatusText.textContent = online ? 'Hub активний' : 'Hub оффлайн';
}

// Init
(async () => {
  updateHubStatus(true);
  await loadGames();

  // Оновлювати кожні 10 сек
  setInterval(loadGames, 10000);
})();
