/**
 * LyricsFlow - Preload Bridge
 *
 * @license MIT
 * @copyright 2026 Nurislam Aibekuly, Yaseen Abou'asy & LyricsFlow™.
 */

const { contextBridge, ipcRenderer } = require('electron');

const isWin = process.platform === 'win32';

contextBridge.exposeInMainWorld('wave', {
  windowControls(action) {
    ipcRenderer.send('window-controls', action);
  },
  onMaximizeChange(callback) {
    ipcRenderer.on('maximize-state', (_event, maximized) => callback(maximized));
  },
  updateDiscordPresence(data) {
    ipcRenderer.send('discord-update', data);
  },
  clearDiscordPresence() {
    ipcRenderer.send('discord-clear');
  },
  checkForUpdates() {
    ipcRenderer.send('check-for-updates');
  },
  quitAndInstallUpdate() {
    ipcRenderer.send('quit-and-install-update');
  },
  onNavigate(callback) {
    ipcRenderer.on('navigate-to', (_event, path) => callback(path));
  },
  onOpenAudioFile(callback) {
    ipcRenderer.on('open-local-file', (_event, filePath) => callback(filePath));
  },
  openMiniPlayer() {
    ipcRenderer.send('open-mini-player');
  },
  closeMiniPlayer() {
    ipcRenderer.send('close-mini-player');
  },
  resizeMiniPlayer(width, height) {
    ipcRenderer.send('resize-mini-player', { width, height });
  },
  expandToMain() {
    ipcRenderer.send('expand-to-main');
  },
  sendMiniState(state) {
    ipcRenderer.send('mini-player-state', state);
  },
  onMiniState(callback) {
    ipcRenderer.on('mini-player-state-update', (_event, state) => callback(state));
  },
  sendMiniAction(command, data) {
    ipcRenderer.send('mini-player-action', { command, data });
  },
  onMiniAction(callback) {
    ipcRenderer.on('mini-player-command', (_event, payload) => callback(payload));
  },
  completeSetup() {
    ipcRenderer.send('complete-setup');
  },
  openExternal(url) {
    ipcRenderer.send('open-external-url', url);
  },
  onAuthToken(callback) {
    ipcRenderer.on('lyricsflow-auth-token', (_event, data) => callback(data));
  },
  pickLocalFolder() {
    return ipcRenderer.invoke('local-library:pick-folder');
  },
  scanLocalFolder(folderPath) {
    return ipcRenderer.invoke('local-library:scan-folder', folderPath);
  },
  watchLocalFolder(folderPath) {
    return ipcRenderer.invoke('local-library:watch-folder', folderPath);
  },
  unwatchLocalFolder(folderPath) {
    return ipcRenderer.invoke('local-library:unwatch-folder', folderPath);
  },
  writeLocalTags(payload) {
    return ipcRenderer.invoke('local-library:write-tags', payload);
  },
  onLocalFileAdded(callback) {
    ipcRenderer.on('local-library:file-added', (_event, track) => callback(track));
  },
  onLocalFileRemoved(callback) {
    ipcRenderer.on('local-library:file-removed', (_event, data) => callback(data));
  },
  setSecureToken(key, value) {
    return ipcRenderer.invoke('auth:set-secure-token', key, value);
  },
  getSecureToken(key) {
    return ipcRenderer.invoke('auth:get-secure-token', key);
  },
  clearSecureTokens() {
    return ipcRenderer.invoke('auth:clear-secure-tokens');
  },
  generatePkce() {
    return ipcRenderer.invoke('auth:generate-pkce');
  },
  toggleLyricsOverlay(forceState) {
    return ipcRenderer.invoke('overlay:toggle', forceState);
  },
  updateLyricsOverlay(text) {
    ipcRenderer.send('overlay:update-line', text);
  },
  setTaskbarProgress(progress, paused = false) {
    ipcRenderer.send('taskbar:set-progress', { progress, paused });
  },
  setTaskbarThumbar(isPlaying) {
    ipcRenderer.send('taskbar:set-thumbar', { isPlaying });
  },
  onMediaControl(callback) {
    ipcRenderer.on('media-control', (_event, action) => callback(action));
  },
  startWifiRemote(port) {
    return ipcRenderer.invoke('remote:start', port);
  },
  stopWifiRemote() {
    return ipcRenderer.invoke('remote:stop');
  },
  platform: process.platform,
  win10: isWin && (ipcRenderer.sendSync('win-build') < 22621)
});

