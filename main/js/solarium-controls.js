/**
 * Real Solarium WebGL2 LiquidGlass controller for LyricsFlow main-page controls.
 * Mirrors lf-dismiss-btn.is-solarium-glass (createMenuMaterial('regular'), qtOptics: false)
 * and reuses capturePreviewBackdrop from preview-player.js.
 *
 * Modes (via settings.liquidGlassMode -> document.documentElement[data-liquid-glass]):
 *   - "off":  disposes all managed Solarium glass instances
 *   - "semi": mounts only on dropdowns / menus / glass modals
 *   - "full": mounts on semi elements + main-page action buttons (3-dots, circle/pill buttons, etc.)
 *             Strictly excludes tab bar, preview player, player drawer, sidebar, and window controls.
 */
import { LiquidGlassView, createMenuMaterial } from '../vendor/yourlyrics/src/renderer/solarium/index.js';
import { capturePreviewBackdrop } from './preview-player.js';

const EXCLUDED_ANCESTOR_SELECTOR = [
  '.am-solarium-nav-dock',
  '#mobile-bottom-nav',
  '.am-mob-nav',
  '#am-mob-nav',
  '.am-preview-mini-player',
  '.am-preview-player-bar',
  '#preview-player-bar',
  '#player-drawer',
  '.electron-window-controls',
  '.am-sidebar',
].join(',');

const SEMI_SELECTOR = [
  '.aero-menu',
  '.am-glass-modal-card',
  '.am-dropdown-menu',
  '.am-apple-search-input-wrapper',
].join(',');

const FULL_BUTTON_SELECTOR = [
  '.am-album-play-pill-btn',
  '.am-artist-play-circle-btn',
  '.am-artist-hero-play-btn',
  '.am-song-more-btn',
  '.am-song-more-btn-am',
  '.am-card-3dots-btn',
  '.am-fav-row-more',
  '.am-album-glass-circle-btn',
  '.am-artist-circle-btn',
  '.am-artist-icon-round-btn',
  '.am-artist-top-pill-btn',
  '.am-artist-mob-nav-btn.back-btn',
  '.am-artist-mob-nav-right',
  '.am-album-mob-nav-btn.back-btn',
  '.am-album-mob-nav-right',
  '.am-artist-latest-add-btn',
  '.am-playlist-circle-icon-btn',
  '.am-back-btn',
  '.am-shelf-arrow-btn',
  '.am-new-arrow',
  '.am-hub-pill-btn',
  '.lf-chip',
  '.am-home-tuner-btn',
  '.am-search-scope-btn.is-active',
  '.am-mfy-btn',
  '.am-powerswoosh-play-btn',
  '.am-home-square-play-btn',
  '.am-new-play-pill',
  '.am-new-card-play',
  '.am-album-editorial-more-btn',
  '.am-song-view-full-lyrics-btn',
  '.am-empty-state-btn',
  '.am-pill-primary-btn',
  '.am-start-btn',
  '.am-clear-btn',
  '.am-text-action-btn',
  '.am-playlist-card-play-hover',
  '.playlist-delete-btn',
  '.am-recent-search-remove',
  '.lf-dl-btn',
  '.lf-dl-format-btn',
  '.lf-dl-track-btn',
  '.lf-dl-item-btn',
].join(',');

const PRIMARY_WHITE_SELECTOR = '.am-album-play-pill-btn, .am-artist-play-circle-btn, .am-artist-hero-play-btn';
const HOVER_ONLY_SELECTOR = [
  '.am-card-3dots-btn',
  '.am-song-more-btn',
  '.am-song-more-btn-am',
  '.am-fav-row-more',
  '.am-shelf-arrow-btn',
  '.am-playlist-card-play-hover',
  '.playlist-delete-btn',
  '.am-recent-search-remove',
  '.am-new-card-play',
  '.am-home-square-play-btn',
].join(', ');

