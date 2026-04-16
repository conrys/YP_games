const HUB_URL = 'http://localhost:3002';

let games = [];
let selectedGameId = null;
let localIp = 'localhost';
let gamesDir = 'Detecting...';
let toolsDir = 'Unavailable';
let currentFilter = 'all';
let currentSearch = '';

const isElectron = typeof window.electronAPI !== 'undefined';

const grid = document.getElementById('gameGrid');
const detailsBody = document.getElementById('detailsBody');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const modalGoBtn = document.getElementById('modalGoBtn');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const hubDot = document.getElementById('hubDot');
const hubStatusText = document.getElementById('hubStatusText');
const ipDisplay = document.getElementById('ipDisplay');
const gamesPathDisplay = document.getElementById('gamesPathDisplay');
const librarySummary = document.getElementById('librarySummary');
const libraryCount = document.getElementById('libraryCount');
const statusBanner = document.getElementById('statusBanner');
const statusBannerText = document.getElementById('statusBannerText');
const searchInput = document.getElementById('searchInput');
const typeFilter = document.getElementById('typeFilter');

function updateHubStatus(online, text) {
  hubDot.className = `hub-dot ${online ? 'online' : 'offline'}`;
  hubStatusText.textContent = text || (online ? 'Hub online' : 'Hub offline');
}

function setStatusBanner(message = '') {
  if (!message) {
    statusBanner.classList.remove('show');
    statusBannerText.textContent = '';
    return;
  }

  statusBannerText.textContent = message;
  statusBanner.classList.add('show');
}

function getSelectedGame() {
  return games.find(game => game.id === selectedGameId) || null;
}

function getTypeLabel(game) {
  return game.type === 'server' ? 'Server' : 'HTML';
}

function getDescription(game) {
  return game.description || game.tagline || 'No description yet.';
}

function coverUrl(game) {
  if (!game.hasCover || !game.cover) return null;
  return `${HUB_URL}/games/${game.id}/${game.cover}`;
}

