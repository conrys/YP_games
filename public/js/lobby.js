// ====== Lobby Client ======

const socket = io();

// ——— Отримати meta info (local IP) ———
let serverBaseUrl = '';

async function loadMeta() {
  try {
    const res = await fetch('/meta');
    const data = await res.json();
    serverBaseUrl = data.baseUrl;
    document.getElementById('serverUrl').textContent = serverBaseUrl;

    // Generate QR code
    if (typeof QRCode !== 'undefined') {
      QRCode.toCanvas(document.getElementById('qrcode'), serverBaseUrl, {
        width: 200,
        margin: 1,
      }, (err, canvas) => {
        if (err) console.error('QR Error:', err);
        else document.getElementById('qrcode').appendChild(canvas);
      });
    }
  } catch (e) {
    console.error('Meta load error:', e);
    document.getElementById('serverUrl').textContent = 'Не вдалося завантажити';
  }
}

// ——— Завантажити список ігор ———
async function loadGames() {
  try {
    const res = await fetch('/api/games');
    const data = await res.json();
    const container = document.getElementById('gamesList');

    if (!data.games || data.games.length === 0) {
      container.innerHTML = '<p class="loading">Ігор поки що немає. Додай першу гру!</p>';
      return;
    }

    container.innerHTML = '';
    for (const game of data.games) {
      const card = document.createElement('div');
      card.className = 'game-card';
      card.innerHTML = `
        <h3>${game.name}</h3>
        <p class="description">${game.description}</p>
        <div class="meta">
          <span>👥 ${game.minPlayers}-${game.maxPlayers} гравців</span>
        </div>
      `;
      card.addEventListener('click', () => startGame(game.id));
      container.appendChild(card);
    }
  } catch (e) {
    console.error('Games load error:', e);
  }
}

// ——— Старт кімнати для гри ———
async function startGame(gameId) {
  try {
    const res = await fetch(`/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId }),
    });
    const data = await res.json();
    console.log('Room created:', data);
    // TODO: Redirect to game view
  } catch (e) {
    console.error('Start game error:', e);
  }
}

// ——— Socket events ———
socket.on('connect', () => {
  console.log('Connected to server');
});

socket.on('playersUpdate', ({ players }) => {
  const container = document.getElementById('playersList');
  if (!players || players.length === 0) {
    container.innerHTML = '<p class="empty">Ще ніхто не підключився</p>';
    return;
  }

  container.innerHTML = '';
  for (const player of players) {
    const chip = document.createElement('div');
    chip.className = 'player-chip';
    chip.innerHTML = `<span class="dot"></span> ${player.name}`;
    container.appendChild(chip);
  }
});

// ——— Init ———
loadMeta();
loadGames();
