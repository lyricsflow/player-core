import { BrowserWindow, ipcMain, screen } from 'electron';

let overlayWin: BrowserWindow | null = null;

function createOverlayWindow(): BrowserWindow {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const winWidth = Math.min(820, Math.round(width * 0.65));
  const winHeight = 110;

  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: Math.round((width - winWidth) / 2),
    y: height - winHeight - 36,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: false,
    hasShadow: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.setIgnoreMouseEvents(true, { forward: true });

  const html = `<!doctype html><html><body style="margin:0;overflow:hidden;display:flex;align-items:center;justify-content:center;height:100vh;background:transparent;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;user-select:none;">
    <div id="line" style="padding:10px 22px;border-radius:16px;background:rgba(12,12,16,0.62);backdrop-filter:blur(16px);color:#fff;font-size:24px;font-weight:700;text-align:center;text-shadow:0 2px 12px rgba(0,0,0,0.85);max-width:94vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .18s ease;">LyricsFlow</div>
  </body></html>`;

  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  win.on('closed', () => {
    overlayWin = null;
  });
  return win;
}

export function registerLyricsOverlayIpc(): void {
  ipcMain.handle('overlay:toggle', (_event, forceState?: boolean) => {
    const shouldOpen = typeof forceState === 'boolean' ? forceState : !overlayWin;
    if (shouldOpen) {
      if (!overlayWin || overlayWin.isDestroyed()) {
        overlayWin = createOverlayWindow();
      } else {
        overlayWin.showInactive();
      }
      return { open: true };
    } else {
      if (overlayWin && !overlayWin.isDestroyed()) {
        overlayWin.close();
      }
      overlayWin = null;
      return { open: false };
    }
  });

  ipcMain.on('overlay:update-line', (_event, text: string) => {
    if (!overlayWin || overlayWin.isDestroyed()) return;
    const safe = JSON.stringify(String(text || '').slice(0, 220));
    overlayWin.webContents
      .executeJavaScript(`document.getElementById('line').textContent = ${safe};`)
      .catch(() => {});
  });
}
