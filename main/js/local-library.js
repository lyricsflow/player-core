/**
 * LyricsFlow — Local Library, Watch Folder & In-App Tag Editor (#37, #38, #39)
 * Scans local FLAC/MP3/M4A folders via Electron IPC, auto-matches Apple Music IDs
 * for synced lyrics & animated art, watches folders for live updates, and provides
 * an in-app metadata/tag editor modal.
 */

import { addSongToLibrary, removeSongFromLibrary } from './library-manager.js';
import { showToast } from './toast.js';
import { escapeHTML } from './security-utils.js';

const WATCH_FOLDERS_KEY = 'lyricsflow_watch_folders';
const LOCAL_INDEX_KEY = 'lyricsflow_local_tracks_index';

function getBridge() {
  return window.lyricsflow || window.wave || null;
}

export function getWatchedFolders() {
  try {
    const raw = localStorage.getItem(WATCH_FOLDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveWatchedFolders(folders) {
  try {
    localStorage.setItem(WATCH_FOLDERS_KEY, JSON.stringify([...new Set(folders)]));
  } catch {}
}

export function getLocalTracksIndex() {
  try {
    const raw = localStorage.getItem(LOCAL_INDEX_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalTracksIndex(idx) {
  try {
    localStorage.setItem(LOCAL_INDEX_KEY, JSON.stringify(idx));
  } catch {}
}

/**
 * #37 Auto-match a local track to an Apple Music Adam ID for synced lyrics & animated art.
 */
export async function matchLocalTrackToAppleMusic(track) {
  const apiBase = typeof API_BASE !== 'undefined' ? API_BASE : 'https://api.trylyricsflow.com';
  const query = `${track.artist && track.artist !== 'Unknown Artist' ? track.artist + ' ' : ''}${track.title}`.trim();
  if (!query) return null;

  try {
    const res = await fetch(`${apiBase}/search?q=${encodeURIComponent(query)}&types=songs&limit=3`);
    if (!res.ok) return null;
    const data = await res.json();
    const first = data?.results?.songs?.data?.[0] || data?.data?.[0];
    if (!first?.id) return null;
    const attrs = first.attributes || {};
    const artUrl = attrs.artwork?.url
      ? attrs.artwork.url.replace('{w}', '600').replace('{h}', '600')
      : '';
    return {
      appleId: String(first.id),
      artwork: artUrl,
      album: attrs.albumName || track.album,
      durationMs: attrs.durationInMillis || Math.round((track.durationSec || 0) * 1000),
    };
  } catch {
    return null;
  }
}

async function indexLocalTrack(track, { autoMatch = true } = {}) {
  const idx = getLocalTracksIndex();
  let matched = idx[track.filePath]?.matched || null;
  if (autoMatch && !matched) {
    matched = await matchLocalTrackToAppleMusic(track);
  }

  const songObj = {
    id: matched?.appleId || `local:${track.filePath}`,
    appleId: matched?.appleId || null,
    isLocal: true,
    localPath: track.filePath,
    title: track.title,
    artist: track.artist,
    album: matched?.album || track.album || 'Local Library',
    year: track.year || '',
    lyrics: track.lyrics || '',
    artwork: matched?.artwork || '',
    duration: matched?.durationMs || Math.round((track.durationSec || 0) * 1000),
    ext: track.ext,
  };

  idx[track.filePath] = { ...track, matched, songId: songObj.id };
  saveLocalTracksIndex(idx);
  addSongToLibrary(songObj);
  return songObj;
}

/**
 * #37 + #38 Pick, scan, and watch a local music folder in Electron.
 */
export async function importLocalMusicFolder({ watch = true } = {}) {
  const bridge = getBridge();
  if (!bridge?.pickLocalFolder || !bridge?.scanLocalFolder) {
    showToast('Local folder import requires the LyricsFlow desktop app.', 'warning');
    return [];
  }

  const folderPath = await bridge.pickLocalFolder();
  if (!folderPath) return [];

  showToast(`Scanning ${folderPath}...`, 'info');
  const res = await bridge.scanLocalFolder(folderPath);
  if (!res?.ok) {
    showToast(res?.error || 'Failed to scan folder', 'error');
    return [];
  }

  const imported = [];
  for (const track of res.tracks || []) {
    imported.push(await indexLocalTrack(track, { autoMatch: true }));
  }

  if (watch && bridge.watchLocalFolder) {
    await bridge.watchLocalFolder(folderPath);
    const folders = getWatchedFolders();
    folders.push(folderPath);
    saveWatchedFolders(folders);
  }

  showToast(`Imported ${imported.length} local track(s).`, 'success');
  return imported;
}

/**
 * #38 Re-attach all persisted watch folders on app startup.
 */
export function initLocalLibraryWatcher() {
  const bridge = getBridge();
  if (!bridge?.watchLocalFolder) return;

  for (const folder of getWatchedFolders()) {
    bridge.watchLocalFolder(folder).catch(() => {});
  }

  if (bridge.onLocalFileAdded) {
    bridge.onLocalFileAdded(async (track) => {
      if (!track?.filePath) return;
      await indexLocalTrack(track, { autoMatch: true });
      showToast(`Auto-indexed local track: ${track.title}`, 'info');
    });
  }

  if (bridge.onLocalFileRemoved) {
    bridge.onLocalFileRemoved(({ filePath }) => {
      const idx = getLocalTracksIndex();
      const entry = idx[filePath];
      if (entry?.songId) {
        removeSongFromLibrary(entry.songId);
      }
      delete idx[filePath];
      saveLocalTracksIndex(idx);
    });
  }
}

/**
 * #39 In-App Tag Editor Modal for local audio files.
 */
export function openTagEditorModal(track) {
  const bridge = getBridge();
  if (!bridge?.writeLocalTags) {
    showToast('Tag editing requires the LyricsFlow desktop app.', 'warning');
    return;
  }
  const filePath = track?.localPath || track?.filePath;
  if (!filePath) {
    showToast('Only local audio files can be tag-edited.', 'warning');
    return;
  }

  document.getElementById('lf-tag-editor-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'lf-tag-editor-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,0.62);backdrop-filter:blur(18px);display:flex;align-items:center;justify-content:center;padding:16px;';

  overlay.innerHTML = `
    <div style="width:min(520px,96vw);background:rgba(28,28,32,0.94);border:1px solid rgba(255,255,255,0.12);border-radius:18px;padding:22px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.55);font-family:inherit;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <h3 style="margin:0;font-size:18px;font-weight:700;">Edit Local Track Tags</h3>
        <button id="lf-tag-close" style="background:none;border:none;color:rgba(255,255,255,0.7);font-size:20px;cursor:pointer;">&times;</button>
      </div>
      <div style="font-size:12px;opacity:0.6;margin-bottom:14px;word-break:break-all;">${escapeHTML(filePath)}</div>
      <div style="display:grid;gap:10px;">
        <label style="display:grid;gap:4px;font-size:13px;">Title<input id="lf-tag-title" value="${escapeHTML(track.title || '')}" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;"></label>
        <label style="display:grid;gap:4px;font-size:13px;">Artist<input id="lf-tag-artist" value="${escapeHTML(track.artist || '')}" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;"></label>
        <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;">
          <label style="display:grid;gap:4px;font-size:13px;">Album<input id="lf-tag-album" value="${escapeHTML(track.album || '')}" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;"></label>
          <label style="display:grid;gap:4px;font-size:13px;">Year<input id="lf-tag-year" value="${escapeHTML(track.year || '')}" maxlength="4" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;"></label>
        </div>
        <label style="display:grid;gap:4px;font-size:13px;">Embedded Lyrics (LRC / Plain)<textarea id="lf-tag-lyrics" rows="5" style="padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;resize:vertical;font-family:monospace;font-size:12px;">${escapeHTML(track.lyrics || '')}</textarea></label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
        <button id="lf-tag-cancel" style="padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#fff;cursor:pointer;">Cancel</button>
        <button id="lf-tag-save" style="padding:8px 16px;border-radius:10px;border:none;background:#fa243c;color:#fff;font-weight:600;cursor:pointer;">Save Tags</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('#lf-tag-close')?.addEventListener('click', close);
  overlay.querySelector('#lf-tag-cancel')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  overlay.querySelector('#lf-tag-save')?.addEventListener('click', async () => {
    const saveBtn = overlay.querySelector('#lf-tag-save');
    if (saveBtn) saveBtn.textContent = 'Saving...';
    const res = await bridge.writeLocalTags({
      filePath,
      title: overlay.querySelector('#lf-tag-title')?.value?.trim(),
      artist: overlay.querySelector('#lf-tag-artist')?.value?.trim(),
      album: overlay.querySelector('#lf-tag-album')?.value?.trim(),
      year: overlay.querySelector('#lf-tag-year')?.value?.trim(),
      lyrics: overlay.querySelector('#lf-tag-lyrics')?.value ?? '',
    });
    if (res?.ok && res.track) {
      await indexLocalTrack(res.track, { autoMatch: false });
      showToast('Saved tags to audio file.', 'success');
      close();
    } else {
      showToast(res?.error || 'Failed to write tags', 'error');
      if (saveBtn) saveBtn.textContent = 'Save Tags';
    }
  });
}

if (typeof window !== 'undefined') {
  window.importLocalMusicFolder = importLocalMusicFolder;
  window.openTagEditorModal = openTagEditorModal;
  window.initLocalLibraryWatcher = initLocalLibraryWatcher;
}
