/**
 * app.js — Apple Music Sing Liquid Glass Frontend Controller
 *
 * Wires SingAudioEngine (dual GainNode WebAudio + ONNX Worker look-ahead),
 * YourLyrics 3-state springy Liquid Glass Sing widget, transport controls,
 * word-by-word synced lyrics, and the Sing Model Status modal.
 */

import { SingAudioEngine } from './SingAudioEngine.js';
import { hydrateIcons, renderIconInto } from './icons.js';

const DEMO_LYRICS = [
  { time: 0.0, end: 4.2, words: ['Load', 'any', 'track', 'to', 'experience', 'real-time', 'iGPU', 'Sing'] },
  { time: 4.5, end: 8.8, words: ['Slide', 'the', 'Liquid', 'Glass', 'capsule', 'to', 'fade', 'vocals'] },
  { time: 9.2, end: 13.6, words: ['Two-second', 'look-ahead', 'chunks', 'with', 'Hann', 'overlap-add'] },
  { time: 14.0, end: 18.5, words: ['DirectML,', 'OpenVINO,', 'or', 'CoreML', 'off', 'the', 'audio', 'thread'] },
  { time: 19.0, end: 24.0, words: ['Zero-latency', 'dual', 'GainNode', 'crossfading', 'in', 'WebAudio'] }
];

const engine = new SingAudioEngine({
  windowSeconds: 2.0,
  overlapSeconds: 0.5,
  lookAheadSeconds: 4.5,
  onStatusChange: (status) => updateModelStatusUI(status)
});

// DOM references
const playPauseBtn = document.getElementById('playPauseBtn');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const scrubberTrack = document.getElementById('scrubberTrack');
const scrubberFill = document.getElementById('scrubberFill');
const elapsedEl = document.getElementById('elapsedTime');
const remainingEl = document.getElementById('remainingTime');
const trackTitleEl = document.getElementById('trackTitle');
const trackArtistEl = document.getElementById('trackArtist');
const filePickerBtn = document.getElementById('filePickerBtn');
const audioFileInput = document.getElementById('audioFileInput');
const lyricsListEl = document.getElementById('lyricsList');

// Sing Widget & Modal references
const singCapsule = document.getElementById('singCapsule');
const singCapsuleFill = document.getElementById('singCapsuleFill');
const singCapsuleIcon = document.getElementById('singCapsuleIcon');
const singCapsuleLabel = document.getElementById('singCapsuleLabel');
const providerPill = document.getElementById('providerPill');
const providerText = document.getElementById('providerText');
const singModalBackdrop = document.getElementById('singModalBackdrop');
const singModalClose = document.getElementById('singModalClose');
const modalProviderValue = document.getElementById('modalProviderValue');
const modalModelPath = document.getElementById('modalModelPath');
const modalVocalSlider = document.getElementById('modalVocalSlider');
const modalVocalPercent = document.getElementById('modalVocalPercent');

let singActive = false;
let vocalLevel = 0.2; // Default Sing Mode vocal level (20% vocals)
let isDraggingCapsule = false;
let dragStartY = 0;
let dragMoved = false;
let activeLineIndex = -1;

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function updateModelStatusUI(status) {
  const label = (status?.provider || 'cpu').toUpperCase();
  providerText.textContent = label;
  modalProviderValue.textContent = status?.ready ? `${label} (ONNX)` : `${label} (Fallback DSP)`;
  if (status?.modelPath) {
    modalModelPath.textContent = status.modelPath;
  }
}

function renderLyrics() {
  lyricsListEl.innerHTML = '';
  DEMO_LYRICS.forEach((line, idx) => {
    const lineEl = document.createElement('div');
    lineEl.className = 'lyric-line';
    lineEl.dataset.index = String(idx);
    line.words.forEach((word, wIdx) => {
      const span = document.createElement('span');
      span.className = 'lyric-word';
      span.dataset.wIdx = String(wIdx);
      span.textContent = word;
      lineEl.appendChild(span);
    });
    lineEl.addEventListener('click', () => {
      engine.seek(line.time);
    });
    lyricsListEl.appendChild(lineEl);
  });
}

