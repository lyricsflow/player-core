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
  platform: process.platform,
  win10: isWin && (ipcRenderer.sendSync('win-build') < 22621)
});
