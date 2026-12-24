/**
 * LyricsFlow — Unified Feature Suite
 * Modular implementations of:
 *  - #17 Universal "Open in Desktop App" banner
 *  - #18 QR code sharing modal
 *  - #30 Spotify / Apple Music link resolver
 *  - Playlist Moving / Transfer (Export & Import JSON, M3U8, CSV, text)
 *  - #163 Cast to Chromecast / AirPlay picker helper
 *  - #172 Smooth palette transitions (600ms)
 *  - #189 Smooth View Transitions CSS
 *  - #248 Playlist sorting (Custom, Title, Artist, Album, Date Added, Duration, BPM)
 *  - #250 Recently Played history + #251 Listening stats dashboard
 *  - #306 Search filters
 *  - #335 Album version switcher
 *  - #452 Performance overlay (Ctrl+Shift+P)
 *  - #458 Relative asset path guard on deep routes
 *  - #479 Multiple local profiles
 *  - #488 Terms, Privacy Policy & AGPL-3.0 license viewer
 */

import { showToast } from './toast.js';
import { escapeHTML } from './security-utils.js';
import { getPlaylists, createPlaylist, addTrackToPlaylist } from './router.js';
import { LiquidGlassMenuView } from '../vendor/yourlyrics/src/renderer/solarium/index.js';
import { capturePreviewBackdrop } from './preview-player.js';

const HISTORY_KEY = 'lyricsflow_play_history';
const PROFILES_KEY = 'lyricsflow_local_profiles';
const ACTIVE_PROFILE_KEY = 'lyricsflow_active_profile';
const BANNER_DISMISSED_KEY = 'lyricsflow_desktop_banner_dismissed';

// ── Shared Modal Helper ──
function openGlassModal(title, bodyBuilder, maxWidth = '640px') {
  const overlay = document.createElement('div');
  overlay.className = 'LyricsflowSettingsOverlay active';
  overlay.style.zIndex = '100020';
  overlay.onclick = () => overlay.remove();

  const box = document.createElement('div');
  box.className = 'LyricsflowSettingsContainer active';
  box.style.width = 'min(94vw, ' + maxWidth + ')';
  box.style.maxWidth = maxWidth;
  box.style.maxHeight = '86dvh';
  box.style.display = 'flex';
  box.style.flexDirection = 'column';
  box.onclick = (e) => e.stopPropagation();

  const header = document.createElement('div');
  header.className = 'LyricsflowSettingsHeader';
  header.innerHTML = `
    <span>${escapeHTML(title)}</span>
    <button class="LyricsflowSettingsHeaderClose" aria-label="Close" style="background:none;border:none;color:inherit;cursor:pointer;font-size:20px;line-height:1;">✕</button>
  `;
  header.querySelector('.LyricsflowSettingsHeaderClose').onclick = () => overlay.remove();

  const content = document.createElement('div');
  content.className = 'LyricsflowSettingsContent';
  content.style.padding = '20px 24px';
  content.style.overflowY = 'auto';
  content.style.flex = '1';

  bodyBuilder(content, () => overlay.remove());

  box.append(header, content);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  const onEsc = (e) => {
    if (e.key === 'Escape') {
      overlay.remove();
      window.removeEventListener('keydown', onEsc);
    }
  };
  window.addEventListener('keydown', onEsc);
  return { overlay, close: () => overlay.remove() };
}

// ── #172 & #189: Smooth Palette & View Transitions CSS ──
function injectGlobalEnhancementStyles() {
  if (document.getElementById('lf-feature-suite-styles')) return;
  const style = document.createElement('style');
  style.id = 'lf-feature-suite-styles';
  style.textContent = `
    ::view-transition-old(root),
    ::view-transition-new(root) {
      animation-duration: 0.28s;
      animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
    }
    ::view-transition-old(root) { animation-name: lf-vt-out; }
    ::view-transition-new(root) { animation-name: lf-vt-in; }
    @keyframes lf-vt-out { from { opacity: 1; transform: scale(1); } to { opacity: 0; transform: scale(0.992); } }
    @keyframes lf-vt-in { from { opacity: 0; transform: translateY(6px) scale(0.996); } to { opacity: 1; transform: translateY(0) scale(1); } }
    @media (prefers-reduced-motion: reduce) {
      ::view-transition-old(root), ::view-transition-new(root) { animation: none !important; }
    }
    .am-layout, .am-main, .am-sidebar, .am-content {
      transition: background-color 0.6s cubic-bezier(0.22, 1, 0.36, 1), background 0.6s cubic-bezier(0.22, 1, 0.36, 1), color 0.6s ease;
    }
    .lf-chip-bar {
      display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 14px; align-items: center;
    }
    .lf-chip {
      border: 1px solid rgba(255,255,255,0.14);
      background: rgba(255,255,255,0.07);
      color: rgba(255,255,255,0.84);
      padding: 6px 13px; border-radius: 999px;
      font-size: 0.78rem; font-weight: 600; cursor: pointer;
      transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
    }
    .lf-chip:hover { background: rgba(255,255,255,0.14); }
    .lf-chip.active { background: #fa2d48; border-color: #fa2d48; color: #fff; }
    #lf-desktop-banner {
      position: fixed; top: 12px; right: 16px; z-index: 9500;
      display: flex; align-items: center; gap: 10px;
      padding: 8px 12px 8px 14px; border-radius: 999px;
      background: rgba(28, 28, 32, 0.9); color: #fff;
      border: 0.5px solid rgba(255,255,255,0.18);
      backdrop-filter: blur(20px) saturate(180%);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      box-shadow: 0 10px 28px rgba(0,0,0,0.4);
      font-size: 0.8rem; font-weight: 500;
    }
    #lf-desktop-banner a {
      background: #fa2d48; color: #fff; text-decoration: none;
      padding: 5px 11px; border-radius: 999px; font-weight: 600; font-size: 0.76rem;
    }
    #lf-desktop-banner button {
      background: transparent; border: none; color: rgba(255,255,255,0.65);
      cursor: pointer; font-size: 14px; padding: 2px 4px;
    }
    @media (max-width: 900px) {
      #lf-desktop-banner { top: auto; bottom: 146px; left: 12px; right: 12px; justify-content: space-between; }
    }
    #lf-perf-overlay {
      position: fixed; top: 14px; left: 14px; z-index: 100100;
      padding: 10px 14px; border-radius: 14px;
      background: rgba(12, 12, 16, 0.86); color: #e5e5ea;
      border: 0.5px solid rgba(255,255,255,0.18);
      backdrop-filter: blur(16px); font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px; line-height: 1.55; pointer-events: none;
      box-shadow: 0 8px 24px rgba(0,0,0,0.45);
      min-width: 190px;
    }
    .lf-stat-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin-bottom: 18px;
    }
    .lf-stat-card {
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
      border-radius: 14px; padding: 12px 14px;
    }
    .lf-stat-val { font-size: 1.35rem; font-weight: 700; color: #fff; }
    .lf-stat-lbl { font-size: 0.72rem; opacity: 0.65; margin-top: 2px; }
    .lf-bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 7px; font-size: 0.82rem; }
    .lf-bar-track { flex: 1; height: 8px; border-radius: 999px; background: rgba(255,255,255,0.09); overflow: hidden; }
    .lf-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #fa2d48, #ff6b81); }
  `;
  document.head.appendChild(style);
}

