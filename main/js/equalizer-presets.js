/**
 * LyricsFlow — Equalizer Presets
 * Standard gain values for 10-band EQ + persistent custom user presets.
 */

export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const EQ_PRESETS = {
  "Flat": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  "Bass Boost": [6, 5, 4, 3, 1, 0, 0, 0, 0, 0],
  "Vocal Clarity": [-2, -1, 0, 2, 4, 5, 4, 2, 1, 0],
  "Electronic": [5, 4, 1, 0, -2, 2, 1, 3, 5, 6],
  "Acoustic": [3, 2, 1, 1, 2, 1, 2, 3, 3, 2],
  "Late Night": [3, 2, 0, -1, -1, 0, 1, 2, 1, 0],
  "Treble Boost": [0, 0, 0, 0, 0, 1, 3, 5, 6, 7],
  "Rock": [4, 3, 2, 1, -1, -1, 1, 2, 3, 4],
  "Pop": [-1, 0, 2, 4, 3, 0, -1, -1, -1, -1],
  "Classical": [4, 3, 2, 1, 0, 0, 1, 2, 3, 4],
  "Bright": [0, 0, 0, 0, 0, 1, 2, 4, 6, 8],
  "Dark": [6, 4, 2, 1, 0, -2, -3, -4, -6, -8],
};

const CUSTOM_PRESETS_KEY = "lyricsflow_custom_eq_presets";

export function loadCustomEqPresets() {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out = {};
    for (const [name, gains] of Object.entries(parsed)) {
      if (Array.isArray(gains) && gains.length === EQ_BANDS.length) {
        out[name] = gains.map((g) => Math.max(-12, Math.min(12, Number(g) || 0)));
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCustomEqPreset(name, gains) {
  const clean = String(name || "").trim().slice(0, 40);
  if (!clean || !Array.isArray(gains) || gains.length !== EQ_BANDS.length) return false;
  const all = loadCustomEqPresets();
  all[clean] = gains.map((g) => Math.max(-12, Math.min(12, Number(g) || 0)));
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(all));
  return true;
}

export function deleteCustomEqPreset(name) {
  const all = loadCustomEqPresets();
  if (!(name in all)) return false;
  delete all[name];
  localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(all));
  return true;
}

export function getAllEqPresets() {
  return { ...EQ_PRESETS, ...loadCustomEqPresets() };
}
