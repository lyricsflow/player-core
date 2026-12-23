/**
 * LyricsFlow — Taste Signals & Rollup Store (v1)
 * Stores compact listening events (rolling cap 2,000) and per-entity rollups
 * under `lyricsflow_taste_v1` in localStorage.
 */

const TASTE_STORAGE_KEY = 'lyricsflow_taste_v1';
const MAX_EVENTS = 2000;
const FAST_SKIP_MS = 15000;
const COMPLETION_RATIO = 0.8;
const MID_SKIP_RATIO = 0.5;
const LIBRARY_REMOVAL_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function createEmptyStore() {
  return {
    version: 1,
    events: [],
    rollups: {
      tracks: {},
      artists: {},
      genres: {},
      labels: {},
      hours: {},
      days: {}
    },
    controls: {
      suggestLess: { tracks: {}, artists: {}, albums: {} },
      muted: { artists: {}, tracks: {} },
      removedFromLibrary: { tracks: {}, albums: {}, artists: {} },
      superFavorites: {},
      pinnedGenres: [],
      hiddenGenres: [],
      cleanOnly: false,
      preferAtmosLossless: true
    },
    tuners: {
      familiarVsDiscovery: 0.5,
      chillVsHype: 0.5,
      classicVsNew: 0.5
    },
    metrics: {}
  };
}

export function loadTasteStore() {
  try {
    const raw = localStorage.getItem(TASTE_STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw);
    const base = createEmptyStore();
    return {
      ...base,
      ...parsed,
      rollups: { ...base.rollups, ...(parsed.rollups || {}) },
      controls: {
        ...base.controls,
        ...(parsed.controls || {}),
        suggestLess: { ...base.controls.suggestLess, ...(parsed.controls?.suggestLess || {}) },
        muted: { ...base.controls.muted, ...(parsed.controls?.muted || {}) },
        removedFromLibrary: { ...base.controls.removedFromLibrary, ...(parsed.controls?.removedFromLibrary || {}) },
        superFavorites: { ...(parsed.controls?.superFavorites || {}) },
        pinnedGenres: Array.isArray(parsed.controls?.pinnedGenres) ? parsed.controls.pinnedGenres : [],
        hiddenGenres: Array.isArray(parsed.controls?.hiddenGenres) ? parsed.controls.hiddenGenres : []
      },
      tuners: { ...base.tuners, ...(parsed.tuners || {}) },
      metrics: parsed.metrics || {}
    };
  } catch {
    return createEmptyStore();
  }
}

export function saveTasteStore(store) {
  try {
    if (Array.isArray(store.events) && store.events.length > MAX_EVENTS) {
      store.events = store.events.slice(-MAX_EVENTS);
    }
    localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Prune oldest half of events if localStorage quota is tight
    try {
      if (Array.isArray(store.events) && store.events.length > 200) {
        store.events = store.events.slice(-Math.floor(store.events.length / 2));
        localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(store));
      }
    } catch {}
  }
}

export function computeSessionMultiplier(ev) {
  const vol = Math.max(0, Math.min(1, Number(ev?.vol ?? 1)));
  const foc = ev?.foc ? 1 : 0;
  return Number((0.5 + 0.35 * vol + 0.15 * foc).toFixed(3));
}

export function classifyPlayOutcome(playedMs, durMs) {
  const played = Math.max(0, Number(playedMs) || 0);
  const dur = Math.max(0, Number(durMs) || 0);
  const ratio = dur > 0 ? played / dur : 0;
  const completed = dur > 0 ? ratio >= COMPLETION_RATIO : played >= 120000;
  const fastSkip = !completed && played < FAST_SKIP_MS && (dur === 0 || ratio < MID_SKIP_RATIO);
  const midSkip = !completed && !fastSkip && played >= FAST_SKIP_MS && dur > 0 && ratio < MID_SKIP_RATIO;
  return { completed, fastSkip, midSkip, ratio };
}