const mountedMap = new Map(); // HTMLElement -> { glass, isButton, restorePosition }
let intersectionObserver = null;
let mutationObserver = null;
let initialized = false;
let currentMode = 'full';
let scanTimer = null;
let drawTimer = null;

function isElectronEnv() {
  return document.documentElement.classList.contains('is-electron') || Boolean(window.electronAPI);
}

function getMaxContexts() {
  return isElectronEnv() ? 120 : 40;
}

function readModeFromSettings() {
  const attr = document.documentElement.getAttribute('data-liquid-glass');
  if (attr === 'off' || attr === 'semi' || attr === 'full') return attr;
  try {
    const saved = JSON.parse(localStorage.getItem('lyricsflow_settings') || '{}');
    const raw = String(saved.liquidGlassMode || 'Full (All Buttons & Elements)');
    if (raw.startsWith('Off')) return 'off';
    if (raw.startsWith('Semi')) return 'semi';
  } catch (_) {}
  return 'full';
}

function isDarkTheme() {
  const t = document.documentElement.getAttribute('data-theme') || document.body?.getAttribute('data-theme') || '';
  return t !== 'light-mode';
}

function createControlMaterial(isPrimaryWhite = false) {
  const baseMaterial = createMenuMaterial('regular');
  const material = Object.assign(Object.create(Object.getPrototypeOf(baseMaterial)), baseMaterial);
  const resolveTint = baseMaterial.resolveTint.bind(baseMaterial);
  const resolveTone = baseMaterial.resolveBackdropTone.bind(baseMaterial);
  const resolveOptics = baseMaterial.resolveOptics.bind(baseMaterial);
  material.resolveOptics = (_dark, geometry) => resolveOptics(isPrimaryWhite ? false : isDarkTheme(), {
    ...geometry,
    qtOptics: false,
  });
  material.resolveBackdropTone = () => resolveTone(isPrimaryWhite ? false : isDarkTheme());
  material.resolveTint = isPrimaryWhite
    ? () => [1, 1, 1, 0.82]
    : () => resolveTint(isDarkTheme());
  if (isPrimaryWhite) material.tintColor = () => [1, 1, 1, 0.82];
  return material;
}

function isElementHidden(el) {
  if (!el || !el.isConnected) return true;
  if (el.closest('.hidden, [hidden]')) return true;
  const page = el.closest('.am-page');
  if (page && !page.classList.contains('active')) return true;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return true;
  if (cs.position !== 'fixed' && el.offsetParent === null) return true;
  return false;
}

function isExcluded(el) {
  if (!el || !(el instanceof HTMLElement)) return true;
  if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return true;
  if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return true;
  if (el.classList.contains('is-solarium-glass') && !el.classList.contains('lf-solarium-managed')) return true;
  if (el._solariumGlass && !mountedMap.has(el)) return true;
  return false;
}

function computeCornerRadius(el, rect) {
  const cs = getComputedStyle(el);
  const raw = cs.borderTopLeftRadius || '';
  const minDim = Math.max(12, Math.min(rect.width || 32, rect.height || 32));
  if (raw.includes('%')) {
    const pct = parseFloat(raw);
    if (pct >= 45) return Math.ceil(minDim / 2);
  }
  const px = parseFloat(raw);
  if (!Number.isNaN(px) && px > 0) {
    return Math.min(Math.ceil(minDim / 2), Math.round(px));
  }
  return Math.ceil(minDim / 2);
}

function unmountElement(el) {
  const entry = mountedMap.get(el);
  if (!entry) return;
  try {
    entry.glass?.dispose?.();
  } catch (_) {}
  try {
    entry.glass?.element?.remove?.();
  } catch (_) {}
  el.classList.remove('is-solarium-glass', 'lf-solarium-managed');
  if (entry.restorePosition) {
    el.style.position = '';
  }
  mountedMap.delete(el);
}

function unmountAll() {
  for (const el of [...mountedMap.keys()]) {
    unmountElement(el);
  }
}

