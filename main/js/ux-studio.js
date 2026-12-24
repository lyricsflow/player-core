/**
 * LyricsFlow — UX Studio (#63, #65, #68, #70, #72, #74)
 * - #63 Seamless static-to-animated artwork crossfade
 * - #65 Desktop Lyrics Overlay bridge helper
 * - #68 Theme Studio (accent, blur, glass surface)
 * - #70 View Transitions API helper
 * - #72 Global Ctrl+K / Cmd+K Command Palette
 * - #74 Compact / Dense Library view toggle
 */

import { showToast } from './toast.js';
import { escapeHTML } from './security-utils.js';

const THEME_STORAGE_KEY = 'lyricsflow_theme_studio';
const COMPACT_KEY = 'lyricsflow_compact_library';

// ── #70 View Transitions API ──
export function runViewTransition(updateDomFn) {
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (typeof document.startViewTransition === 'function' && !prefersReduced) {
    return document.startViewTransition(() => updateDomFn());
  }
  updateDomFn();
  return null;
}

// ── #63 Seamless static-to-animated art crossfade ──
export function crossfadeStaticToAnimatedArt(videoEl, staticImgEl) {
  if (!videoEl) return;
  videoEl.style.opacity = '0';
  videoEl.style.transition = 'opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)';
  const reveal = () => {
    requestAnimationFrame(() => {
      videoEl.style.opacity = '1';
      if (staticImgEl) {
        staticImgEl.style.transition = 'opacity 420ms ease';
        staticImgEl.style.opacity = '0';
      }
    });
  };
  if (videoEl.readyState >= 2) reveal();
  else videoEl.addEventListener('playing', reveal, { once: true });
}

// ── #74 Compact / Dense Library Toggle ──
export function setCompactLibrary(enabled) {
  const on = Boolean(enabled);
  document.documentElement.classList.toggle('lf-compact-library', on);
  try {
    localStorage.setItem(COMPACT_KEY, on ? '1' : '0');
  } catch {}
}

export function toggleCompactLibrary() {
  const next = !document.documentElement.classList.contains('lf-compact-library');
  setCompactLibrary(next);
  showToast(`Compact Library ${next ? 'Enabled' : 'Disabled'}`, 'info');
  return next;
}

// ── #68 Theme Studio ──
export function applyCustomTheme(theme) {
  if (!theme) return;
  const root = document.documentElement;
  if (theme.accent) root.style.setProperty('--accent-color', theme.accent);
  if (theme.blurPx !== undefined) root.style.setProperty('--lf-glass-blur', `${Number(theme.blurPx)}px`);
  if (theme.surfaceAlpha !== undefined) root.style.setProperty('--lf-surface-alpha', String(theme.surfaceAlpha));
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {}
}

export function openThemeStudioModal() {
  document.getElementById('lf-theme-studio-overlay')?.remove();
  let current = { accent: '#fa243c', blurPx: 24, surfaceAlpha: 0.72 };
  try {
    const saved = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) || 'null');
    if (saved) current = { ...current, ...saved };
  } catch {}

  const overlay = document.createElement('div');
  overlay.id = 'lf-theme-studio-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,0.58);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="width:min(420px,94vw);background:rgba(24,24,29,0.95);border:1px solid rgba(255,255,255,0.12);border-radius:18px;padding:22px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.55);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <h3 style="margin:0;font-size:17px;">Theme Studio</h3>
        <button id="lf-ts-close" style="background:none;border:none;color:#aaa;font-size:20px;cursor:pointer;">&times;</button>
      </div>
      <div style="display:grid;gap:14px;font-size:13px;">
        <label style="display:flex;justify-content:space-between;align-items:center;">Accent Color<input id="lf-ts-accent" type="color" value="${escapeHTML(current.accent)}" style="width:44px;height:30px;border:none;background:none;cursor:pointer;"></label>
        <label style="display:grid;gap:6px;">Glass Blur (<span id="lf-ts-blur-val">${current.blurPx}px</span>)<input id="lf-ts-blur" type="range" min="0" max="48" value="${current.blurPx}"></label>
        <label style="display:grid;gap:6px;">Surface Opacity (<span id="lf-ts-alpha-val">${current.surfaceAlpha}</span>)<input id="lf-ts-alpha" type="range" min="0.2" max="1" step="0.02" value="${current.surfaceAlpha}"></label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px;">
        <button id="lf-ts-reset" style="padding:8px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#fff;cursor:pointer;">Reset</button>
        <button id="lf-ts-done" style="padding:8px 16px;border-radius:10px;border:none;background:#fa243c;color:#fff;font-weight:600;cursor:pointer;">Done</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const sync = () => {
    const accent = overlay.querySelector('#lf-ts-accent')?.value || '#fa243c';
    const blurPx = Number(overlay.querySelector('#lf-ts-blur')?.value ?? 24);
    const surfaceAlpha = Number(overlay.querySelector('#lf-ts-alpha')?.value ?? 0.72);
    overlay.querySelector('#lf-ts-blur-val').textContent = `${blurPx}px`;
    overlay.querySelector('#lf-ts-alpha-val').textContent = String(surfaceAlpha);
    applyCustomTheme({ accent, blurPx, surfaceAlpha });
  };
  overlay.querySelector('#lf-ts-accent')?.addEventListener('input', sync);
  overlay.querySelector('#lf-ts-blur')?.addEventListener('input', sync);
  overlay.querySelector('#lf-ts-alpha')?.addEventListener('input', sync);
  overlay.querySelector('#lf-ts-reset')?.addEventListener('click', () => {
    applyCustomTheme({ accent: '#fa243c', blurPx: 24, surfaceAlpha: 0.72 });
    overlay.remove();
  });
  overlay.querySelector('#lf-ts-close')?.addEventListener('click', () => overlay.remove());
  overlay.querySelector('#lf-ts-done')?.addEventListener('click', () => overlay.remove());
}

