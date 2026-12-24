/**
 * LyricsFlow - Electron Main Process
 *
 * @license MIT
 * @copyright 2026 Nurislam Aibekuly, Yaseen Abou'asy & LyricsFlow™.
 */
import { app, BrowserWindow, Menu, ipcMain, protocol, nativeImage, session, shell, screen } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Worker } from 'worker_threads';
import { winBuild } from './acrylic.js';
import { createWindowStyleController } from './window-style.js';
import { initDiscordRPC, setActivity, clearActivity } from './discordRpc.js';
import { initAutoUpdater, checkForUpdates, quitAndInstall } from './updater.js';
const MAIN_FILE_DIR = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));
const MAIN_DIR = fs.existsSync(path.join(path.resolve(MAIN_FILE_DIR, '..'), 'index.html'))
    ? path.resolve(MAIN_FILE_DIR, '..')
    : path.join(app.getAppPath(), 'main');
const PRELOAD_PATH = fs.existsSync(path.join(MAIN_FILE_DIR, 'preload.cjs'))
    ? path.join(MAIN_FILE_DIR, 'preload.cjs')
    : path.join(MAIN_FILE_DIR, '..', 'preload', 'preload.cjs');
const windowStyleController = createWindowStyleController(screen);
const APP_ICON_PATH = fs.existsSync(path.join(MAIN_DIR, 'icon.ico'))
    ? path.join(MAIN_DIR, 'icon.ico')
    : (fs.existsSync(path.join(MAIN_DIR, 'icon.png'))
        ? path.join(MAIN_DIR, 'icon.png')
        : path.join(MAIN_DIR, 'favicon.ico'));