function pruneHidden() {
  for (const [el, entry] of [...mountedMap]) {
    if (
      isElementHidden(el) ||
      currentMode === 'off' ||
      (entry.isButton && (currentMode !== 'full' || !el.matches(FULL_BUTTON_SELECTOR)))
    ) {
      unmountElement(el);
    }
  }
}

function evictOneIfFull() {
  pruneHidden();
  const max = getMaxContexts();
  if (mountedMap.size < max) return true;
  // Evict hover-only unhovered entries first
  for (const [el] of mountedMap) {
    if (el.matches(HOVER_ONLY_SELECTOR) && !el.matches(':hover')) {
      unmountElement(el);
      if (mountedMap.size < max) return true;
    }
  }
  // FIFO fallback: evict oldest non-primary entry in our managed pool (never touching window controls/preview player)
  for (const [el] of mountedMap) {
    if (!el.matches(PRIMARY_WHITE_SELECTOR)) {
      unmountElement(el);
      if (mountedMap.size < max) return true;
    }
  }
  const oldest = mountedMap.keys().next().value;
  if (oldest) unmountElement(oldest);
  return mountedMap.size < max;
}

function mountElement(el, isButton) {
  if (currentMode === 'off') return;
  if (isButton && currentMode !== 'full') return;
  if (mountedMap.has(el) || isExcluded(el) || isElementHidden(el)) return;
  if (document.hidden || document.body.classList.contains('player-drawer-open')) return;

  const rect = el.getBoundingClientRect();
  if (rect.width < 12 || rect.height < 12) return;
  const cs = getComputedStyle(el);
  if (el.matches(HOVER_ONLY_SELECTOR) && parseFloat(cs.opacity || '1') < 0.08 && !el.matches(':hover')) {
    return;
  }

  if (!evictOneIfFull()) return;

  let restorePosition = false;
  if (cs.position === 'static') {
    el.style.position = 'relative';
    restorePosition = true;
  }

  try {
    const isPrimaryWhite = el.matches(PRIMARY_WHITE_SELECTOR);
    const radius = computeCornerRadius(el, rect);
    const glass = new LiquidGlassView(createControlMaterial(isPrimaryWhite), {
      onCapture: capturePreviewBackdrop,
      cornerRadius: radius,
      interactive: isButton,
      pressTransformTarget: isButton ? el : null,
      pressScaleAmount: isButton ? 0.08 : 0,
      pressInflate: 0,
    });

    if (!glass.renderer) {
      glass.dispose?.();
      if (restorePosition) el.style.position = '';
      return;
    }

    el.classList.add('is-solarium-glass', 'lf-solarium-managed');
    glass.element.className = 'solarium-control__glass';
    Object.assign(glass.element.style, {
      position: 'absolute',
      inset: '0',
      borderRadius: `${radius}px`,
      zIndex: '-1',
      pointerEvents: 'none',
    });
    glass.element.setAttribute('aria-hidden', 'true');
    el.prepend(glass.element);
    glass.requestDraw();
    requestAnimationFrame(() => glass.requestDraw());

    mountedMap.set(el, { glass, isButton, restorePosition });
  } catch (err) {
    el.classList.remove('is-solarium-glass', 'lf-solarium-managed');
    if (restorePosition) el.style.position = '';
    console.warn('[Solarium Controls] Failed to mount glass:', err);
  }
}

function getTargetElements() {
  const results = [];
  if (currentMode === 'off') return results;

  document.querySelectorAll(SEMI_SELECTOR).forEach((el) => {
    if (!isExcluded(el)) results.push({ el, isButton: false });
  });

  if (currentMode === 'full') {
    const mainEl = document.querySelector('.am-main') || document;
    mainEl.querySelectorAll(FULL_BUTTON_SELECTOR).forEach((el) => {
      if (!isExcluded(el)) results.push({ el, isButton: true });
    });
  }
  return results;
}

