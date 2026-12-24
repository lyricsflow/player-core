/**
 * LyricsFlow — DX, Performance Profiler HUD, Memory Watchdog & Feedback (#188, #192, #197, #198)
 */

import { showToast } from './toast.js';
import { escapeHTML } from './security-utils.js';

// ── #192 Blob / Media Memory Leak Watchdog ──
const activeBlobUrls = new Set();
const MAX_BLOB_URLS = 40;

export function trackBlobUrl(blobUrl) {
  if (!blobUrl) return blobUrl;
  activeBlobUrls.add(blobUrl);
  if (activeBlobUrls.size > MAX_BLOB_URLS) {
    const oldest = activeBlobUrls.values().next().value;
    if (oldest) {
      try { URL.revokeObjectURL(oldest); } catch {}
      activeBlobUrls.delete(oldest);
    }
  }
  return blobUrl;
}

export function revokeTrackedBlobUrl(blobUrl) {
  if (!blobUrl) return;
  try { URL.revokeObjectURL(blobUrl); } catch {}
  activeBlobUrls.delete(blobUrl);
}

// ── #188 Dev Mode Performance Profiler HUD ──
let hudEl = null;
let hudRaf = 0;

export function togglePerfHud() {
  if (hudEl) {
    cancelAnimationFrame(hudRaf);
    hudEl.remove();
    hudEl = null;
    return false;
  }
  hudEl = document.createElement('div');
  hudEl.id = 'lf-perf-hud';
  hudEl.style.cssText =
    'position:fixed;bottom:14px;right:14px;z-index:10090;padding:10px 14px;border-radius:12px;background:rgba(12,12,16,0.88);border:1px solid rgba(255,255,255,0.14);color:#4ade80;font-family:monospace;font-size:11px;line-height:1.5;pointer-events:none;backdrop-filter:blur(10px);';
  document.body.appendChild(hudEl);

  let frames = 0;
  let last = performance.now();
  let fps = 60;
  const tick = (now) => {
    frames++;
    if (now - last >= 500) {
      fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
      const heapMb = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : 'N/A';
      const ctx = window.audioPlayer?.audioContext;
      const lat = ctx?.baseLatency ? `${(ctx.baseLatency * 1000).toFixed(1)}ms` : 'N/A';
      hudEl.innerHTML =
        `FPS: ${fps}<br>Heap: ${heapMb} MB<br>AudioCtx: ${ctx?.state || 'none'} (${lat})<br>Blobs: ${activeBlobUrls.size}`;
    }
    hudRaf = requestAnimationFrame(tick);
  };
  hudRaf = requestAnimationFrame(tick);
  return true;
}

// ── #198 In-App Bug Report & Feedback Modal (submits to POST /feedback/report) ──
export function openFeedbackModal(context = {}) {
  document.getElementById('lf-feedback-overlay')?.remove();
  const apiBase = typeof API_BASE !== 'undefined' ? API_BASE : 'https://api.trylyricsflow.com';

  const overlay = document.createElement('div');
  overlay.id = 'lf-feedback-overlay';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:10080;background:rgba(0,0,0,0.62);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;padding:16px;';
  overlay.innerHTML = `
    <div style="width:min(480px,95vw);background:rgba(24,24,30,0.96);border:1px solid rgba(255,255,255,0.12);border-radius:18px;padding:22px;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.55);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <h3 style="margin:0;font-size:17px;">Report a Bug / Send Feedback</h3>
        <button id="lf-fb-close" style="background:none;border:none;color:#aaa;font-size:20px;cursor:pointer;">&times;</button>
      </div>
      <div style="display:grid;gap:10px;font-size:13px;">
        <input id="lf-fb-title" placeholder="Short summary" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;">
        <textarea id="lf-fb-desc" rows="4" placeholder="What happened? Steps to reproduce..." style="padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#fff;resize:vertical;"></textarea>
        <div style="font-size:11px;opacity:.6;">Auto-attached: Track ${escapeHTML(String(context.trackId || 'none'))} &middot; Engine ${escapeHTML(String(context.audioEngine || 'unknown'))} &middot; ${escapeHTML(navigator.platform)}</div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button id="lf-fb-cancel" style="padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#fff;cursor:pointer;">Cancel</button>
        <button id="lf-fb-send" style="padding:8px 16px;border-radius:10px;border:none;background:#fa243c;color:#fff;font-weight:600;cursor:pointer;">Submit</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('#lf-fb-close')?.addEventListener('click', close);
  overlay.querySelector('#lf-fb-cancel')?.addEventListener('click', close);
  overlay.querySelector('#lf-fb-send')?.addEventListener('click', async () => {
    const title = overlay.querySelector('#lf-fb-title')?.value?.trim();
    const description = overlay.querySelector('#lf-fb-desc')?.value?.trim() || '';
    if (!title) {
      showToast('Please enter a short summary.', 'warning');
      return;
    }
    try {
      const res = await fetch(`${apiBase}/feedback/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          appVersion: '1.0.0',
          os: navigator.platform,
          trackId: context.trackId,
          audioEngine: context.audioEngine,
          errorStack: context.errorStack,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast(`Feedback submitted (${data.id}). Thank you!`, 'success');
        close();
      } else {
        showToast('Failed to submit feedback.', 'error');
      }
    } catch {
      showToast('Network error submitting feedback.', 'error');
    }
  });
}

if (typeof window !== 'undefined') {
  window.togglePerfHud = togglePerfHud;
  window.openFeedbackModal = openFeedbackModal;
  window.trackBlobUrl = trackBlobUrl;
  window.revokeTrackedBlobUrl = revokeTrackedBlobUrl;
}
