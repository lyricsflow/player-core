import { BrowserWindow, ipcMain, nativeImage } from 'electron';
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';

let remoteServer: http.Server | null = null;
let remotePin = '';
let remotePort = 0;

function getLanIp(): string {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function makeSimpleIcon(svg: string) {
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  );
}

const ICON_PREV = makeSimpleIcon('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>');
const ICON_PLAY = makeSimpleIcon('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>');
const ICON_PAUSE = makeSimpleIcon('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>');
const ICON_NEXT = makeSimpleIcon('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>');

export function registerDesktopIntegrationIpc(getMainWindow: () => BrowserWindow | null): void {
  // #163 Windows Taskbar Progress Bar
  ipcMain.on('taskbar:set-progress', (_event, payload: { progress: number; paused?: boolean }) => {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    const val = typeof payload?.progress === 'number' ? Math.max(-1, Math.min(1, payload.progress)) : -1;
    if (val < 0) {
      win.setProgressBar(-1);
    } else {
      win.setProgressBar(val, { mode: payload?.paused ? 'paused' : 'normal' });
    }
  });

  // #163 Windows Taskbar Thumbnail Hover Controls (Prev / Play-Pause / Next)
  ipcMain.on('taskbar:set-thumbar', (_event, payload: { isPlaying: boolean }) => {
    if (process.platform !== 'win32') return;
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    const isPlaying = Boolean(payload?.isPlaying);
    try {
      win.setThumbarButtons([
        {
          tooltip: 'Previous Track',
          icon: ICON_PREV,
          click: () => win.webContents.send('media-control', 'prev'),
        },
        {
          tooltip: isPlaying ? 'Pause' : 'Play',
          icon: isPlaying ? ICON_PAUSE : ICON_PLAY,
          click: () => win.webContents.send('media-control', 'toggle'),
        },
        {
          tooltip: 'Next Track',
          icon: ICON_NEXT,
          click: () => win.webContents.send('media-control', 'next'),
        },
      ]);
    } catch {}
  });

  // #166 Local Wi-Fi Android Remote Control Server
  ipcMain.handle('remote:start', async (_event, preferredPort = 47821) => {
    if (remoteServer) {
      return { ok: true, url: `http://${getLanIp()}:${remotePort}/?pin=${remotePin}`, pin: remotePin, port: remotePort };
    }
    remotePin = crypto.randomBytes(3).toString('hex').toUpperCase();

    return new Promise((resolve) => {
      const srv = http.createServer((req, res) => {
        const url = new URL(req.url || '/', `http://localhost`);
        if (req.method === 'POST' && url.pathname === '/cmd') {
          let body = '';
          req.on('data', (c) => (body += c));
          req.on('end', () => {
            try {
              const data = JSON.parse(body || '{}');
              if (String(data.pin || '').toUpperCase() !== remotePin) {
                res.writeHead(403, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Invalid PIN' }));
                return;
              }
              const win = getMainWindow();
              if (win && !win.isDestroyed()) {
                win.webContents.send('media-control', String(data.action || 'toggle'));
              }
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.writeHead(400);
              res.end();
            }
          });
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>LyricsFlow Remote</title></head><body style="margin:0;background:#0b0b0f;color:#fff;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;gap:16px;">
          <h2>LyricsFlow Remote</h2>
          <div style="display:flex;gap:12px;">
            <button onclick="send('prev')" style="padding:16px 22px;border-radius:14px;border:none;background:#222;color:#fff;font-size:18px;">Prev</button>
            <button onclick="send('toggle')" style="padding:16px 28px;border-radius:14px;border:none;background:#fa243c;color:#fff;font-size:18px;font-weight:700;">Play / Pause</button>
            <button onclick="send('next')" style="padding:16px 22px;border-radius:14px;border:none;background:#222;color:#fff;font-size:18px;">Next</button>
          </div>
          <script>const pin = new URLSearchParams(location.search).get('pin') || ''; function send(action){ fetch('/cmd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin,action})}); }</script>
        </body></html>`);
      });

      srv.listen(preferredPort, '0.0.0.0', () => {
        const addr = srv.address();
        remotePort = typeof addr === 'object' && addr ? addr.port : preferredPort;
        remoteServer = srv;
        resolve({
          ok: true,
          url: `http://${getLanIp()}:${remotePort}/?pin=${remotePin}`,
          pin: remotePin,
          port: remotePort,
        });
      });
      srv.on('error', (err) => {
        resolve({ ok: false, error: String(err.message) });
      });
    });
  });

  ipcMain.handle('remote:stop', async () => {
    if (remoteServer) {
      remoteServer.close();
      remoteServer = null;
    }
    return { ok: true };
  });
}
