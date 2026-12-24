/**
 * LyricsFlow — Album Preview Audio Player
 * Plays 30s audio previews from Apple Music album data JSON with a sleek mini player
 * at the bottom, MediaSession OS controls, and native AMLL icons.
 */

import { showToast } from './toast.js';
import { escapeHTML } from './security-utils.js';
import { t } from './i18n.js';
import { settingsManager } from './settings-manager.js';
import { parseAudioMetadata } from './metadata-parser.js';
import { recordPlaySession } from './taste-signals.js';
import {
  initPlayerButton,
  setPlayerIcon,
} from 'https://nurislamaibekuly.github.io/aeroui/src/components/player-button/player-button.js';
import {
  initSkipLabel,
  playSkip,
} from 'https://nurislamaibekuly.github.io/aeroui/src/components/skip-label/skip-label.js';
import {
  LiquidGlassView,
  createMenuMaterial,
} from '../vendor/yourlyrics/src/renderer/solarium/index.js';
import {
  LyricsView,
  parseLyrics,
} from '../vendor/yourlyrics/src/renderer/lyrics/index.js';
import { QueueView } from '../vendor/yourlyrics/src/renderer/ui/queue-view.js';
import {
  setProgress as setAeroProgress,
} from 'https://nurislamaibekuly.github.io/aeroui/src/components/progress/progress.js';

function createPreviewDarkPlatterMaterial() {
  // Exact same Solarium material as lyrics-pill.is-solarium-glass (qtOptics: false)
  const baseMaterial = createMenuMaterial('regular');
  const material = Object.assign(Object.create(Object.getPrototypeOf(baseMaterial)), baseMaterial);
  const resolveTint = baseMaterial.resolveTint.bind(baseMaterial);
  const resolveTone = baseMaterial.resolveBackdropTone.bind(baseMaterial);
  const resolveOptics = baseMaterial.resolveOptics.bind(baseMaterial);
  material.resolveOptics = (_dark, geometry) => resolveOptics(true, {
    ...geometry,
    qtOptics: false,
  });
  material.resolveBackdropTone = () => resolveTone(true);
  material.resolveTint = () => resolveTint(true);
  return material;
}

const _solariumCorsImageCache = new Map();

function getCorsSafeDrawableImage(imgEl) {
  if (!imgEl || !imgEl.complete || imgEl.naturalWidth <= 0) return null;
  const src = imgEl.currentSrc || imgEl.src;
  if (!src) return null;
  if (src.startsWith('data:') || src.startsWith('blob:') || imgEl.crossOrigin === 'anonymous') {
    return imgEl;
  }
  try {
    const parsed = new URL(src, window.location.href);
    if (parsed.origin === window.location.origin) return imgEl;
  } catch (_) {
    return null;
  }
  let cached = _solariumCorsImageCache.get(src);
  if (cached === undefined) {
    cached = new Image();
    cached.crossOrigin = 'anonymous';
    cached.onerror = () => _solariumCorsImageCache.set(src, null);
    cached.src = src;
    if (_solariumCorsImageCache.size > 160) {
      const oldestKey = _solariumCorsImageCache.keys().next().value;
      _solariumCorsImageCache.delete(oldestKey);
    }
    _solariumCorsImageCache.set(src, cached);
  }
  return cached && cached.complete && cached.naturalWidth > 0 ? cached : null;
}

function rectsIntersect(a, b) {
  return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
}

export function capturePreviewBackdrop(context, { captureLeft, captureTop, captureWidth, captureHeight }, { blurPx = 22 } = {}) {
  const captureRect = {
    left: captureLeft,
    top: captureTop,
    right: captureLeft + captureWidth,
    bottom: captureTop + captureHeight,
  };

  // Base page background (reacts to Apple Music album/artist canvas tinting)
  const contentEl = document.querySelector('.am-content');
  const contentBg = contentEl ? getComputedStyle(contentEl).backgroundColor : '';
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const baseBg = (contentBg && contentBg !== 'rgba(0, 0, 0, 0)' && contentBg !== 'transparent')
    ? contentBg
    : (bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent' ? bodyBg : '#0e0e11');
  context.save();
  context.fillStyle = baseBg;
  context.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
  context.restore();

  // Ambient background glows
  const glows = document.querySelectorAll('.am-bg-glow .am-glow');
  for (const glow of glows) {
    const rect = glow.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || !rectsIntersect(rect, captureRect)) continue;
    const style = getComputedStyle(glow);
    const bg = style.backgroundColor;
    if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') continue;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = Math.max(rect.width, rect.height) / 2;
    context.save();
    context.globalAlpha = Number.parseFloat(style.opacity) || 0.25;
    const grad = context.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = grad;
    context.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
    context.restore();
  }

  const contentRoot = document.querySelector('.am-content');
  if (contentRoot) {
    context.save();
    if (blurPx > 0) context.filter = `blur(${blurPx}px) saturate(1.25)`;

    // Composite visible cards/tiles/shelves/rows behind the preview bar
    const cards = contentRoot.querySelectorAll(
      '.am-album-alternate-shelves, .am-category-card, .am-media-card, .am-standard-media-card, .am-top-card, .am-song-row, .am-track-row, .am-album-play-pill-btn, .am-album-glass-circle-btn, .am-artist-song-card, .am-artist-latest-card, .glass-card, .am-hero-icon, .am-hub-pill-btn'
    );
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !rectsIntersect(rect, captureRect)) continue;
      const style = getComputedStyle(card);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const opacity = Number.parseFloat(style.opacity);
      if (!(opacity > 0.01)) continue;
      const bg = style.backgroundColor;
      if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') continue;
      const radius = Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2);
      context.save();
      context.globalAlpha = opacity;
      context.fillStyle = bg;
      context.beginPath();
      context.roundRect(rect.left, rect.top, rect.width, rect.height, radius);
      context.fill();
      context.restore();
    }

    // Composite visible artwork images behind the preview bar (CORS-safe so WebGL is never tainted)
    const imgs = contentRoot.querySelectorAll('img');
    for (const img of imgs) {
      const rect = img.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !rectsIntersect(rect, captureRect)) continue;
      const style = getComputedStyle(img);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const opacity = Number.parseFloat(style.opacity);
      if (!(opacity > 0.01)) continue;
      const drawable = getCorsSafeDrawableImage(img);
      if (!drawable) continue;
      const radius = Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2);
      context.save();
      context.globalAlpha = opacity;
      context.beginPath();
      context.roundRect(rect.left, rect.top, rect.width, rect.height, radius);
      context.clip();
      try {
        context.drawImage(drawable, rect.left, rect.top, rect.width, rect.height);
      } catch (_) { }
      context.restore();
    }

    // Composite visible video frames (animated album covers / artist video heroes)
    const videos = contentRoot.querySelectorAll('video');
    for (const vid of videos) {
      if (vid.readyState < 2) continue;
      const rect = vid.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !rectsIntersect(rect, captureRect)) continue;
      const style = getComputedStyle(vid);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const opacity = Number.parseFloat(style.opacity);
      if (!(opacity > 0.01)) continue;
      const radius = Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2);
      context.save();
      context.globalAlpha = opacity;
      context.beginPath();
      context.roundRect(rect.left, rect.top, rect.width, rect.height, radius);
      context.clip();
      try {
        context.drawImage(vid, rect.left, rect.top, rect.width, rect.height);
      } catch (_) { }
      context.restore();
    }

    context.restore();
  }

  // Smoked dark glass veil matching the dark frosted platter
  context.save();
  context.fillStyle = 'rgba(18, 18, 22, 0.48)';
  context.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
  context.restore();
}

function generateArtistInitial(name) {
  const letter = (name || '?').trim().charAt(0).toUpperCase();
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 300, 300);
  grad.addColorStop(0, '#3a3a3c');
  grad.addColorStop(1, '#1c1c1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 300, 300);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 140px "SF Pro Rounded", "SF Pro Display", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 150, 158);
  return canvas.toDataURL();
}

document.addEventListener('error', function (e) {
  const img = e.target;
  if (img.tagName !== 'IMG') return;
  if (img.dataset.initialFallback) return;
  const sub = img.closest('.am-preview-info-col')?.querySelector('.am-preview-sub');
  const name = sub ? sub.textContent.split('•')[0].trim() : '';
  if (!name) return;
  img.dataset.initialFallback = '1';
  img.src = generateArtistInitial(name);
}, true);