// ── #72 Global Ctrl+K Command Palette ──
export function openCommandPalette() {
  document.getElementById('lf-cmd-palette')?.remove();
  const bridge = window.lyricsflow || window.wave;

  const actions = [
    { id: 'theme-studio', label: 'Open Theme Studio', hint: 'Customize accent & glass', run: () => openThemeStudioModal() },
    { id: 'compact-lib', label: 'Toggle Compact Library View', hint: 'Dense row layout', run: () => toggleCompactLibrary() },
    { id: 'local-import', label: 'Import Local Music Folder', hint: 'FLAC / MP3 / M4A', run: () => window.importLocalMusicFolder?.() },
    { id: 'lyrics-overlay', label: 'Toggle Desktop Lyrics Overlay', hint: 'Click-through bar', run: () => bridge?.toggleLyricsOverlay?.() },
    { id: 'spatial-hrtf', label: 'Toggle Spatial HRTF Audio', hint: 'Web Audio 3D panner', run: () => {
      if (window.audioPlayer?.setSpatialHrtf) {
        const next = !window.audioPlayer.spatialHrtf;
        window.audioPlayer.setSpatialHrtf(next);
        showToast(`Spatial HRTF ${next ? 'On' : 'Off'}`, 'info');
      }
    }},
  ];

  const overlay = document.createElement('div');
  overlay.id = 'lf-cmd-palette';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:10070;background:rgba(0,0,0,0.55);backdrop-filter:blur(14px);display:flex;align-items:flex-start;justify-content:center;padding-top:12vh;';
  overlay.innerHTML = `
    <div style="width:min(540px,94vw);background:rgba(22,22,28,0.96);border:1px solid rgba(255,255,255,0.14);border-radius:16px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,0.6);color:#fff;">
      <input id="lf-cmd-input" type="text" placeholder="Type a command... (Esc to close)" style="width:100%;box-sizing:border-box;padding:15px 18px;border:none;border-bottom:1px solid rgba(255,255,255,0.08);background:transparent;color:#fff;font-size:15px;outline:none;">
      <div id="lf-cmd-list" style="max-height:320px;overflow:auto;"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const input = overlay.querySelector('#lf-cmd-input');
  const list = overlay.querySelector('#lf-cmd-list');
  const render = (q = '') => {
    const query = q.trim().toLowerCase();
    const filtered = actions.filter((a) => !query || a.label.toLowerCase().includes(query) || a.hint.toLowerCase().includes(query));
    list.innerHTML = filtered
      .map(
        (a) =>
          `<button data-id="${a.id}" style="width:100%;display:flex;justify-content:space-between;align-items:center;padding:12px 18px;border:none;background:transparent;color:#fff;cursor:pointer;text-align:left;font-size:14px;"><span>${escapeHTML(a.label)}</span><span style="opacity:.5;font-size:12px;">${escapeHTML(a.hint)}</span></button>`
      )
      .join('');
    list.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = actions.find((x) => x.id === btn.dataset.id);
        overlay.remove();
        act?.run();
      });
    });
  };
  render();
  input?.focus();
  input?.addEventListener('input', () => render(input.value));
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') overlay.remove();
  });
}

// Auto-init saved theme, compact mode & Ctrl+K shortcut
if (typeof window !== 'undefined') {
  try {
    const savedTheme = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) || 'null');
    if (savedTheme) applyCustomTheme(savedTheme);
    if (localStorage.getItem(COMPACT_KEY) === '1') setCompactLibrary(true);
  } catch {}

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    }
  });

  window.runViewTransition = runViewTransition;
  window.crossfadeStaticToAnimatedArt = crossfadeStaticToAnimatedArt;
  window.toggleCompactLibrary = toggleCompactLibrary;
  window.openThemeStudioModal = openThemeStudioModal;
  window.openCommandPalette = openCommandPalette;
}