function getFilteredGames() {
  const query = currentSearch.trim().toLowerCase();

  return games.filter(game => {
    if (currentFilter === 'server' && game.type !== 'server') return false;
    if (currentFilter === 'html' && game.type !== 'html') return false;
    if (currentFilter === 'running' && !game.running) return false;

    if (!query) return true;

    const haystack = [
      game.name,
      game.description,
      game.tagline,
      game.genre,
      ...(game.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

function ensureSelection() {
  const filteredGames = getFilteredGames();
  if (!filteredGames.length) {
    selectedGameId = null;
    return;
  }

  if (!selectedGameId || !filteredGames.some(game => game.id === selectedGameId)) {
    selectedGameId = filteredGames[0].id;
  }
}

function updateSummary(filteredGames) {
  libraryCount.textContent = `${filteredGames.length} of ${games.length} games`;
  librarySummary.textContent = games.length
    ? `Library: ${games.length} total, ${games.filter(game => game.running).length} running`
    : 'Library is empty';

  gamesPathDisplay.textContent = gamesDir || 'Games folder not detected';
  ipDisplay.textContent = `http://${localIp}:3002`;
}

function renderEmptyState(title, description, actionLabel = 'Open games folder', actionName = 'openGamesFolder') {
  grid.innerHTML = `
    <div class="empty-state">
      <div>
        <div class="icon">!</div>
        <p>${title}</p>
        <p>${description}</p>
        <button class="header-btn" onclick="${actionName}()">${actionLabel}</button>
      </div>
    </div>
  `;
}

function renderGames() {
  const filteredGames = getFilteredGames();
  ensureSelection();
  updateSummary(filteredGames);

  if (!games.length) {
    renderEmptyState(
      'No games found',
      'Drop a folder with manifest.json into the games library, then rescan.',
    );
    renderDetails();
    return;
  }

  if (!filteredGames.length) {
    renderEmptyState(
      'No games match this filter',
      'Try clearing the search box or switching the type filter.',
      'Clear filters',
      'clearFilters',
    );
    renderDetails();
    return;
  }

  grid.innerHTML = '';

  for (const game of filteredGames) {
    const card = document.createElement('article');
    card.className = `game-card${game.running ? ' running' : ''}${game.id === selectedGameId ? ' selected' : ''}`;

    const cover = coverUrl(game);
    const initials = (game.name?.[0] || '?').toUpperCase();
    const quickLabel = game.running ? 'Details' : 'Launch';

    card.innerHTML = `
      ${game.running ? '<span class="running-badge">Running</span>' : ''}
      <div class="game-cover">
        ${
          cover
            ? `<img src="${cover}" alt="${game.name}" onerror="this.replaceWith(createPlaceholderNode('${initials}', '${escapeHtml(game.name)}'))">`
            : createPlaceholderMarkup(initials, game.name)
        }
        <button class="quick-action" data-role="quick-action">${quickLabel}</button>
      </div>
      <div class="game-info">
        <div class="game-title-row">
          <h3>${escapeHtml(game.name)}</h3>
          <span class="type-badge ${game.type}">${getTypeLabel(game)}</span>
        </div>
        <p class="desc">${escapeHtml(getDescription(game))}</p>
        <div class="meta-row">
          <span class="chip">${game.minPlayers}-${game.maxPlayers} players</span>
          ${game.genre ? `<span class="chip">${escapeHtml(game.genre)}</span>` : ''}
          ${game.author ? `<span class="chip">${escapeHtml(game.author)}</span>` : ''}
        </div>
      </div>
    `;

    card.addEventListener('click', () => {
      selectedGameId = game.id;
      renderGames();
      launchGame(game);
    });

    grid.appendChild(card);
  }

  renderDetails();
}

function renderDetails() {
  const game = getSelectedGame();

  if (!game) {
    detailsBody.innerHTML = `
      <div class="empty-state" style="min-height: 100%;">
        <div>
          <div class="icon">?</div>
          <p>Select a game</p>
          <p>Pick a card from the library to inspect metadata and launch controls.</p>
        </div>
      </div>
    `;
    return;
  }

  const cover = coverUrl(game);
  const detailsActionLabel = game.running ? 'Open running game' : 'Launch game';

  detailsBody.innerHTML = `
    <div class="details-cover">
      ${
        cover
          ? `<img src="${cover}" alt="${escapeHtml(game.name)}" onerror="this.replaceWith(createDetailsPlaceholderNode('${(game.name?.[0] || '?').toUpperCase()}', '${escapeHtml(game.name)}'))">`
          : createDetailsPlaceholderMarkup((game.name?.[0] || '?').toUpperCase(), game.name)
      }
    </div>

    <div class="details-title">
      <h3>${escapeHtml(game.name)}</h3>
      <p>${escapeHtml(getDescription(game))}</p>
    </div>

    <div class="chip-row">
      <span class="type-badge ${game.type}">${getTypeLabel(game)}</span>
      <span class="chip">${game.minPlayers}-${game.maxPlayers} players</span>
      ${game.genre ? `<span class="chip">${escapeHtml(game.genre)}</span>` : ''}
      ${game.version ? `<span class="chip">v${escapeHtml(game.version)}</span>` : ''}
      ${game.running ? '<span class="chip">Running now</span>' : ''}
    </div>

    <div class="details-actions">
      <button class="action-btn primary" onclick="launchSelectedGame()">${detailsActionLabel}</button>
      <button class="action-btn ${game.running ? 'success' : 'subtle'}" onclick="toggleSelectedGame()">${game.running ? 'Stop game' : 'Rescan then launch'}</button>
      <button class="action-btn subtle" onclick="openGamesFolder()">Open games folder</button>
      <button class="action-btn subtle" onclick="openToolsFolder()">Open tools folder</button>
    </div>

    <div class="details-section">
      <h4>Metadata</h4>
      <div class="details-list">
        <div class="details-item"><span class="label">ID</span><span class="value">${escapeHtml(game.id)}</span></div>
        <div class="details-item"><span class="label">Author</span><span class="value">${escapeHtml(game.author || 'Unknown')}</span></div>
        <div class="details-item"><span class="label">Tagline</span><span class="value">${escapeHtml(game.tagline || 'Not set')}</span></div>
        <div class="details-item"><span class="label">Tags</span><span class="value">${escapeHtml((game.tags || []).join(', ') || 'None')}</span></div>
      </div>
    </div>

    <div class="details-section">
      <h4>Routes</h4>
      <div class="details-list">
        <div class="details-item"><span class="label">Game view</span><span class="value path">${escapeHtml(game.gameViewPath || '-')}</span></div>
        <div class="details-item"><span class="label">Player view</span><span class="value path">${escapeHtml(game.playerViewPath || '-')}</span></div>
        <div class="details-item"><span class="label">Library</span><span class="value path">${escapeHtml(gamesDir || 'Not detected')}</span></div>
        <div class="details-item"><span class="label">Tools</span><span class="value path">${escapeHtml(toolsDir || 'Unavailable')}</span></div>
      </div>
    </div>
  `;
}

function createPlaceholderMarkup(initials, name) {
  return `
    <div class="placeholder">
      <div class="symbol">${escapeHtml(initials)}</div>
      <div>${escapeHtml(name)}</div>
    </div>
  `;
}

function createDetailsPlaceholderMarkup(initials, name) {
  return `
    <div class="placeholder">
      <div class="symbol">${escapeHtml(initials)}</div>
      <div>${escapeHtml(name)}</div>
    </div>
  `;
}

function createPlaceholderNode(initials, name) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = createPlaceholderMarkup(initials, name);
  return wrapper.firstElementChild;
}

function createDetailsPlaceholderNode(initials, name) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = createDetailsPlaceholderMarkup(initials, name);
  return wrapper.firstElementChild;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function loadGames() {
  try {
    const payload = isElectron
      ? await window.electronAPI.getGames()
      : (await (await fetch(`${HUB_URL}/api/games`)).json()).games || [];

    games = payload;
    setStatusBanner('');
    updateHubStatus(true, 'Hub online');
    renderGames();
  } catch (error) {
    updateHubStatus(false, 'Hub unavailable');
    setStatusBanner(`Failed to load game library: ${error.message || 'unknown error'}`);
    renderEmptyState(
      'Launcher cannot read the library',
      'Check hub logs, the game folder path, or rebuild the launcher resources.',
      'Retry library scan',
      'rescanGames',
    );
    renderDetails();
  }
}

async function rescanGames() {
  setStatusBanner('');
  updateHubStatus(false, 'Rescanning...');
  await loadGames();
}

async function launchGame(game) {
  if (!game) return;

  if (game.running) {
    showRunningModal(game);
    return;
  }

  let result;
  try {
    result = isElectron
      ? await window.electronAPI.launchGame(game.id)
      : await (await fetch(`${HUB_URL}/api/games/${game.id}/start`, { method: 'POST' })).json();
  } catch (error) {
    setStatusBanner(`Failed to launch ${game.name}: ${error.message}`);
    return;
  }

  if (result.status === 'error') {
    setStatusBanner(`Failed to launch ${game.name}: ${result.message}`);
    return;
  }

  if (result.status === 'simple_game' || result.status === 'opened' || result.type === 'html') {
    await loadGames();
    return;
  }

  if (result.status === 'no_server_script') {
    setStatusBanner(`Manifest for ${game.name} is missing serverScript or entry.server`);
    return;
  }

  const gameUrl = `http://localhost:${result.port}/`;
  modalTitle.textContent = `${game.name} is running`;
  modalDesc.textContent = `Port ${result.port}. Players can join via http://${localIp}:${result.port}/player`;
  modalGoBtn.textContent = 'Open game';
  modalGoBtn.onclick = () => {
    if (isElectron) {
      window.electronAPI.openUrl(gameUrl);
    } else {
      window.open(gameUrl, '_blank');
    }
    hideModal();
  };
  modalCloseBtn.textContent = 'Stop game';
  modalCloseBtn.onclick = async () => {
    await stopGame(game.id);
    hideModal();
    await loadGames();
  };

  showModal();
  setTimeout(loadGames, 1200);
}

function showRunningModal(game) {
  const current = games.find(item => item.id === game.id);
  const port = current?.port;
  const gameUrl = port ? `http://localhost:${port}/` : null;

  modalTitle.textContent = `${game.name} is already running`;
  modalDesc.textContent = port
    ? `Players can join via http://${localIp}:${port}/player`
    : 'The game is active but the port is not available yet.';
  modalGoBtn.textContent = 'Open running game';
  modalGoBtn.style.display = port ? '' : 'none';
  modalGoBtn.onclick = () => {
    if (!gameUrl) return;
    if (isElectron) {
      window.electronAPI.openUrl(gameUrl);
    } else {
      window.open(gameUrl, '_blank');
    }
    hideModal();
  };

  modalCloseBtn.textContent = 'Stop game';
  modalCloseBtn.onclick = async () => {
    await stopGame(game.id);
    hideModal();
    await loadGames();
  };

  showModal();
}

async function stopGame(gameId) {
  try {
    if (isElectron) {
      await window.electronAPI.stopGame(gameId);
    } else {
      await fetch(`${HUB_URL}/api/games/${gameId}/stop`, { method: 'POST' });
    }
    setStatusBanner('');
  } catch (error) {
    setStatusBanner(`Failed to stop ${gameId}: ${error.message}`);
  }
}

function showModal() {
  modal.classList.add('show');
  modal.onclick = event => {
    if (event.target === modal) {
      hideModal();
    }
  };
}

function hideModal() {
  modal.classList.remove('show');
  modalGoBtn.style.display = '';
  modalGoBtn.textContent = 'Open';
  modalCloseBtn.textContent = 'Close';
}

function clearFilters() {
  currentFilter = 'all';
  currentSearch = '';
  searchInput.value = '';
  typeFilter.value = 'all';
  renderGames();
}

async function launchSelectedGame() {
  await launchGame(getSelectedGame());
}

async function toggleSelectedGame() {
  const game = getSelectedGame();
  if (!game) return;

  if (game.running) {
    await stopGame(game.id);
    await loadGames();
    return;
  }

  await rescanGames();
  await launchGame(getSelectedGame());
}

function openGamesFolder() {
  if (isElectron) {
    window.electronAPI.openGamesFolder();
  }
}

function openToolsFolder() {
  if (isElectron && window.electronAPI.openToolsFolder) {
    window.electronAPI.openToolsFolder();
  }
}

if (isElectron) {
  window.electronAPI.onHubStatus(data => {
    updateHubStatus(Boolean(data.running), data.running ? 'Hub online' : 'Hub stopped');
    if (!data.running) {
      setStatusBanner('Hub stopped. Retry the scan or restart the launcher.');
    }
  });
}

searchInput.addEventListener('input', event => {
  currentSearch = event.target.value;
  renderGames();
});

typeFilter.addEventListener('change', event => {
  currentFilter = event.target.value;
  renderGames();
});

(async () => {
  updateHubStatus(false, 'Connecting...');

  try {
    let meta;
    if (isElectron) {
      meta = await window.electronAPI.getMeta();
    } else {
      meta = await (await fetch(`${HUB_URL}/meta`)).json();
    }

    localIp = meta.localIp || 'localhost';
    gamesDir = meta.gamesDir || 'Games folder not detected';
    toolsDir = meta.toolsDir || 'Unavailable in browser mode';
    ipDisplay.textContent = `http://${localIp}:3002`;
    gamesPathDisplay.textContent = gamesDir;
  } catch (error) {
    setStatusBanner(`Failed to read launcher metadata: ${error.message || 'unknown error'}`);
  }

  await loadGames();
  setInterval(loadGames, 10000);
})();
