const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { fork } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow;
let hubProcess = null;
const HUB_PORT = 3002;

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return 'localhost';
}

function getLauncherRoot() {
  return app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');
}

function getHubResourcesPath() {
  return app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
}

function getGamesLibraryPath() {
  const launcherRoot = getLauncherRoot();
  const candidates = [
    path.join(launcherRoot, 'games'),
    path.join(launcherRoot, 'resources', 'games'),
    path.join(launcherRoot, 'крд', 'games'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return candidates[0] || path.join(launcherRoot, 'games');
}

function getToolsLibraryPath() {
  const launcherRoot = getLauncherRoot();
  const candidates = [
    path.join(launcherRoot, 'tools'),
    path.join(launcherRoot, 'resources', 'tools'),
    path.join(launcherRoot, 'крд', 'tools'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return candidates[0] || path.join(launcherRoot, 'tools');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    title: 'YP Games Launcher',
    backgroundColor: '#0f0f23',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  let hubReady = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (!hubProcess) break;
    try {
      const response = await fetch(`http://localhost:${HUB_PORT}/health`);
      if (response.ok) {
        hubReady = true;
        break;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  if (!hubReady || !hubProcess) {
    console.error('[Main] Hub failed to start, showing error page');
    await mainWindow.loadFile(path.join(__dirname, 'launcher', 'error.html'));
    mainWindow.show();
    return;
  }

  await mainWindow.loadURL(`http://localhost:${HUB_PORT}/`);
  mainWindow.show();
}

function startHub() {
  const resourcesPath = getHubResourcesPath();
  const serverPath = path.join(resourcesPath, 'server', 'index.js');

  if (!fs.existsSync(serverPath)) {
    console.error('[Main] Hub entry not found:', serverPath);
    return;
  }

  hubProcess = fork(serverPath, [], {
    cwd: resourcesPath,
    env: {
      ...process.env,
      PORT: String(HUB_PORT),
      YP_LAUNCHER_ROOT: getLauncherRoot(),
    },
    stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
  });

  hubProcess.stdout.on('data', data => console.log(`[Hub] ${data.toString().trim()}`));
  hubProcess.stderr.on('data', data => console.error(`[Hub Error] ${data.toString().trim()}`));
  hubProcess.on('exit', code => {
    console.log(`[Hub] stopped with code ${code}`);
    hubProcess = null;
    if (mainWindow) {
      mainWindow.webContents.send('hub-status', { running: false });
    }
  });
}

function stopHub() {
  if (hubProcess) {
    hubProcess.kill();
    hubProcess = null;
  }
}

function ensureGamesLibraryExists() {
  const gamesPath = getGamesLibraryPath();
  if (!fs.existsSync(gamesPath)) {
    fs.mkdirSync(gamesPath, { recursive: true });
  }
  return gamesPath;
}

function ensureToolsLibraryExists() {
  const toolsPath = getToolsLibraryPath();
  if (!fs.existsSync(toolsPath)) {
    fs.mkdirSync(toolsPath, { recursive: true });
  }
  return toolsPath;
}

function registerIPC() {
  ipcMain.handle('launch-game', async (_event, gameId) => {
    try {
      const response = await fetch(`http://localhost:${HUB_PORT}/api/games/${gameId}/start`, { method: 'POST' });
      const data = await response.json();

      if (data.status === 'simple_game' || data.status === 'opened') {
        const gameWindow = new BrowserWindow({
          width: 900,
          height: 600,
          title: gameId,
          backgroundColor: '#0f0f23',
          webPreferences: { nodeIntegration: false, contextIsolation: true },
        });
        await gameWindow.loadURL(`http://localhost:${HUB_PORT}${data.gameViewPath}`);
        return { status: 'opened', type: 'html' };
      }

      return { status: data.status || 'started', port: data.port };
    } catch (error) {
      return { status: 'error', message: error.message };
    }
  });

  ipcMain.handle('stop-game', async (_event, gameId) => {
    try {
      await fetch(`http://localhost:${HUB_PORT}/api/games/${gameId}/stop`, { method: 'POST' });
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  ipcMain.handle('get-games', async () => {
    try {
      const response = await fetch(`http://localhost:${HUB_PORT}/api/games`);
      const data = await response.json();
      return data.games || [];
    } catch {
      return [];
    }
  });

  ipcMain.handle('rescan-games', async () => {
    try {
      const response = await fetch(`http://localhost:${HUB_PORT}/api/games`);
      const data = await response.json();
      return data.games || [];
    } catch {
      return [];
    }
  });

  ipcMain.handle('open-url', async (_event, url) => shell.openExternal(url));

  ipcMain.handle('get-meta', async () => ({
    localIp: getLocalIP(),
    port: HUB_PORT,
    gamesDir: getGamesLibraryPath(),
    toolsDir: getToolsLibraryPath(),
  }));

  ipcMain.handle('open-games-folder', async () => {
    const gamesPath = ensureGamesLibraryExists();
    return shell.openPath(gamesPath);
  });

  ipcMain.handle('open-tools-folder', async () => {
    const toolsPath = ensureToolsLibraryExists();
    return shell.openPath(toolsPath);
  });
}

app.whenReady().then(async () => {
  registerIPC();
  startHub();
  await createWindow();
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