function ensureTrackRollup(rollups, id, meta = {}) {
  if (!rollups.tracks[id]) {
    rollups.tracks[id] = {
      plays: 0,
      totalMs: 0,
      completions: 0,
      fastSkips: 0,
      midSkips: 0,
      rewinds: 0,
      repeats: 0,
      queueAdds: 0,
      lyricsEngagements: 0,
      searchPlays: 0,
      lastTs: 0,
      aId: meta.aId || null,
      artist: meta.artist || '',
      title: meta.title || '',
      genres: Array.isArray(meta.genres) ? meta.genres.slice(0, 4) : [],
      releaseYear: meta.releaseYear || null,
      recordLabel: meta.recordLabel || ''
    };
  }
  return rollups.tracks[id];
}

function ensureArtistRollup(rollups, artistKey, artistName = '') {
  if (!rollups.artists[artistKey]) {
    rollups.artists[artistKey] = {
      plays: 0,
      totalMs: 0,
      completions: 0,
      fastSkips: 0,
      midSkips: 0,
      rewinds: 0,
      repeats: 0,
      lastTs: 0,
      name: artistName || artistKey
    };
  }
  return rollups.artists[artistKey];
}

export function recordPlaySession(session = {}) {
  const id = String(session.id || session.trackId || session.amTrackId || '').trim();
  if (!id) return null;

  const ts = Number(session.ts) || Date.now();
  const aId = session.aId ? String(session.aId) : (session.artistId ? String(session.artistId) : null);
  const artistName = String(session.artist || session.artistName || '').trim();
  const title = String(session.title || session.name || session.trackName || '').trim();
  const dur = Math.max(0, Math.round(Number(session.dur || session.durationMs || 0)));
  const played = Math.max(0, Math.round(Number(session.played || 0)));
  const rw = Math.max(0, Math.round(Number(session.rw || 0)));
  const rpt = Math.max(0, Math.round(Number(session.rpt || 0)));
  const q = session.q ? 1 : 0;
  const src = String(session.src || 'direct');
  const vol = Math.max(0, Math.min(1, Number(session.vol ?? 1)));
  const foc = session.foc === 0 || session.foc === false ? 0 : 1;
  const lyr = Math.max(0, Math.round(Number(session.lyr || 0)));
  const shelf = session.shelf ? String(session.shelf) : null;
  const genres = Array.isArray(session.genres) ? session.genres.filter(Boolean) : [];
  const releaseYear = session.releaseYear || (session.releaseDate ? new Date(session.releaseDate).getFullYear() : null);
  const recordLabel = String(session.recordLabel || '').trim();

  const ev = { ts, id, aId, dur, played, rw, rpt, q, src, vol: Number(vol.toFixed(2)), foc, lyr, shelf };
  const store = loadTasteStore();
  store.events.push(ev);
  if (store.events.length > MAX_EVENTS) {
    store.events = store.events.slice(-MAX_EVENTS);
  }

  const { completed, fastSkip, midSkip } = classifyPlayOutcome(played, dur);
  const tr = ensureTrackRollup(store.rollups, id, { aId, artist: artistName, title, genres, releaseYear, recordLabel });
  tr.plays += 1;
  tr.totalMs += played;
  if (completed) tr.completions += 1;
  if (fastSkip) tr.fastSkips += 1;
  if (midSkip) tr.midSkips += 1;
  tr.rewinds += rw;
  tr.repeats += rpt;
  tr.lastTs = Math.max(tr.lastTs, ts);
  if (aId && !tr.aId) tr.aId = aId;
  if (artistName && !tr.artist) tr.artist = artistName;
  if (title && !tr.title) tr.title = title;
  if (genres.length && !tr.genres.length) tr.genres = genres.slice(0, 4);
  if (releaseYear && !tr.releaseYear) tr.releaseYear = releaseYear;
  if (recordLabel && !tr.recordLabel) tr.recordLabel = recordLabel;

  const artistKey = aId || (artistName ? `name:${artistName.toLowerCase()}` : null);
  if (artistKey) {
    const ar = ensureArtistRollup(store.rollups, artistKey, artistName);
    ar.plays += 1;
    ar.totalMs += played;
    if (completed) ar.completions += 1;
    if (fastSkip) ar.fastSkips += 1;
    if (midSkip) ar.midSkips += 1;
    ar.rewinds += rw;
    ar.repeats += rpt;
    ar.lastTs = Math.max(ar.lastTs, ts);
  }

  for (const g of genres) {
    const gk = String(g).trim();
    if (!gk) continue;
    if (!store.rollups.genres[gk]) {
      store.rollups.genres[gk] = { plays: 0, totalMs: 0, completions: 0, lastTs: 0 };
    }
    store.rollups.genres[gk].plays += 1;
    store.rollups.genres[gk].totalMs += played;
    if (completed) store.rollups.genres[gk].completions += 1;
    store.rollups.genres[gk].lastTs = Math.max(store.rollups.genres[gk].lastTs, ts);
  }

  if (recordLabel) {
    if (!store.rollups.labels) store.rollups.labels = {};
    if (!store.rollups.labels[recordLabel]) {
      store.rollups.labels[recordLabel] = { plays: 0, totalMs: 0, lastTs: 0 };
    }
    store.rollups.labels[recordLabel].plays += 1;
    store.rollups.labels[recordLabel].totalMs += played;
    store.rollups.labels[recordLabel].lastTs = Math.max(store.rollups.labels[recordLabel].lastTs, ts);
  }

  const d = new Date(ts);
  const hourKey = String(d.getHours());
  const dayKey = String(d.getDay());
  if (!store.rollups.hours[hourKey]) store.rollups.hours[hourKey] = { plays: 0, totalMs: 0 };
  store.rollups.hours[hourKey].plays += 1;
  store.rollups.hours[hourKey].totalMs += played;

  if (!store.rollups.days[dayKey]) store.rollups.days[dayKey] = { plays: 0, totalMs: 0 };
  store.rollups.days[dayKey].plays += 1;
  store.rollups.days[dayKey].totalMs += played;

  if (shelf) {
    if (!store.metrics[shelf]) {
      store.metrics[shelf] = { impressions: 0, clicks: 0, plays: 0, completions: 0, fastSkips: 0 };
    }
    store.metrics[shelf].plays += 1;
    if (completed) store.metrics[shelf].completions += 1;
    if (fastSkip) store.metrics[shelf].fastSkips += 1;
  }

  saveTasteStore(store);
  return ev;
}

