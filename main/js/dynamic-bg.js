// dybg WebGL dynamic background removed; keep exported API surface as lightweight no-ops / static color fallback.

export async function extractColors(imageUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const size = 64;
      canvas.width = size;
      canvas.height = size;
      ctx.drawImage(img, 0, 0, size, size);

      const imageData = ctx.getImageData(0, 0, size, size).data;
      const colors = [];

      for (let i = 0; i < imageData.length; i += 16) {
        colors.push([imageData[i], imageData[i + 1], imageData[i + 2]]);
      }

      colors.sort((a, b) => {
        const satA = getColorSaturation(a);
        const satB = getColorSaturation(b);
        return satB - satA;
      });

      resolve({
        vibrant: colors[0] || [80, 80, 80],
        dark: darkenColor(colors[Math.floor(colors.length * 0.6)] || [30, 30, 30], 0.4),
        muted: colors[Math.floor(colors.length * 0.3)] || [60, 60, 60],
      });
    };
    img.onerror = () => {
      resolve({
        vibrant: [80, 80, 80],
        dark: [20, 20, 20],
        muted: [50, 50, 50],
      });
    };
    img.src = imageUrl;
  });
}

function getColorSaturation(rgb) {
  const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return 0;
  const d = max - min;
  return l > 0.5 ? d / (2 - max - min) : d / (max + min);
}

function darkenColor(rgb, amount) {
  return rgb.map(c => Math.floor(c * amount));
}

export async function applyLegacyBackground(bgContainer, _img) {
  stopKawarp();
  if (!bgContainer) return;
  bgContainer.innerHTML = "";
  bgContainer.className = "lyricsflow-dynamic-bg ColorBackground";
  bgContainer.style.visibility = "visible";
  bgContainer.style.opacity = "1";
}

export async function prepareStandbyBackground(_standbyContainer, _img) {
  // dybg removed
}

export async function swapToStandbyBackground(_activeContainer, _standbyContainer, _durationMs = 600) {
  return false;
}

export function getStandbyImage() {
  return null;
}

export function stopKawarp() {
  const bgContainers = document.querySelectorAll('.lyricsflow-dynamic-bg');
  bgContainers.forEach(c => c.classList.remove('loaded', 'active'));
}

export function setKawarpPlaybackState(_isPlaying) {
  // dybg removed
}

export function setKawarpVolume(_level01) {
  const dbg = (window.__lyricsflowLoudness = window.__lyricsflowLoudness || {});
  dbg.volume = 0;
}

/**
 * Apply a simple color gradient background.
 * @param {HTMLElement} bgContainer
 * @param {{vibrant: number[], dark: number[]}} colors
 */
export function applyColorBackground(bgContainer, colors) {
  stopKawarp();
  bgContainer.className = "lyricsflow-dynamic-bg ColorBackground";
  bgContainer.style.setProperty('--MinContrastColor', colors.dark.join(', '));
  bgContainer.style.setProperty('--HighContrastColor', colors.vibrant.map(c => Math.floor(c * 0.3)).join(', '));
}

/**
 * Create a default dark background when no image is available.
 * @param {HTMLElement} bgContainer
 */
export function applyDefaultBackground(bgContainer) {
  stopKawarp();
  bgContainer.className = "lyricsflow-dynamic-bg ColorBackground";
  bgContainer.style.setProperty('--MinContrastColor', '18, 18, 18');
  bgContainer.style.setProperty('--HighContrastColor', '8, 8, 8');
}
