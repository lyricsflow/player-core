/**
 * Ported Qt YourLyrics `SingControl.qml` + Solarium `LiquidGlassView` & `AlertView`
 * + ONNX Sing Engine bridge for Electron YourLyrics (`main/vendor/yourlyrics`) & LyricsFlow (`main/`).
 */

import { SingAudioEngine } from '../../../../../js/sing/SingAudioEngine.js';

const ICON_BASE = '../../assets/icons';

function getSingBridge() {
  return window.singBridge || window.parent?.singBridge || null;
}

// Ensure SingAudioEngine inside the iframe can reach the Electron preload bridge
if (!window.singBridge && window.parent?.singBridge) {
  window.singBridge = window.parent.singBridge;
}

const singEngine = new SingAudioEngine({
  windowSeconds: 2.0,
  overlapSeconds: 0.5,
  lookAheadSeconds: 4.5
});

let iframeActiveAudio = null;
let iframeHookedAudio = null;
let iframeLoadedSrc = null;

const nativeMediaPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function patchedIframePlay(...args) {
  if (this instanceof HTMLAudioElement) {
    iframeActiveAudio = this;
  }
  return nativeMediaPlay.apply(this, args);
};

function mountYourLyricsSingControl() {
  if (document.getElementById('yl-sing-anchor')) return;

  const anchor = document.createElement('div');
  anchor.id = 'yl-sing-anchor';
  anchor.className = 'yl-sing-anchor';
  anchor.innerHTML = `
    <div id="yl-sing-capsule" class="yl-sing-capsule" role="button" tabindex="0" aria-label="Sing Mode Vocal Level">
      <div id="yl-sing-fill" class="yl-sing-fill"></div>
      <img class="yl-sing-sparkle yl-sing-sparkle--1" src="${ICON_BASE}/sf-sparkle.png" alt="" draggable="false" />
      <img class="yl-sing-sparkle yl-sing-sparkle--2" src="${ICON_BASE}/sf-sparkle.png" alt="" draggable="false" />
      <img id="yl-sing-icon" class="yl-sing-icon" src="${ICON_BASE}/sf-music-mic.png" alt="" draggable="false" />
    </div>
  `;
  document.body.appendChild(anchor);

  const capsule = document.getElementById('yl-sing-capsule');
  const fill = document.getElementById('yl-sing-fill');
  const icon = document.getElementById('yl-sing-icon');

  let modelReady = false;
  let downloading = false;
  let active = false;
  let level = 0.2;
  let dragging = false;
  let startY = 0;
  let moved = false;
  let solariumGlass = null;

  function attachSolariumGlass() {
    if (solariumGlass) return;
    const host = window.__yourlyricsSolarium;
    if (!host) return;
    try {
      const { LiquidGlassView: SolariumGlassView } = host.solarium;
      capsule.classList.remove('is-fallback-glass');
      capsule.classList.add('is-solarium-glass');
      solariumGlass = new SolariumGlassView(host.createDarkPlatterMaterial(), {
        source: host.getSource(),
        sourceBounds: host.getSourceBounds,
        onCapture: host.captureMenuScene,
        cornerRadius: 19,
        interactive: true,
        pressTransformTarget: capsule,
        pressScaleAmount: 0.08,
        pressTranslateAmount: 10,
      });
      solariumGlass.element.className = 'solarium-sing-control__glass';
      Object.assign(solariumGlass.element.style, {
        position: 'absolute',
        inset: '0',
        zIndex: '0',
        pointerEvents: 'none',
      });
      solariumGlass.element.setAttribute('aria-hidden', 'true');
      capsule.prepend(solariumGlass.element);
      host.registerGlass(solariumGlass);
      solariumGlass.requestDraw();

      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => {
          const r = capsule.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            solariumGlass.setCornerRadius(Math.round(Math.min(r.width, r.height) / 2));
            solariumGlass.requestDraw();
          }
        });
        ro.observe(capsule);
      }
    } catch {
      capsule.classList.add('is-fallback-glass');
    }
  }

  if (window.__yourlyricsSolarium) {
    attachSolariumGlass();
  } else {
    capsule.classList.add('is-fallback-glass');
    window.addEventListener('yourlyrics:solarium-ready', attachSolariumGlass, { once: true });
  }

  async function syncIframeAudio() {
    const audio = iframeActiveAudio || document.querySelector('audio');
    if (!audio || !audio.currentSrc) return;
    if (iframeHookedAudio !== audio) {
      iframeHookedAudio = audio;
      audio.addEventListener('play', () => {
        if (active) {
          audio.muted = true;
          syncIframeAudio();
        }
      });
      audio.addEventListener('pause', () => singEngine.pause());
      audio.addEventListener('seeked', () => {
        if (active) singEngine.seek(audio.currentTime);
      });
      audio.addEventListener('loadeddata', () => {
        iframeLoadedSrc = null;
        if (active) syncIframeAudio();
      });
    }
    if (iframeLoadedSrc !== audio.currentSrc) {
      iframeLoadedSrc = audio.currentSrc;
      try {
        await singEngine.loadUrl(audio.currentSrc);
      } catch (err) {
        console.warn('[SingControl] Audio decode failed:', err);
        iframeLoadedSrc = null;
        return;
      }
    }
    singEngine.setSingEnabled(active);
    singEngine.setVocalLevel(level);
    if (active) {
      audio.muted = true;
      if (!audio.paused) {
        await singEngine.play(audio.currentTime);
      }
    } else {
      singEngine.pause();
      audio.muted = false;
    }
  }

  function emitState() {
    const pct = Math.round(level * 100);
    capsule.classList.toggle('is-active', active);
    capsule.classList.toggle('is-dragging', dragging);
    if (!downloading) {
      fill.style.height = `${pct}%`;
    }
    icon.src = active && level < 0.08
      ? `${ICON_BASE}/sf-music-note.png`
      : `${ICON_BASE}/sf-music-mic.png`;

    syncIframeAudio();
    window.dispatchEvent(new CustomEvent('yourlyrics:sing-change', { detail: { active, level } }));
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'lyricsflow:sing-change', active, level }, '*');
    }
  }

  async function promptDownloadWithSolariumAlert() {
    if (downloading) return;
    const bridge = getSingBridge();
    const host = window.__yourlyricsSolarium;
    const AlertView = host?.solarium?.AlertView;
    if (!AlertView || !bridge?.downloadModel) return;

    const alertView = new AlertView({
      title: 'Download Sing Model?',
      message: 'LyricsFlow needs the MDX-Net ONNX model (~55 MB) to separate vocals in real time on your GPU.',
      theme: 'dark',
      source: host.getSource(),
      sourceBounds: host.getSourceBounds,
      onCapture: host.captureMenuScene,
      actions: [
        { text: 'Not Now', style: 'cancel', value: false },
        { text: 'Download', style: 'default', value: true, prominent: true },
      ],
    });

    const confirmed = await alertView.present();
    if (!confirmed) return;

    downloading = true;
    fill.style.height = '4%';
    const unsub = bridge.onDownloadProgress?.(({ percent }) => {
      fill.style.height = `${Math.max(4, percent)}%`;
    });

    try {
      const res = await bridge.downloadModel();
      modelReady = !!res?.ready || !!res?.downloaded;
      downloading = false;
      active = true;
      emitState();
    } catch (err) {
      downloading = false;
      fill.style.height = '0%';
      const errAlert = new AlertView({
        title: 'Download Failed',
        message: err?.message || 'Could not download the Sing ONNX model.',
        theme: 'dark',
        source: host.getSource(),
        sourceBounds: host.getSourceBounds,
        onCapture: host.captureMenuScene,
        actions: [{ text: 'OK', style: 'default', value: true, prominent: true }],
      });
      await errAlert.present();
    } finally {
      if (typeof unsub === 'function') unsub();
    }
  }

  capsule.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    capsule.setPointerCapture(e.pointerId);
    startY = e.clientY;
    moved = false;
    if (active) {
      dragging = true;
      emitState();
    }
  });

  capsule.addEventListener('pointermove', (e) => {
    if (!capsule.hasPointerCapture(e.pointerId)) return;
    if (Math.abs(e.clientY - startY) > 6) {
      moved = true;
      if (!active && modelReady) active = true;
      if (active) dragging = true;
    }
    if (dragging) {
      const rect = capsule.getBoundingClientRect();
      level = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
      emitState();
    }
  });

  capsule.addEventListener('pointerup', (e) => {
    if (capsule.hasPointerCapture(e.pointerId)) capsule.releasePointerCapture(e.pointerId);
    if (!moved) {
      if (!modelReady && getSingBridge()?.downloadModel) {
        promptDownloadWithSolariumAlert();
      } else {
        active = !active;
      }
    } else if (level >= 0.98) {
      active = false;
    }
    dragging = false;
    emitState();
  });

  emitState();

  // Check if ONNX model is already present on disk
  const bridge = getSingBridge();
  if (bridge?.getStatus) {
    bridge.getStatus().then(async (status) => {
      if (status?.modelExists) {
        const res = await bridge.init({ modelName: 'UVR-MDX-NET-Inst_HQ_3.onnx' });
        modelReady = !!res?.ready;
      }
    }).catch(() => {});
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountYourLyricsSingControl);
} else {
  mountYourLyricsSingControl();
}