function syncLyricsUI(time) {
  let nextActive = -1;
  for (let i = 0; i < DEMO_LYRICS.length; i++) {
    if (time >= DEMO_LYRICS[i].time) nextActive = i;
  }

  const lineEls = lyricsListEl.children;
  for (let i = 0; i < DEMO_LYRICS.length; i++) {
    const el = lineEls[i];
    if (!el) continue;
    el.classList.toggle('is-active', i === nextActive);
    el.classList.toggle('is-past', i < nextActive);

    if (i === nextActive) {
      const line = DEMO_LYRICS[i];
      const progress = Math.max(0, Math.min(1, (time - line.time) / Math.max(0.1, line.end - line.time)));
      const sungCount = Math.ceil(progress * line.words.length);
      const wordEls = el.children;
      for (let w = 0; w < wordEls.length; w++) {
        wordEls[w].classList.toggle('is-sung', w < sungCount);
      }
    }
  }

  if (nextActive !== activeLineIndex && nextActive >= 0 && lineEls[nextActive]) {
    activeLineIndex = nextActive;
    lineEls[nextActive].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function updateSingUI() {
  singCapsule.classList.toggle('is-active', singActive);
  singCapsule.classList.toggle('is-dragging', isDraggingCapsule);

  const pct = Math.round(vocalLevel * 100);
  singCapsuleFill.style.height = `${pct}%`;
  singCapsuleLabel.textContent = `${pct}%`;
  modalVocalSlider.value = String(pct);
  modalVocalPercent.textContent = `${pct}%`;

  renderIconInto(singCapsuleIcon, singActive && vocalLevel < 0.08 ? 'mic.slash.fill' : 'mic.fill');
}

function setSingActive(next) {
  singActive = Boolean(next);
  engine.setSingEnabled(singActive);
  if (singActive) {
    engine.setVocalLevel(vocalLevel);
  }
  updateSingUI();
}

function setVocalLevelFromUI(level) {
  vocalLevel = Math.max(0, Math.min(1, level));
  engine.setVocalLevel(vocalLevel);
  updateSingUI();
}

// YourLyrics-style vertical capsule gesture: tap to toggle, drag vertically to set vocal level
singCapsule.addEventListener('pointerdown', (e) => {
  singCapsule.setPointerCapture(e.pointerId);
  dragStartY = e.clientY;
  dragMoved = false;
  if (singActive) {
    isDraggingCapsule = true;
    updateSingUI();
  }
});

singCapsule.addEventListener('pointermove', (e) => {
  if (!singCapsule.hasPointerCapture(e.pointerId)) return;
  if (Math.abs(e.clientY - dragStartY) > 6) {
    dragMoved = true;
    if (!singActive) {
      setSingActive(true);
    }
    isDraggingCapsule = true;
  }
  if (isDraggingCapsule) {
    const rect = singCapsule.getBoundingClientRect();
    const rel = 1 - (e.clientY - rect.top) / rect.height;
    setVocalLevelFromUI(rel);
  }
});

singCapsule.addEventListener('pointerup', (e) => {
  if (singCapsule.hasPointerCapture(e.pointerId)) {
    singCapsule.releasePointerCapture(e.pointerId);
  }
  if (!dragMoved) {
    setSingActive(!singActive);
  } else if (vocalLevel >= 0.98) {
    // Dragging all the way to the top (100% vocals) switches Sing mode off, matching YourLyrics
    setSingActive(false);
  }
  isDraggingCapsule = false;
  updateSingUI();
});

// Transport & Scrubber
playPauseBtn.addEventListener('click', async () => {
  if (engine.isPlaying) {
    engine.pause();
    await renderIconInto(playPauseBtn, 'play.fill');
  } else {
    await engine.play();
    await renderIconInto(playPauseBtn, 'pause.fill');
  }
});

prevBtn.addEventListener('click', () => engine.seek(Math.max(0, engine.currentTime - 5)));
nextBtn.addEventListener('click', () => engine.seek(Math.min(engine.duration, engine.currentTime + 5)));

scrubberTrack.addEventListener('click', (e) => {
  const rect = scrubberTrack.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  engine.seek(ratio * engine.duration);
});

// Local audio file picker
filePickerBtn.addEventListener('click', () => audioFileInput.click());
audioFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  trackTitleEl.textContent = file.name.replace(/\.[^.]+$/, '');
  trackArtistEl.textContent = 'Local Audio Track';
  const buf = await file.arrayBuffer();
  await engine.loadArrayBuffer(buf);
  await engine.play(0);
  await renderIconInto(playPauseBtn, 'pause.fill');
});

// Modal controls
providerPill.addEventListener('click', () => singModalBackdrop.classList.add('is-open'));
singModalClose.addEventListener('click', () => singModalBackdrop.classList.remove('is-open'));
singModalBackdrop.addEventListener('click', (e) => {
  if (e.target === singModalBackdrop) singModalBackdrop.classList.remove('is-open');
});
modalVocalSlider.addEventListener('input', (e) => {
  if (!singActive) setSingActive(true);
  setVocalLevelFromUI(Number(e.target.value) / 100);
});

// Animation frame loop for scrubber + synced lyrics
function tick() {
  const t = engine.currentTime;
  const d = engine.duration;
  elapsedEl.textContent = formatTime(t);
  remainingEl.textContent = `-${formatTime(Math.max(0, d - t))}`;
  scrubberFill.style.width = d > 0 ? `${(t / d) * 100}%` : '0%';
  syncLyricsUI(t);
  requestAnimationFrame(tick);
}

// Bootstrap
async function bootstrap() {
  await hydrateIcons(document);
  renderLyrics();
  updateSingUI();
  await engine.initModel({ modelName: 'UVR-MDX-NET-Inst_HQ_3.onnx' });
  requestAnimationFrame(tick);
}

bootstrap();
