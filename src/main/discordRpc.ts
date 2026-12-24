/**
 * LyricsFlow - Discord Rich Presence
 *
 * Modeled after Astra & Spotify native rich presence standards:
 * - Clean details (Track title) with U+200B padding & truncation
 * - Clean state (Artist name, or "Paused • {Artist}" when paused)
 * - Hyperlinks on track title, artist name, and artwork
 * - statusDisplayType: 1 so the sidebar shows "Listening to {Artist}"
 * - Audio format / quality or album in the cover art hover tooltip (large_text)
 * - Interactive buttons ("Listen on LyricsFlow" & "Play on Apple Music")
 * - Native Discord elapsed / remaining progress bar
 *
 * @license MIT
 * @copyright 2026 Nurislam Aibekuly, Yaseen Abou'asy & LyricsFlow™.
 */

import { Client } from '@xhayper/discord-rpc';

const CLIENT_ID = '1505997500341944380';
const LOGO = 'https://trylyricsflow.com/images/icon.png';
const ICON_PLAY = 'https://trylyricsflow.com/images/icon.png';
const ICON_PAUSE = 'https://trylyricsflow.com/images/icon.png';

const DISCORD_SHORT_TITLE_PADDING = '\u200B';
const DISCORD_TRUNCATION_SUFFIX = '\u2026';

export const ENABLED = true;

let client = null;
let isConnected = false;
let currentActivity = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let isConnecting = false;
let lastActivityError = '';

const artworkCache = new Map();
let artworkFetchInFlight = null;
const animatedArtCache = new Map();
const animatedArtFetchInFlight = new Set();

function createClient() {
  if (client) {
    try { client.removeAllListeners?.(); } catch { }
    try { client.destroy?.().catch?.(() => { }); } catch { }
    client = null;
  }

  client = new Client({ clientId: CLIENT_ID });

  client.on('ready', () => {
    isConnected = true;
    isConnecting = false;
    reconnectAttempts = 0;
    lastSentKey = '';
    console.log('[Discord RPC] Connected as', client.user?.username || 'User');
    if (currentActivity) {
      setActivity(currentActivity);
    }
  });

  const handleDisconnect = (reason = 'disconnected') => {
    const wasConnected = isConnected;
    isConnected = false;
    isConnecting = false;
    if (wasConnected) {
      console.log(`[Discord RPC] Disconnected (${reason}) — will reconnect automatically`);
    }
    scheduleReconnect(true);
  };

  client.on('disconnected', () => handleDisconnect('disconnected'));
  client.on('close', () => handleDisconnect('close'));
  client.on('error', (err) => {
    console.warn('[Discord RPC] Client error:', err?.message || err);
    handleDisconnect('error');
  });
}

export function initDiscordRPC() {
  if (!ENABLED) return;
  if (client) return;
  createClient();
  tryConnect();
}

function scheduleReconnect(recreateClient = false) {
  if (!ENABLED || reconnectTimer) return;
  const delayMs = Math.min(20000, 3000 * Math.pow(1.6, reconnectAttempts));
  reconnectAttempts = Math.min(reconnectAttempts + 1, 6);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (recreateClient || !client) {
      createClient();
    }
    tryConnect();
  }, delayMs);
}

function tryConnect() {
  if (!ENABLED || isConnecting) return;
  if (!client) createClient();
  isConnecting = true;
  client.login().catch((err) => {
    isConnecting = false;
    isConnected = false;
    console.warn('[Discord RPC] Login failed (Discord may not be running):', err?.message || err);
    scheduleReconnect(true);
  });
}

function truncateDiscordField(value, maxLength = 128) {
  if (!value) return '';
  const s = String(value).trim();
  if (s.length <= maxLength) return s;
  return s.slice(0, maxLength - 1) + DISCORD_TRUNCATION_SUFFIX;
}

function normalizeTitle(title, maxLength = 128) {
  if (!title) return null;
  const normalized = String(title).trim();
  if (!normalized) return null;
  const padded = normalized.length === 1 ? `${normalized}${DISCORD_SHORT_TITLE_PADDING}` : normalized;
  return truncateDiscordField(padded, maxLength);
}

function cleanArtistString(artist, audioQuality) {
  if (!artist) return '';
  let str = String(artist).trim();

  if (audioQuality) {
    const qRaw = audioQuality.trim();
    if (qRaw && str.includes(qRaw)) {
      str = str.replace(qRaw, '').trim();
    }
    const normalizedQuality = qRaw.replace(/[•\-\s]+/g, '.*');
    try {
      str = str.replace(new RegExp(normalizedQuality, 'gi'), '').trim();
    } catch { }
  }

  str = str.replace(/\b(AAC|ALAC|Lossless|Hi-Res|Dolby\s*Atmos|Atmos|EC3|AC3|FLAC|MP3)\b.*$/i, '').trim();
  str = str.replace(/[\s•\-–—:|]+$/, '').trim();

  return str || 'Unknown Artist';
}