function scanAndSync() {
  pruneHidden();
  if (currentMode === 'off') return;

  const targets = getTargetElements();
  for (const { el, isButton } of targets) {
    if (mountedMap.has(el)) continue;
    if (el.matches(HOVER_ONLY_SELECTOR)) {
      // Mounted lazily on pointerenter/focusin to preserve WebGL contexts
      continue;
    }
    if (intersectionObserver) {
      intersectionObserver.observe(el);
    } else {
      mountElement(el, isButton);
    }
  }
}

function scheduleScan() {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    scanTimer = null;
    scanAndSync();
  }, 80);
}

function redrawAll() {
  if (document.hidden || currentMode === 'off') return;
  if (document.body.classList.contains('player-drawer-open')) return;
  for (const [el, entry] of [...mountedMap]) {
    if (!el.isConnected) {
      unmountElement(el);
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const nextR = computeCornerRadius(el, r);
    if (typeof entry.glass.setCornerRadius === 'function') {
      entry.glass.setCornerRadius(nextR);
    } else {
      entry.glass.cornerRadius = nextR;
    }
    entry.glass.element.style.borderRadius = `${nextR}px`;
    entry.glass.requestDraw();
  }
}

function handlePointerEnter(e) {
  if (currentMode !== 'full') return;
  const target = e.target?.closest?.(HOVER_ONLY_SELECTOR);
  if (!target || isExcluded(target)) return;
  if (!target.closest('.am-main')) return;
  if (!mountedMap.has(target)) {
    mountElement(target, true);
  }
}

function syncMode(explicitMode = null) {
  const next = explicitMode || readModeFromSettings();
  document.documentElement.setAttribute('data-liquid-glass', next);
  if (next === currentMode && initialized) {
    scheduleScan();
    return;
  }
  currentMode = next;
  if (currentMode === 'off') {
    unmountAll();
  } else {
    scanAndSync();
  }
}

export function initSolariumControls() {
  if (initialized) {
    syncMode();
    return;
  }

  currentMode = readModeFromSettings();
  document.documentElement.setAttribute('data-liquid-glass', currentMode);

  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (entry.isIntersecting && !isElementHidden(el)) {
          const isButton = el.matches(FULL_BUTTON_SELECTOR);
          mountElement(el, isButton);
        } else if (mountedMap.has(el)) {
          unmountElement(el);
        }
      }
    }, { rootMargin: '0px' });
  }

  mutationObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'attributes') {
        if (m.attributeName === 'data-liquid-glass') {
          syncMode(document.documentElement.getAttribute('data-liquid-glass'));
          return;
        }
        if (m.attributeName === 'data-theme') {
          redrawAll();
          return;
        }
      }
    }
    pruneHidden();
    scheduleScan();
  });

  mutationObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-liquid-glass', 'data-theme'],
  });
  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'hidden'],
  });

  document.addEventListener('pointerenter', handlePointerEnter, true);
  document.addEventListener('focusin', handlePointerEnter, true);

  const mainEl = document.querySelector('.am-main');
  if (mainEl) mainEl.addEventListener('scroll', () => requestAnimationFrame(redrawAll), { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(redrawAll), { passive: true });
  window.addEventListener('am-theme-change', () => requestAnimationFrame(redrawAll));
  window.addEventListener('lyricsflow-settings-changed', () => {
    try {
      const saved = JSON.parse(localStorage.getItem('lyricsflow_settings') || '{}');
      const raw = String(saved.liquidGlassMode || 'Full (All Buttons & Elements)');
      syncMode(raw.startsWith('Off') ? 'off' : raw.startsWith('Semi') ? 'semi' : 'full');
    } catch (_) {
      syncMode();
    }
  });

  drawTimer = setInterval(redrawAll, 250);
  window.__lyricsflowSyncSolarium = syncMode;
  initialized = true;
  scheduleScan();
}
