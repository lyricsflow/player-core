/**
 * icons.js — YourLyrics SF Symbols Asset Loader
 *
 * Uses the exact SVG & PNG SF Symbol assets copied from `yourlyrics/assets/icons/`
 * into `main/svg/sing/`. Swap any file in `main/svg/sing/` to replace an icon.
 */

const ICON_BASE = './svg/sing';

export const YOUR_LYRICS_ICONS = {
  'play.fill': { src: `${ICON_BASE}/play.svg`, type: 'svg' },
  'pause.fill': { src: `${ICON_BASE}/pause.svg`, type: 'svg' },
  'backward.fill': { src: `${ICON_BASE}/previous.svg`, type: 'svg' },
  'forward.fill': { src: `${ICON_BASE}/next.svg`, type: 'svg' },
  'quote.bubble.fill': { src: `${ICON_BASE}/lyricson.svg`, type: 'svg' },
  'quote.bubble': { src: `${ICON_BASE}/lyricsoff.svg`, type: 'svg' },
  'sparkles': { src: `${ICON_BASE}/sparkles.svg`, type: 'svg' },
  'xmark': { src: `${ICON_BASE}/sf-xmark.svg`, type: 'svg' },
  'waveform': { src: `${ICON_BASE}/volume-max-3.svg`, type: 'svg' },
  'speaker.wave.3.fill': { src: `${ICON_BASE}/volume-max.svg`, type: 'svg' },
  'speaker.fill': { src: `${ICON_BASE}/volume-min.svg`, type: 'svg' },
  'mic.fill': { src: `${ICON_BASE}/sf-music-mic.png`, type: 'img' },
  'mic.slash.fill': { src: `${ICON_BASE}/sf-music-note.png`, type: 'img' },
  'sf.sparkle': { src: `${ICON_BASE}/sf-sparkle.png`, type: 'img' }
};

const svgCache = new Map();

export async function renderIconInto(el, name) {
  const entry = YOUR_LYRICS_ICONS[name];
  if (!entry || !el) return;

  if (entry.type === 'img') {
    el.innerHTML = `<img src="${entry.src}" alt="" draggable="false" class="yl-symbol-img" />`;
    return;
  }

  if (svgCache.has(entry.src)) {
    el.innerHTML = svgCache.get(entry.src);
    return;
  }

  try {
    const resp = await fetch(entry.src);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const markup = await resp.text();
    svgCache.set(entry.src, markup);
    el.innerHTML = markup;
  } catch {
    el.innerHTML = `<img src="${entry.src}" alt="" draggable="false" class="yl-symbol-img" />`;
  }
}

export async function hydrateIcons(root = document) {
  const nodes = Array.from(root.querySelectorAll('[data-sf-icon]'));
  await Promise.all(
    nodes.map((el) => renderIconInto(el, el.getAttribute('data-sf-icon')))
  );
}