// ── #17: Universal "Open in Desktop App" Banner ──
function initDesktopAppBanner() {
  const isElectron = Boolean(window.lyricsflow || window.wave || /Electron/i.test(navigator.userAgent));
  if (isElectron || localStorage.getItem(BANNER_DISMISSED_KEY) === '1') return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

  const deepPath = (location.pathname + location.search).replace(/^\/+/, '');
  const banner = document.createElement('div');
  banner.id = 'lf-desktop-banner';
  banner.innerHTML = `
    <span>LyricsFlow Desktop</span>
    <a href="lyricsflow://${escapeHTML(deepPath)}">Open in App</a>
    <button type="button" aria-label="Dismiss banner">✕</button>
  `;
  banner.querySelector('button').onclick = () => {
    localStorage.setItem(BANNER_DISMISSED_KEY, '1');
    banner.remove();
  };
  document.body.appendChild(banner);
}

// ── #18: QR Code Sharing Modal ──
export function showQRCodeModal(url = window.location.href, title = 'Share via QR Code') {
  const safeUrl = String(url || window.location.href);
  const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=12&data=${encodeURIComponent(safeUrl)}`;
  openGlassModal(title, (el) => {
    el.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;">
        <div style="background:#fff;padding:12px;border-radius:20px;box-shadow:0 12px 30px rgba(0,0,0,0.35);">
          <img src="${qrImg}" alt="QR Code" width="220" height="220" style="display:block;border-radius:8px;" />
        </div>
        <div style="font-size:0.8rem;opacity:0.75;word-break:break-all;max-width:360px;">${escapeHTML(safeUrl)}</div>
        <div style="display:flex;gap:10px;width:100%;max-width:320px;">
          <button class="lf-btn lf-btn-accent" id="lf-qr-copy" style="flex:1;">Copy Link</button>
          <a class="lf-btn" href="${qrImg}" download="lyricsflow-qr.png" style="flex:1;text-align:center;text-decoration:none;">Save PNG</a>
        </div>
      </div>
    `;
    el.querySelector('#lf-qr-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(safeUrl);
        showToast({ message: 'Link copied to clipboard!' });
      } catch {
        showToast({ message: 'Could not copy link.' });
      }
    };
  }, '420px');
}

