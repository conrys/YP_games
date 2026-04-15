const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

let mainWindow;
let hubProcess = null;
const HUB_PORT = 3002;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    title: 'YP Games Launcher',
    backgroundColor: '#0f0f23',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  // Завантажуємо лаунчер UI
  mainWindow.loadFile(path.join(__dirname, 'launcher', 'index.html'));

  mainWindow.on('closed', () => { mainWindow = null; });
}

// === Запуск Hub сервера ===
function startHub() {
  const serverPath = path.join(__dirname, '..', 'server', 'index.js');
  
  hubProcess = spawn('node', [serverPath], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(HUB_PORT) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  hubProcess.stdout.on('data', (data) => {
    console.log(`[Hub] ${data.toString().trim()}`);
  });

  hubProcess.stderr.on('data', (data) => {
    console.error(`[Hub Error] ${data.toString().trim()}`);
  });

  hubProcess.on('exit', (code) => {
    console.log(`[Hub] Зупинено (код: ${code})`);
    hubProcess = null;
    if (mainWindow) mainWindow.webContents.send('hub-status', { running: false });
  });
}

function stopHub() {
  if (hubProcess) {
    hubProcess.kill();
    hubProcess = null;
  }
}

// === IPC: запуск гри ===
ipcMain.handle('launch-game', async (event, gameId) => {
  try {
    // Запитуємо hub щоб запустити гру
    const response = await fetch(`http://localhost:${HUB_PORT}/api/games/${gameId}/start`, {
      method: 'POST',
    });
    const data = await response.json();
    
    if (data.status === 'simple_game') {
      // Проста HTML гра — відкриваємо в новому вікні
      const gameUrl = `http://localhost:${HUB_PORT}/simple/${gameId}.html`;
      const gameWin = new BrowserWindow({
        width: 900,
        height: 600,
        title: gameId,
        backgroundColor: '#0f0f23',
      });
      gameWin.loadURL(gameUrl);
      return { status: 'opened', type: 'simple' };
    }
    
    // Гра з сервером — відкриваємо в браузері
    const gameUrl = `http://localhost:${data.port}/`;
    shell.openExternal(gameUrl);
    
    return { status: 'started', port: data.port, url: gameUrl };
  } catch (err) {
    return { status: 'error', message: err.message };
  }
});

// === IPC: зупинити гру ===
ipcMain.handle('stop-game', async (event, gameId) => {
  try {
    await fetch(`http://localhost:${HUB_PORT}/api/games/${gameId}/stop`, { method: 'POST' });
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

// === IPC: отримати список ігор ===
ipcMain.handle('get-games', async () => {
  try {
    const response = await fetch(`http://localhost:${HUB_PORT}/api/games`);
    const data = await response.json();
    return data.games || [];
  } catch {
    return [];
  }
});

// === IPC: рескан ігор ===
ipcMain.handle('rescan-games', async () => {
  try {
    await fetch(`http://localhost:${HUB_PORT}/api/games`); // hub автоматично сканує
    return await ipcMain.emit('get-games');
  } catch {
    return [];
  }
});

// === Lifecycle ===
app.whenReady().then(() => {
  startHub();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopHub();
  if (process.platform !== 'darwin') app.quit();
});

app.on('quit', () => {
  stopHub();
});