export function recordQueueAdd(track, mode = 'next') {
  const id = String(track?.id || track?.trackId || track?.amTrackId || '').trim();
  if (!id) return;
  const store = loadTasteStore();
  const tr = ensureTrackRollup(store.rollups, id, {
    aId: track.artistId || null,
    artist: track.artist || track.artistName || '',
    title: track.title || track.name || track.trackName || ''
  });
  tr.queueAdds += 1;
  tr.lastTs = Math.max(tr.lastTs, Date.now());
  store.events.push({
    ts: Date.now(),
    id,
    aId: tr.aId,
    dur: Number(track.durationMs || 0),
    played: 0,
    rw: 0,
    rpt: 0,
    q: mode === 'last' ? 1 : 2,
    src: 'queue',
    vol: 1,
    foc: 1,
    lyr: 0,
    shelf: null
  });
  saveTasteStore(store);
}

export function recordLyricsEngagement(track, action = 'open') {
  const id = String(track?.id || track?.trackId || track?.amTrackId || '').trim();
  if (!id) return;
  const store = loadTasteStore();
  const tr = ensureTrackRollup(store.rollups, id, {
    aId: track.artistId || null,
    artist: track.artist || track.artistName || '',
    title: track.title || track.name || track.trackName || ''
  });
  tr.lyricsEngagements += 1;
  tr.lastTs = Math.max(tr.lastTs, Date.now());
  store.events.push({
    ts: Date.now(),
    id,
    aId: tr.aId,
    dur: Number(track.durationMs || 0),
    played: 0,
    rw: 0,
    rpt: 0,
    q: 0,
    src: `lyrics:${action}`,
    vol: 1,
    foc: 1,
    lyr: 1,
    shelf: null
  });
  saveTasteStore(store);
}

