/**
 * lyricsflow-sing-hook.js
 *
 * Bridges the YourLyrics iframe's Sing capsule (`lyricsflow:sing-change`)
 * to LyricsFlow's active `<audio>` element via `SingAudioEngine` + ONNX Worker.
 */

import { SingAudioEngine } from './SingAudioEngine.js';

const singEngine = new SingAudioEngine({
  windowSeconds: 2.0,
  overlapSeconds: 0.5,
  lookAheadSeconds: 4.5
});

let loadedSrc = null;
let singActive = false;
let vocalLevel = 0.2;
let hookedAudio = null;
let activeAudioElement = null;

// Capture any `new Audio()` instance created in JS (e.g. preview-player.js)
const nativeAudioPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function patchedPlay(...args) {
  if (this instanceof HTMLAudioElement) {
    activeAudioElement = this;
    attachAudioListeners(this);
    if (singActive) {
      this.muted = true;
      syncAudioToSingEngine(this);
    }
  }
  return nativeAudioPlay.apply(this, args);
};

function findActiveAudio() {
  return (
    activeAudioElement ||
    window.previewPlayer?.audio ||
    document.getElementById('audio-player') ||
    document.querySelector('audio')
  );
}

async function syncAudioToSingEngine(audio) {
  if (!audio || !audio.currentSrc) return;
  if (loadedSrc !== audio.currentSrc) {
    loadedSrc = audio.currentSrc;
    try {
      await singEngine.loadUrl(audio.currentSrc);
    } catch (err) {
      console.warn('[LyricsFlow Sing] Could not decode track for Sing Engine:', err);
      loadedSrc = null;
      return;
    }
  }
  singEngine.setSingEnabled(singActive);
  singEngine.setVocalLevel(vocalLevel);

  if (singActive) {
    audio.muted = true;
    if (!audio.paused) {
      await singEngine.play(audio.currentTime);
    }
  } else {
    singEngine.pause();
    audio.muted = false;
  }
}

function attachAudioListeners(audio) {
  if (!audio || hookedAudio === audio) return;
  hookedAudio = audio;

  audio.addEventListener('play', () => {
    if (singActive) {
      audio.muted = true;
      syncAudioToSingEngine(audio);
    }
  });
  audio.addEventListener('pause', () => {
    singEngine.pause();
  });
  audio.addEventListener('seeked', () => {
    if (singActive) singEngine.seek(audio.currentTime);
  });
  audio.addEventListener('loadeddata', () => {
    loadedSrc = null;
    if (singActive) syncAudioToSingEngine(audio);
  });
}

window.addEventListener('message', async (event) => {
  const data = event?.data;
  if (!data || data.type !== 'lyricsflow:sing-change') return;

  singActive = Boolean(data.active);
  vocalLevel = typeof data.level === 'number' ? data.level : 0.2;

  const audio = findActiveAudio();
  if (audio) {
    attachAudioListeners(audio);
    await syncAudioToSingEngine(audio);
  }
});