// ── #30: Spotify / Apple Music Link Resolver ──
export async function resolveExternalMusicLink(raw) {
  const text = String(raw || '').trim();
  if (!/^https?:\/\//i.test(text)) return null;

  // Apple Music URL: https://music.apple.com/{cc}/album/{slug}/{id}?i={trackId}
  if (/music\.apple\.com/i.test(text)) {
    try {
      const u = new URL(text);
      const trackParam = u.searchParams.get('i');
      const parts = u.pathname.split('/').filter(Boolean);
      const songIdx = parts.indexOf('song');
      const albumIdx = parts.indexOf('album');
      if (trackParam && /^\d+$/.test(trackParam)) {
        return { kind: 'song', id: trackParam, query: null };
      }
      if (songIdx !== -1 && parts[songIdx + 2] && /^\d+$/.test(parts[songIdx + 2])) {
        return { kind: 'song', id: parts[songIdx + 2], query: null };
      }
      if (albumIdx !== -1 && parts[albumIdx + 2] && /^\d+$/.test(parts[albumIdx + 2])) {
        return { kind: 'album', id: parts[albumIdx + 2], slug: parts[albumIdx + 1] || 'album' };
      }
      const slug = parts[parts.length - 2] || parts[parts.length - 1] || '';
      return { kind: 'search', query: decodeURIComponent(slug).replace(/-/g, ' ') };
    } catch { return null; }
  }

  // Spotify URL: resolve title/artist via Spotify public oEmbed endpoint
  if (/open\.spotify\.com/i.test(text)) {
    try {
      const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(text)}`);
      if (res.ok) {
        const data = await res.json();
        const title = String(data.title || '').trim();
        if (title) {
          return { kind: 'search', query: title };
        }
      }
    } catch { /* fall through */ }
    return { kind: 'search', query: '' };
  }

  return null;
}

function initLinkResolverHook() {
  const input = document.getElementById('catalog-search');
  if (!input || input.dataset.lfLinkResolverBound) return;
  input.dataset.lfLinkResolverBound = '1';

  const handleResolve = async () => {
    const val = input.value.trim();
    if (!/^https?:\/\/(open\.spotify\.com|music\.apple\.com)/i.test(val)) return;
    showToast({ message: 'Resolving music link...' });
    const resolved = await resolveExternalMusicLink(val);
    if (!resolved) return;
    if (resolved.kind === 'album' && resolved.id) {
      window.history.pushState({}, '', `/album/${encodeURIComponent(resolved.slug || 'album')}/${resolved.id}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } else if (resolved.kind === 'song' && resolved.id) {
      window.history.pushState({}, '', `/song/${resolved.id}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } else if (resolved.query) {
      input.value = resolved.query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    } else {
      showToast({ message: 'Could not extract track metadata from that link.' });
    }
  };

  input.addEventListener('paste', () => setTimeout(handleResolve, 40));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleResolve();
  });
}

// ── Playlist Moving / Transfer (Export & Import JSON / M3U8 / CSV / Text) ──
function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function parseImportedPlaylist(text, filename = '') {
  const trimmed = String(text || '').trim();
  if (!trimmed) return [];
  if (filename.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : (parsed.tracks || parsed.items || []);
      return list.map((t) => ({
        name: t.name || t.title || 'Unknown Track',
        artist: t.artist || t.artistName || 'Unknown Artist',
        album: t.album || t.albumName || '',
        duration: Number(t.duration || t.durationMs || 0),
        amTrackId: t.amTrackId || t.id || undefined,
        artUrl: t.artUrl || t.artwork || '',
      }));
    } catch { /* fall through */ }
  }
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // M3U / M3U8
  if (filename.endsWith('.m3u') || filename.endsWith('.m3u8') || lines[0]?.startsWith('#EXTM3U')) {
    const out = [];
    for (const line of lines) {
      if (line.startsWith('#EXTINF:')) {
        const comma = line.indexOf(',');
        const durPart = line.slice(8, comma === -1 ? undefined : comma).split(' ')[0];
        const dur = Math.max(0, Number(durPart) || 0) * 1000;
        const label = comma === -1 ? '' : line.slice(comma + 1).trim();
        const dash = label.indexOf(' - ');
        out.push({
          artist: dash !== -1 ? label.slice(0, dash).trim() : 'Unknown Artist',
          name: dash !== -1 ? label.slice(dash + 3).trim() : (label || 'Unknown Track'),
          duration: dur,
        });
      }
    }
    if (out.length) return out;
  }
  // CSV (Title,Artist,Album) or plain "Artist - Title" lines
  const out = [];
  const startIdx = /^title|^name|^track/i.test(lines[0] || '') ? 1 : 0;
  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('#')) continue;
    if (line.includes(',')) {
      const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      out.push({ name: cols[0] || 'Unknown Track', artist: cols[1] || 'Unknown Artist', album: cols[2] || '' });
    } else if (line.includes(' - ')) {
      const [artist, ...rest] = line.split(' - ');
      out.push({ artist: artist.trim(), name: rest.join(' - ').trim() });
    } else {
      out.push({ name: line, artist: 'Unknown Artist' });
    }
  }
  return out;
}

export async function openPlaylistTransferModal() {
  let playlists = [];
  try { playlists = (await getPlaylists()) || []; } catch { playlists = []; }

  openGlassModal('Move & Transfer Playlists', (el) => {
    const opts = playlists.map((p) => `<option value="${escapeHTML(String(p.id))}">${escapeHTML(p.name || 'Untitled')} (${(p.tracks || []).length})</option>`).join('');
    el.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:20px;color:#fff;">
        <section style="background:rgba(255,255,255,0.05);padding:16px;border-radius:16px;border:1px solid rgba(255,255,255,0.08);">
          <h4 style="margin:0 0 8px;">Export Playlist</h4>
          <p style="margin:0 0 12px;font-size:0.82rem;opacity:0.7;">Export your playlist to JSON, M3U8, or CSV to back it up or move it to another app.</p>
          <select id="lf-exp-pl" class="lf-select" style="width:100%;margin-bottom:10px;">
            ${opts || '<option value="">No playlists found</option>'}
          </select>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="lf-btn" id="lf-exp-json">Export JSON</button>
            <button class="lf-btn" id="lf-exp-m3u">Export M3U8</button>
            <button class="lf-btn" id="lf-exp-csv">Export CSV</button>
          </div>
        </section>

        <section style="background:rgba(255,255,255,0.05);padding:16px;border-radius:16px;border:1px solid rgba(255,255,255,0.08);">
          <h4 style="margin:0 0 8px;">Import / Move Playlist In</h4>
          <p style="margin:0 0 12px;font-size:0.82rem;opacity:0.7;">Upload a .json, .m3u8, or .csv file, or paste tracks (one per line: Artist - Title).</p>
          <input id="lf-imp-name" class="lf-input" placeholder="New playlist name" style="width:100%;margin-bottom:10px;" />
          <input id="lf-imp-file" type="file" accept=".json,.m3u,.m3u8,.csv,.txt" style="margin-bottom:10px;width:100%;font-size:0.82rem;" />
          <textarea id="lf-imp-text" rows="5" placeholder="Amr Diab - Tamally Maak&#10;Fairuz - Kifak Inta" style="width:100%;border-radius:10px;background:rgba(0,0,0,0.28);color:#fff;border:1px solid rgba(255,255,255,0.14);padding:10px;font-size:0.82rem;margin-bottom:10px;"></textarea>
          <button class="lf-btn lf-btn-accent" id="lf-imp-go" style="width:100%;">Import as New Playlist</button>
        </section>
      </div>
    `;

    const getSelected = () => playlists.find((p) => String(p.id) === el.querySelector('#lf-exp-pl').value);
    el.querySelector('#lf-exp-json').onclick = () => {
      const pl = getSelected(); if (!pl) return showToast('Select a playlist first.');
      downloadTextFile(`${pl.name || 'playlist'}.json`, JSON.stringify(pl, null, 2), 'application/json');
      showToast(`Exported "${pl.name}" as JSON.`);
    };
    el.querySelector('#lf-exp-m3u').onclick = () => {
      const pl = getSelected(); if (!pl) return showToast('Select a playlist first.');
      const lines = ['#EXTM3U'];
      for (const t of pl.tracks || []) {
        const sec = Math.round((Number(t.duration || 0)) / 1000);
        lines.push(`#EXTINF:${sec},${t.artist || 'Unknown'} - ${t.name || t.title || 'Unknown'}`);
        lines.push(t.amTrackId ? `https://trylyricsflow.com/song/${t.amTrackId}` : `${t.artist || ''} - ${t.name || ''}`);
      }
      downloadTextFile(`${pl.name || 'playlist'}.m3u8`, lines.join('\n'), 'audio/x-mpegurl');
      showToast(`Exported "${pl.name}" as M3U8.`);
    };
    el.querySelector('#lf-exp-csv').onclick = () => {
      const pl = getSelected(); if (!pl) return showToast('Select a playlist first.');
      const esc = (s) => `"${String(s || '').replace(/"/g, '""')}"`;
      const lines = ['Title,Artist,Album,DurationMs,TrackId'];
      for (const t of pl.tracks || []) {
        lines.push([esc(t.name || t.title), esc(t.artist), esc(t.album), Number(t.duration || 0), esc(t.amTrackId || '')].join(','));
      }
      downloadTextFile(`${pl.name || 'playlist'}.csv`, lines.join('\n'), 'text/csv');
      showToast(`Exported "${pl.name}" as CSV.`);
    };

    el.querySelector('#lf-imp-file').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      el.querySelector('#lf-imp-text').value = await f.text();
      if (!el.querySelector('#lf-imp-name').value) {
        el.querySelector('#lf-imp-name').value = f.name.replace(/\.[^.]+$/, '');
      }
    };

    el.querySelector('#lf-imp-go').onclick = async () => {
      const name = el.querySelector('#lf-imp-name').value.trim() || 'Imported Playlist';
      const file = el.querySelector('#lf-imp-file').files?.[0];
      const tracks = parseImportedPlaylist(el.querySelector('#lf-imp-text').value, file?.name || '');
      if (!tracks.length) return showToast('No tracks found to import.');
      try {
        const created = await createPlaylist(name);
        const plId = typeof created === 'object' ? created.id : created;
        for (const tr of tracks) {
          await addTrackToPlaylist(plId, {
            id: tr.amTrackId || `imp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            amTrackId: tr.amTrackId,
            name: tr.name,
            title: tr.name,
            artist: tr.artist,
            album: tr.album || '',
            duration: tr.duration || 0,
            artUrl: tr.artUrl || '',
          });
        }
        showToast(`Imported ${tracks.length} tracks into "${name}"!`);
        window.dispatchEvent(new CustomEvent('lyricsflow-playlists-updated'));
      } catch (err) {
        showToast(`Import failed: ${err?.message || err}`);
      }
    };
  });
}

// ── #250 Recently Played History & #251 Listening Stats Dashboard ──
export function getPlayHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function recordPlayHistory(track) {
  if (!track || !(track.name || track.title)) return;
  const list = getPlayHistory();
  const entry = {
    id: track.amTrackId || track.id || `${track.name}-${track.artist}`,
    title: track.name || track.title,
    artist: track.artist || 'Unknown Artist',
    album: track.album || '',
    durationMs: Number(track.duration || track.durationMs || 180000),
    artUrl: track.artUrl || '',
    playedAt: Date.now(),
  };
  // Deduplicate consecutive identical plays within 30s
  if (list[0] && list[0].id === entry.id && entry.playedAt - list[0].playedAt < 30000) return;
  list.unshift(entry);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 1000)));
}

export function openHistoryAndStatsModal() {
  const history = getPlayHistory();
  const totalMs = history.reduce((acc, h) => acc + (Number(h.durationMs) || 180000), 0);
  const totalMins = Math.round(totalMs / 60000);
  const artistCounts = new Map();
  const trackCounts = new Map();
  const hourCounts = new Array(24).fill(0);

  for (const h of history) {
    artistCounts.set(h.artist, (artistCounts.get(h.artist) || 0) + 1);
    const tk = `${h.title} — ${h.artist}`;
    trackCounts.set(tk, (trackCounts.get(tk) || 0) + 1);
    hourCounts[new Date(h.playedAt).getHours()] += 1;
  }
  const topArtists = [...artistCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topTracks = [...trackCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const peakHour = hourCounts.indexOf(Math.max(...hourCounts));
  const maxArtist = topArtists[0]?.[1] || 1;

  openGlassModal('Listening History & Stats', (el) => {
    const renderBars = (rows, max) => rows.length
      ? rows.map(([label, count]) => `
          <div class="lf-bar-row">
            <span style="width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(label)}</span>
            <div class="lf-bar-track"><div class="lf-bar-fill" style="width:${Math.max(6, Math.round((count / max) * 100))}%"></div></div>
            <span style="width:32px;text-align:right;opacity:0.75;">${count}</span>
          </div>`).join('')
      : '<p style="opacity:0.6;font-size:0.84rem;">Play some songs to see your stats here.</p>';

    el.innerHTML = `
      <div class="lf-stat-grid">
        <div class="lf-stat-card"><div class="lf-stat-val">${history.length}</div><div class="lf-stat-lbl">Total Plays</div></div>
        <div class="lf-stat-card"><div class="lf-stat-val">${totalMins}</div><div class="lf-stat-lbl">Minutes Listened</div></div>
        <div class="lf-stat-card"><div class="lf-stat-val">${artistCounts.size}</div><div class="lf-stat-lbl">Unique Artists</div></div>
        <div class="lf-stat-card"><div class="lf-stat-val">${String(peakHour).padStart(2, '0')}:00</div><div class="lf-stat-lbl">Peak Hour</div></div>
      </div>
      <h4 style="margin:0 0 10px;">Top Artists</h4>
      <div style="margin-bottom:18px;">${renderBars(topArtists, maxArtist)}</div>
      <h4 style="margin:0 0 10px;">Top Tracks</h4>
      <div style="margin-bottom:18px;">${renderBars(topTracks, topTracks[0]?.[1] || 1)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <h4 style="margin:0;">Recently Played</h4>
        <input id="lf-hist-filter" class="lf-input" placeholder="Search history..." style="max-width:220px;padding:6px 10px;font-size:0.8rem;" />
      </div>
      <div id="lf-hist-list" style="display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;"></div>
    `;

    const listEl = el.querySelector('#lf-hist-list');
    const renderHist = (q = '') => {
      const needle = q.trim().toLowerCase();
      const filtered = needle
        ? history.filter((h) => `${h.title} ${h.artist} ${h.album}`.toLowerCase().includes(needle))
        : history;
      listEl.innerHTML = filtered.slice(0, 120).map((h) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.04);font-size:0.82rem;">
          <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            <strong>${escapeHTML(h.title)}</strong> <span style="opacity:0.65;">— ${escapeHTML(h.artist)}</span>
          </div>
          <span style="opacity:0.5;font-size:0.74rem;flex-shrink:0;margin-left:10px;">${new Date(h.playedAt).toLocaleString()}</span>
        </div>
      `).join('') || '<p style="opacity:0.6;font-size:0.84rem;">No matching plays.</p>';
    };
    renderHist();
    el.querySelector('#lf-hist-filter').oninput = (e) => renderHist(e.target.value);
  }, '720px');
}

// ── #248 Playlist Sorting UI ──
export function sortPlaylistTracks(tracks, mode = 'custom', dir = 'asc') {
  const list = [...tracks];
  if (mode === 'custom') return list;
  const mult = dir === 'desc' ? -1 : 1;
  list.sort((a, b) => {
    const str = (v) => String(v || '').toLowerCase();
    if (mode === 'title') return str(a.name || a.title).localeCompare(str(b.name || b.title)) * mult;
    if (mode === 'artist') return str(a.artist).localeCompare(str(b.artist)) * mult;
    if (mode === 'album') return str(a.album).localeCompare(str(b.album)) * mult;
    if (mode === 'duration') return ((Number(a.duration) || 0) - (Number(b.duration) || 0)) * mult;
    if (mode === 'dateAdded') return ((Number(a.addedAt) || 0) - (Number(b.addedAt) || 0)) * mult;
    if (mode === 'bpm') return ((Number(a.bpm) || 0) - (Number(b.bpm) || 0)) * mult;
    return 0;
  });
  return list;
}

function attachPlaylistSortBar() {
  const container = document.getElementById('playlist-view-container');
  if (!container) return;
  const obs = new MutationObserver(() => {
    if (container.classList.contains('hidden')) return;
    if (container.querySelector('#lf-pl-sort-bar')) return;
    const rows = container.querySelectorAll('.am-track-row, .am-playlist-track-row, [data-track-index]');
    if (rows.length < 2) return;
    const parent = rows[0].parentElement;
    if (!parent) return;

    const bar = document.createElement('div');
    bar.id = 'lf-pl-sort-bar';
    bar.className = 'lf-chip-bar';
    bar.innerHTML = `
      <span style="font-size:0.78rem;opacity:0.65;">Sort by:</span>
      <select id="lf-pl-sort-sel" class="lf-select" style="font-size:0.78rem;padding:5px 10px;">
        <option value="custom">Custom Order</option>
        <option value="title">Title</option>
        <option value="artist">Artist</option>
        <option value="duration">Duration</option>
      </select>
      <button class="lf-chip" id="lf-pl-transfer-btn" type="button">Move / Export</button>
    `;
    const originalOrder = Array.from(rows);
    bar.querySelector('#lf-pl-sort-sel').onchange = (e) => {
      const mode = e.target.value;
      const ordered = mode === 'custom'
        ? originalOrder
        : [...originalOrder].sort((a, b) => {
            const ta = (a.textContent || '').trim().toLowerCase();
            const tb = (b.textContent || '').trim().toLowerCase();
            if (mode === 'title') return ta.localeCompare(tb);
            if (mode === 'artist') {
              const aa = (a.querySelector('.am-track-artist, .artist')?.textContent || ta).toLowerCase();
              const ab = (b.querySelector('.am-track-artist, .artist')?.textContent || tb).toLowerCase();
              return aa.localeCompare(ab);
            }
            if (mode === 'duration') {
              const da = a.querySelector('.am-track-duration, .duration')?.textContent || '0:00';
              const db = b.querySelector('.am-track-duration, .duration')?.textContent || '0:00';
              return da.localeCompare(db);
            }
            return 0;
          });
      ordered.forEach((r) => parent.appendChild(r));
    };
    bar.querySelector('#lf-pl-transfer-btn').onclick = () => openPlaylistTransferModal();
    parent.parentElement?.insertBefore(bar, parent);
  });
  obs.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

// ── #306 Search Filters (Filters icon button -> Solarium LiquidGlassMenuView dropdown) ──
function initSearchFilters() {
  const page = document.getElementById('page-listen');
  if (!page || page.querySelector('#lf-search-filter-btn')) return;
  const input = document.getElementById('catalog-search');
  if (!input) return;

  const filters = [
    { id: 'all', label: 'All Results' },
    { id: 'clean', label: 'Clean Only' },
    { id: 'explicit', label: 'Explicit' },
    { id: 'synced', label: 'Synced Lyrics' },
    { id: 'lossless', label: 'Lossless' },
    { id: 'short', label: 'Under 3 min' },
  ];
  let active = 'all';
  let activeMenu = null;

  const applyFilter = () => {
    const items = page.querySelectorAll('.am-song-row, .am-search-result-item, .am-track-row, .am-result-card');
    items.forEach((el) => {
      if (active === 'all') { el.style.display = ''; return; }
      const txt = (el.textContent || '').toLowerCase();
      const hasExplicit = Boolean(el.querySelector('.am-explicit-badge, [data-explicit="true"]') || /\bexplicit\b/.test(txt));
      if (active === 'clean') el.style.display = hasExplicit ? 'none' : '';
      else if (active === 'explicit') el.style.display = hasExplicit ? '' : 'none';
      else if (active === 'synced') el.style.display = txt.includes('lyrics') || el.dataset.hasLyrics === 'true' ? '' : '';
      else if (active === 'lossless') el.style.display = '';
      else if (active === 'short') {
        const m = txt.match(/\b([0-2]):[0-5]\d\b/);
        el.style.display = m ? '' : 'none';
      }
    });
  };

  const wrap = document.createElement('div');
  wrap.className = 'lf-chip-bar';
  wrap.style.justifyContent = 'flex-end';

  const btn = document.createElement('button');
  btn.id = 'lf-search-filter-btn';
  btn.type = 'button';
  btn.className = 'lf-chip';
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.style.display = 'inline-flex';
  btn.style.alignItems = 'center';
  btn.style.gap = '6px';

  const renderBtn = () => {
    const current = filters.find((f) => f.id === active) || filters[0];
    btn.classList.toggle('active', active !== 'all');
    btn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/>
      </svg>
      <span>${escapeHTML(active === 'all' ? 'Filters' : current.label)}</span>
    `;
  };
  renderBtn();

  btn.onclick = (e) => {
    e.stopPropagation();
    if (activeMenu && activeMenu.state === 'open') {
      activeMenu.close().then(() => activeMenu?.destroy());
      activeMenu = null;
      return;
    }
    const isLight = document.documentElement.getAttribute('data-theme') === 'light-mode';
    const menuItems = filters.map((f) => ({
      label: f.id === active ? `✓ ${f.label}` : f.label,
      checked: f.id === active,
      onSelect: () => {
        active = f.id;
        renderBtn();
        applyFilter();
      },
    }));
    const menu = new LiquidGlassMenuView(btn, {
      items: menuItems,
      theme: isLight ? 'light' : 'dark',
      width: 200,
      trigger: 'manual',
      placement: 'bottom-end',
      deferGlass: true,
      onCapture: (ctx, bounds) => capturePreviewBackdrop(ctx, bounds, { blurPx: 12 }),
      onOpen: () => {
        btn.setAttribute('aria-expanded', 'true');
        if (menu._menu) menu._menu.style.setProperty('--menuview-z', '99999');
        if (menu._shade) menu._shade.style.setProperty('--menuview-z', '99999');
      },
      onClose: () => {
        btn.setAttribute('aria-expanded', 'false');
        if (activeMenu === menu) activeMenu = null;
        menu.destroy();
      },
    });
    activeMenu = menu;
    menu.open();
  };

  wrap.appendChild(btn);
  const anchor = input.closest('.am-search-bar-wrap, .am-search-header, form') || input.parentElement;
  anchor?.insertAdjacentElement('afterend', wrap);

  const obs = new MutationObserver(() => { if (active !== 'all') applyFilter(); });
  obs.observe(page, { childList: true, subtree: true });
}

// ── #335 Album Version Switcher ──
function initAlbumVersionSwitcher() {
  const container = document.getElementById('album-view-container');
  if (!container) return;
  const obs = new MutationObserver(() => {
    if (container.classList.contains('hidden')) return;
    if (container.querySelector('#lf-album-versions-btn')) return;
    const heading = container.querySelector('h1, .am-album-title');
    if (!heading || !heading.textContent.trim()) return;

    const btn = document.createElement('button');
    btn.id = 'lf-album-versions-btn';
    btn.type = 'button';
    btn.className = 'lf-chip';
    btn.style.marginTop = '14px';
    btn.style.width = 'auto';
    btn.textContent = 'Other Versions / Editions';
    btn.onclick = async () => {
      const title = heading.textContent.trim().replace(/\s*\((Deluxe|Clean|Explicit|Remastered|Standard).*?\)/gi, '');
      const artist = container.querySelector('.am-album-artist, .am-artist-link')?.textContent?.trim() || '';
      const q = `${title} ${artist}`.trim();
      openGlassModal(`Editions of ${title}`, async (el, close) => {
        el.innerHTML = '<p style="opacity:0.7;">Searching catalog editions...</p>';
        try {
          const res = await fetch(`https://itunes.apple.com/search?entity=album&limit=10&term=${encodeURIComponent(q)}`);
          const data = await res.json();
          const albums = (data.results || []).filter((a) => a.collectionId && a.collectionName);
          if (!albums.length) {
            el.innerHTML = '<p style="opacity:0.7;">No alternate editions found.</p>';
            return;
          }
          el.innerHTML = albums.map((a) => `
            <button type="button" data-id="${a.collectionId}" data-name="${escapeHTML(a.collectionName)}" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px;border-radius:12px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);color:#fff;cursor:pointer;margin-bottom:8px;">
              <img src="${escapeHTML(a.artworkUrl100 || '')}" width="44" height="44" style="border-radius:8px;object-fit:cover;" />
              <div style="min-width:0;flex:1;">
                <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(a.collectionName)}</div>
                <div style="font-size:0.78rem;opacity:0.65;">${escapeHTML(a.artistName)} • ${a.trackCount || '?'} tracks • ${a.collectionExplicitness === 'explicit' ? 'Explicit' : 'Standard'}</div>
              </div>
            </button>
          `).join('');
          el.querySelectorAll('button[data-id]').forEach((b) => {
            b.onclick = () => {
              const id = b.dataset.id;
              const slug = (b.dataset.name || 'album').toLowerCase().replace(/[^a-z0-9]+/g, '-');
              close();
              window.history.pushState({}, '', `/album/${slug}/${id}`);
              window.dispatchEvent(new PopStateEvent('popstate'));
            };
          });
        } catch {
          el.innerHTML = '<p style="opacity:0.7;">Failed to load editions.</p>';
        }
      }, '520px');
    };
    const bottomTarget = container.querySelector('.am-album-footer') || container.querySelector('.am-album-tracks');
    if (bottomTarget && bottomTarget.classList.contains('am-album-footer')) {
      bottomTarget.appendChild(btn);
    } else if (bottomTarget) {
      bottomTarget.insertAdjacentElement('afterend', btn);
    } else {
      container.appendChild(btn);
    }
  });
  obs.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

// ── #452 Performance Overlay (Ctrl+Shift+P) ──
let perfRaf = 0;
let perfEl = null;
export function togglePerfOverlay(force) {
  const show = typeof force === 'boolean' ? force : !perfEl;
  if (!show) {
    cancelAnimationFrame(perfRaf);
    perfRaf = 0;
    perfEl?.remove();
    perfEl = null;
    return false;
  }
  if (perfEl) return true;
  perfEl = document.createElement('div');
  perfEl.id = 'lf-perf-overlay';
  document.body.appendChild(perfEl);

  let frames = 0;
  let last = performance.now();
  let fps = 60;
  const tick = (now) => {
    frames += 1;
    if (now - last >= 500) {
      fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
      const mem = performance.memory
        ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB`
        : 'N/A';
      const iframe = document.getElementById('player-drawer-iframe');
      let p = window.lyricsflowPlayer;
      try { if (!p) p = iframe?.contentWindow?.lyricsflowPlayer; } catch { /* ignore */ }
      const lat = p?.audioContext ? `${Math.round(((p.audioContext.baseLatency || 0) + (p.audioContext.outputLatency || 0)) * 1000)} ms` : '—';
      const buf = p?.audio?.buffered?.length ? `${p.audio.buffered.end(p.audio.buffered.length - 1).toFixed(1)}s` : '—';
      const lufs = p?.loudnessNormalization ? `${p._currentLufs.toFixed(1)} LUFS` : 'Off';
      perfEl.innerHTML = `
        <div style="color:#fa2d48;font-weight:700;margin-bottom:2px;">LyricsFlow Perf</div>
        <div>FPS: <strong>${fps}</strong></div>
        <div>Heap: ${mem}</div>
        <div>Audio Latency: ${lat}</div>
        <div>Buffered: ${buf}</div>
        <div>Norm: ${lufs}</div>
      `;
    }
    perfRaf = requestAnimationFrame(tick);
  };
  perfRaf = requestAnimationFrame(tick);
  return true;
}

// ── #479 Multiple Local Profiles ──
export function openProfilesModal() {
  const loadProfiles = () => {
    try { return JSON.parse(localStorage.getItem(PROFILES_KEY) || '{}'); } catch { return {}; }
  };
  const active = localStorage.getItem(ACTIVE_PROFILE_KEY) || 'Default';
  const snapshotCurrent = (profiles, name) => {
    profiles[name] = {
      settings: localStorage.getItem('lyricsflow_settings'),
      userProfile: localStorage.getItem('lyricsflow_user_profile'),
      history: localStorage.getItem(HISTORY_KEY),
      savedAt: Date.now(),
    };
  };

  openGlassModal('Local Profiles', (el) => {
    const render = () => {
      const profiles = loadProfiles();
      if (!profiles[active]) snapshotCurrent(profiles, active);
      const names = Object.keys(profiles);
      el.innerHTML = `
        <p style="margin:0 0 12px;font-size:0.84rem;opacity:0.75;">Switch between local profiles to keep settings, history, and stats separate on a shared device.</p>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
          ${names.map((n) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-radius:12px;background:rgba(255,255,255,0.06);border:1px solid ${n === active ? '#fa2d48' : 'rgba(255,255,255,0.1)'};">
              <span style="font-weight:600;">${escapeHTML(n)} ${n === active ? '<span style="color:#fa2d48;font-size:0.75rem;">(Active)</span>' : ''}</span>
              <div style="display:flex;gap:6px;">
                ${n !== active ? `<button class="lf-btn lf-prof-switch" data-name="${escapeHTML(n)}" style="padding:4px 10px;font-size:0.78rem;">Switch</button>` : ''}
                ${n !== 'Default' && n !== active ? `<button class="lf-btn lf-prof-del" data-name="${escapeHTML(n)}" style="padding:4px 10px;font-size:0.78rem;opacity:0.75;">Delete</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;gap:8px;">
          <input id="lf-new-prof" class="lf-input" placeholder="New profile name" style="flex:1;" />
          <button id="lf-add-prof" class="lf-btn lf-btn-accent">Create</button>
        </div>
      `;

      el.querySelectorAll('.lf-prof-switch').forEach((b) => {
        b.onclick = () => {
          const target = b.dataset.name;
          const p = loadProfiles();
          snapshotCurrent(p, localStorage.getItem(ACTIVE_PROFILE_KEY) || 'Default');
          const next = p[target] || {};
          if (next.settings != null) localStorage.setItem('lyricsflow_settings', next.settings);
          else localStorage.removeItem('lyricsflow_settings');
          if (next.userProfile != null) localStorage.setItem('lyricsflow_user_profile', next.userProfile);
          else localStorage.removeItem('lyricsflow_user_profile');
          if (next.history != null) localStorage.setItem(HISTORY_KEY, next.history);
          else localStorage.removeItem(HISTORY_KEY);
          localStorage.setItem(PROFILES_KEY, JSON.stringify(p));
          localStorage.setItem(ACTIVE_PROFILE_KEY, target);
          location.reload();
        };
      });
      el.querySelectorAll('.lf-prof-del').forEach((b) => {
        b.onclick = () => {
          const p = loadProfiles();
          delete p[b.dataset.name];
          localStorage.setItem(PROFILES_KEY, JSON.stringify(p));
          render();
        };
      });
      el.querySelector('#lf-add-prof').onclick = () => {
        const name = el.querySelector('#lf-new-prof').value.trim();
        if (!name) return;
        const p = loadProfiles();
        if (!p[name]) p[name] = { savedAt: Date.now() };
        localStorage.setItem(PROFILES_KEY, JSON.stringify(p));
        render();
      };
    };
    render();
  }, '460px');
}

// ── #488 Terms, Privacy Policy & AGPL-3.0 License Viewer ──
export function openLegalModal() {
  openGlassModal('Legal, Privacy & License', (el) => {
    el.innerHTML = `
      <div class="lf-chip-bar" style="margin-top:0;">
        <button class="lf-chip active" data-tab="license">AGPL-3.0 License</button>
        <button class="lf-chip" data-tab="privacy">Privacy Policy</button>
        <button class="lf-chip" data-tab="terms">Terms of Use</button>
      </div>
      <div id="lf-legal-body" style="font-size:0.84rem;line-height:1.65;opacity:0.88;"></div>
    `;
    const body = el.querySelector('#lf-legal-body');
    const docs = {
      license: `<p><strong>GNU Affero General Public License v3.0 (AGPL-3.0)</strong></p>
        <p>LyricsFlow is free and open-source software licensed under the AGPL-3.0. You are free to run, study, share, and modify the software. If you modify this program and let users interact with it remotely through a computer network, your version must provide those users an opportunity to receive the Corresponding Source.</p>
        <p>Includes components derived from <strong>yourLyrics</strong> (Solarium Liquid Glass) and <strong>Glasmio</strong> (iOS 27 navigation glass &amp; tab bar tokens/physics), subject to their respective open-source licenses.</p>`,
      privacy: `<p><strong>Privacy Policy</strong></p>
        <p>Your settings, local playlists, EQ presets, and listening history are stored locally on your device in <code>localStorage</code> / <code>IndexedDB</code>. LyricsFlow requests track metadata, artwork, and synchronized lyrics from configured providers only when you search or play media. Discord Rich Presence is optional and can be toggled off anytime in Settings.</p>`,
      terms: `<p><strong>Terms of Use</strong></p>
        <p>LyricsFlow is provided "as is", without warranty of any kind. Users are responsible for complying with applicable copyright laws and third-party provider terms when streaming or importing lyrics and audio.</p>`,
    };
    const show = (k) => { body.innerHTML = docs[k]; };
    show('license');
    el.querySelectorAll('.lf-chip').forEach((b) => {
      b.onclick = () => {
        el.querySelectorAll('.lf-chip').forEach((c) => c.classList.remove('active'));
        b.classList.add('active');
        show(b.dataset.tab);
      };
    });
  }, '580px');
}

// ── #163 Cast Picker Helper ──
export async function openCastPicker() {
  const iframe = document.getElementById('player-drawer-iframe');
  let p = window.lyricsflowPlayer;
  try { if (!p) p = iframe?.contentWindow?.lyricsflowPlayer; } catch { /* ignore */ }
  if (!p?.openCastPicker) {
    showToast('Start playing a track first to cast via AirPlay or Chromecast.');
    return;
  }
  const res = await p.openCastPicker();
  if (!res.ok) showToast(res.reason || 'Cast unavailable.');
}

// ── #458 Relative Asset Path Guard on Deep Routes ──
function fixRelativeAssetPaths() {
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  document.querySelectorAll('img[src="favicon.svg"]').forEach((img) => {
    img.setAttribute('src', '/favicon.svg');
  });
}

// ── Boot ──
function initFeatureSuite() {
  injectGlobalEnhancementStyles();
  fixRelativeAssetPaths();
  initDesktopAppBanner();
  initLinkResolverHook();
  attachPlaylistSortBar();
  initSearchFilters();
  initAlbumVersionSwitcher();

  // Ctrl+Shift+P toggles Performance Overlay (#452)
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      const on = togglePerfOverlay();
      showToast(on ? 'Performance overlay enabled' : 'Performance overlay hidden');
    }
  });

  // Listen for track play events posted by yourLyrics bridge
  window.addEventListener('message', (e) => {
    const d = e?.data;
    if (d && (d.action === 'nowPlayingUpdate' || d.type === 'trackChanged') && d.track) {
      recordPlayHistory(d.track);
    }
  });

  window.lyricsflowFeatures = {
    showQRCodeModal,
    resolveExternalMusicLink,
    openPlaylistTransferModal,
    openHistoryAndStatsModal,
    recordPlayHistory,
    getPlayHistory,
    sortPlaylistTracks,
    togglePerfOverlay,
    openProfilesModal,
    openLegalModal,
    openCastPicker,
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initFeatureSuite, { once: true });
} else {
  initFeatureSuite();
}