export function recordSearchPlay(track, query = '') {
  const id = String(track?.id || track?.trackId || track?.amTrackId || '').trim();
  if (!id) return;
  const store = loadTasteStore();
  const tr = ensureTrackRollup(store.rollups, id, {
    aId: track.artistId || null,
    artist: track.artist || track.artistName || '',
    title: track.title || track.name || track.trackName || ''
  });
  tr.searchPlays += 1;
  tr.lastTs = Math.max(tr.lastTs, Date.now());
  store.events.push({
    ts: Date.now(),
    id,
    aId: tr.aId,
    dur: Number(track.durationMs || 0),
    played: 0,
    rw: 0,
    rpt: 0,
    q: 0,
    src: query ? 'search' : 'search_direct',
    vol: 1,
    foc: 1,
    lyr: 0,
    shelf: null
  });
  saveTasteStore(store);
}

export function getTotalListeningMs() {
  const store = loadTasteStore();
  let total = 0;
  for (const tr of Object.values(store.rollups.tracks || {})) {
    total += Number(tr.totalMs) || 0;
  }
  return total;
}

export function getTasteSnapshot() {
  return loadTasteStore();
}

// ── Phase 2: Explicit Controls, Ratings & Audio Quality (#11-#15, #19, #20, #40) ──

function normalizeKey(v) {
  return String(v || '').trim().toLowerCase();
}

export function markSuggestLess(type, id, label = '') {
  const key = String(id || '').trim();
  if (!key || !['tracks', 'artists', 'albums'].includes(type)) return;
  const store = loadTasteStore();
  store.controls.suggestLess[type][key] = { ts: Date.now(), label: String(label || key) };
  saveTasteStore(store);
}

export function clearSuggestLess(type, id) {
  const key = String(id || '').trim();
  if (!key || !storeExistsBucket(type)) return;
  const store = loadTasteStore();
  delete store.controls.suggestLess[type][key];
  saveTasteStore(store);
}

function storeExistsBucket(type) {
  return ['tracks', 'artists', 'albums'].includes(type);
}

export function isSuggestedLess(type, id) {
  const key = String(id || '').trim();
  if (!key || !storeExistsBucket(type)) return false;
  const store = loadTasteStore();
  return Boolean(store.controls.suggestLess[type][key]);
}

export function recordLibraryRemoval(type, id) {
  const key = String(id || '').trim();
  if (!key || !['tracks', 'albums', 'artists'].includes(type)) return;
  const store = loadTasteStore();
  store.controls.removedFromLibrary[type][key] = Date.now();
  saveTasteStore(store);
}

export function isRemovedCooldownActive(type, id, now = Date.now()) {
  const key = String(id || '').trim();
  if (!key || !['tracks', 'albums', 'artists'].includes(type)) return false;
  const store = loadTasteStore();
  const ts = store.controls.removedFromLibrary[type][key];
  if (!ts) return false;
  return (now - ts) < LIBRARY_REMOVAL_COOLDOWN_MS;
}

export function muteArtist(artistIdOrName, label = '') {
  const key = normalizeKey(artistIdOrName);
  if (!key) return;
  const store = loadTasteStore();
  store.controls.muted.artists[key] = { ts: Date.now(), label: String(label || artistIdOrName) };
  saveTasteStore(store);
}

export function unmuteArtist(artistIdOrName) {
  const key = normalizeKey(artistIdOrName);
  if (!key) return;
  const store = loadTasteStore();
  delete store.controls.muted.artists[key];
  saveTasteStore(store);
}

export function muteTrack(trackId, label = '') {
  const key = String(trackId || '').trim();
  if (!key) return;
  const store = loadTasteStore();
  store.controls.muted.tracks[key] = { ts: Date.now(), label: String(label || trackId) };
  saveTasteStore(store);
}

export function unmuteTrack(trackId) {
  const key = String(trackId || '').trim();
  if (!key) return;
  const store = loadTasteStore();
  delete store.controls.muted.tracks[key];
  saveTasteStore(store);
}