function formatCodecLabel(audioQuality) {
  if (!audioQuality) return '';
  const q = String(audioQuality).toLowerCase();
  if (q.includes('atmos') || q.includes('spatial') || q.includes('dolby')) {
    return 'Dolby Atmos';
  } else if (q.includes('alac') || q.includes('lossless') || q.includes('hi-res') || q.includes('flac')) {
    return 'ALAC';
  } else if (q.includes('aac')) {
    return 'AAC';
  }
  return audioQuality.split('•')[0].trim() || 'AAC';
}

function upscaleArtworkTo900(url) {
  if (!url || typeof url !== 'string') return null;
  if (!url.startsWith('http://') && !url.startsWith('https://')) return null;
  if (url.startsWith('blob:') || url.startsWith('data:')) return null;

  let u = url;
  if (u.includes('{w}x{h}')) {
    return u.replace('{w}', '900').replace('{h}', '900').replace('{c}', '').replace('{f}', 'jpg');
  }
  if (u.includes('100x100')) {
    return u.replace('100x100', '900x900');
  }
  if (u.includes('600x600')) {
    return u.replace('600x600', '900x900');
  }
  if (u.includes('512x512')) {
    return u.replace('512x512', '900x900');
  }
  return u;
}

async function fetchAndCacheArtwork900(trackId) {
  if (!trackId || artworkCache.has(trackId) || artworkFetchInFlight === trackId) {
    return;
  }
  artworkFetchInFlight = trackId;

  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${trackId}`);
    if (res.ok) {
      const data = await res.json();
      const rawUrl = data?.results?.[0]?.artworkUrl100;
      if (rawUrl) {
        artworkCache.set(trackId, upscaleArtworkTo900(rawUrl));
        if (currentActivity && String(currentActivity.songId) === String(trackId)) {
          lastSentKey = '';
          setActivity(currentActivity);
        }
      }
    }
  } catch { } finally {
    if (artworkFetchInFlight === trackId) {
      artworkFetchInFlight = null;
    }
  }
}

async function checkAnimatedArtwork(trackId) {
  if (!trackId || animatedArtCache.has(trackId) || animatedArtFetchInFlight.has(trackId)) {
    return;
  }
  animatedArtFetchInFlight.add(trackId);
  const animatedUrl = `https://api.trylyricsflow.com/animatedart/gif?song=${trackId}&for_rpc=1`;
  try {
    const res = await fetch(animatedUrl, { method: 'HEAD' });
    const contentType = res.headers.get('content-type') || '';
    const hasAnimated = res.ok && contentType.startsWith('image/');
    animatedArtCache.set(trackId, hasAnimated);
    if (hasAnimated && currentActivity && String(currentActivity.songId) === String(trackId)) {
      lastSentKey = '';
      setActivity(currentActivity);
    }
  } catch {
    animatedArtCache.set(trackId, false);
  } finally {
    animatedArtFetchInFlight.delete(trackId);
  }
}

function sendRawSetActivity(rawActivity) {
  if (typeof client?.request === 'function') {
    return client.request('SET_ACTIVITY', {
      pid: process.pid,
      activity: rawActivity
    });
  }
  return Promise.reject(new Error('client.request is unavailable'));
}

let lastSentKey = '';
let lastSentTime = 0;

/**
 * Update Discord Rich Presence
 */
