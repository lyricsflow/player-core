import { ProgressiveBlur } from '../vendor/yourlyrics/src/renderer/vendor/progressive-blur/progressive-blur.js';

let sharedBlur = null;
let sharedBlurCanvas = null;
let sharedSourceCanvas = null;
let sharedSourceCtx = null;
let webglUnavailable = false;

function getSharedBlur() {
  if (webglUnavailable) return null;
  if (!sharedBlur) {
    try {
      sharedBlurCanvas = document.createElement('canvas');
      sharedBlur = new ProgressiveBlur(sharedBlurCanvas);
      sharedSourceCanvas = document.createElement('canvas');
      sharedSourceCtx = sharedSourceCanvas.getContext('2d');
    } catch (err) {
      console.warn('[progressive-blur-surface] WebGL2 unavailable:', err.message);
      webglUnavailable = true;
      return null;
    }
  }
  return { blur: sharedBlur, blurCanvas: sharedBlurCanvas, source: sharedSourceCanvas, ctx: sharedSourceCtx };
}

function loadCorsImage(url) {
  return new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('Missing image URL'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

/**
 * Renders an Apple Music "Top Picks / Powerswoosh" tall card (3:4) with the
 * square artwork at the top and a vertically mirrored bottom extension passed
 * through the WebGL2 ProgressiveBlur shader from /vendor/yourlyrics.
 *
 * Uses a single shared offscreen WebGL2 context and copies the finished frame
 * into the card's lightweight 2D canvas so many cards never exhaust WebGL contexts.
 */
export async function renderExtendedCardBlur(targetCanvas, imageUrl, options = {}) {
  if (!targetCanvas || !imageUrl) return false;
  const ctx2d = targetCanvas.getContext('2d');
  if (!ctx2d) return false;

  let img;
  try {
    img = await loadCorsImage(imageUrl);
  } catch {
    return false;
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = options.width || targetCanvas.clientWidth || 220;
  const cssH = options.height || targetCanvas.clientHeight || 293;
  const outW = Math.max(1, Math.round(cssW * dpr));
  const outH = Math.max(1, Math.round(cssH * dpr));

  const shared = getSharedBlur();
  if (!shared) {
    return false;
  }

  try {
    const { blur, blurCanvas, source, ctx } = shared;
    const natW = img.naturalWidth || 600;
    const natH = img.naturalHeight || 600;
    const artworkHeight = Math.round(outW * (natH / natW));
    const extensionHeight = Math.round(artworkHeight * 1.5);
    const renderHeight = Math.ceil(Math.max(outH, artworkHeight + extensionHeight));

    if (source.width !== outW) source.width = outW;
    if (source.height !== renderHeight) source.height = renderHeight;

    ctx.clearRect(0, 0, outW, renderHeight);
    // Draw sharp artwork at the top
    ctx.drawImage(img, 0, 0, outW, artworkHeight);
    // Draw vertically mirrored extension below the artwork (same technique as yourlyrics/artwork-blur.js)
    ctx.save();
    ctx.translate(0, artworkHeight + extensionHeight);
    ctx.scale(1, -1);
    ctx.drawImage(img, 0, 0, outW, extensionHeight);
    ctx.restore();

    const rampStart = Math.min(1, Math.min(outH * 0.52, artworkHeight * 0.72) / renderHeight);
    const rampEnd = Math.max(rampStart + 0.01, Math.min(1, (outH * 0.88) / renderHeight));

    blur.render(source, {
      radius: outW * (options.radiusFactor ?? 0.28),
      minRadius: 0,
      rampStart,
      rampEnd,
      archLift: options.archLift ?? 0.14,
      directionX: 0,
      directionY: 1,
      transparentBorder: false,
      viewportHeight: outH
    });

    if (targetCanvas.width !== outW) targetCanvas.width = outW;
    if (targetCanvas.height !== outH) targetCanvas.height = outH;
    ctx2d.clearRect(0, 0, outW, outH);
    ctx2d.drawImage(blurCanvas, 0, 0, outW, outH, 0, 0, outW, outH);
    targetCanvas.classList.add('is-ready');
    return true;
  } catch (err) {
    console.warn('[progressive-blur-surface] Card blur failed:', err.message);
    return false;
  }
}

/**
 * Mounts a live WebGL2 ProgressiveBlur canvas over an artist editorial video
 * hero banner (matching Apple Music's ADÉLA artist page). Renders the poster
 * immediately, then updates per video frame via requestVideoFrameCallback / rAF.
 *
 * Returns a dispose() function to clean up listeners, frames, and WebGL resources.
 */
export function mountHeroVideoProgressiveBlur(bannerEl, videoEl, posterUrl) {
  if (!bannerEl || !videoEl) return () => {};

  const canvas = document.createElement('canvas');
  canvas.className = 'am-artist-hero-blur-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  videoEl.after(canvas);

  const source = document.createElement('canvas');
  const sourceCtx = source.getContext('2d');
  let blur = null;
  let disposed = false;
  let rafId = 0;
  let vfcId = 0;
  let corsFailed = false;
  let posterImg = null;

  try {
    blur = new ProgressiveBlur(canvas);
  } catch (err) {
    console.warn('[progressive-blur-surface] Hero WebGL2 unavailable:', err.message);
    canvas.remove();
    return () => {};
  }

  function paintMedia(media, natW, natH) {
    if (disposed || !blur || !(natW > 0 && natH > 0)) return false;
    const rect = bannerEl.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const outW = Math.min(1280, Math.round(cssW * dpr));
    const outH = Math.max(1, Math.round(outW * (cssH / cssW)));

    if (source.width !== outW) source.width = outW;
    if (source.height !== outH) source.height = outH;

    // object-fit: cover with object-position: center 25% (matching .am-artist-pc-hero-video-banner video)
    const mediaAspect = natW / natH;
    const boxAspect = outW / outH;
    let sx = 0, sy = 0, sw = natW, sh = natH;
    if (mediaAspect > boxAspect) {
      sw = natH * boxAspect;
      sx = (natW - sw) * 0.5;
    } else {
      sh = natW / boxAspect;
      sy = (natH - sh) * 0.25;
    }

    try {
      sourceCtx.clearRect(0, 0, outW, outH);
      sourceCtx.drawImage(media, sx, sy, sw, sh, 0, 0, outW, outH);

      blur.render(source, {
        radius: outW * 0.055,
        minRadius: 0,
        rampStart: 0.52,
        rampEnd: 0.96,
        archLift: 0.04,
        directionX: 0,
        directionY: 1,
        transparentBorder: false,
        viewportHeight: outH
      });
      canvas.classList.add('is-ready');
      bannerEl.classList.add('has-progressive-blur');
      return true;
    } catch (err) {
      // SecurityError when video CDN omits CORS headers
      console.warn('[progressive-blur-surface] Hero video blur fallback:', err.message);
      corsFailed = true;
      canvas.classList.remove('is-ready');
      bannerEl.classList.remove('has-progressive-blur');
      return false;
    }
  }

  function tick() {
    if (disposed || corsFailed) return;
    if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      paintMedia(videoEl, videoEl.videoWidth, videoEl.videoHeight);
    } else if (posterImg && posterImg.naturalWidth > 0) {
      paintMedia(posterImg, posterImg.naturalWidth, posterImg.naturalHeight);
    }
    scheduleNext();
  }

  function scheduleNext() {
    if (disposed || corsFailed) return;
    if (typeof videoEl.requestVideoFrameCallback === 'function') {
      vfcId = videoEl.requestVideoFrameCallback(() => {
        vfcId = 0;
        tick();
      });
    } else {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        tick();
      });
    }
  }

  if (posterUrl) {
    loadCorsImage(posterUrl)
      .then((img) => {
        if (disposed) return;
        posterImg = img;
        if (videoEl.readyState < 2) {
          paintMedia(img, img.naturalWidth, img.naturalHeight);
        }
      })
      .catch(() => {});
  }

  const onResize = () => {
    if (disposed || corsFailed) return;
    if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      paintMedia(videoEl, videoEl.videoWidth, videoEl.videoHeight);
    } else if (posterImg && posterImg.naturalWidth > 0) {
      paintMedia(posterImg, posterImg.naturalWidth, posterImg.naturalHeight);
    }
  };
  window.addEventListener('resize', onResize, { passive: true });
  videoEl.addEventListener('loadeddata', tick, { once: true });
  videoEl.addEventListener('play', tick);
  scheduleNext();

  return () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('resize', onResize);
    videoEl.removeEventListener('play', tick);
    if (rafId) cancelAnimationFrame(rafId);
    if (vfcId && typeof videoEl.cancelVideoFrameCallback === 'function') {
      videoEl.cancelVideoFrameCallback(vfcId);
    }
    try {
      blur?.dispose();
    } catch {}
    blur = null;
    canvas.remove();
  };
}
