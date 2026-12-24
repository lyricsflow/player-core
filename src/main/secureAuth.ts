import { ipcMain, safeStorage } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

function getTokenStorePath(): string {
  return path.join(app.getPath('userData'), 'secure_auth_tokens.json');
}

function readTokenStore(): Record<string, string> {
  try {
    const p = getTokenStorePath();
    if (!fs.existsSync(p)) return {};
    return JSON.parse(fs.readFileSync(p, 'utf-8') || '{}');
  } catch {
    return {};
  }
}

function writeTokenStore(data: Record<string, string>): void {
  const p = getTokenStorePath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf-8');
}

export function registerSecureAuthIpc(): void {
  // #149 Electron safeStorage encrypted token storage
  ipcMain.handle('auth:is-safe-storage-available', () => {
    return safeStorage.isEncryptionAvailable();
  });

  ipcMain.handle('auth:set-secure-token', (_event, key: string, value: string) => {
    if (!key) return { ok: false, error: 'Missing key' };
    const store = readTokenStore();
    if (!value) {
      delete store[key];
      writeTokenStore(store);
      return { ok: true };
    }
    if (safeStorage.isEncryptionAvailable()) {
      store[key] = `enc:${safeStorage.encryptString(value).toString('base64')}`;
    } else {
      store[key] = `raw:${Buffer.from(value, 'utf-8').toString('base64')}`;
    }
    writeTokenStore(store);
    return { ok: true, encrypted: safeStorage.isEncryptionAvailable() };
  });

  ipcMain.handle('auth:get-secure-token', (_event, key: string) => {
    if (!key) return null;
    const store = readTokenStore();
    const raw = store[key];
    if (!raw) return null;
    try {
      if (raw.startsWith('enc:') && safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(Buffer.from(raw.slice(4), 'base64'));
      }
      if (raw.startsWith('raw:')) {
        return Buffer.from(raw.slice(4), 'base64').toString('utf-8');
      }
    } catch {
      return null;
    }
    return null;
  });

  ipcMain.handle('auth:clear-secure-tokens', () => {
    writeTokenStore({});
    return { ok: true };
  });

  // #142 OAuth2 + PKCE challenge generator for lyricsflow://auth deep link
  ipcMain.handle('auth:generate-pkce', () => {
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const state = crypto.randomBytes(16).toString('hex');
    return { codeVerifier, codeChallenge, state, codeChallengeMethod: 'S256' };
  });
}
