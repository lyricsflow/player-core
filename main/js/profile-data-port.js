/**
 * LyricsFlow — Per-Profile Data Isolation & Race-Safe Guest Porting
 *
 * Prevents race conditions when:
 *  - Switching between up to 4 saved profiles
 *  - Porting guest listening history + algorithm (lyricsflow_taste_v1) into a profile
 *  - Concurrent cloud syncs arriving out of order
 */

const TASTE_KEY = 'lyricsflow_taste_v1';
const RECENT_KEY = 'lyricsflow_recently_played';
const FAVORITES_KEY = 'lyricsflow_favorites';
const PLAYLISTS_KEY = 'lyricsflow_playlists';
const GUEST_MODE_KEY = 'lyricsflow_guest_mode';
const ACTIVE_PROFILE_KEY = 'lyricsflow_active_profile_id';
const SNAPSHOT_PREFIX = 'lyricsflow_profile_snapshot_v1_';

let _switchEpoch = 0;
let _switchLock = Promise.resolve();
let _activeSyncAbort = null;

export function getSwitchEpoch() {
  return _switchEpoch;
}

export function nextSyncSignal() {
  if (_activeSyncAbort) {
    try { _activeSyncAbort.abort(); } catch {}
  }
  _activeSyncAbort = new AbortController();
  return { epoch: _switchEpoch, signal: _activeSyncAbort.signal };
}

export function isEpochCurrent(epoch) {
  return epoch === _switchEpoch;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}

function snapshotKeyFor(profileId) {
  return `${SNAPSHOT_PREFIX}${String(profileId || 'guest').replace(/[^a-zA-Z0-9_@.-]/g, '_')}`;
}

export function captureCurrentLocalData() {
  return {
    taste: readJson(TASTE_KEY, null),
    recentlyPlayed: readJson(RECENT_KEY, []),
    favorites: readJson(FAVORITES_KEY, []),
    playlists: readJson(PLAYLISTS_KEY, []),
    capturedAt: Date.now(),
  };
}

export function hasGuestDataToPort() {
  const isGuest = localStorage.getItem(GUEST_MODE_KEY) === 'true';
  const snap = readJson(snapshotKeyFor('guest'), null) || (isGuest ? captureCurrentLocalData() : null);
  if (!snap) return false;
  const eventCount = Array.isArray(snap.taste?.events) ? snap.taste.events.length : 0;
  const recentCount = Array.isArray(snap.recentlyPlayed) ? snap.recentlyPlayed.length : 0;
  const favCount = Array.isArray(snap.favorites) ? snap.favorites.length : 0;
  return eventCount > 0 || recentCount > 0 || favCount > 0;
}

export function saveProfileSnapshot(profileId) {
  if (!profileId) return;
  writeJson(snapshotKeyFor(profileId), captureCurrentLocalData());
}

export function restoreProfileSnapshot(profileId) {
  const snap = readJson(snapshotKeyFor(profileId), null);
  if (!snap) {
    // Fresh profile on this device: clear previous user's local algorithm/history before cloud sync
    localStorage.removeItem(TASTE_KEY);
    localStorage.removeItem(RECENT_KEY);
    localStorage.removeItem(FAVORITES_KEY);
    localStorage.removeItem(PLAYLISTS_KEY);
    return false;
  }
  writeJson(TASTE_KEY, snap.taste);
  writeJson(RECENT_KEY, Array.isArray(snap.recentlyPlayed) ? snap.recentlyPlayed : []);
  writeJson(FAVORITES_KEY, Array.isArray(snap.favorites) ? snap.favorites : []);
  writeJson(PLAYLISTS_KEY, Array.isArray(snap.playlists) ? snap.playlists : []);
  return true;
}

/**
 * Idempotent deep-merge of guest taste store + listening history into target data.
 * Deduplicates events by (ts + songId + type) so repeated merges never double-count.
 */