export function setActivity(data) {
  if (!ENABLED) return;
  currentActivity = data;
  if (!client || !isConnected || !client.user) return;

  if (!data || !data.title) {
    lastSentKey = '';
    client.user.clearActivity().catch(() => { });
    return;
  }

  const posSec = Math.max(0, Math.floor(data.position || 0));
  const durSec = Math.max(0, Math.floor(data.duration || 0));
  const isPlaying = Boolean(data.isPlaying);
  const trackId = data.songId ? String(data.songId).trim() : null;
  const audioQuality = data.audioQuality ? String(data.audioQuality).trim() : '';
  const hasTrackId = Boolean(trackId && /^\d+$/.test(trackId));

  const nowMs = Date.now();
  if (lastSentKey) {
    try {
      const prev = JSON.parse(lastSentKey);
      const sameTrack = prev.trackId === (trackId || data.title) && prev.audioQuality === audioQuality;
      const samePlayState = prev.isPlaying === isPlaying;

      if (sameTrack && samePlayState) {
        const elapsedRealSec = Math.floor((nowMs - lastSentTime) / 1000);
        const expectedPosSec = prev.isPlaying ? prev.posSec + elapsedRealSec : prev.posSec;
        // Don't flood Discord gateway if playback is advancing smoothly within ±1s drift
        const isSeekOrDrift = Math.abs(posSec - expectedPosSec) > 1;

        if (!isSeekOrDrift) {
          return;
        }
      }
    } catch { }
  }

  lastSentKey = JSON.stringify({ trackId: trackId || data.title, audioQuality, isPlaying, posSec, durSec });
  lastSentTime = nowMs;

  const details = normalizeTitle(data.title, 128) || 'Unknown Track';
  const artistClean = cleanArtistString(data.artist, audioQuality);
  const albumClean = data.album ? String(data.album).trim() : '';
  const codecLabel = formatCodecLabel(audioQuality);

  // Line 2 (state) on Discord profile card:
  const stateText = artistClean || 'Unknown Artist';
  const state = truncateDiscordField(
    isPlaying ? stateText : `Paused • ${stateText}`,
    128
  );

  let largeImageText = 'LyricsFlow';
  if (albumClean && codecLabel) {
    largeImageText = truncateDiscordField(`${albumClean} • ${codecLabel}`, 128);
  } else if (albumClean) {
    largeImageText = truncateDiscordField(albumClean, 128);
  } else if (codecLabel) {
    largeImageText = truncateDiscordField(codecLabel, 128);
  }

  const normalArtwork = upscaleArtworkTo900(data.artUrl) || (hasTrackId ? artworkCache.get(trackId) : null) || LOGO;
  let largeImageKey = normalArtwork;
  if (hasTrackId) {
    if (animatedArtCache.get(trackId) === true) {
      largeImageKey = `https://api.trylyricsflow.com/animatedart/gif?song=${trackId}&for_rpc=1`;
    } else if (!animatedArtCache.has(trackId)) {
      checkAnimatedArtwork(trackId);
    }
    if (!data.artUrl && !artworkCache.has(trackId)) {
      fetchAndCacheArtwork900(trackId);
    }
  }

  const trackUrl = hasTrackId ? `https://trylyricsflow.com/song/${trackId}` : undefined;
  const artistUrl = data.artistUrl && /^https?:\/\//i.test(data.artistUrl)
    ? data.artistUrl
    : (trackUrl || 'https://trylyricsflow.com');
  const coverUrl = /^https?:\/\//i.test(largeImageKey) ? largeImageKey : LOGO;
  const smallIcon = isPlaying ? LOGO : ICON_PAUSE;
  const smallText = isPlaying ? 'LyricsFlow' : 'Paused';

  const buttons = [];
  if (hasTrackId) {
    buttons.push({
      label: 'Listen on LyricsFlow',
      url: `https://trylyricsflow.com/song/${trackId}`
    });
    buttons.push({
      label: 'Play on Apple Music',
      url: `https://music.apple.com/song/${trackId}`
    });
  } else {
    buttons.push({
      label: 'Get LyricsFlow',
      url: 'https://trylyricsflow.com'
    });
  }

  const startSec = isPlaying && durSec > 0 ? Math.floor((nowMs / 1000) - posSec) : undefined;
  const endSec = isPlaying && durSec > 0 ? Math.floor((nowMs / 1000) + (durSec - posSec)) : undefined;

  // Raw IPC payload with snake_case fields (details_url, state_url, status_display_type, assets.*)
  const rawActivity = {
    type: 2, // Listening to
    status_display_type: 1, // 1 = State (Artist) in sidebar ("Listening to Artist"); 2 = Track title
    details,
    ...(trackUrl ? { details_url: trackUrl } : {}),
    state,
    state_url: artistUrl,
    assets: {
      large_image: largeImageKey,
      large_text: largeImageText,
      large_url: coverUrl,
      small_image: smallIcon,
      small_text: smallText,
      small_url: 'https://trylyricsflow.com'
    },
    ...(startSec !== undefined && endSec !== undefined
      ? { timestamps: { start: startSec, end: endSec } }
      : {}),
    ...(buttons.length > 0 ? { buttons: buttons.slice(0, 2) } : {}),
    instance: false
  };

  sendRawSetActivity(rawActivity).catch(() => {
    // Fallback if client.request is not exposed in this version
    const activity = {
      type: 2,
      statusDisplayType: 1,
      details,
      ...(trackUrl ? { detailsUrl: trackUrl } : {}),
      state,
      stateUrl: artistUrl,
      largeImageKey,
      largeImageText,
      largeUrl: coverUrl,
      smallImageKey: smallIcon,
      smallImageText: smallText,
      ...(isPlaying && durSec > 0
        ? {
            startTimestamp: Math.floor(nowMs - (posSec * 1000)),
            endTimestamp: Math.floor(nowMs + ((durSec - posSec) * 1000))
          }
        : {}),
      ...(buttons.length > 0 ? { buttons: buttons.slice(0, 2) } : {}),
      instance: false
    };

    client.user.setActivity(activity).catch((err) => {
      const msg = err?.message || '';
      if (msg && msg !== lastActivityError) {
        lastActivityError = msg;
        console.warn('[Discord RPC] Error setting activity:', msg);
      }
      if (/closed|destroyed|pipe|socket|EPIPE|ENOENT|connection/i.test(msg)) {
        isConnected = false;
        scheduleReconnect(true);
      }
    });
  });
}

export function clearActivity() {
  currentActivity = null;
  if (!client || !isConnected || !client.user) return;
  client.user.clearActivity().catch(() => { });
}