export function toggleSuperFavorite(trackId, meta = {}) {
  const key = String(trackId || '').trim();
  if (!key) return false;
  const store = loadTasteStore();
  if (store.controls.superFavorites[key]) {
    delete store.controls.superFavorites[key];
    saveTasteStore(store);
    return false;
  }
  store.controls.superFavorites[key] = {
    ts: Date.now(),
    title: meta.title || '',
    artist: meta.artist || '',
    aId: meta.aId || meta.artistId || null
  };
  saveTasteStore(store);
  return true;
}

export function isSuperFavorite(trackId) {
  const key = String(trackId || '').trim();
  if (!key) return false;
  const store = loadTasteStore();
  return Boolean(store.controls.superFavorites[key]);
}

export function getFavoriteMultiplier(trackId, favoriteSet = null) {
  const key = String(trackId || '').trim();
  if (!key) return 1;
  if (isSuperFavorite(key)) return 2.5;
  if (favoriteSet && favoriteSet.has(key)) return 1.8;
  return 1;
}

export function setCleanOnly(enabled) {
  const store = loadTasteStore();
  store.controls.cleanOnly = Boolean(enabled);
  saveTasteStore(store);
}

export function isCleanOnly() {
  return Boolean(loadTasteStore().controls.cleanOnly);
}

export function setPreferAtmosLossless(enabled) {
  const store = loadTasteStore();
  store.controls.preferAtmosLossless = Boolean(enabled);
  saveTasteStore(store);
}

export function isPreferAtmosLossless() {
  return loadTasteStore().controls.preferAtmosLossless !== false;
}

export function togglePinnedGenre(genre) {
  const g = String(genre || '').trim();
  if (!g) return [];
  const store = loadTasteStore();
  const pinned = new Set(store.controls.pinnedGenres || []);
  if (pinned.has(g)) pinned.delete(g);
  else {
    pinned.add(g);
    store.controls.hiddenGenres = (store.controls.hiddenGenres || []).filter(x => x !== g);
  }
  store.controls.pinnedGenres = [...pinned];
  saveTasteStore(store);
  return store.controls.pinnedGenres;
}

export function toggleHiddenGenre(genre) {
  const g = String(genre || '').trim();
  if (!g) return [];
  const store = loadTasteStore();
  const hidden = new Set(store.controls.hiddenGenres || []);
  if (hidden.has(g)) hidden.delete(g);
  else {
    hidden.add(g);
    store.controls.pinnedGenres = (store.controls.pinnedGenres || []).filter(x => x !== g);
  }
  store.controls.hiddenGenres = [...hidden];
  saveTasteStore(store);
  return store.controls.hiddenGenres;
}

export function getGenrePreferences() {
  const store = loadTasteStore();
  return {
    pinned: store.controls.pinnedGenres || [],
    hidden: store.controls.hiddenGenres || []
  };
}

export function isTrackAllowed(track, storeSnapshot = null) {
  if (!track) return false;
  const store = storeSnapshot || loadTasteStore();
  const controls = store.controls || {};
  const id = String(track.id || track.trackId || track.amTrackId || '').trim();
  const aId = normalizeKey(track.artistId || track.aId || '');
  const artistName = normalizeKey(track.artist || track.artistName || '');
  const albumId = String(track.albumId || '').trim();
  const now = Date.now();

  if (id && controls.muted?.tracks?.[id]) return false;
  if (aId && controls.muted?.artists?.[aId]) return false;
  if (artistName && controls.muted?.artists?.[artistName]) return false;

  if (id && controls.suggestLess?.tracks?.[id]) return false;
  if (aId && controls.suggestLess?.artists?.[aId]) return false;
  if (artistName && controls.suggestLess?.artists?.[artistName]) return false;
  if (albumId && controls.suggestLess?.albums?.[albumId]) return false;

  if (id && controls.removedFromLibrary?.tracks?.[id] && (now - controls.removedFromLibrary.tracks[id]) < LIBRARY_REMOVAL_COOLDOWN_MS) return false;
  if (albumId && controls.removedFromLibrary?.albums?.[albumId] && (now - controls.removedFromLibrary.albums[albumId]) < LIBRARY_REMOVAL_COOLDOWN_MS) return false;
  if (aId && controls.removedFromLibrary?.artists?.[aId] && (now - controls.removedFromLibrary.artists[aId]) < LIBRARY_REMOVAL_COOLDOWN_MS) return false;

  if (controls.cleanOnly) {
    const isExp = Boolean(track.is_explicit || track.contentRating === 'explicit');
    if (isExp) return false;
  }

  const hidden = new Set((controls.hiddenGenres || []).map(normalizeKey));
  if (hidden.size > 0 && Array.isArray(track.genres || track.genreNames)) {
    const trackGenres = (track.genres || track.genreNames).map(normalizeKey);
    if (trackGenres.some(g => hidden.has(g))) return false;
  }

  return true;
}

