const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  launchGame: (gameId) => ipcRenderer.invoke('launch-game', gameId),
  stopGame: (gameId) => ipcRenderer.invoke('stop-game', gameId),
  getGames: () => ipcRenderer.invoke('get-games'),
  rescanGames: () => ipcRenderer.invoke('rescan-games'),
  onHubStatus: (callback) => ipcRenderer.on('hub-status', (event, data) => callback(data)),
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
  getMeta: () => ipcRenderer.invoke('get-meta'),
  openGamesFolder: () => ipcRenderer.invoke('open-games-folder'),
  openToolsFolder: () => ipcRenderer.invoke('open-tools-folder'),
});
