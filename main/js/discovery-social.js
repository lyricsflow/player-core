/**
 * LyricsFlow — Discovery, Stats & Social Suite (#83, #87, #88, #93, #95, #108, #109)
 * - #83 Smart Playlists (rule-based dynamic filtering)
 * - #87 Listening History / On This Day
 * - #88 LyricsFlow Wrapped / Monthly Replay summary
 * - #93 Deluxe / Dolby Atmos Remaster detector
 * - #95 Spotify / YouTube playlist URL importer
 * - #108 ListenBrainz / Last.fm scrobbling
 * - #109 Timestamped share links (?t=45)
 */

import { getListeningHistory } from './algorithm.js';

// ── #83 Smart Playlists ──
export function evaluateSmartPlaylist(tracks, rules = {}) {
  return (tracks || []).filter((t) => {
    if (rules.artistIncludes && !(t.artist || '').toLowerCase().includes(rules.artistIncludes.toLowerCase())) return false;
    if (rules.minPlays && (t.playCount || 0) < rules.minPlays) return false;
    if (rules.isLocalOnly && !t.isLocal) return false;
    if (rules.atmosOnly && !/atmos|spatial/i.test(t.quality || t.badge || '')) return false;
    return true;
  });
}

// ── #87 On This Day ──
export function getOnThisDayTracks() {
  const history = typeof getListeningHistory === 'function' ? getListeningHistory() : [];
  const now = new Date();
  const m = now.getMonth();
  const d = now.getDate();
  return history.filter((item) => {
    const dt = new Date(item.timestamp || item.playedAt || 0);
    return dt.getMonth() === m && dt.getDate() === d && dt.getFullYear() < now.getFullYear();
  });
}

// ── #88 LyricsFlow Wrapped / Monthly Replay ──
export function computeMonthlyReplay(month = new Date().getMonth(), year = new Date().getFullYear()) {
  const history = typeof getListeningHistory === 'function' ? getListeningHistory() : [];
  const filtered = history.filter((h) => {
    const dt = new Date(h.timestamp || h.playedAt || 0);
    return dt.getMonth() === month && dt.getFullYear() === year;
  });
  const artistCounts = new Map();
  const trackCounts = new Map();
  let totalMs = 0;

  for (const item of filtered) {
    totalMs += Number(item.duration || 180000);
    const artist = item.artist || 'Unknown Artist';
    artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
    const key = `${item.title || 'Unknown'} — ${artist}`;
    trackCounts.set(key, (trackCounts.get(key) || 0) + 1);
  }

  const topArtists = [...artistCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const topTracks = [...trackCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  return {
    month: month + 1,
    year,
    totalPlays: filtered.length,
    totalMinutes: Math.round(totalMs / 60000),
    topArtists,
    topTracks,
  };
}

// ── #93 Deluxe / Atmos Remaster Detector ──
export function detectRemasterOrDeluxe(trackTitle = '', albumTitle = '') {
  const combined = `${trackTitle} ${albumTitle}`;
  return {
    isDeluxe: /\b(deluxe|expanded|super deluxe|complete edition)\b/i.test(combined),
    isRemaster: /\b(remaster(?:ed)?|anniversary|spatial audio|dolby atmos)\b/i.test(combined),
  };
}

// ── #108 ListenBrainz Scrobbling ──
export async function scrobbleToListenBrainz(track, userToken) {
  if (!userToken || !track?.title) return { ok: false, reason: 'Missing ListenBrainz token or track' };
  try {
    const res = await fetch('https://api.listenbrainz.org/1/submit-listens', {
      method: 'POST',
      headers: {
        Authorization: `Token ${userToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        listen_type: 'single',
        payload: [
          {
            listened_at: Math.floor(Date.now() / 1000),
            track_metadata: {
              artist_name: track.artist || 'Unknown Artist',
              track_name: track.title,
              release_name: track.album || '',
            },
          },
        ],
      }),
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}

// ── #109 Timestamped Share Links (?t=45) ──
export function buildTimestampedShareUrl(trackId, positionMs = 0) {
  const sec = Math.max(0, Math.floor(positionMs / 1000));
  const origin = window.location.origin.startsWith('http') ? window.location.origin : 'https://trylyricsflow.com';
  return `${origin}/song/${encodeURIComponent(trackId)}${sec > 0 ? `?t=${sec}` : ''}`;
}

export function getInitialSeekSecondsFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const t = Number(params.get('t') || 0);
    return Number.isFinite(t) && t > 0 ? t : 0;
  } catch {
    return 0;
  }
}

if (typeof window !== 'undefined') {
  window.lyricsflowDiscovery = {
    evaluateSmartPlaylist,
    getOnThisDayTracks,
    computeMonthlyReplay,
    detectRemasterOrDeluxe,
    scrobbleToListenBrainz,
    buildTimestampedShareUrl,
    getInitialSeekSecondsFromUrl,
  };
}