export function getEditionQualityScore(track) {
  const traits = Array.isArray(track?.audioTraits) ? track.audioTraits.map(t => String(t).toLowerCase()) : [];
  let score = 0;
  if (traits.some(t => t.includes('atmos') || t.includes('spatial'))) score += 3;
  if (traits.some(t => t.includes('hi-res-lossless'))) score += 2;
  else if (traits.some(t => t.includes('lossless'))) score += 1;
  return score;
}

export function pickPreferredEdition(candidates = []) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  if (!isPreferAtmosLossless()) return candidates[0];
  let best = candidates[0];
  let bestScore = getEditionQualityScore(best);
  for (let i = 1; i < candidates.length; i++) {
    const s = getEditionQualityScore(candidates[i]);
    if (s > bestScore) {
      best = candidates[i];
      bestScore = s;
    }
  }
  return best;
}

export { LIBRARY_REMOVAL_COOLDOWN_MS, TASTE_STORAGE_KEY };

// ── Phase 3: Temporal Decay, Context & Resurfacing (#21-#28, #30) ──

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function exponentialTimeDecay(ts, halfLifeDays = 14, now = Date.now()) {
  const t = Number(ts) || 0;
  if (t <= 0) return 0.1;
  const ageDays = Math.max(0, (now - t) / DAY_MS);
  return Math.exp((-Math.LN2 * ageDays) / Math.max(0.5, halfLifeDays));
}

export function getTimeOfDayBucket(ts = Date.now()) {
  const h = new Date(ts).getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'late';
}

export function isWeekend(ts = Date.now()) {
  const day = new Date(ts).getDay();
  return day === 0 || day === 6;
}

export function getSeasonBucket(ts = Date.now()) {
  const m = new Date(ts).getMonth();
  if (m === 11 || m <= 1) return 'winter';
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  return 'autumn';
}

export function computeMultiHorizonVectors(now = Date.now()) {
  const store = loadTasteStore();
  const events = store.events || [];
  const trackRollups = store.rollups?.tracks || {};
  const superFavs = store.controls?.superFavorites || {};

  const makeVec = () => ({ artists: new Map(), genres: new Map(), labels: new Map(), tracks: new Map() });
  const short7d = makeVec();
  const medium30d = makeVec();
  const longAll = makeVec();
  const blended = makeVec();

  const addWeight = (vec, key, mapName, w) => {
    if (!key || !Number.isFinite(w) || w === 0) return;
    vec[mapName].set(key, (vec[mapName].get(key) || 0) + w);
  };

  for (const ev of events) {
    const ageDays = Math.max(0, (now - (ev.ts || now)) / DAY_MS);
    const { completed, fastSkip, midSkip } = classifyPlayOutcome(ev.played, ev.dur);
    let signal = 1.0;
    if (completed) signal += 0.65;
    if (fastSkip) signal -= 0.75;
    else if (midSkip) signal -= 0.35;
    if (ev.rw > 0) signal += Math.min(0.6, ev.rw * 0.25);
    if (ev.rpt > 0) signal += Math.min(0.8, ev.rpt * 0.35);
    if (ev.q > 0) signal += 0.35;
    if (ev.lyr > 0) signal += 0.25;
    signal *= computeSessionMultiplier(ev);
    if (superFavs[ev.id]) signal *= 2.5;

    const tr = trackRollups[ev.id] || {};
    const artistKey = ev.aId || (tr.artist ? `name:${normalizeKey(tr.artist)}` : null);
    const genres = Array.isArray(tr.genres) ? tr.genres : [];
    const label = tr.recordLabel || '';

    const w7 = ageDays <= 7 ? signal * exponentialTimeDecay(ev.ts, 3.5, now) : 0;
    const w30 = ageDays <= 30 ? signal * exponentialTimeDecay(ev.ts, 14, now) : 0;
    const wAll = signal * exponentialTimeDecay(ev.ts, 60, now);
    const wBlend = 0.5 * w7 + 0.3 * w30 + 0.2 * wAll;

    const applyTo = (vec, w) => {
      if (!w) return;
      addWeight(vec, ev.id, 'tracks', w);
      addWeight(vec, artistKey, 'artists', w);
      for (const g of genres) addWeight(vec, normalizeKey(g), 'genres', w);
      if (label) addWeight(vec, normalizeKey(label), 'labels', w);
    };

    applyTo(short7d, w7);
    applyTo(medium30d, w30);
    applyTo(longAll, wAll);
    applyTo(blended, wBlend);
  }

  return { short7d, medium30d, longAll, blended };
}