// Set application identity for Windows SMTC and OS notifications
app.name = 'LyricsFlow';
app.setName('LyricsFlow');
app.commandLine.appendSwitch('app-name', 'LyricsFlow');
// Hardware acceleration and GPU rendering optimization for smooth animations & zero lag
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-features', 'VaapiVideoDecoder,CanvasOopRasterization,UseSkiaRenderer,TouchpadAndWheelScrollLatching');
app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
app.commandLine.appendSwitch('enable-accelerated-video-decode');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('high-dpi-support', '1');
app.commandLine.appendSwitch('max-active-webgl-contexts', '64');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');
app.commandLine.appendSwitch('max-active-webgl-contexts', '160');
if (process.platform === 'win32') {
    app.setAppUserModelId('LyricsFlow');
    // On Windows, SMTC requires a Start Menu shortcut with matching AppUserModelId
    // to display "LyricsFlow" instead of "Unknown app" when running unpacked.
    try {
        const startMenuDir = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
        const shortcutPath = path.join(startMenuDir, 'LyricsFlow.lnk');
        const targetPath = process.execPath;
        const args = process.defaultApp && process.argv[1] ? `"${path.resolve(process.argv[1])}"` : '';
        app.setAppUserModelId('LyricsFlow');
        shell.writeShortcutLink(shortcutPath, 'create', {
            target: targetPath,
            args: args,
            description: 'LyricsFlow',
            appUserModelId: 'LyricsFlow',
            icon: APP_ICON_PATH,
            iconIndex: 0
        });
    }
    catch (err) {
        // Non-fatal if shortcut cannot be written
        console.warn('[Windows SMTC] Shortcut registration note:', err?.message);
    }
}
// Set dedicated clean user data folder to prevent permission conflicts with old cache
app.setPath('userData', path.join(app.getPath('appData'), 'LyricsflowDesktop'));
// Register default protocol client for deep linking (e.g. lyricsflow://song/...)
if (process.defaultApp) {
    if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient('lyricsflow', process.execPath, [path.resolve(process.argv[1])]);
    }
}
else {
    app.setAsDefaultProtocolClient('lyricsflow');
}
// Single instance lock ensures links open inside the existing window
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
}
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'app',
        privileges: {
            standard: true,
            secure: true,
            allowServiceWorkers: true,
            supportFetchAPI: true,
            corsEnabled: true,
            stream: true
        }
    }
]);
const isMac = process.platform === 'darwin';
let mainWindow = null;
let pendingDeepLinkUrl = null;
let pendingAudioFile = null;
const AUDIO_EXTENSIONS = new Set(['.mp3', '.m4a', '.flac', '.wav', '.aac', '.ogg', '.opus']);
function handleIncomingFile(filePath) {
    if (!filePath)
        return;
    try {
        const ext = path.extname(filePath).toLowerCase();
        if (!AUDIO_EXTENSIONS.has(ext))
            return;
        if (!fs.existsSync(filePath))
            return;
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized())
                mainWindow.restore();
            mainWindow.focus();
            mainWindow.webContents.send('open-local-file', filePath);
        }
        else {
            pendingAudioFile = filePath;
        }
    }
    catch (err) {
        console.warn('[AudioFile] Parse error:', err);
    }
}
function handleIncomingUrl(urlStr) {
    if (!urlStr)
        return;
    try {
        let cleanPath = '';
        if (urlStr.startsWith('lyricsflow://')) {
            let raw = urlStr.replace('lyricsflow://', '').trim();
            // Handle schemes like lyricsflow://album:123 or lyricsflow://song:456 or lyricsflow:///album/123
            if (raw.startsWith('album:')) {
                cleanPath = '/album/' + raw.replace('album:', '');
            }
            else if (raw.startsWith('song:') || raw.startsWith('track:')) {
                cleanPath = '/song/' + raw.replace(/^(song|track):/, '');
            }
            else if (raw.startsWith('playlist:')) {
                cleanPath = '/playlist/' + raw.replace('playlist:', '');
            }
            else if (raw.startsWith('artist:')) {
                cleanPath = '/artist/' + raw.replace('artist:', '');
            }
            else if (raw.startsWith('auth')) {
                const queryOrHash = raw.replace(/^auth[#?]?/, '');
                cleanPath = '/auth#' + queryOrHash;
                let token = '';
                let refreshToken = '';
                try {
                    const u = new URL('http://dummy/?' + queryOrHash.replace(/^[#?]/, ''));
                    token = u.searchParams.get('token') || u.searchParams.get('access_token') || '';
                    refreshToken = u.searchParams.get('refresh_token') || '';
                }
                catch (_) { }
                if (mainWindow && !mainWindow.isDestroyed()) {
                    if (mainWindow.isMinimized())
                        mainWindow.restore();
                    mainWindow.focus();
                    mainWindow.webContents.send('lyricsflow-auth-token', {
                        token: token,
                        refreshToken: refreshToken,
                        hash: queryOrHash,
                        rawUrl: urlStr
                    });
                    const escapedToken = JSON.stringify(token);
                    const escapedHash = JSON.stringify(queryOrHash);
                    mainWindow.webContents.executeJavaScript(`
            if (window.handleLyricsFlowToken) {
              window.handleLyricsFlowToken(${escapedToken}, ${escapedHash});
            } else if (window.handleOAuthCallback) {
              window.location.hash = ${escapedHash};
              window.handleOAuthCallback();
            } else {
              window.location.hash = ${escapedHash};
            }
          `).catch(() => { });
                }
            }
            else {
                cleanPath = raw;
            }
        }
        else if (urlStr.includes('trylyricsflow.com')) {
            const u = new URL(urlStr);
            // Skip if it's the backend API subdomain
            if (u.hostname.startsWith('api.'))
                return;
            cleanPath = u.pathname + u.search + u.hash;
        }
        if (!cleanPath.startsWith('/'))
            cleanPath = '/' + cleanPath;
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized())
                mainWindow.restore();
            mainWindow.focus();
            // Send navigation event to renderer
            mainWindow.webContents.send('navigate-to', cleanPath);
        }
        else {
            pendingDeepLinkUrl = cleanPath;
        }
    }
    catch (err) {
        console.warn('[DeepLink] Parse error:', err);
    }
}
app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
        if (mainWindow.isMinimized())
            mainWindow.restore();
        mainWindow.focus();
    }
    const urlArg = commandLine.find(arg => arg.startsWith('lyricsflow://') || (arg.includes('trylyricsflow.com') && !arg.includes('api.trylyricsflow.com')));
    if (urlArg) {
        handleIncomingUrl(urlArg);
        return;
    }
    const fileArg = commandLine.find(arg => {
        const ext = path.extname(arg).toLowerCase();
        return AUDIO_EXTENSIONS.has(ext);
    });
    if (fileArg) {
        handleIncomingFile(fileArg);
    }
});
app.on('open-url', (event, urlStr) => {
    event.preventDefault();
    handleIncomingUrl(urlStr);
});
app.on('open-file', (event, filePath) => {
    event.preventDefault();
    handleIncomingFile(filePath);
});
ipcMain.on('win-build', (event) => {
    event.returnValue = winBuild;
});
ipcMain.on('open-external-url', (_event, url) => {
    if (url && typeof url === 'string') {
        shell.openExternal(url);
    }
});
ipcMain.on('window-controls', (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win)
        return;
    if (action === 'minimize')
        win.minimize();
    else if (action === 'maximize')
        win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (action === 'close')
        win.close();
});
ipcMain.handle('window:get-state', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) {
        return { ok: false, maximized: false, fullscreen: false, alwaysOnTop: false };
    }
    return {
        ok: true,
        maximized: win.isMaximized(),
        fullscreen: win.isFullScreen(),
        alwaysOnTop: win.isAlwaysOnTop()
    };
});
ipcMain.handle('window:set-ui-style', (event, style, options) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return windowStyleController.set(win, style, options);
});
let miniPlayerWindow = null;
function createMiniPlayer() {
    if (miniPlayerWindow && !miniPlayerWindow.isDestroyed()) {
        miniPlayerWindow.show();
        miniPlayerWindow.focus();
        return;
    }
    miniPlayerWindow = new BrowserWindow({
        width: 340,
        height: 160,
        minWidth: 340,
        minHeight: 160,
        maxWidth: 380,
        maxHeight: 700,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: true,
        hasShadow: true,
        skipTaskbar: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            preload: PRELOAD_PATH
        }
    });
    miniPlayerWindow.loadURL('app://app/mini-player.html');
    miniPlayerWindow.on('closed', () => {
        miniPlayerWindow = null;
    });
}
ipcMain.on('open-mini-player', () => {
    createMiniPlayer();
});
ipcMain.on('close-mini-player', () => {
    if (miniPlayerWindow && !miniPlayerWindow.isDestroyed()) {
        miniPlayerWindow.close();
    }
});
ipcMain.on('resize-mini-player', (_event, { width, height }) => {
    if (miniPlayerWindow && !miniPlayerWindow.isDestroyed()) {
        miniPlayerWindow.setSize(width || 340, height || 160, true);
    }
});
ipcMain.on('expand-to-main', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized())
            mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
    }
});
// Relay state from main player to mini player
ipcMain.on('mini-player-state', (_event, state) => {
    if (miniPlayerWindow && !miniPlayerWindow.isDestroyed()) {
        miniPlayerWindow.webContents.send('mini-player-state-update', state);
    }
});
// Relay actions from mini player back to main player
ipcMain.on('mini-player-action', (_event, data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('mini-player-command', data);
    }
});
ipcMain.on('discord-update', (_event, data) => {
    setActivity(data);
});
ipcMain.on('discord-clear', () => {
    clearActivity();
});
ipcMain.on('check-for-updates', () => {
    checkForUpdates();
});
ipcMain.on('quit-and-install-update', () => {
    quitAndInstall();
});
function buildMenu() {
    const template = [
        ...(isMac ? [{ role: 'appMenu' }] : []),
        { role: 'fileMenu' },
        { role: 'editMenu' },
        {
            label: 'View',
            submenu: [
                { role: 'reload' },
                { role: 'forceReload' },
                { role: 'toggleDevTools' },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn', accelerator: 'CommandOrControl+=' },
                { role: 'zoomIn', accelerator: 'CommandOrControl+Plus', visible: false },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        },
        { role: 'windowMenu' }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
function createWindow() {
    const appIcon = nativeImage.createFromPath(APP_ICON_PATH);
    const options = {
        title: 'LyricsFlow',
        width: 1200,
        height: 800,
        minWidth: 360,
        minHeight: 480,
        show: false,
        icon: appIcon,
        // Transparent window lets CSS --window-radius draw the visible corners
        // cleanly without black or OS-clipped notches (matching yourLyrics).
        transparent: true,
        backgroundColor: '#00000000',
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            backgroundThrottling: false,
            preload: PRELOAD_PATH
        }
    };
    if (isMac) {
        options.titleBarStyle = 'hidden';
        options.trafficLightPosition = { x: 19, y: 19 };
    }
    else {
        options.frame = false;
        options.roundedCorners = false;
    }
    mainWindow = new BrowserWindow(options);
    if (isMac && typeof mainWindow.setWindowButtonVisibility === 'function') {
        mainWindow.setWindowButtonVisibility(false);
    }
    if (!isMac && appIcon && !appIcon.isEmpty()) {
        mainWindow.setIcon(appIcon);
    }
    const sendWindowState = () => {
        if (!mainWindow || mainWindow.isDestroyed())
            return;
        try {
            const maximized = mainWindow.isMaximized();
            const fullscreen = mainWindow.isFullScreen();
            const alwaysOnTop = mainWindow.isAlwaysOnTop();
            mainWindow.webContents.send('maximize-state', maximized);
            mainWindow.webContents.send('window:state-changed', { maximized, fullscreen, alwaysOnTop });
        }
        catch { }
    };
    mainWindow.on('maximize', sendWindowState);
    mainWindow.on('unmaximize', sendWindowState);
    mainWindow.on('enter-full-screen', sendWindowState);
    mainWindow.on('leave-full-screen', () => {
        if (isMac && typeof mainWindow.setWindowButtonVisibility === 'function') {
            mainWindow.setWindowButtonVisibility(false);
        }
        sendWindowState();
    });
    mainWindow.on('always-on-top-changed', sendWindowState);
    let windowShown = false;
    const ensureShown = () => {
        if (windowShown || !mainWindow || mainWindow.isDestroyed()) return;
        windowShown = true;
        mainWindow.show();
        mainWindow.focus();
    };
    mainWindow.once('ready-to-show', ensureShown);
    mainWindow.webContents.once('did-finish-load', ensureShown);
    setTimeout(ensureShown, 1500);
    function isLyricsFlowOAuthUrl(url) {
        try {
            const u = new URL(url);
            const isDiscord = u.hostname === 'discord.com' && (u.pathname.includes('/oauth2') || u.pathname.includes('/api/oauth2'));
            const isGoogle = u.hostname === 'accounts.google.com' && u.pathname.includes('/o/oauth2');
            const isBackendAuth = u.pathname.includes('/api/auth/') || u.pathname.includes('/auth/callback');
            if (!isDiscord && !isGoogle && !isBackendAuth) {
                return false;
            }
            const redirectUri = u.searchParams.get('redirect_uri') || '';
            if (redirectUri.includes('trylyricsflow.com') ||
                redirectUri.includes('lyricsflow.me') ||
                redirectUri.includes('localhost') ||
                redirectUri.includes('127.0.0.1') ||
                redirectUri.startsWith('lyricsflow://')) {
                return true;
            }
            if (isBackendAuth && (u.hostname.includes('trylyricsflow.com') || u.hostname.includes('localhost') || u.hostname.includes('127.0.0.1'))) {
                return true;
            }
        }
        catch (_) { }
        return false;
    }
    let activeAuthWindow = null;
    function openInAppAuthModal(targetUrl) {
        if (activeAuthWindow && !activeAuthWindow.isDestroyed()) {
            activeAuthWindow.focus();
            return;
        }
        activeAuthWindow = new BrowserWindow({
            width: 520,
            height: 680,
            title: 'LyricsFlow Authentication',
            parent: mainWindow,
            modal: true,
            show: false,
            autoHideMenuBar: true,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true
            }
        });
        activeAuthWindow.once('ready-to-show', () => {
            activeAuthWindow.show();
        });
        const checkRedirect = (redirectUrl) => {
            try {
                const u = new URL(redirectUrl);
                if (u.pathname.includes('/callback') || u.pathname.includes('/auth') || u.searchParams.has('token') || u.searchParams.has('code')) {
                    const token = u.searchParams.get('token') || u.searchParams.get('access_token');
                    const code = u.searchParams.get('code');
                    const user = u.searchParams.get('user') || u.searchParams.get('name');
                    if (token || code) {
                        if (mainWindow && !mainWindow.isDestroyed()) {
                            mainWindow.webContents.send('auth-callback-success', {
                                url: redirectUrl,
                                token,
                                code,
                                user
                            });
                        }
                        setTimeout(() => {
                            if (activeAuthWindow && !activeAuthWindow.isDestroyed()) {
                                activeAuthWindow.close();
                            }
                        }, 350);
                    }
                }
            }
            catch (_) { }
        };
        activeAuthWindow.webContents.on('will-navigate', (_event, destUrl) => {
            checkRedirect(destUrl);
        });
        activeAuthWindow.webContents.on('will-redirect', (_event, destUrl) => {
            checkRedirect(destUrl);
        });
        activeAuthWindow.loadURL(targetUrl);
        activeAuthWindow.on('closed', () => {
            activeAuthWindow = null;
        });
    }
    mainWindow.webContents.setVisualZoomLevelLimits(1, 1);
    // Security: Handle external links safely via OS browser and block unauthorized navigation
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (isLyricsFlowOAuthUrl(url)) {
            openInAppAuthModal(url);
            return { action: 'deny' };
        }
        if (url.startsWith('http:') || url.startsWith('https:')) {
            shell.openExternal(url);
        }
        return { action: 'deny' };
    });
    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (isLyricsFlowOAuthUrl(url)) {
            event.preventDefault();
            openInAppAuthModal(url);
            return;
        }
        if (!url.startsWith('app://')) {
            event.preventDefault();
            shell.openExternal(url);
        }
    });
    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (input.type !== 'keyDown')
            return;
        if (input.control || input.meta) {
            const currentZoom = mainWindow.webContents.getZoomLevel();
            if (input.key === '+' || input.key === '=' || input.code === 'NumpadAdd') {
                event.preventDefault();
                mainWindow.webContents.setZoomLevel(Math.min(currentZoom + 0.5, 5));
            }
            else if (input.key === '-' || input.key === '_' || input.code === 'NumpadSubtract') {
                event.preventDefault();
                mainWindow.webContents.setZoomLevel(Math.max(currentZoom - 0.5, -3));
            }
            else if (input.key === '0' || input.code === 'Numpad0') {
                event.preventDefault();
                mainWindow.webContents.setZoomLevel(0);
            }
        }
    });
    mainWindow.webContents.once('did-finish-load', () => {
        if (pendingDeepLinkUrl) {
            mainWindow.webContents.send('navigate-to', pendingDeepLinkUrl);
            pendingDeepLinkUrl = null;
        }
        if (pendingAudioFile) {
            mainWindow.webContents.send('open-local-file', pendingAudioFile);
            pendingAudioFile = null;
        }
    });
    // Load player-core index.html via privileged app protocol (full persistent storage & routing)
    mainWindow.loadURL('app://app/index.html');
    // Init Discord RPC and AutoUpdater
    initDiscordRPC();
    initAutoUpdater(mainWindow);
}
const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.mp4': 'video/mp4',
    '.m4a': 'audio/mp4',
    '.mp3': 'audio/mpeg'
};
app.whenReady().then(() => {
    // Protocol handler for app:// origin with robust SPA fallback
    protocol.handle('app', async (request) => {
        try {
            const parsedUrl = new URL(request.url);
            let pathname = decodeURIComponent(parsedUrl.pathname);
            if (pathname === '/' || pathname === '' || pathname === '/index.html') {
                pathname = '/index.html';
            }
            let relativePath = pathname.replace(/^\/+/, '');
            let filePath = path.resolve(MAIN_DIR, relativePath);
            // Prevent directory traversal attacks
            if (!filePath.startsWith(MAIN_DIR)) {
                return new Response('Forbidden', { status: 403 });
            }
            if (!fs.existsSync(filePath)) {
                if (!path.extname(filePath)) {
                    filePath = path.join(MAIN_DIR, 'index.html');
                }
                else {
                    return new Response('Not Found', { status: 404 });
                }
            }
            const data = await fs.promises.readFile(filePath);
            const ext = path.extname(filePath).toLowerCase();
            const contentType = MIME_TYPES[ext] || 'application/octet-stream';
            return new Response(data, {
                headers: {
                    'Content-Type': contentType,
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }
        catch (err) {
            console.error('[Protocol Handler Error]', err);
            return new Response('Internal Error', { status: 500 });
        }
    });
    // Automatically bypass CORS restrictions for the app:// scheme when fetching remote APIs
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        const responseHeaders = { ...details.responseHeaders };
        // Strip any existing case-variant CORS headers to prevent duplicate values (e.g. '*, *')
        for (const key of Object.keys(responseHeaders)) {
            if (key.toLowerCase().startsWith('access-control-')) {
                delete responseHeaders[key];
            }
        }
        responseHeaders['Access-Control-Allow-Origin'] = ['app://app'];
        responseHeaders['Access-Control-Allow-Credentials'] = ['true'];
        responseHeaders['Access-Control-Allow-Methods'] = ['GET, POST, PUT, DELETE, OPTIONS, HEAD'];
        responseHeaders['Access-Control-Allow-Headers'] = ['Authorization, Content-Type, Range, Accept, Origin, X-Requested-With, x-user-agent'];
        responseHeaders['Access-Control-Expose-Headers'] = ['*'];
        callback({ responseHeaders });
    });
    buildMenu();
    registerSingVocalIpc();
    createWindow();
    // Check initial CLI argument for deep links or local audio files on launch
    const initialUrl = process.argv.find(arg => arg.startsWith('lyricsflow://') || (arg.includes('trylyricsflow.com') && !arg.includes('api.trylyricsflow.com')));
    if (initialUrl) {
        handleIncomingUrl(initialUrl);
    }
    const initialFile = process.argv.find(arg => {
        const ext = path.extname(arg).toLowerCase();
        return AUDIO_EXTENSIONS.has(ext);
    });
    if (initialFile) {
        handleIncomingFile(initialFile);
    }
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
app.on('window-all-closed', () => {
    disposeVocalWorker();
    app.quit();
});

// --- Apple Music Sing: Dedicated iGPU ONNX Vocal Separation Worker & IPC ---
let vocalWorker = null;
let vocalWorkerReady = false;
let vocalWorkerProvider = 'uninitialized';
let vocalChunkSeq = 0;
const pendingVocalChunks = new Map();

function resolveVocalModelPath(customModelName) {
    const preferredName = customModelName || 'UVR-MDX-NET-Inst_HQ_3.onnx';
    const userModelsDir = path.join(app.getPath('userData'), 'models');
    const userModelPath = path.join(userModelsDir, preferredName);
    if (fs.existsSync(userModelPath)) return userModelPath;

    const baseDir = app.isPackaged
        ? path.join(process.resourcesPath, 'models')
        : path.join(MAIN_FILE_DIR, '../../resources/models');
    const primaryPath = path.join(baseDir, preferredName);
    if (fs.existsSync(primaryPath)) return primaryPath;
    const altPath = path.join(baseDir, 'vocal_model.onnx');
    if (fs.existsSync(altPath)) return altPath;
    return app.isPackaged ? userModelPath : primaryPath;
}

function getVocalWorkerScriptPath() {
    const builtWorker = path.join(MAIN_FILE_DIR, 'vocalWorker.cjs');
    if (fs.existsSync(builtWorker)) return builtWorker;
    return path.join(app.getAppPath(), 'out', 'main', 'vocalWorker.cjs');
}

function ensureVocalWorker(modelPath) {
    if (vocalWorker) return vocalWorker;
    const workerScript = getVocalWorkerScriptPath();
    vocalWorker = new Worker(workerScript, {
        workerData: { modelPath }
    });
    vocalWorker.on('message', (msg) => {
        if (msg.type === 'ready') {
            vocalWorkerReady = true;
            vocalWorkerProvider = msg.provider || 'cpu';
            const resolver = pendingVocalChunks.get('__init__');
            if (resolver) {
                pendingVocalChunks.delete('__init__');
                resolver.resolve({ ready: true, provider: vocalWorkerProvider, modelPath: msg.modelPath, isFp16: msg.isFp16 });
            }
        } else if (msg.type === 'chunk-result') {
            const pending = pendingVocalChunks.get(msg.id);
            if (pending) {
                pendingVocalChunks.delete(msg.id);
                pending.resolve({
                    chunkIndex: msg.chunkIndex,
                    provider: msg.provider,
                    instLeft: msg.instLeft,
                    instRight: msg.instRight
                });
            }
        } else if (msg.type === 'error') {
            const key = msg.id || '__init__';
            const pending = pendingVocalChunks.get(key);
            if (pending) {
                pendingVocalChunks.delete(key);
                pending.reject(new Error(msg.message || 'Vocal worker error'));
            }
        }
    });
    vocalWorker.on('error', (err) => {
        console.error('[VocalWorker] Error:', err);
        vocalWorkerReady = false;
        for (const [, p] of pendingVocalChunks) p.reject(err);
        pendingVocalChunks.clear();
        vocalWorker = null;
    });
    return vocalWorker;
}

function disposeVocalWorker() {
    if (!vocalWorker) return;
    try {
        vocalWorker.postMessage({ type: 'dispose' });
        vocalWorker.terminate();
    } catch { /* ignore */ }
    vocalWorker = null;
    vocalWorkerReady = false;
    vocalWorkerProvider = 'uninitialized';
    pendingVocalChunks.clear();
}

function registerSingVocalIpc() {
    ipcMain.handle('sing:init', async (_event, options = {}) => {
        const modelPath = options.modelPath || resolveVocalModelPath(options.modelName);
        const worker = ensureVocalWorker(modelPath);
        if (vocalWorkerReady) {
            return { ready: true, provider: vocalWorkerProvider, modelPath };
        }
        return new Promise((resolve) => {
            pendingVocalChunks.set('__init__', {
                resolve,
                reject: (err) => {
                    // Graceful fallback so UI/DSP still works if .onnx file isn't downloaded yet
                    resolve({ ready: false, provider: 'fallback-dsp', modelPath, error: err?.message });
                }
            });
            worker.postMessage({ type: 'init', modelPath });
        });
    });

    ipcMain.handle('sing:process-chunk', async (_event, payload) => {
        const modelPath = resolveVocalModelPath();
        const worker = ensureVocalWorker(modelPath);
        const id = `chunk-${++vocalChunkSeq}`;
        const left = payload.left instanceof Float32Array ? payload.left : new Float32Array(payload.left);
        const right = payload.right instanceof Float32Array ? payload.right : new Float32Array(payload.right);

        return new Promise((resolve, reject) => {
            pendingVocalChunks.set(id, { resolve, reject });
            worker.postMessage(
                {
                    type: 'process-chunk',
                    id,
                    chunkIndex: payload.chunkIndex ?? 0,
                    sampleRate: payload.sampleRate ?? 44100,
                    left,
                    right
                },
                [left.buffer, right.buffer]
            );
        });
    });

    ipcMain.handle('sing:status', async () => ({
        ready: vocalWorkerReady,
        provider: vocalWorkerProvider,
        modelPath: resolveVocalModelPath(),
        modelExists: fs.existsSync(resolveVocalModelPath())
    }));

    ipcMain.handle('sing:dispose', async () => {
        disposeVocalWorker();
        return { disposed: true };
    });

    ipcMain.handle('sing:download-model', async (event, options = {}) => {
        const modelUrl = options.url || 'https://huggingface.co/seanghay/uvr_models/resolve/main/UVR-MDX-NET-Inst_HQ_3.onnx';
        const destPath = resolveVocalModelPath('UVR-MDX-NET-Inst_HQ_3.onnx');
        await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
        const tempPath = `${destPath}.download`;

        const resp = await fetch(modelUrl, { redirect: 'follow' });
        if (!resp.ok || !resp.body) {
            throw new Error(`Model download failed (HTTP ${resp.status})`);
        }

        const totalBytes = Number(resp.headers.get('content-length') || 0);
        let downloadedBytes = 0;
        const writer = fs.createWriteStream(tempPath);
        const reader = resp.body.getReader();

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                writer.write(Buffer.from(value));
                downloadedBytes += value.byteLength;
                const percent = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
                if (!event.sender.isDestroyed()) {
                    event.sender.send('sing:download-progress', { percent, downloadedBytes, totalBytes });
                }
            }
            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
                writer.end();
            });
            await fs.promises.rename(tempPath, destPath);
        } catch (err) {
            writer.destroy();
            await fs.promises.unlink(tempPath).catch(() => {});
            throw err;
        }

        // Re-initialize worker with the newly downloaded model
        disposeVocalWorker();
        const worker = ensureVocalWorker(destPath);
        return new Promise((resolve) => {
            pendingVocalChunks.set('__init__', {
                resolve: (info) => resolve({ downloaded: true, ...info }),
                reject: (err) => resolve({ downloaded: true, ready: false, modelPath: destPath, error: err?.message })
            });
            worker.postMessage({ type: 'init', modelPath: destPath });
        });
    });
}