function mergeTasteStores(target, guest) {
  if (!guest) return target;
  if (!target) return guest;

  const merged = {
    ...target,
    version: Math.max(Number(target.version || 1), Number(guest.version || 1)),
    events: [],
    rollups: { ...(target.rollups || {}) },
    controls: { ...(target.controls || {}) },
    tuners: { ...(guest.tuners || {}), ...(target.tuners || {}) },
    metrics: { ...(target.metrics || {}) },
  };

  // Deduplicate & cap events at 2000
  const seen = new Set();
  const combinedEvents = [...(Array.isArray(target.events) ? target.events : []), ...(Array.isArray(guest.events) ? guest.events : [])];
  combinedEvents.sort((a, b) => Number(a?.ts || 0) - Number(b?.ts || 0));
  for (const ev of combinedEvents) {
    const sig = `${ev?.ts || 0}|${ev?.songId || ev?.id || ''}|${ev?.type || ''}`;
    if (!seen.has(sig)) {
      seen.add(sig);
      merged.events.push(ev);
    }
  }
  if (merged.events.length > 2000) {
    merged.events = merged.events.slice(-2000);
  }

  // Merge pinned/hidden genres without duplicates
  const uniq = (a, b) => Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]));
  merged.controls.pinnedGenres = uniq(target.controls?.pinnedGenres, guest.controls?.pinnedGenres);
  merged.controls.hiddenGenres = uniq(target.controls?.hiddenGenres, guest.controls?.hiddenGenres);
  merged.controls.superFavorites = { ...(guest.controls?.superFavorites || {}), ...(target.controls?.superFavorites || {}) };

  return merged;
}

function mergeArrayById(targetArr, guestArr, idSelector) {
  const out = [];
  const seen = new Set();
  for (const item of [...(Array.isArray(targetArr) ? targetArr : []), ...(Array.isArray(guestArr) ? guestArr : [])]) {
    const key = idSelector(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Atomically switches active profile state:
 *  1. Increments epoch & aborts any in-flight cloud sync
 *  2. Snapshots the outgoing profile (or 'guest' if in guest mode)
 *  3. Restores the incoming profile's snapshot
 *  4. Runs the caller's session + cloud sync callback strictly serialized
 */
export function runSerializedProfileSwitch(targetProfileId, applySessionAndSync) {
  const job = _switchLock.then(async () => {
    _switchEpoch++;
    const myEpoch = _switchEpoch;
    if (_activeSyncAbort) {
      try { _activeSyncAbort.abort(); } catch {}
      _activeSyncAbort = null;
    }

    const prevId =
      localStorage.getItem(GUEST_MODE_KEY) === 'true'
        ? 'guest'
        : localStorage.getItem(ACTIVE_PROFILE_KEY) || '';

    if (prevId && prevId !== targetProfileId) {
      saveProfileSnapshot(prevId);
    }

    localStorage.setItem(ACTIVE_PROFILE_KEY, String(targetProfileId));
    restoreProfileSnapshot(targetProfileId);

    if (typeof applySessionAndSync === 'function') {
      await applySessionAndSync(myEpoch);
    }

    if (isEpochCurrent(myEpoch)) {
      saveProfileSnapshot(targetProfileId);
    }
  });

  _switchLock = job.catch(() => {});
  return job;
}

/**
 * Ports saved guest history + algorithm into the currently active profile.
 * Safe against double-porting and out-of-order syncs.
 */
export function portGuestDataToProfile(targetProfileId, { clearGuestAfter = true } = {}) {
  const guestSnap = readJson(snapshotKeyFor('guest'), null);
  if (!guestSnap) return { ported: false, reason: 'No guest data found' };

  const current = captureCurrentLocalData();
  const mergedTaste = mergeTasteStores(current.taste, guestSnap.taste);
  const mergedRecent = mergeArrayById(current.recentlyPlayed, guestSnap.recentlyPlayed, (x) => String(x?.song_id || x?.id || x?.title || ''));
  const mergedFavs = mergeArrayById(current.favorites, guestSnap.favorites, (x) => String(x?.song_id || x?.id || x || ''));
  const mergedPlaylists = mergeArrayById(current.playlists, guestSnap.playlists, (x) => String(x?.id || x?.name || ''));

  writeJson(TASTE_KEY, mergedTaste);
  writeJson(RECENT_KEY, mergedRecent);
  writeJson(FAVORITES_KEY, mergedFavs);
  writeJson(PLAYLISTS_KEY, mergedPlaylists);

  if (targetProfileId) {
    saveProfileSnapshot(targetProfileId);
  }
  if (clearGuestAfter) {
    localStorage.removeItem(snapshotKeyFor('guest'));
    localStorage.removeItem(GUEST_MODE_KEY);
  }

  return {
    ported: true,
    eventsMerged: Array.isArray(guestSnap.taste?.events) ? guestSnap.taste.events.length : 0,
    historyMerged: Array.isArray(guestSnap.recentlyPlayed) ? guestSnap.recentlyPlayed.length : 0,
  };
}