export function getContextAffinityBonus(track, now = Date.now()) {
  const store = loadTasteStore();
  const events = store.events || [];
  const targetBucket = getTimeOfDayBucket(now);
  const targetWeekend = isWeekend(now);
  const targetSeason = getSeasonBucket(now);
  const id = String(track?.id || track?.trackId || '');
  const aId = String(track?.artistId || track?.aId || '');
  let bonus = 0;

  for (let i = events.length - 1; i >= Math.max(0, events.length - 400); i--) {
    const ev = events[i];
    if (ev.id !== id && (!aId || ev.aId !== aId)) continue;
    if (getTimeOfDayBucket(ev.ts) === targetBucket) bonus += 0.08;
    if (isWeekend(ev.ts) === targetWeekend) bonus += 0.05;
    if (getSeasonBucket(ev.ts) === targetSeason) bonus += 0.04;
  }
  return Math.min(0.6, bonus);
}

export function getCurrentObsessions(limit = 12, now = Date.now()) {
  const store = loadTasteStore();
  const events = store.events || [];
  const dayBuckets = new Map(); // trackId -> Set(YYYY-MM-DD)
  const recentCounts = new Map();

  for (const ev of events) {
    if (!ev.id || (now - ev.ts) > 21 * DAY_MS) continue;
    if (ev.played > 0 && ev.played < FAST_SKIP_MS) continue;
    const dayStr = new Date(ev.ts).toISOString().slice(0, 10);
    if (!dayBuckets.has(ev.id)) dayBuckets.set(ev.id, new Set());
    dayBuckets.get(ev.id).add(dayStr);
    recentCounts.set(ev.id, (recentCounts.get(ev.id) || 0) + 1 + (ev.rpt || 0));
  }

  const out = [];
  for (const [id, days] of dayBuckets.entries()) {
    const tr = store.rollups?.tracks?.[id];
    if (!tr) continue;
    const streak = days.size;
    const count = recentCounts.get(id) || 0;
    if (streak >= 2 || count >= 3) {
      out.push({
        id,
        aId: tr.aId || null,
        title: tr.title || 'Song',
        artist: tr.artist || 'Artist',
        streakDays: streak,
        recentPlays: count,
        score: streak * 2 + count
      });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function getDormantFavorites(minDays = 30, maxDays = 180, limit = 15, now = Date.now()) {
  const store = loadTasteStore();
  const tracks = store.rollups?.tracks || {};
  const out = [];
  for (const [id, tr] of Object.entries(tracks)) {
    if (!tr.lastTs) continue;
    const ageDays = (now - tr.lastTs) / DAY_MS;
    if (ageDays >= minDays && ageDays <= maxDays && (tr.completions >= 1 || tr.plays >= 2 || isSuperFavorite(id))) {
      out.push({
        id,
        aId: tr.aId || null,
        title: tr.title || 'Song',
        artist: tr.artist || 'Artist',
        ageDays: Math.round(ageDays),
        plays: tr.plays,
        score: tr.plays + tr.completions * 1.5 + (isSuperFavorite(id) ? 3 : 0)
      });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function isWithinAntiFatigueCooldown(trackId, cooldownHours = 24, now = Date.now()) {
  const key = String(trackId || '').trim();
  if (!key) return false;
  const tr = loadTasteStore().rollups?.tracks?.[key];
  if (!tr?.lastTs) return false;
  return (now - tr.lastTs) < (cooldownHours * HOUR_MS);
}

export function computeReleaseAgeDecay(releaseDate, halfLifeDays = 60, now = Date.now()) {
  if (!releaseDate) return 0.2;
  const ts = Date.parse(releaseDate);
  if (!Number.isFinite(ts)) return 0.2;
  const ageDays = Math.max(0, (now - ts) / DAY_MS);
  return Math.exp((-Math.LN2 * ageDays) / halfLifeDays);
}

// ── Phase 7A: Tuner Sliders, Quality Metrics & Export/Import/Reset (#90, #99, #100) ──

export function getTuners() {
  const store = loadTasteStore();
  return {
    familiarVsDiscovery: Number(store.tuners?.familiarVsDiscovery ?? 0.5),
    chillVsHype: Number(store.tuners?.chillVsHype ?? 0.5),
    classicVsNew: Number(store.tuners?.classicVsNew ?? 0.5)
  };
}

export function setTuners(partial = {}) {
  const store = loadTasteStore();
  const clamp = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fb;
  };
  store.tuners = {
    familiarVsDiscovery: clamp(partial.familiarVsDiscovery, store.tuners?.familiarVsDiscovery ?? 0.5),
    chillVsHype: clamp(partial.chillVsHype, store.tuners?.chillVsHype ?? 0.5),
    classicVsNew: clamp(partial.classicVsNew, store.tuners?.classicVsNew ?? 0.5)
  };
  saveTasteStore(store);
  return store.tuners;
}

export function recordShelfMetric(shelfId, eventType = 'impressions') {
  const id = String(shelfId || '').trim();
  if (!id || !['impressions', 'clicks', 'plays', 'completions', 'fastSkips'].includes(eventType)) return;
  const store = loadTasteStore();
  if (!store.metrics[id]) {
    store.metrics[id] = { impressions: 0, clicks: 0, plays: 0, completions: 0, fastSkips: 0 };
  }
  store.metrics[id][eventType] += 1;
  saveTasteStore(store);
}

export function getRecommendationMetrics() {
  const store = loadTasteStore();
  const out = {};
  for (const [id, m] of Object.entries(store.metrics || {})) {
    const plays = m.plays || 0;
    out[id] = {
      ...m,
      completionRate: plays > 0 ? Number(((m.completions || 0) / plays).toFixed(3)) : 0,
      fastSkipRate: plays > 0 ? Number(((m.fastSkips || 0) / plays).toFixed(3)) : 0
    };
  }
  return out;
}

export function exportTasteProfileJson() {
  return JSON.stringify(loadTasteStore(), null, 2);
}

export function importTasteProfileJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || !parsed.rollups) {
    throw new Error('Invalid LyricsFlow taste profile JSON');
  }
  const base = createEmptyStore();
  const merged = {
    ...base,
    ...parsed,
    version: 1,
    events: Array.isArray(parsed.events) ? parsed.events.slice(-MAX_EVENTS) : [],
    rollups: { ...base.rollups, ...(parsed.rollups || {}) },
    controls: { ...base.controls, ...(parsed.controls || {}) },
    tuners: { ...base.tuners, ...(parsed.tuners || {}) },
    metrics: parsed.metrics || {}
  };
  saveTasteStore(merged);
  return merged;
}

export function resetTasteProfile() {
  const empty = createEmptyStore();
  saveTasteStore(empty);
  return empty;
}