// Also expose alias lyricsflow
contextBridge.exposeInMainWorld('lyricsflow', {
  windowControls(action) {
    ipcRenderer.send('window-controls', action);
  },
  onMaximizeChange(callback) {
    ipcRenderer.on('maximize-state', (_event, maximized) => callback(maximized));
  },
  updateDiscordPresence(data) {
    ipcRenderer.send('discord-update', data);
  },
  clearDiscordPresence() {
    ipcRenderer.send('discord-clear');
  },
  checkForUpdates() {
    ipcRenderer.send('check-for-updates');
  },
  quitAndInstallUpdate() {
    ipcRenderer.send('quit-and-install-update');
  },
  onUpdateStatus(callback) {
    ipcRenderer.on('update-status', (_event, data) => callback(data));
  },
  onNavigate(callback) {
    ipcRenderer.on('navigate-to', (_event, path) => callback(path));
  },
  onOpenAudioFile(callback) {
    ipcRenderer.on('open-local-file', (_event, filePath) => callback(filePath));
  },
  openMiniPlayer() {
    ipcRenderer.send('open-mini-player');
  },
  closeMiniPlayer() {
    ipcRenderer.send('close-mini-player');
  },
  resizeMiniPlayer(width, height) {
    ipcRenderer.send('resize-mini-player', { width, height });
  },
  expandToMain() {
    ipcRenderer.send('expand-to-main');
  },
  sendMiniState(state) {
    ipcRenderer.send('mini-player-state', state);
  },
  onMiniState(callback) {
    ipcRenderer.on('mini-player-state-update', (_event, state) => callback(state));
  },
  sendMiniAction(command, data) {
    ipcRenderer.send('mini-player-action', { command, data });
  },
  onMiniAction(callback) {
    ipcRenderer.on('mini-player-command', (_event, payload) => callback(payload));
  },
  completeSetup() {
    ipcRenderer.send('complete-setup');
  },
  openExternal(url) {
    ipcRenderer.send('open-external-url', url);
  },
  onAuthToken(callback) {
    ipcRenderer.on('lyricsflow-auth-token', (_event, data) => callback(data));
  },
  pickLocalFolder() {
    return ipcRenderer.invoke('local-library:pick-folder');
  },
  scanLocalFolder(folderPath) {
    return ipcRenderer.invoke('local-library:scan-folder', folderPath);
  },
  watchLocalFolder(folderPath) {
    return ipcRenderer.invoke('local-library:watch-folder', folderPath);
  },
  unwatchLocalFolder(folderPath) {
    return ipcRenderer.invoke('local-library:unwatch-folder', folderPath);
  },
  writeLocalTags(payload) {
    return ipcRenderer.invoke('local-library:write-tags', payload);
  },
  onLocalFileAdded(callback) {
    ipcRenderer.on('local-library:file-added', (_event, track) => callback(track));
  },
  onLocalFileRemoved(callback) {
    ipcRenderer.on('local-library:file-removed', (_event, data) => callback(data));
  },
  setSecureToken(key, value) {
    return ipcRenderer.invoke('auth:set-secure-token', key, value);
  },
  getSecureToken(key) {
    return ipcRenderer.invoke('auth:get-secure-token', key);
  },
  clearSecureTokens() {
    return ipcRenderer.invoke('auth:clear-secure-tokens');
  },
  generatePkce() {
    return ipcRenderer.invoke('auth:generate-pkce');
  },
  toggleLyricsOverlay(forceState) {
    return ipcRenderer.invoke('overlay:toggle', forceState);
  },
  updateLyricsOverlay(text) {
    ipcRenderer.send('overlay:update-line', text);
  },
  setTaskbarProgress(progress, paused = false) {
    ipcRenderer.send('taskbar:set-progress', { progress, paused });
  },
  setTaskbarThumbar(isPlaying) {
    ipcRenderer.send('taskbar:set-thumbar', { isPlaying });
  },
  onMediaControl(callback) {
    ipcRenderer.on('media-control', (_event, action) => callback(action));
  },
  startWifiRemote(port) {
    return ipcRenderer.invoke('remote:start', port);
  },
  stopWifiRemote() {
    return ipcRenderer.invoke('remote:stop');
  },
  platform: process.platform,
  win10: isWin && (ipcRenderer.sendSync('win-build') < 22621)
});
