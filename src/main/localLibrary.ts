import { BrowserWindow, dialog, ipcMain } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SUPPORTED_EXTS = new Set(['.flac', '.mp3', '.m4a', '.wav', '.aac', '.ogg', '.opus']);
const activeWatchers = new Map<string, fs.FSWatcher>();

export interface LocalTrackMeta {
  filePath: string;
  fileName: string;
  ext: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  durationSec: number;
  lyrics: string;
  sizeBytes: number;
  mtimeMs: number;
}

async function probeLocalAudioFile(filePath: string): Promise<LocalTrackMeta> {
  const stat = fs.statSync(filePath);
  const parsed = path.parse(filePath);
  let title = parsed.name;
  let artist = 'Unknown Artist';
  let album = 'Local Library';
  let year = '';
  let durationSec = 0;
  let lyrics = '';

  // Fallback parse "Artist - Title" from filename
  const dashIdx = parsed.name.indexOf(' - ');
  if (dashIdx > 0) {
    artist = parsed.name.slice(0, dashIdx).trim() || artist;
    title = parsed.name.slice(dashIdx + 3).trim() || title;
  }

  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration:format_tags', '-of', 'json', filePath],
      { timeout: 8_000 }
    );
    const json = JSON.parse(stdout || '{}');
    const fmt = json?.format || {};
    const tags = fmt.tags || {};
    const getTag = (...keys: string[]): string => {
      for (const k of keys) {
        for (const tk of Object.keys(tags)) {
          if (tk.toLowerCase() === k.toLowerCase() && tags[tk]) {
            return String(tags[tk]).trim();
          }
        }
      }
      return '';
    };
    title = getTag('title', 'TIT2') || title;
    artist = getTag('artist', 'album_artist', 'TPE1') || artist;
    album = getTag('album', 'TALB') || album;
    year = getTag('date', 'year', 'TYER', 'TDRC').slice(0, 4);
    lyrics = getTag('lyrics', 'lyrics-eng', 'USLT', 'unsyncedlyrics');
    durationSec = Number(fmt.duration) || 0;
  } catch {
    // ffprobe optional on desktop; filename fallback already populated
  }

  return {
    filePath,
    fileName: parsed.base,
    ext: parsed.ext.toLowerCase(),
    title,
    artist,
    album,
    year,
    durationSec,
    lyrics,
    sizeBytes: stat.size,
    mtimeMs: stat.mtimeMs,
  };
}

function collectAudioFiles(dir: string, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectAudioFiles(full, out);
    } else if (entry.isFile() && SUPPORTED_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

export function registerLocalLibraryIpc(getMainWindow: () => BrowserWindow | null): void {
  // #37 Pick folder dialog
  ipcMain.handle('local-library:pick-folder', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined as any, {
      title: 'Select Local Music Folder',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  // #37 Scan folder for FLAC/MP3/M4A/WAV/OGG/OPUS
  ipcMain.handle('local-library:scan-folder', async (_event, folderPath: string) => {
    if (!folderPath || !fs.existsSync(folderPath)) {
      return { ok: false, error: 'Folder not found', tracks: [] };
    }
    const files = collectAudioFiles(folderPath);
    const tracks: LocalTrackMeta[] = [];
    for (const f of files) {
      try {
        tracks.push(await probeLocalAudioFile(f));
      } catch {}
    }
    return { ok: true, folderPath, tracks };
  });

  // #38 Watch folder auto-sync
  ipcMain.handle('local-library:watch-folder', async (_event, folderPath: string) => {
    if (!folderPath || !fs.existsSync(folderPath)) {
      return { ok: false, error: 'Folder not found' };
    }
    if (activeWatchers.has(folderPath)) {
      return { ok: true, folderPath, alreadyWatching: true };
    }
    try {
      const watcher = fs.watch(folderPath, { recursive: true }, async (_eventType, filename) => {
        if (!filename) return;
        const fullPath = path.join(folderPath, String(filename));
        const ext = path.extname(fullPath).toLowerCase();
        if (!SUPPORTED_EXTS.has(ext)) return;

        const win = getMainWindow();
        if (!win || win.isDestroyed()) return;

        if (fs.existsSync(fullPath)) {
          try {
            const meta = await probeLocalAudioFile(fullPath);
            win.webContents.send('local-library:file-added', meta);
          } catch {}
        } else {
          win.webContents.send('local-library:file-removed', { filePath: fullPath });
        }
      });
      activeWatchers.set(folderPath, watcher);
      return { ok: true, folderPath };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || err) };
    }
  });

  ipcMain.handle('local-library:unwatch-folder', async (_event, folderPath: string) => {
    const watcher = activeWatchers.get(folderPath);
    if (watcher) {
      watcher.close();
      activeWatchers.delete(folderPath);
    }
    return { ok: true };
  });

  // #39 In-app Tag Editor (writes title, artist, album, year, lyrics, optional artwork via ffmpeg)
  ipcMain.handle(
    'local-library:write-tags',
    async (
      _event,
      payload: {
        filePath: string;
        title?: string;
        artist?: string;
        album?: string;
        year?: string;
        lyrics?: string;
        artworkPath?: string;
      }
    ) => {
      const { filePath, title, artist, album, year, lyrics, artworkPath } = payload || {};
      if (!filePath || !fs.existsSync(filePath)) {
        return { ok: false, error: 'Audio file not found' };
      }
      const parsed = path.parse(filePath);
      const ext = parsed.ext.toLowerCase();
      const tmpOut = path.join(parsed.dir, `${parsed.name}.lf_tag_tmp${parsed.ext}`);

      const args: string[] = ['-y', '-i', filePath];
      const hasArtwork = Boolean(artworkPath && fs.existsSync(artworkPath));
      if (hasArtwork && artworkPath) {
        args.push('-i', artworkPath, '-map', '0:a', '-map', '1:v', '-c:a', 'copy', '-disposition:v:0', 'attached_pic');
      } else {
        args.push('-c', 'copy');
      }

      if (title !== undefined) args.push('-metadata', `title=${title}`);
      if (artist !== undefined) args.push('-metadata', `artist=${artist}`);
      if (album !== undefined) args.push('-metadata', `album=${album}`);
      if (year !== undefined) args.push('-metadata', `date=${year}`);
      if (lyrics !== undefined) {
        const lyrKey = ext === '.flac' ? 'LYRICS' : 'lyrics';
        args.push('-metadata', `${lyrKey}=${lyrics}`);
      }
      if (ext === '.m4a' || ext === '.mp4') {
        args.push('-movflags', '+faststart');
      }
      args.push(tmpOut);

      try {
        await execFileAsync('ffmpeg', args, { timeout: 60_000, maxBuffer: 10 * 1024 * 1024 });
        fs.renameSync(tmpOut, filePath);
        const updated = await probeLocalAudioFile(filePath);
        return { ok: true, track: updated };
      } catch (err: any) {
        try {
          if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
        } catch {}
        return { ok: false, error: String(err?.stderr || err?.message || err) };
      }
    }
  );
}