export class PreviewPlayer {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.queue = [];
    this.currentIndex = 0;
    this.isPlaying = false;
    this.isMuted = false;
    this.isShuffled = false;
    this.isRepeat = false;
    this.albumTitle = '';
    this.albumArt = '';
    this.container = null;
    this.wakeLock = null;
    this._drawerMsgWired = false;
    this._lastDiscordSyncTime = 0;
    this.solariumGlass = null;
    this._solariumRenderTimer = null;
    this._solariumResizeObserver = null;
    this._sessionTrack = null;
    this._sessionPlayStartPerf = null;
    this._sessionAccumMs = 0;
    this._sessionRewinds = 0;
    this._sessionRepeats = 0;
    this._sessionFinalized = false;

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this._initDOM());
    } else {
      this._initDOM();
    }
    this._bindAudioEvents();
    this._initMediaSession();
  }

  _mountSolariumGlass() {
    if (!this.container || this.solariumGlass) return;
    try {
      this.container.classList.add('is-solarium-glass');
      const rect = this.container.getBoundingClientRect();
      const radius = Math.round((rect.height || 60) / 2);

      this.solariumGlass = new LiquidGlassView(createPreviewDarkPlatterMaterial(), {
        onCapture: capturePreviewBackdrop,
        cornerRadius: radius,
        pressInflate: 0,
        interactive: false,
      });
      this.solariumGlass.element.className = 'solarium-preview-player__glass';
      Object.assign(this.solariumGlass.element.style, {
        position: 'absolute',
        inset: '0',
        zIndex: '0',
        pointerEvents: 'none',
      });
      this.solariumGlass.element.setAttribute('aria-hidden', 'true');
      this.container.prepend(this.solariumGlass.element);

      if (typeof ResizeObserver !== 'undefined') {
        this._solariumResizeObserver = new ResizeObserver(() => {
          if (!this.solariumGlass || !this.container) return;
          const r = this.container.getBoundingClientRect();
          if (r.height > 0) {
            const nextR = Math.round(r.height / 2);
            if (typeof this.solariumGlass.setCornerRadius === 'function') this.solariumGlass.setCornerRadius(nextR);
            else this.solariumGlass.cornerRadius = nextR;
            this.solariumGlass.requestDraw();
          }
        });
        this._solariumResizeObserver.observe(this.container);
      }

      const drawIfVisible = () => {
        if (!this.solariumGlass || !this.container || document.hidden) return;
        if (this.container.classList.contains('hidden') || this.container.classList.contains('drawer-hidden')) return;
        const r = this.container.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        const nextRadius = Math.round(r.height / 2);
        if (typeof this.solariumGlass.setCornerRadius === 'function') {
          this.solariumGlass.setCornerRadius(nextRadius);
        } else if (this.solariumGlass.cornerRadius !== nextRadius) {
          this.solariumGlass.cornerRadius = nextRadius;
        }
        this.solariumGlass.requestDraw();
      };

      // Re-render every 100ms so scrolling content reacts live behind the liquid glass
      this._solariumRenderTimer = setInterval(drawIfVisible, 100);
      window.addEventListener('am-theme-change', () => requestAnimationFrame(drawIfVisible));
      requestAnimationFrame(drawIfVisible);
    } catch (err) {
      console.warn('[PreviewPlayer] Failed to mount Solarium glass:', err);
      this.container?.classList.remove('is-solarium-glass');
    }
  }

  _initDOM() {
    let el = document.getElementById('am-preview-mini-player');
    if (el && (!el.querySelector('.player-lcd') || !el.querySelector('#am-preview-expand-btn') || !el.querySelector('.player-lcd__progress-track'))) {
      el.remove();
      el = null;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'am-preview-mini-player';
      el.className = 'am-preview-mini-player visible is-idle';
      el.innerHTML = `
        <div class="am-preview-inner">
          <div class="am-preview-controls-left">
            <button class="am-preview-btn am-preview-shuffle-btn" id="am-preview-shuffle-btn" title="Shuffle" aria-label="Shuffle">
              <span class="am-svg-icon" style="--svg-url: url('/svg/shuffle-pill.svg'); width: 16px; height: 13px;" aria-hidden="true"></span>
            </button>
            <button class="am-preview-btn aero-player skip-back am-preview-prev-btn" id="am-preview-prev-btn" title="Previous" aria-label="Previous">
              <span class="aero-skip" data-direction="backward"></span>
            </button>
            <button class="am-preview-btn aero-player play-pause am-preview-play-btn" id="am-preview-play-btn" title="Play" aria-label="Play">
              <div class="aero-spinner" id="am-preview-spinner" style="display: none; width: 16px; height: 16px; border-width: 2.2px;"></div>
            </button>
            <button class="am-preview-btn aero-player skip-forward am-preview-next-btn" id="am-preview-next-btn" title="Next" aria-label="Next">
              <span class="aero-skip" data-direction="forward"></span>
            </button>
            <button class="am-preview-btn am-preview-repeat-btn" id="am-preview-repeat-btn" title="Repeat" aria-label="Repeat">
              <img src="icons/repeat.svg" alt="Repeat" id="am-preview-repeat-icon">
            </button>
          </div>

          <div class="am-preview-track-center" id="am-preview-info-col">
            <div class="am-preview-idle-logo" aria-hidden="true" title="LyricsFlow">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M27.5 14C20.5 14 14.5 18.2 14.5 25.5C14.5 31.2 18.2 34.8 21.8 35.4V49.2C21.8 51.8 23.6 53.5 25.8 53.5C28 53.5 29.8 51.8 29.8 49.2V23.5C29.8 17.8 29 14 27.5 14Z"/>
                <path d="M36.5 14C43.5 14 49.5 18.2 49.5 25.5C49.5 31.2 45.8 34.8 42.2 35.4V49.2C42.2 51.8 40.4 53.5 38.2 53.5C36 53.5 34.2 51.8 34.2 49.2V23.5C34.2 17.8 35 14 36.5 14Z"/>
              </svg>
            </div>
            <div class="am-preview-artwork-wrap">
              <img src="" class="am-preview-art" id="am-preview-art" alt="Cover">
              <button aria-label="Open Full Screen Player" class="player-lcd__artwork-overlay" id="am-preview-expand-btn" data-testid="player-lcd-artwork-overlay">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="87.48 32.45 93.07 93.16" fill="currentColor">
                  <path d="M91.969 71.954c2.587 0 4.443-1.953 4.443-4.54v-4.102l-.977-17.041 12.842 13.525 15.04 15.137c.83.879 1.903 1.27 3.075 1.27 2.784 0 4.834-1.807 4.834-4.542 0-1.318-.44-2.49-1.318-3.369L114.82 53.253l-13.525-12.842 17.09.977h4.052c2.588 0 4.59-1.807 4.59-4.443 0-2.637-1.953-4.492-4.59-4.492h-27.1c-4.98 0-7.86 2.88-7.86 7.86v27.1c0 2.54 1.904 4.541 4.492 4.541Zm53.564 53.663h27.1c4.98 0 7.91-2.881 7.91-7.862v-27.1c0-2.538-1.905-4.54-4.54-4.54-2.54 0-4.445 1.953-4.445 4.54v4.102l1.026 17.041-12.89-13.525-14.991-15.137c-.83-.879-1.953-1.27-3.125-1.27-2.734 0-4.834 1.807-4.834 4.542 0 1.318.488 2.49 1.367 3.369l15.04 15.039 13.573 12.842-17.09-.977h-4.101c-2.588 0-4.59 1.807-4.59 4.443 0 2.637 2.002 4.493 4.59 4.493Z"></path>
                </svg>
              </button>
            </div>
            <div class="am-preview-text">
              <div class="am-preview-title" id="am-preview-title">Track Title</div>
              <div class="am-preview-sub" id="am-preview-sub">Artist — Album</div>
            </div>
            <span class="am-preview-badge hidden" id="am-preview-badge">PREVIEW</span>
            <div class="am-preview-progress-track" id="am-preview-progress-track">
              <div class="am-preview-progress-fill" id="am-preview-progress-bar"></div>
            </div>
          </div>

          <div class="am-preview-actions-col">
            <span class="am-preview-dolby-badge" id="am-preview-dolby-badge" title="Dolby Atmos" style="display: none; align-items: center; justify-content: center; opacity: 0.85; margin-right: 4px;">
              <svg width="24" height="15" viewBox="0 0 100 62" fill="currentColor">
                <path d="M0 0h34.6c17.1 0 31 13.9 31 31s-13.9 31-31 31H0V0zm65.4 0H100v62H65.4c17.1 0 31-13.9 31-31s-13.9-31-31-31z"/>
              </svg>
            </span>
            <button class="am-preview-btn am-preview-more-action-btn" id="am-preview-more-btn" title="More Options" aria-label="More Options">
              <svg width="20" height="20" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>
            </button>
            <button class="am-preview-btn am-preview-lyrics-btn" id="am-preview-lyrics-btn" title="Lyrics" aria-label="Lyrics">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M8.57 14.331c.782 0 1.38-.52 2.028-1.26.256-.293.628-.46 1.018-.46h1.124c1.075 0 1.425-.068 1.785-.26a1.5 1.5 0 0 0 .631-.632c.192-.358.26-.709.26-1.784V6.458c0-1.075-.068-1.426-.26-1.784a1.5 1.5 0 0 0-.631-.631c-.36-.192-.71-.26-1.785-.26H5.26c-1.075 0-1.425.068-1.785.26a1.5 1.5 0 0 0-.631.631c-.192.358-.26.709-.26 1.784v3.477c0 1.075.068 1.426.26 1.784q.22.413.631.632c.36.192.71.26 1.785.26h.212c.754 0 1.365.611 1.365 1.365v.934zM5.422 8.01c0-.821.67-1.383 1.554-1.383.976 0 1.599.726 1.599 1.634 0 1.73-1.46 2.084-2.242 2.084-.222 0-.381-.148-.381-.329 0-.173.084-.294.372-.364.502-.12 1.005.028 1.274-.491h-.056c-.185.208-.483.242-.771.242-.837 0-1.349-.614-1.349-1.393m4.204 0c0-.821.669-1.383 1.553-1.383.976 0 1.6.726 1.6 1.634 0 1.73-1.46 2.084-2.242 2.084-.223 0-.381-.148-.381-.329 0-.173.084-.294.372-.364.502-.12 1.004.028 1.274-.491h-.056c-.186.208-.483.242-.772.242-.837 0-1.348-.614-1.348-1.393"/></svg>
            </button>
            <button class="am-preview-btn am-preview-queue-btn" id="am-preview-queue-btn" title="Playing Next" aria-label="Queue">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M2.634 5.537a.906.906 0 1 0 0-1.813.906.906 0 1 0 0 1.813m3.192-.325h9.865a.576.576 0 0 0 .585-.578.58.58 0 0 0-.585-.585H5.826a.574.574 0 0 0-.585.585c0 .325.253.578.585.578M2.634 9.906c.506 0 .91-.404.91-.91a.906.906 0 0 0-.91-.91.906.906 0 0 0-.91.91c0 .506.405.91.91.91m3.192-.325h9.865a.582.582 0 1 0 0-1.162H5.826a.57.57 0 0 0-.585.577c0 .325.253.585.585.585m-3.192 4.694a.91.91 0 1 0-.001-1.82.91.91 0 0 0 0 1.82zm3.192-.332h9.865a.576.576 0 0 0 .585-.577.58.58 0 0 0-.585-.585H5.826a.574.574 0 0 0-.585.585c0 .324.253.577.585.577"/></svg>
            </button>
            <button class="am-preview-btn am-preview-airplay-btn" id="am-preview-airplay-btn" title="AirPlay" aria-label="AirPlay">
              <img src="icons/airplay.png" alt="AirPlay">
            </button>
            <div class="am-preview-vol-wrap" id="am-preview-vol-wrap" style="display:inline-flex;align-items:center;gap:6px;">
              <button class="am-preview-btn am-preview-vol-btn" id="am-preview-vol-btn" title="Volume" aria-label="Volume">
                <svg width="20" height="20" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" id="am-preview-vol-icon"><path transform="translate(2,11.149)" d="m23.477 39.911c1.4129 0 2.431-1.0389 2.431-2.431v-33.141c0-1.3921-1.0181-2.5349-2.4726-2.5349-1.0181 0-1.7038 0.43634-2.805 1.4752l-9.2046 8.6644c-0.14545 0.12464-0.31166 0.18698-0.51945 0.18698h-6.2126c-2.9297 0-4.5088 1.5999-4.5088 4.7374v8.0411c0 3.1167 1.5791 4.7166 4.5088 4.7166h6.2126c0.20779 0 0.374 0.06234 0.51945 0.18698l9.2046 8.7475c0.99732 0.93501 1.8285 1.3506 2.8466 1.3506z"/><path transform="translate(2,11.149)" d="m34.864 29.959c0.70647 0.49868 1.7246 0.35323 2.3271-0.47787 1.6205-2.1817 2.5971-5.3815 2.5971-8.6436 0-3.2621-0.9766-6.4411-2.5971-8.6436-0.60255-0.83111-1.5999-0.97655-2.3271-0.49868-0.89345 0.62336-1.0181 1.683-0.35319 2.5765 1.2051 1.6207 1.9323 4.0932 1.9323 6.5658 0 2.4726-0.76881 4.9451-1.9531 6.5866-0.62332 0.89345-0.51945 1.9116 0.374 2.5349z"/><path transform="translate(2,11.149)" d="m43.154 35.569c0.81021 0.54023 1.8077 0.33245 2.3894-0.49867 2.7426-3.8231 4.3426-8.9137 4.3426-14.233 0-5.3399-1.5583-10.451-4.3426-14.254-0.60255-0.81034-1.5791-1.0181-2.3894-0.47787-0.78979 0.54021-0.91447 1.5583-0.29106 2.4518 2.2647 3.3245 3.6779 7.6878 3.6779 12.28s-1.3923 8.9969-3.6779 12.28c-0.60255 0.89345-0.49872 1.9116 0.29106 2.4518z"/></svg>
              </button>
              <input type="range" id="am-preview-vol-slider" min="0" max="1" step="0.01" value="1" aria-label="Volume slider" style="width:0;opacity:0;pointer-events:none;transition:width 200ms ease,opacity 180ms ease;accent-color:#fff;height:4px;cursor:pointer;" />
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(el);
    }
    this.container = el;
    this._mountSolariumGlass();

    this.infoCol = el.querySelector('#am-preview-info-col');
    this.artEl = el.querySelector('#am-preview-art');
    this.expandBtn = el.querySelector('#am-preview-expand-btn');
    this.titleEl = el.querySelector('#am-preview-title');
    this.subEl = el.querySelector('#am-preview-sub');
    this.moreBtn = el.querySelector('#am-preview-more-btn');
    this.dolbyBadge = el.querySelector('#am-preview-dolby-badge');
    this.progressBar = el.querySelector('#am-preview-progress-bar');
    this.progressTrack = el.querySelector('#am-preview-progress-track');
    this.shuffleBtn = el.querySelector('#am-preview-shuffle-btn');
    this.repeatBtn = el.querySelector('#am-preview-repeat-btn');
    this.repeatIcon = el.querySelector('#am-preview-repeat-icon');
    this.playBtn = el.querySelector('#am-preview-play-btn');
    this.playIcon = el.querySelector('#am-preview-play-icon');
    this.prevBtn = el.querySelector('#am-preview-prev-btn');
    this.nextBtn = el.querySelector('#am-preview-next-btn');
    this.lyricsBtn = el.querySelector('#am-preview-lyrics-btn');
    this.queueBtn = el.querySelector('#am-preview-queue-btn');
    this.airplayBtn = el.querySelector('#am-preview-airplay-btn');
    this.volBtn = el.querySelector('#am-preview-vol-btn');
    this.volIcon = el.querySelector('#am-preview-vol-icon');
    this.spinnerEl = el.querySelector('#am-preview-spinner');
    this.closeBtn = el.querySelector('#am-preview-close-btn');

    this.isScrubbing = false;
    this.scrubPositionMs = 0;

    this._bindIframeMessages();

    const triggerZoomToPlayer = async (e, targetView = null) => {
      if (
        !e ||
        e.target?.closest('#am-preview-progress-track') ||
        e.target?.closest('.am-preview-progress-track') ||
        e.target?.closest('.am-preview-link') ||
        (e.target?.closest('.am-preview-btn') && !e.target?.closest('#am-preview-lyrics-btn') && !e.target?.closest('#am-preview-queue-btn') && !e.target?.closest('#am-preview-expand-btn')) ||
        this.isScrubbing
      ) {
        return;
      }
      e.stopPropagation();

      const drawer = document.getElementById('player-drawer');
      const drawerIframe = document.getElementById('player-drawer-iframe');
      const drawerClose = document.getElementById('player-drawer-close');

      if (drawer && drawerIframe) {
        const isPlayerLoaded = Boolean(
          drawerIframe.src &&
          drawerIframe.src !== 'about:blank' &&
          (drawerIframe.src.includes('vendor/yourlyrics/src/renderer/index.html') || drawerIframe.src.includes('player.html'))
        );

        if (!isPlayerLoaded) {
          if (this.queue && this.queue.length > 0) {
            try {
              const { clearQueue, addTrackToQueue, setCurrentIndex } = await import('./router.js');
              await clearQueue();
              for (let qi = 0; qi < this.queue.length; qi++) {
                const item = this.queue[qi];
                await addTrackToQueue(null, {
                  name: item.title || item.name || 'Track',
                  artist: item.artist || item.artistName || 'Artist',
                  album: item.album || item.collectionName || '',
                  albumId: item.albumId || null,
                  artistId: item.artistId || null,
                  artUrl: item.artUrl || item.artworkUrlLarge || item.artworkUrl100 || '',
                  type: 'audio/mp4',
                  ttml: item.ttml || '__AUTO_FETCH__',
                  amTrackId: item.id || item.trackId,
                  releaseDate: item.releaseDate || null,
                  year: item.year || null,
                  audioTraits: item.audioTraits || [],
                  is_explicit: Boolean(item.is_explicit || item.explicit || item.contentRating === 'explicit')
                });
              }
              setCurrentIndex(this.currentIndex);
            } catch (err) {
              console.warn('[PreviewPlayer] Failed to pre-seed full queue for player:', err);
            }
          }
          drawerIframe.src = 'vendor/yourlyrics/src/renderer/index.html?mode=lyricsflow';
        }

        drawer.classList.add('open');
        document.body.classList.add('player-drawer-open');
        if (this.container) {
          this.container.classList.add('drawer-hidden');
        }

        const sendTargetView = () => {
          if (targetView && drawerIframe.contentWindow) {
            drawerIframe.contentWindow.postMessage({ action: 'switchView', view: targetView }, '*');
          }
        };
        sendTargetView();
        setTimeout(sendTargetView, 350);

        if (drawerClose) {
          drawerClose.onclick = (ev) => {
            ev.stopPropagation();
            this._closeDrawer();
          };
        }
        return;
      }

      window.location.href = 'player.html';
    };

    if (this.infoCol) {
      this.infoCol.style.cursor = 'pointer';
      this.infoCol.onclick = (e) => triggerZoomToPlayer(e);
    }
    if (this.artEl) {
      this.artEl.style.cursor = 'pointer';
      this.artEl.onclick = (e) => triggerZoomToPlayer(e);
    }
    const ensureRightSidebarStyles = () => {
      if (document.getElementById('lf-right-sidebar-styles')) return;
      const style = document.createElement('style');
      style.id = 'lf-right-sidebar-styles';
      style.textContent = `
        @property --fill { syntax: "<length>"; inherits: false; initial-value: 0px; }
        @property --char-fill { syntax: "<length>"; inherits: false; initial-value: 0px; }
        @property --glyph-fill { syntax: "<length>"; inherits: false; initial-value: 0px; }
        @property --background-fill { syntax: "<length>"; inherits: false; initial-value: 0px; }
        #lf-right-sidebar {
          position: fixed;
          top: 0;
          right: 0;
          bottom: 0;
          width: 360px;
          max-width: 90vw;
          z-index: 900;
          background: #1c1c1e;
          border-left: 1px solid rgba(255, 255, 255, 0.08);
          transform: translateX(100%);
          transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          color: #fff;
        }
        #lf-right-sidebar[data-open="true"] { transform: translateX(0); }
        #lf-right-sidebar .lf-sb-panel { flex: 1; min-height: 0; display: none; flex-direction: column; overflow: hidden; position: relative; }
        #lf-right-sidebar[data-panel="lyrics"] .lf-sb-lyrics-panel { display: flex; }
        #lf-right-sidebar[data-panel="queue"] .lf-sb-queue-panel { display: flex; padding: 16px 14px; overflow-y: auto; }
        #lf-sb-lyrics-host { flex: 1; width: 100%; height: 100%; min-height: 0; display: block; }
        #lf-right-sidebar .lf-sb-status { position: absolute; top: 28px; left: 20px; right: 20px; z-index: 2; color: rgba(255,255,255,0.55); font-size: 15px; font-weight: 600; pointer-events: none; }
        #lf-right-sidebar .yl-queue-view { display: flex; flex-direction: column; gap: 12px; height: 100%; }
        #lf-right-sidebar .yl-queue-modes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        #lf-right-sidebar .yl-queue-mode-pill { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; border-radius: 999px; border: none; background: rgba(255,255,255,0.14); color: rgba(255,255,255,0.9); font-size: 12px; font-weight: 600; cursor: pointer; }
        #lf-right-sidebar .yl-queue-mode-pill svg { width: 16px; height: 11px; }
        #lf-right-sidebar .yl-queue-mode-pill.is-active { background: rgba(255,255,255,0.92); color: #111; }
        #lf-right-sidebar .yl-queue-header { display: flex; align-items: center; justify-content: space-between; }
        #lf-right-sidebar .yl-queue-header-copy { display: flex; flex-direction: column; gap: 2px; }
        #lf-right-sidebar .yl-queue-title { font-size: 14px; font-weight: 700; }
        #lf-right-sidebar .yl-queue-subtitle { font-size: 12px; color: rgba(255,255,255,0.55); }
        #lf-right-sidebar .yl-queue-clear { background: none; border: none; color: #fa586a; font-size: 13px; font-weight: 600; cursor: pointer; }
        #lf-right-sidebar .yl-queue-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
        #lf-right-sidebar .yl-queue-item { display: flex; align-items: center; gap: 10px; padding: 7px 8px; border-radius: 10px; cursor: pointer; }
        #lf-right-sidebar .yl-queue-item:hover { background: rgba(255,255,255,0.08); }
        #lf-right-sidebar .yl-queue-item.is-current { background: rgba(255,255,255,0.14); }
        #lf-right-sidebar .yl-queue-art { width: 40px; height: 40px; border-radius: 6px; object-fit: cover; flex-shrink: 0; background: rgba(255,255,255,0.08); }
        #lf-right-sidebar .yl-queue-meta { flex: 1; min-width: 0; }
        #lf-right-sidebar .yl-queue-track-title { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        #lf-right-sidebar .yl-queue-track-artist { font-size: 12px; color: rgba(255,255,255,0.58); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        #lf-right-sidebar .yl-queue-remove { background: none; border: none; color: rgba(255,255,255,0.5); font-size: 16px; cursor: pointer; padding: 4px; }
      `;
      document.head.appendChild(style);
    };

    const syncSidebarQueue = () => {
      if (!this._sidebarQueueView) return;
      const sig = `${this.currentIndex}:${(this.queue || []).length}:${(this.queue || []).map(t => t.id || t.trackId || t.title || '').join(',')}`;
      if (this._sidebarQueueSig === sig) return;
      this._sidebarQueueSig = sig;
      const items = (this.queue || []).map((t) => ({
        title: t.title || t.name || 'Track',
        artist: t.artist || t.artistName || '',
        album: t.album || t.collectionName || '',
        artwork: t.artUrl || t.artworkUrlLarge || t.artworkUrl100 || '',
      }));
      this._sidebarQueueView.setQueue(items, this.currentIndex);
    };

    const loadSidebarLyrics = async () => {
      if (!this._sidebarLyricsView) return;
      const track = this.queue?.[this.currentIndex];
      const statusEl = this._sidebarLyricsStatus;
      if (!track) {
        this._sidebarLyricsView.clear();
        if (statusEl) { statusEl.textContent = 'Play a song to see lyrics'; statusEl.hidden = false; }
        return;
      }
      const key = `${track.id || track.trackId || ''}|${track.title || track.name || ''}|${track.artist || ''}`;
      if (this._sidebarLyricsKey === key) return;
      this._sidebarLyricsKey = key;
      this._sidebarLyricsView.clear();
      if (statusEl) { statusEl.textContent = 'Loading lyrics…'; statusEl.hidden = false; }

      try {
        const apiBase = window.API_BASE || window.LYRICSFLOW_API_BASE || '';
        const trackId = track.id || track.trackId || track.amTrackId;
        const title = track.title || track.name || '';
        const artist = track.artist || track.artistName || '';
        const album = track.album || track.collectionName || '';
        let lyricsText = '';

        const drawerIframe = document.getElementById('player-drawer-iframe');
        if (drawerIframe?.contentWindow?.app?.lyrics?.get) {
          try {
            const payload = await drawerIframe.contentWindow.app.lyrics.get({
              title,
              artist,
              album,
              durationSeconds: this.audio?.duration || 0,
            });
            if (payload?.text) lyricsText = payload.text;
          } catch {}
        }

        const tryJson = async (url) => {
          try {
            const r = await fetch(url);
            return r.ok ? await r.json().catch(() => null) : null;
          } catch {
            return null;
          }
        };

        const extractText = (d) =>
          d?.ttml || d?.lyrics || d?.data?.ttml || d?.data?.lyrics || d?.syncedLyrics || d?.plainLyrics || '';

        if (!lyricsText) {
          const defaultOrder = ['lyricsflow-community', 'lyricsflow', 'paxsenix', 'unison', 'betterlyrics', 'liriqo', 'lrclib'];
          const aliasMap = { lfcommunity: 'lyricsflow-community', custom: 'lyricsflow-community', apple: 'lyricsflow', aml: 'lyricsflow' };
          let saved = {};
          try { saved = JSON.parse(localStorage.getItem('lyricsflow_settings') || '{}'); } catch {}
          const disabled = new Set((saved.disabledLyricsSources || []).map((s) => aliasMap[String(s).toLowerCase()] || String(s).toLowerCase()));
          const order = [];
          for (const raw of [...(saved.lyricsSourceOrder || []), ...defaultOrder]) {
            const id = aliasMap[String(raw).toLowerCase()] || String(raw).toLowerCase();
            if (defaultOrder.includes(id) && !disabled.has(id) && !order.includes(id)) order.push(id);
          }

          for (const providerId of order) {
            if (lyricsText) break;
            if (providerId === 'lyricsflow-community' && apiBase && trackId) {
              const d = await tryJson(`${apiBase}/community/lyrics/${encodeURIComponent(trackId)}`);
              lyricsText = extractText(d);
            } else if (providerId === 'lyricsflow' && apiBase) {
              if (trackId) lyricsText = extractText(await tryJson(`${apiBase}/lyrics?song=${encodeURIComponent(trackId)}`));
              if (!lyricsText && title) {
                const qs = new URLSearchParams({ title, artist, album }).toString();
                lyricsText = extractText(await tryJson(`${apiBase}/lyrics/get?${qs}`));
              }
            } else if (providerId === 'paxsenix' && trackId) {
              const d = await tryJson(`https://lyrics.paxsenix.org/apple-music/lyrics?id=${encodeURIComponent(trackId)}`);
              lyricsText = extractText(d);
            } else if (providerId === 'unison' && title && artist) {
              const qs = new URLSearchParams({ song: title, artist }).toString();
              const d = await tryJson(`https://unison.betterlyrics.org/lyrics?${qs}`);
              lyricsText = d?.success ? (d?.data?.lyrics || '') : '';
            } else if (providerId === 'betterlyrics' && title) {
              const qs = new URLSearchParams({ s: title, a: artist, al: album }).toString();
              const d = await tryJson(`https://lyrics-api.boidu.dev/getLyrics?${qs}`);
              lyricsText = extractText(d);
            } else if (providerId === 'liriqo' && title) {
              const qs = new URLSearchParams({ title, artist, fast: '1' }).toString();
              const d = await tryJson(`https://api.liriqo-alfarrizi.my.id/lyrics?${qs}`);
              lyricsText = d?.primary?.ttml || d?.primary?.lrc || d?.primary?.lyrics || '';
            } else if (providerId === 'lrclib' && title) {
              const qs = new URLSearchParams({ track_name: title, artist_name: artist }).toString();
              lyricsText = extractText(await tryJson(`https://lrclib.net/api/get?${qs}`));
              if (!lyricsText) {
                const rows = await tryJson(`https://lrclib.net/api/search?${qs}`);
                const hit = Array.isArray(rows) ? rows.find((row) => row?.syncedLyrics || row?.plainLyrics) : null;
                lyricsText = hit?.syncedLyrics || hit?.plainLyrics || '';
              }
            }
          }
        }

        if (this._sidebarLyricsKey !== key) return;
        if (!lyricsText) {
          if (statusEl) { statusEl.textContent = 'No lyrics available for this track.'; statusEl.hidden = false; }
          return;
        }
        const parsed = parseLyrics(lyricsText);
        if (statusEl) statusEl.hidden = true;
        const pos = parseFloat(this.container?.getAttribute('data-position') || '0') / 1000 || (this.audio?.currentTime || 0);
        const dur = parseFloat(this.container?.getAttribute('data-duration') || '0') / 1000 || (this.audio?.duration || 0);
        this._sidebarLyricsView.setLyrics(parsed, pos, dur, Boolean(this.isPlaying || (this.audio && !this.audio.paused)));
      } catch (err) {
        console.warn('[PreviewPlayer] Sidebar lyrics error:', err);
        if (statusEl) { statusEl.textContent = 'Could not load lyrics.'; statusEl.hidden = false; }
      }
    };

    let lastClockAttr = -1;
    let lastClockStamp = 0;

    const getSmoothSidebarPos = (playing) => {
      const attrMs = parseFloat(this.container?.getAttribute('data-position') || '0');
      if (attrMs > 0) {
        const now = performance.now();
        if (attrMs !== lastClockAttr) {
          lastClockAttr = attrMs;
          lastClockStamp = now;
        }
        const elapsed = playing ? Math.min(0.5, (now - lastClockStamp) / 1000) : 0;
        return attrMs / 1000 + elapsed;
      }
      return this.audio?.currentTime || 0;
    };

    const startSidebarTick = () => {
      if (this._sidebarRaf) return;
      const tick = () => {
        const sidebar = document.getElementById('lf-right-sidebar');
        if (!sidebar || sidebar.dataset.open !== 'true') {
          this._sidebarRaf = null;
          return;
        }
        if (sidebar.dataset.panel === 'lyrics' && this._sidebarLyricsView) {
          const track = this.queue?.[this.currentIndex];
          const trackKey = track ? `${track.id || track.trackId || ''}|${track.title || track.name || ''}|${track.artist || ''}` : '';
          if (trackKey !== this._sidebarLyricsKey) {
            void loadSidebarLyrics();
          }
          const playing = Boolean(this.isPlaying || (this.audio && !this.audio.paused));
          const pos = getSmoothSidebarPos(playing);
          const dur = parseFloat(this.container?.getAttribute('data-duration') || '0') / 1000 || (this.audio?.duration || 0);
          this._sidebarLyricsView.update(pos, dur, playing);
        } else if (sidebar.dataset.panel === 'queue') {
          syncSidebarQueue();
        }
        this._sidebarRaf = requestAnimationFrame(tick);
      };
      this._sidebarRaf = requestAnimationFrame(tick);
    };

    const toggleRightSidebar = (panel) => {
      ensureRightSidebarStyles();
      let sidebar = document.getElementById('lf-right-sidebar');
      if (!sidebar) {
        sidebar = document.createElement('aside');
        sidebar.id = 'lf-right-sidebar';
        sidebar.innerHTML = `
          <div class="lf-sb-panel lf-sb-lyrics-panel">
            <div class="lf-sb-status" id="lf-sb-lyrics-status">Play a song to see lyrics</div>
            <div id="lf-sb-lyrics-host"></div>
          </div>
          <div class="lf-sb-panel lf-sb-queue-panel" id="lf-sb-queue-el"></div>
        `;
        document.body.appendChild(sidebar);
        this._sidebarLyricsStatus = sidebar.querySelector('#lf-sb-lyrics-status');

        const host = sidebar.querySelector('#lf-sb-lyrics-host');
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = `
          <link rel="stylesheet" href="vendor/yourlyrics/src/renderer/styles/styles.css" />
          <style>
            :host {
              display: block;
              width: 100%;
              height: 100%;
              color-scheme: dark;
              font-family: "SF Arabic", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
              --app-font-family: "SF Pro Display", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
              --lyrics-font-size: 23px;
              --lyrics-font-weight: 700;
              --lyrics-text-transform: none;
              --lyrics-background-font-size: 0.5417em;
              --lyrics-line-height: 1.24;
              --lyrics-width-coefficient: 0.94;
              --lyrics-color: #fff;
              --lyrics-fill-bright: #fff;
              --lyrics-lift-amount: 1;
              --lyrics-lift: calc(0.85 + 0.45 * var(--lyrics-lift-amount));
              --bright-mask-alpha: 0.92;
              --dark-mask-alpha: 0.38;
              --lyrics-scrim-brightness: 1;
              --lyrics-scrim-saturation: 1;
              --lyrics-line-spacing: 20px;
              --lyrics-background-top-spacing: 12px;
              --line-finish-duration: 250ms;
              --titlebar-height: 0px;
            }
            section.lyrics {
              position: relative !important;
              inset: auto !important;
              top: 0 !important;
              left: 0 !important;
              right: 0 !important;
              bottom: 0 !important;
              width: 100% !important;
              height: 100% !important;
              max-width: none !important;
              margin: 0 !important;
              padding: 0 !important;
              opacity: 1 !important;
              transform: none !important;
              pointer-events: auto !important;
            }
            .lyrics-mask {
              inset: 0 !important;
            }
            .lyrics-track {
              left: 24px !important;
              width: calc(100% - 48px) !important;
              box-sizing: border-box !important;
            }
            .lyrics-line[dir="rtl"] {
              transform-origin: right center !important;
              align-self: flex-end !important;
              text-align: right !important;
            }
          </style>
          <section class="lyrics is-empty is-line-blur-off" aria-label="Lyrics">
            <div class="lyrics-mask">
              <div class="lyrics-track"></div>
            </div>
          </section>
        `;
        const lyricsEl = shadow.querySelector('section.lyrics');
        this._sidebarLyricsView = new LyricsView(lyricsEl, {
          onSeek: (sec) => {
            if (!Number.isFinite(sec)) return;
            const drawerIframe = document.getElementById('player-drawer-iframe');
            if (drawerIframe?.contentWindow) {
              drawerIframe.contentWindow.postMessage({ action: 'seek', time: sec * 1000 }, '*');
            }
            if (this.audio) this.audio.currentTime = sec;
          },
        });
        const queueEl = sidebar.querySelector('#lf-sb-queue-el');
        this._sidebarQueueView = new QueueView({
          container: queueEl,
          onSelectTrack: (idx) => {
            if (typeof this.playAtIndex === 'function') this.playAtIndex(idx);
            else if (this.queue?.[idx]) this.playTrack(this.queue[idx], this.queue, idx);
            syncSidebarQueue();
          },
          onRemoveTrack: (idx) => {
            if (!Array.isArray(this.queue)) return;
            this.queue.splice(idx, 1);
            if (idx < this.currentIndex) this.currentIndex--;
            syncSidebarQueue();
          },
          onClearQueue: () => {
            this.queue = [];
            this.currentIndex = 0;
            syncSidebarQueue();
          },
        });
      }
      const isOpen = sidebar.dataset.open === 'true';
      const currentPanel = sidebar.dataset.panel || '';
      if (isOpen && currentPanel === panel) {
        sidebar.dataset.open = 'false';
        document.body.style.paddingRight = '';
        this.lyricsBtn?.classList.remove('active');
        this.queueBtn?.classList.remove('active');
        return;
      }
      sidebar.dataset.panel = panel;
      sidebar.dataset.open = 'true';
      document.body.style.paddingRight = '360px';
      this.lyricsBtn?.classList.toggle('active', panel === 'lyrics');
      this.queueBtn?.classList.toggle('active', panel === 'queue');
      if (panel === 'lyrics') loadSidebarLyrics();
      else syncSidebarQueue();
      startSidebarTick();
    };

    if (this.expandBtn) {
      this.expandBtn.onclick = (e) => triggerZoomToPlayer(e);
    }
    if (this.lyricsBtn) {
      this.lyricsBtn.onclick = (e) => {
        e.stopPropagation();
        toggleRightSidebar('lyrics');
      };
    }
    if (this.queueBtn) {
      this.queueBtn.onclick = (e) => {
        e.stopPropagation();
        toggleRightSidebar('queue');
      };
    }

    if (this.moreBtn) {
      this.moreBtn.onclick = (e) => {
        e.stopPropagation();
        const currentTrack = this.queue[this.currentIndex];
        if (currentTrack && window.showContextMenu) {
          window.showContextMenu(e, currentTrack);
        } else if (currentTrack) {
          showToast(`${currentTrack.title} — ${currentTrack.artist}`);
        }
      };
    }

    if (this.container) {
      this.container.addEventListener('click', (e) => {
        if (e.target.closest('.am-preview-btn') || e.target.closest('#am-preview-progress-track')) return;
        triggerZoomToPlayer(e);
      });
    }

    if (this.playBtn) {
      try {
        initPlayerButton(this.playBtn);
        setPlayerIcon(this.playBtn, 'play');
      } catch (_) { }
      let lastPlayToggle = 0;
      const doTogglePlay = (e) => {
        if (e) e.stopPropagation();
        const now = Date.now();
        if (now - lastPlayToggle < 250) return;
        lastPlayToggle = now;
        this.togglePlay();
      };
      this.playBtn.addEventListener('pressend', doTogglePlay);
      this.playBtn.addEventListener('click', doTogglePlay);
    }

    if (this.prevBtn) {
      try {
        initPlayerButton(this.prevBtn);
        const skipBack = this.prevBtn.querySelector('.aero-skip');
        if (skipBack) initSkipLabel(skipBack);
      } catch (_) { }
      this.prevBtn.addEventListener('pressend', (e) => {
        e.stopPropagation();
        const skipBack = this.prevBtn.querySelector('.aero-skip');
        if (skipBack) playSkip(skipBack);
        this.prev();
      });
    }

    if (this.nextBtn) {
      try {
        initPlayerButton(this.nextBtn);
        const skipFwd = this.nextBtn.querySelector('.aero-skip');
        if (skipFwd) initSkipLabel(skipFwd);
      } catch (_) { }
      let lastNextClick = 0;
      const doNext = (e) => {
        if (e) e.stopPropagation();
        const now = Date.now();
        if (now - lastNextClick < 250) return;
        lastNextClick = now;
        const skipFwd = this.nextBtn.querySelector('.aero-skip');
        if (skipFwd) {
          try { playSkip(skipFwd); } catch (_) { }
        }
        this.next();
      };
      this.nextBtn.addEventListener('pressend', doNext);
      this.nextBtn.addEventListener('click', doNext);
    }

    if (this.shuffleBtn) {
      this.shuffleBtn.onclick = (e) => {
        e.stopPropagation();
        this.isShuffled = !this.isShuffled;
        this.shuffleBtn.classList.toggle('active', this.isShuffled);
        if (this.isShuffled && this.queue.length > 1) {
          const cur = this.queue[this.currentIndex];
          const remaining = this.queue.filter((_, i) => i !== this.currentIndex);
          for (let i = remaining.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [remaining[j], remaining[i]] = [remaining[i], remaining[j]];
          }
          this.queue = [cur, ...remaining];
          this.currentIndex = 0;
        }
      };
    }

    if (this.repeatBtn) {
      this.repeatBtn.onclick = (e) => {
        e.stopPropagation();
        this.isRepeat = !this.isRepeat;
        this.repeatBtn.classList.toggle('active', this.isRepeat);
        if (this.repeatIcon) {
          this.repeatIcon.src = this.isRepeat ? 'icons/being-repeat.svg' : 'icons/repeat.svg';
        }
      };
    }

    if (this.airplayBtn) {
      this.airplayBtn.onclick = (e) => {
        e.stopPropagation();
        const popup = document.getElementById('airplay-popup');
        const btnAirplay = document.getElementById('btn-airplay');
        if (btnAirplay) {
          btnAirplay.click();
        } else if (popup) {
          popup.style.display = 'flex';
        } else if (this.audio?.webkitShowPlaybackTargetPicker) {
          this.audio.webkitShowPlaybackTargetPicker();
        } else {
          showToast('AirPlay / Output selection');
        }
      };
    }

    this.volSlider = el.querySelector('#am-preview-vol-slider');
    if (this.volBtn && this.volSlider) {
      let volExpanded = false;
      const setVolExpanded = (open) => {
        volExpanded = Boolean(open);
        this.volSlider.style.width = volExpanded ? '84px' : '0';
        this.volSlider.style.opacity = volExpanded ? '1' : '0';
        this.volSlider.style.pointerEvents = volExpanded ? 'auto' : 'none';
      };
      this.volSlider.value = String(Number.isFinite(this.audio?.volume) ? this.audio.volume : 1);
      this.volBtn.onclick = (e) => {
        e.stopPropagation();
        setVolExpanded(!volExpanded);
      };
      this.volSlider.addEventListener('click', (e) => e.stopPropagation());
      this.volSlider.addEventListener('input', (e) => {
        e.stopPropagation();
        const vol = Math.max(0, Math.min(1, parseFloat(this.volSlider.value)));
        if (this.audio) {
          this.audio.volume = vol;
          this.audio.muted = vol === 0;
        }
        const drawerIframe = document.getElementById('player-drawer-iframe');
        drawerIframe?.contentWindow?.postMessage({ action: 'setVolume', volume: vol }, '*');
        const sidebarIframe = document.getElementById('lf-right-sidebar-iframe');
        sidebarIframe?.contentWindow?.postMessage({ action: 'setVolume', volume: vol }, '*');
      });
    } else if (this.volBtn) {
      this.volBtn.onclick = (e) => {
        e.stopPropagation();
        this.toggleMute();
      };
    }

    if (this.closeBtn) {
      this.closeBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      };
    }

    el.addEventListener('click', (e) => {
      const closeTarget = e.target.closest('#am-preview-close-btn') || e.target.closest('.am-preview-close-btn');
      if (closeTarget) {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    });

    if (this.progressTrack && !this._progressTrackWired) {
      this._progressTrackWired = true;

      const updateScrub = (clientX) => {
        const rect = this.progressTrack.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        if (this.progressBar) {
          this.progressBar.style.width = `${ratio * 100}%`;
        }
        const durMs = parseFloat(this.container?.getAttribute('data-duration') || '0');
        const targetDur = durMs > 0 ? durMs : (this.audio.duration * 1000 || 30000);
        this.scrubPositionMs = ratio * targetDur;
      };

      this.progressTrack.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.isScrubbing = true;
        this.progressTrack.classList.add('scrubbing');
        this.progressTrack.setPointerCapture(e.pointerId);
        updateScrub(e.clientX);
      });

      this.progressTrack.addEventListener('pointermove', (e) => {
        if (!this.isScrubbing) return;
        e.stopPropagation();
        updateScrub(e.clientX);
      });

      const finishScrub = (e) => {
        if (!this.isScrubbing) return;
        e.stopPropagation();
        this.isScrubbing = false;
        this.progressTrack.classList.remove('scrubbing');
        try {
          this.progressTrack.releasePointerCapture(e.pointerId);
        } catch (_) { }
        updateScrub(e.clientX);
        this._seekTo(this.scrubPositionMs);
      };

      this.progressTrack.addEventListener('pointerup', finishScrub);
      this.progressTrack.addEventListener('pointercancel', finishScrub);
      this.progressTrack.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
    }

    this._restoreLastPlayedTrack();
  }

  _closeDrawer() {
    const drawer = document.getElementById('player-drawer');
    if (drawer) drawer.classList.remove('open');
    document.body.classList.remove('player-drawer-open');
    if (this.container) {
      this.container.classList.remove('drawer-hidden');
    }
  }

  _bindIframeMessages() {
    if (this._drawerMsgWired) return;
    this._drawerMsgWired = true;

    window.addEventListener('message', (ev) => {
      const drawerIframe = document.getElementById('player-drawer-iframe');
      if (ev.origin !== window.location.origin && ev.origin !== 'null' && window.location.origin !== 'null') {
        if (drawerIframe?.contentWindow && ev.source !== drawerIframe.contentWindow) return;
      }

      if (ev.data === 'closePlayerDrawer' || ev.data?.action === 'closePlayerDrawer') {
        this._closeDrawer();
      } else if (ev.data?.type === 'player-state') {
        const { isPlaying, isBuffering, position, duration, songMetadata } = ev.data;

        if (typeof isBuffering === 'boolean') {
          this._setBuffering(isBuffering);
        }
        if (typeof isPlaying === 'boolean' && isPlaying !== this.isPlaying) {
          this.isPlaying = isPlaying;
          this._updatePlayButton(isPlaying);
          this._updateMediaSessionState(isPlaying ? 'playing' : 'paused');
          const durMs = duration > 0 ? duration : parseFloat(this.container?.getAttribute('data-duration') || '0');
          const posMs = typeof position === 'number' ? position : parseFloat(this.container?.getAttribute('data-position') || '0');
          this._syncPresenceWithRealPosition(posMs / 1000, durMs / 1000, true);
        }

        if (ev.data?.audioQuality) {
          this._currentAudioQuality = ev.data.audioQuality;
        } else if (songMetadata) {
          this._currentAudioQuality = null;
        }

        // Exact real-time position/duration from the player
        if (typeof position === 'number') {
          const durMs = duration > 0 ? duration : parseFloat(this.container?.getAttribute('data-duration') || '0');
          if (this.container) {
            this.container.setAttribute('data-position', String(position));
            if (durMs > 0) this.container.setAttribute('data-duration', String(durMs));
          }
          if (!this.isScrubbing && durMs > 0) {
            this._setProgressUI(position, durMs);
          }

          // Throttle real-time position dispatch to Discord RPC every 7s (Discord tracks progress internally)
          const now = Date.now();
          if (now - this._lastDiscordSyncTime > 7000) {
            this._lastDiscordSyncTime = now;
            this._syncPresenceWithRealPosition(position / 1000, durMs / 1000);
          }
        }

        if (songMetadata) {
          if (songMetadata.audioTraits && this.queue && this.queue[this.currentIndex]) {
            this.queue[this.currentIndex].audioTraits = songMetadata.audioTraits;
          }
          const newTitle = songMetadata.title || '';
          const curTitle = this.titleEl ? this.titleEl.textContent : null;
          if (newTitle && newTitle !== curTitle) {
            if (this.container) this.container.classList.remove('is-idle');
            if (this.titleEl) this.titleEl.textContent = newTitle;
            this._updateSubtitleLinks(songMetadata.artist, songMetadata.album, songMetadata.amTrackId || songMetadata.id);
            if (this.artEl && songMetadata.artUrl && this.artEl.getAttribute('src') !== songMetadata.artUrl) {
              this.artEl.src = songMetadata.artUrl;
            }
          }
        }
      }
    });
  }

  _syncPresenceWithRealPosition(posSec, durSec, force = false) {
    const isRpcDisabled = (settingsManager && settingsManager.get("discordRpc") === false) ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('lyricsflow_discord_rpc') === 'false');
    const api = window.wave || window.lyricsflow || (typeof window.parent !== 'undefined' && (window.parent.wave || window.parent.lyricsflow));
    if (isRpcDisabled) {
      if (api?.clearDiscordPresence) {
        api.clearDiscordPresence();
      }
      return;
    }
    const track = this.queue && this.queue[this.currentIndex];
    if (!track && !this.albumTitle) return;
    const audioQuality = this._currentAudioQuality || this._resolveAudioQuality(track);
    if (api?.updateDiscordPresence) {
      api.updateDiscordPresence({
        title: track?.title || this.titleEl?.textContent || 'Track',
        artist: track?.artist || 'Artist',
        album: track?.album || this.albumTitle || '',
        artUrl: track?.artUrl || this.artEl?.src || '',
        songId: track?.amTrackId || track?.id || null,
        audioQuality,
        position: posSec,
        duration: durSec,
        isPlaying: this.isPlaying,
        _force: force
      });
    }
  }

  _restoreLastPlayedTrack() {
    try {
      const saved = localStorage.getItem('lyricsflow_last_played_track');
      if (saved) {
        const track = JSON.parse(saved);
        if (track && track.title) {
          this.queue = [track];
          this.currentIndex = 0;
          this.loadCurrentTrack(false);
          return;
        }
      }
    } catch (_) { }

    if (this.container) {
      this.container.style.display = 'block';
      this.container.classList.remove('hidden');
      this.container.classList.add('visible', 'is-idle');
      if (this.titleEl) this.titleEl.textContent = 'Not Playing';
      if (this.subEl) this.subEl.textContent = 'Select a song or album';
      if (this.artEl) this.artEl.src = 'favicon.svg';
      this._updatePlayButton(false);
    }
  }

  _bindAudioEvents() {
    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this._setBuffering(false);
      this._updatePlayButton(true);
      this._updateMediaSessionState('playing');
      this._requestWakeLock();
    });

    this.audio.addEventListener('playing', () => {
      this.isPlaying = true;
      if (this._sessionPlayStartPerf === null) {
        this._sessionPlayStartPerf = performance.now();
      }
      this._setBuffering(false);
      this._updatePlayButton(true);
    });

    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      if (this._sessionPlayStartPerf !== null) {
        this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
        this._sessionPlayStartPerf = null;
      }
      this._setBuffering(false);
      this._updatePlayButton(false);
      this._updateMediaSessionState('paused');
      this._releaseWakeLock();
    });

    this.audio.addEventListener('waiting', () => {
      this._setBuffering(true);
    });

    this.audio.addEventListener('canplay', () => {
      this._setBuffering(false);
    });

    const onDurationAvailable = () => {
      const dur = this.audio.duration;
      if (dur && !Number.isNaN(dur) && Number.isFinite(dur) && dur > 0) {
        const durMs = Math.round(dur * 1000);
        if (this.container) this.container.setAttribute('data-duration', durMs.toString());
      }
    };
    this.audio.addEventListener('loadedmetadata', onDurationAvailable);
    this.audio.addEventListener('durationchange', onDurationAvailable);

    this.audio.addEventListener('loadstart', () => {
      if (this.audio.src) this._setBuffering(true);
    });

    this.audio.addEventListener('ended', () => {
      this._setBuffering(false);
      if (this.isRepeat) {
        this._sessionRepeats += 1;
        if (this._sessionPlayStartPerf !== null) {
          this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
          this._sessionPlayStartPerf = performance.now();
        }
      } else {
        this._flushPlaySession('ended');
      }
      this.next(true);
    });

    this.audio.addEventListener('timeupdate', () => {
      if (this.isScrubbing) return;
      const cur = this.audio.currentTime || 0;
      const dur = (this.audio.duration && !Number.isNaN(this.audio.duration) && Number.isFinite(this.audio.duration) && this.audio.duration > 0)
        ? this.audio.duration
        : (parseFloat(this.container?.getAttribute('data-duration') || '0') / 1000 || 30);

      this._setProgressUI(cur * 1000, dur * 1000);

      if (this.container) {
        this.container.setAttribute('data-position', (cur * 1000).toString());
        if (dur > 0) {
          this.container.setAttribute('data-duration', (dur * 1000).toString());
        }
      }

      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession && Number.isFinite(dur) && dur > 0) {
        try {
          const safePos = Math.max(0, Math.min(cur, dur));
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: this.isPlaying ? 1.0 : 0.0,
            position: safePos
          });
        } catch (_) {}
      }
    });

    this.audio.addEventListener('error', (err) => {
      this._setBuffering(false);
      console.warn('[PreviewPlayer] Audio error on track, skipping to next:', err);
      setTimeout(() => this.next(true), 500);
    });
  }

  _setBuffering(isBuffering) {
    const btn = this.playBtn || document.getElementById('am-preview-play-btn');
    if (!btn) return;

    let spinner = btn.querySelector('.aero-spinner');
    const iconEl =
      btn.querySelector('.aero-player-label') ||
      btn.querySelector('svg:not(.aero-spinner-svg), .aero-player-icon, [data-icon]');

    if (isBuffering) {
      if (!spinner) {
        spinner = document.createElement('div');
        spinner.className = 'aero-spinner';
        spinner.innerHTML = `
          <svg class="aero-spinner-svg" viewBox="0 0 1080 1080" xmlns="http://www.w3.org/2000/svg">
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(0.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(45.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(90.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(135.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(180.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(225.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(270.0 540 540)" />
            <rect x="487.50" y="176.00" width="105" height="230" rx="52.50" fill="currentColor" transform="rotate(315.0 540 540)" />
          </svg>
        `;
        btn.appendChild(spinner);
      }
      spinner.style.display = 'inline-flex';
      if (iconEl) iconEl.style.display = 'none';
    } else {
      if (spinner) spinner.style.display = 'none';
      if (iconEl) iconEl.style.display = '';
    }
  }

  _initMediaSession() {
    if (!('mediaSession' in navigator)) return;

    navigator.mediaSession.setActionHandler('play', () => this.play());
    navigator.mediaSession.setActionHandler('pause', () => this.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
    navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
    navigator.mediaSession.setActionHandler('stop', () => this.close());
  }

  _resolveAudioQuality(track) {
    if (!track) return null;
    const traits = track.audioTraits || [];
    const hasDolby = Array.isArray(traits) && traits.some(t => typeof t === 'string' && (t.includes('spatial') || t.includes('atmos') || t.includes('dolby')));
    const hasHiRes = Array.isArray(traits) && traits.some(t => typeof t === 'string' && t.includes('hi-res'));
    const hasLossless = Array.isArray(traits) && traits.some(t => typeof t === 'string' && t.includes('lossless'));
    const activeCodec = window._activePlaybackCodec;

    if (activeCodec === 'atmos' || hasDolby) {
      return 'Dolby Atmos';
    } else if (activeCodec === 'alac' || hasLossless) {
      return hasHiRes ? 'ALAC • 24-bit • 192.0kHz' : 'ALAC • 24-bit • 48.0kHz';
    }
    return 'AAC • 16-bit • 44.1kHz';
  }

  _updateMediaSessionMetadata(track) {
    const durSec = parseFloat(this.container?.getAttribute('data-duration') || '0') / 1000 || (this.audio?.duration || 0);
    const posSec = parseFloat(this.container?.getAttribute('data-position') || '0') / 1000 || (this.audio?.currentTime || 0);
    this._syncPresenceWithRealPosition(posSec, durSec, true);

    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || 'Track',
      artist: track.artist || 'Artist',
      album: track.album || this.albumTitle || '',
      artwork: track.artUrl ? [
        { src: track.artUrl, sizes: '96x96', type: 'image/jpeg' },
        { src: track.artUrl, sizes: '128x128', type: 'image/jpeg' },
        { src: track.artUrl, sizes: '256x256', type: 'image/jpeg' },
        { src: track.artUrl, sizes: '512x512', type: 'image/jpeg' }
      ] : []
    });
  }

  _updateMediaSessionState(state) {
    const durSec = parseFloat(this.container?.getAttribute('data-duration') || '0') / 1000 || (this.audio?.duration || 0);
    const posSec = parseFloat(this.container?.getAttribute('data-position') || '0') / 1000 || (this.audio?.currentTime || 0);
    this._syncPresenceWithRealPosition(posSec, durSec, true);

    if (!('mediaSession' in navigator)) return;
    if (['none', 'paused', 'playing'].includes(state)) {
      navigator.mediaSession.playbackState = state;
    }
  }

  async _requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
    } catch (e) { }
  }

  _releaseWakeLock() {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => { });
      this.wakeLock = null;
    }
  }

  _updatePlayButton(isPlaying) {
    const btn = this.playBtn || document.getElementById('am-preview-play-btn');
    if (btn) {
      try {
        setPlayerIcon(btn, isPlaying ? 'pause' : 'play');
      } catch (_) { }
      btn.title = isPlaying ? 'Pause' : 'Play';
      btn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
    }
    const icon = this.playIcon || document.getElementById('am-preview-play-icon');
    if (icon) {
      icon.src = isPlaying ? 'icons/paused.png' : 'icons/play.png';
      icon.alt = isPlaying ? 'Pause' : 'Play';
    }
    if (this.container) {
      if (isPlaying) this.container.classList.add('playing');
      else this.container.classList.remove('playing');
    }
  }

  _seekTo(positionMs) {
    const prevMs = parseFloat(this.container?.getAttribute('data-position') || '0') || (this.audio.currentTime * 1000) || 0;
    if (Number.isFinite(prevMs) && Number.isFinite(positionMs) && prevMs - positionMs >= 3000) {
      this._sessionRewinds += 1;
    }
    const drawerIframe = document.getElementById('player-drawer-iframe');
    const durMs = parseFloat(this.container?.getAttribute('data-duration') || '0');
    if (drawerIframe?.contentWindow && durMs > 0) {
      drawerIframe.contentWindow.postMessage({ action: 'seek', time: positionMs }, '*');
    } else if (this.audio.duration && Number.isFinite(this.audio.duration)) {
      this.audio.currentTime = Math.max(0, Math.min(positionMs / 1000, this.audio.duration));
    }
    const targetDur = durMs > 0 ? durMs : (this.audio.duration * 1000 || positionMs);
    if (targetDur > 0) this._setProgressUI(positionMs, targetDur);
    this._syncPresenceWithRealPosition(positionMs / 1000, targetDur / 1000, true);
  }

  _setProgressUI(positionMs, durationMs) {
    const pos = Math.max(0, positionMs || 0);
    const dur = Math.max(0, durationMs || 0);
    const pct = dur > 0 ? Math.min(100, Math.max(0, (pos / dur) * 100)) : 0;

    const bar = this.progressBar || document.getElementById('am-preview-progress-bar');
    if (bar) {
      bar.style.width = `${pct}%`;
    }
  }

  playAlbum(albumData, startIndex = 0) {
    const albumObj = albumData?.raw_data?.data?.[0] || albumData?.data?.[0] || albumData?.results?.albums?.data?.[0] || albumData || {};
    const attr = albumObj.attributes || albumObj;
    this.albumTitle = attr.name || 'Album';
    this.albumArt = attr.artwork?.url ? attr.artwork.url.replace('{w}', '600').replace('{h}', '600').replace('{c}', '').replace('{f}', 'jpg') : 'favicon.svg';

    const relTracks = albumObj.relationships?.tracks?.data || [];
    const parsed = albumData.parsed_tracks || [];

    let queue = [];

    if (relTracks.length > 0) {
      queue = relTracks.map(t => {
        const tAttr = t.attributes || {};
        const previewUrl = tAttr.previews?.[0]?.url || tAttr.previewUrl || '';
        const art = tAttr.artwork?.url ? tAttr.artwork.url.replace('{w}', '300').replace('{h}', '300').replace('{c}', '').replace('{f}', 'jpg') : this.albumArt;
        return {
          id: t.id,
          title: tAttr.name || 'Unknown Track',
          artist: tAttr.artistName || attr.artistName || '',
          album: tAttr.albumName || this.albumTitle,
          artUrl: art,
          previewUrl: previewUrl,
          durationMs: tAttr.durationInMillis || 30000
        };
      });
    } else if (parsed.length > 0) {
      queue = parsed.map(t => {
        const art = t.artwork_url ? t.artwork_url.replace('{w}', '300').replace('{h}', '300').replace('{c}', '').replace('{f}', 'jpg') : this.albumArt;
        return {
          id: t.id,
          title: t.title || 'Unknown Track',
          artist: t.artist || attr.artistName || '',
          album: t.album || this.albumTitle,
          artUrl: art,
          previewUrl: t.preview_url || '',
          durationMs: t.duration_ms || 30000
        };
      });
    }

    if (queue.length === 0) return;

    this.queue = queue;
    this.currentIndex = Math.max(0, Math.min(startIndex, queue.length - 1));
    this.loadCurrentTrack(true);
  }

  playTrack(track, queue = []) {
    const badge = document.getElementById('am-preview-badge');
    if (badge) badge.classList.toggle('hidden', !track?.isPreview);
    if (queue && queue.length > 0) {
      this.queue = queue;
      const foundIdx = this.queue.findIndex(x => String(x.id) === String(track.id));
      this.currentIndex = foundIdx >= 0 ? foundIdx : 0;
    } else {
      this.queue = [track];
      this.currentIndex = 0;
    }
    this.loadCurrentTrack(true);
  }

  _updateSubtitleLinks(artist, album, trackId) {
    if (!this.subEl) return;
    const artText = artist || '';
    const albText = album || '';
    let html = '';
    if (artText) {
      html += `<span class="am-preview-link am-preview-artist-link">${escapeHTML(artText)}</span>`;
    }
    if (albText) {
      if (html) html += ' • ';
      html += `<span class="am-preview-link am-preview-album-link">${escapeHTML(albText)}</span>`;
    }
    this.subEl.innerHTML = html || 'Select a song or album';

    const artBtn = this.subEl.querySelector('.am-preview-artist-link');
    if (artBtn) {
      artBtn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (window.lyricsflowShowArtistByName && artText) {
          window.lyricsflowShowArtistByName(artText);
        }
      };
    }
    const albBtn = this.subEl.querySelector('.am-preview-album-link');
    if (albBtn) {
      albBtn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (window.lyricsflowShowAlbumByName && albText) {
          window.lyricsflowShowAlbumByName(albText, trackId);
        }
      };
    }
  }

  _flushPlaySession(reason = 'switch') {
    if (this._sessionPlayStartPerf !== null) {
      this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
      this._sessionPlayStartPerf = null;
    }
    if (!this._sessionTrack || this._sessionFinalized) return;
    if (this._sessionAccumMs < 500 && reason !== 'ended') return;
    this._sessionFinalized = true;
    const t = this._sessionTrack;
    const durMs = parseFloat(this.container?.getAttribute('data-duration') || '0') || t.durationMs || (this.audio.duration * 1000) || 0;
    const vol = this.isMuted ? 0 : (Number.isFinite(this.audio?.volume) ? this.audio.volume : 1);
    const ev = recordPlaySession({
      id: t.id || t.trackId || t.amTrackId,
      aId: t.artistId || null,
      artist: t.artist || t.artistName || '',
      title: t.title || t.name || '',
      genres: t.genres || [],
      releaseYear: t.year || null,
      recordLabel: t.recordLabel || '',
      dur: durMs,
      played: Math.round(this._sessionAccumMs),
      rw: this._sessionRewinds,
      rpt: this._sessionRepeats,
      src: t._source || 'direct',
      shelf: t._shelf || null,
      vol,
      foc: typeof document !== 'undefined' ? (document.visibilityState === 'visible' ? 1 : 0) : 1
    });
    if (ev && typeof window !== 'undefined' && typeof window.__lyricsflowRecordSessionTrack === 'function') {
      window.__lyricsflowRecordSessionTrack(t, ev);
    }
  }

  loadCurrentTrack(autoPlay = true) {
    if (!this.queue || this.queue.length === 0) return;
    const track = this.queue[this.currentIndex];
    if (!track) return;

    this._flushPlaySession('switch');
    this._sessionTrack = track;
    this._sessionPlayStartPerf = autoPlay ? performance.now() : null;
    this._sessionAccumMs = 0;
    this._sessionRewinds = 0;
    this._sessionRepeats = 0;
    this._sessionFinalized = false;

    if (!this.container) this._initDOM();

    if (this.artEl) this.artEl.src = track.artUrl || '';
    if (this.titleEl) this.titleEl.textContent = track.title || 'Track';
    this._updateSubtitleLinks(track.artist, track.album, track.id || track.amTrackId);

    this._highlightTrackRow(track.id);

    if (this.dolbyBadge) {
      const isDolby = track.audioTraits?.includes('spatial') || track.audioTraits?.includes('dolby-atmos') || track.audioTraits?.includes('atmos');
      this.dolbyBadge.style.display = isDolby ? 'inline-flex' : 'none';
    }

    if (this.container) {
      this.container.style.display = 'block';
      this.container.classList.remove('hidden', 'is-idle');
      this.container.classList.add('visible');
      this.container.setAttribute('data-preview-track-id', String(track.id || ''));
      this.container.setAttribute('data-preview-title', track.title || '');
      this.container.setAttribute('data-preview-artist', track.artist || '');
      this.container.setAttribute('data-preview-album', track.album || '');
      this.container.setAttribute('data-preview-art-url', track.artUrl || '');
      this.container.setAttribute('data-position', '0');
      if (track.durationMs && track.durationMs > 0) {
        this.container.setAttribute('data-duration', String(track.durationMs));
      }
    }

    try {
      localStorage.setItem('lyricsflow_last_played_track', JSON.stringify({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        artUrl: track.artUrl,
        previewUrl: track.previewUrl,
        durationMs: track.durationMs
      }));
    } catch (_) { }

    this.isPlaying = !!autoPlay;
    this._updatePlayButton(!!autoPlay);
    this._updateMediaSessionMetadata(track);
    this.isScrubbing = false;
    this.scrubPositionMs = 0;
    this._setProgressUI(0, track.durationMs || 30000);

    (async () => {
      try {
        const { bulkReplaceQueue, setCurrentIndex } = await import('./router.js');
        const fullQueue = (this.queue && this.queue.length > 0) ? this.queue : [track];
        const queuePayload = fullQueue.map(item => ({
          name: item.title || item.name || 'Track',
          artist: item.artist || item.artistName || 'Artist',
          album: item.album || item.collectionName || '',
          albumId: item.albumId || null,
          artistId: item.artistId || null,
          artUrl: item.artUrl || item.artworkUrlLarge || item.artworkUrl100 || '',
          type: 'audio/mp4',
          ttml: item.ttml || '__AUTO_FETCH__',
          amTrackId: item.id || item.trackId,
          audioTraits: item.audioTraits || [],
          is_explicit: Boolean(item.is_explicit || item.explicit || item.contentRating === 'explicit')
        }));
        await bulkReplaceQueue(queuePayload);
        setCurrentIndex(this.currentIndex);

        const drawerIframe = document.getElementById('player-drawer-iframe');
        if (drawerIframe?.contentWindow) {
          drawerIframe.contentWindow.postMessage({ action: 'loadTrack', index: this.currentIndex, autoPlay: autoPlay }, '*');
        }
      } catch (err) {
        console.warn('[PreviewPlayer] Failed to load track into player queue:', err);
      }
    })();
  }

  play() {
    if (this._sessionPlayStartPerf === null) {
      this._sessionPlayStartPerf = performance.now();
    }
    const drawerIframe = document.getElementById('player-drawer-iframe');
    if (drawerIframe?.contentWindow) {
      drawerIframe.contentWindow.postMessage({ action: 'play' }, '*');
    }
    this.isPlaying = true;
    this._updatePlayButton(true);
    this._updateMediaSessionState('playing');
  }

  pause() {
    if (this._sessionPlayStartPerf !== null) {
      this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
      this._sessionPlayStartPerf = null;
    }
    const drawerIframe = document.getElementById('player-drawer-iframe');
    if (drawerIframe?.contentWindow) {
      drawerIframe.contentWindow.postMessage({ action: 'pause' }, '*');
    }
    this.isPlaying = false;
    this._updatePlayButton(false);
    this._updateMediaSessionState('paused');
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  next() {
    if (this.queue.length === 0) return;
    if (this.currentIndex < this.queue.length - 1) {
      this.currentIndex++;
    } else {
      this.currentIndex = 0;
    }
    this.loadCurrentTrack(true);
  }

  prev() {
    if (this.queue.length === 0) return;
    if (this.currentIndex > 0) {
      this.currentIndex--;
    } else {
      this.currentIndex = this.queue.length - 1;
    }
    this.loadCurrentTrack(true);
  }

  _highlightTrackRow(trackId) {
    document.querySelectorAll('.am-track-row').forEach(row => {
      if (String(row.dataset.id) === String(trackId)) {
        row.classList.add('preview-active');
      } else {
        row.classList.remove('preview-active');
      }
    });
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.audio.muted = this.isMuted;
    if (this.volIcon) {
      this.volIcon.src = this.isMuted ? 'icons/volume_low.png' : 'icons/volume_full.png';
    }
  }

  async playBuffer(buffer, filename = 'Audio Track') {
    const meta = await parseAudioMetadata(buffer, filename);
    const blob = new Blob([buffer], { type: 'audio/mpeg' });
    const blobUrl = URL.createObjectURL(blob);
    const trackObj = {
      id: `local_${Date.now()}`,
      title: meta.title || filename,
      artist: meta.artist || 'Local Audio',
      album: meta.album || '',
      artUrl: meta.artUrl || 'favicon.svg',
      previewUrl: blobUrl,
      durationMs: 0
    };
    this.playTrack(trackObj);
  }

  close() {
    this._flushPlaySession('close');
    this.pause();
    this.audio.src = '';
    if (this.container) {
      this.container.classList.remove('hidden');
      this.container.classList.add('visible', 'is-idle');
      this.container.style.display = 'block';
      this.container.removeAttribute('data-preview-track-id');
      this.container.removeAttribute('data-preview-title');
      this.container.removeAttribute('data-preview-artist');
      this.container.removeAttribute('data-preview-album');
      this.container.removeAttribute('data-preview-art-url');
    }
    this._highlightTrackRow(null);
    this._updateMediaSessionState('none');
    this._releaseWakeLock();
  }
}

export const previewPlayer = new PreviewPlayer();
window.lyricsflowPreviewPlayer = previewPlayer;