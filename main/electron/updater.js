/**
 * LyricsFlow - Auto Updater (GitHub Releases)
 *
 * @license MIT
 * @copyright 2026 Nurislam Aibekuly, Yaseen Abou'asy & LyricsFlow™.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { autoUpdater } = require('electron-updater');
export function initAutoUpdater(mainWindow) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.setFeedURL({
        provider: 'github',
        owner: 'lyricsflow',
        repo: 'player-core'
    });
    const sendStatus = (status, payload = {}) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-status', { status, ...payload });
        }
        console.log('[AutoUpdater]', status, payload);
    };
    autoUpdater.on('checking-for-update', () => {
        sendStatus('checking');
    });
    autoUpdater.on('update-available', (info) => {
        sendStatus('available', { version: info.version });
    });
    autoUpdater.on('update-not-available', () => {
        sendStatus('not-available');
    });
    autoUpdater.on('error', (err) => {
        sendStatus('error', { message: err ? err.message : 'Unknown error' });
    });
    autoUpdater.on('download-progress', (progressObj) => {
        sendStatus('downloading', {
            percent: Math.round(progressObj.percent),
            transferred: progressObj.transferred,
            total: progressObj.total
        });
    });
    autoUpdater.on('update-downloaded', (info) => {
        sendStatus('downloaded', { version: info.version });
    });
    // Check immediately on startup (safe with delay)
    setTimeout(() => {
        try {
            autoUpdater.checkForUpdatesAndNotify().catch(err => {
                console.warn('[AutoUpdater] Check failed:', err.message);
            });
        }
        catch (e) {
            console.warn('[AutoUpdater] Error launching check:', e.message);
        }
    }, 4000);
}
export function checkForUpdates() {
    try {
        return autoUpdater.checkForUpdates();
    }
    catch (err) {
        console.warn('[AutoUpdater] Manual check error:', err.message);
    }
}
export function quitAndInstall() {
    autoUpdater.quitAndInstall();
}
