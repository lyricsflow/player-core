/**
 * LyricsFlow — Router & Queue Manager
 * Manages state transfer and queue persistence.
 * Uses IndexedDB for audio files and session storage for queue metadata.
 */

// ── IndexedDB Configuration ──
const DB_NAME = 'LyricsflowDB';
const DB_VERSION = 6; // Must exceed browser's existing version

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;

      // Upgrade logic for stores
      if (!db.objectStoreNames.contains('tracks')) {
        const trackStore = db.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
        trackStore.createIndex('sortOrder', 'sortOrder', { unique: false });
      } else {
        // Add index if it doesn't exist
        const tx = e.target.transaction;
        const store = tx.objectStore('tracks');
        if (!store.indexNames.contains('sortOrder')) {
          store.createIndex('sortOrder', 'sortOrder', { unique: false });
        }
      }

      if (!db.objectStoreNames.contains('buffers')) {
        db.createObjectStore('buffers');
      }

      // Add Playlist functionality stores
      if (!db.objectStoreNames.contains('playlists')) {
        db.createObjectStore('playlists', { keyPath: 'id', autoIncrement: true });
      }

      if (!db.objectStoreNames.contains('playlist_tracks')) {
        const pTrackStore = db.createObjectStore('playlist_tracks', { keyPath: 'id', autoIncrement: true });
        pTrackStore.createIndex('playlistId', 'playlistId', { unique: false });
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
}

/**
 * Save a new track to the queue.
 */
export async function addTrackToQueue(buffer, metadata) {
  const db = await openDB();
  const queue = await getQueue();
  const nextOrder = queue.length;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['tracks', 'buffers'], 'readwrite');
    const trackStore = tx.objectStore('tracks');
    const bufferStore = tx.objectStore('buffers');

    const addRequest = trackStore.add({
      name: metadata.name,
      artist: metadata.artist || 'Unknown Artist',
      album: metadata.album || null,
      artUrl: metadata.artUrl || null,
      type: metadata.type,
      ttml: metadata.ttml || null,
      amTrackId: metadata.amTrackId || null,
      isVideo: Boolean(metadata.isVideo),
      videoUrl: metadata.videoUrl || null,
      is_explicit: Boolean(metadata.is_explicit || metadata.explicit || metadata.contentRating === 'explicit'),
      sortOrder: nextOrder,
      addedAt: Date.now()
    });

    addRequest.onsuccess = (e) => {
      const id = e.target.result;
      if (buffer) {
        bufferStore.put(buffer, id);
      }
    };

    tx.oncomplete = () => resolve(addRequest.result);
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * Replace entire queue atomically in a single fast IndexedDB transaction.
 */
export async function bulkReplaceQueue(items) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['tracks', 'buffers'], 'readwrite');
    const trackStore = tx.objectStore('tracks');
    const bufferStore = tx.objectStore('buffers');
    trackStore.clear();
    bufferStore.clear();

    const now = Date.now();
    for (let i = 0; i < items.length; i++) {
      const meta = items[i];
      trackStore.add({
        name: meta.name || 'Track',
        artist: meta.artist || 'Unknown Artist',
        album: meta.album || null,
        artUrl: meta.artUrl || null,
        type: meta.type || 'audio/mp4',
        ttml: meta.ttml || null,
        amTrackId: meta.amTrackId || null,
        isVideo: Boolean(meta.isVideo),
        videoUrl: meta.videoUrl || null,
        is_explicit: Boolean(meta.is_explicit || meta.explicit || meta.contentRating === 'explicit'),
        sortOrder: i,
        addedAt: now + i
      });
    }

    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * Get all tracks sorted by sortOrder.
 */
export async function getQueue() {
  const db = await openDB();
  const queue = await new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readonly');
    const store = tx.objectStore('tracks');
    const index = store.index('sortOrder');
    const request = index.getAll(); // Retrieves sorted by index
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });

  if (!queue || queue.length === 0) {
    try {
      const raw = localStorage.getItem('lyricsflow_persisted_queue');
      if (raw) {
        const persisted = JSON.parse(raw);
        if (Array.isArray(persisted) && persisted.length > 0) {
          await bulkReplaceQueue(persisted);
          return await getQueue();
        }
      }
    } catch (_) {}
  }

  return queue || [];
}

/**
 * Update the order of tracks in the database.
 * @param {Array<number>} sortedIds - Array of track IDs in the new order.
 */
export async function updateQueueOrder(sortedIds) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite');
    const store = tx.objectStore('tracks');

    sortedIds.forEach((id, index) => {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const data = getReq.result;
        if (data) {
          data.sortOrder = index;
          store.put(data);
        }
      };
    });

    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * Get specific track data (metadata + buffer)
 */
export async function getTrackData(id) {
  const db = await openDB();
  const track = await new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readonly');
    const request = tx.objectStore('tracks').get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  if (!track) return null;

  const buffer = await new Promise((resolve, reject) => {
    const tx = db.transaction('buffers', 'readonly');
    const request = tx.objectStore('buffers').get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return { ...track, buffer };
}

/**
 * Update the amTrackId of a track in the database.
 */
export async function updateTrackAmTrackId(id, amTrackId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite');
    const store = tx.objectStore('tracks');
    const getReq = store.get(id);

    getReq.onsuccess = () => {
      const data = getReq.result;
      if (data) {
        data.amTrackId = amTrackId;
        store.put(data);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * Clear the entire queue and all binary data.
 */
export async function clearQueue() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['tracks', 'buffers'], 'readwrite');
    tx.objectStore('tracks').clear();
    tx.objectStore('buffers').clear();
    tx.oncomplete = () => {
      try { sessionStorage.removeItem('lyricsflow_current_index'); } catch (_) {}
      try { localStorage.removeItem('lyricsflow_current_index'); } catch (_) {}
      try { localStorage.removeItem('lyricsflow_persisted_queue'); } catch (_) {}
      resolve();
    };
    tx.onerror = (e) => reject(e.target.error);
  });
}

// ── Legacy Compatibility / Current State Helpers ──

export function getCurrentIndex() {
  let val = null;
  try { val = localStorage.getItem('lyricsflow_current_index'); } catch (_) {}
  if (val === null || val === undefined) {
    try { val = sessionStorage.getItem('lyricsflow_current_index'); } catch (_) {}
  }
  return parseInt(val || '0', 10);
}

export function setCurrentIndex(index) {
  const str = index.toString();
  try { sessionStorage.setItem('lyricsflow_current_index', str); } catch (_) {}
  try { localStorage.setItem('lyricsflow_current_index', str); } catch (_) {}
}

export async function hasPlayerData() {
  const queue = await getQueue();
  if (queue && queue.length > 0) return true;
  try {
    const raw = localStorage.getItem('lyricsflow_persisted_queue');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return true;
    }
  } catch (_) {}
  return false;
}

export async function getAudioBlobUrl() {
  const queue = await getQueue();
  const index = getCurrentIndex();
  if (!queue[index]) return null;

  const data = await getTrackData(queue[index].id);
  if (!data || !data.buffer) return null;

  const blob = new Blob([data.buffer], { type: data.type });
  return URL.createObjectURL(blob);
}

export async function getTTMLContent() {
  const queue = await getQueue();
  const index = getCurrentIndex();
  return queue[index]?.ttml || null;
}

export async function getAudioName() {
  const queue = await getQueue();
  const index = getCurrentIndex();
  return queue[index]?.name || null;
}

export function isAutoFetchMode() {
  // Logic: if current track ttml is '__AUTO_FETCH__', return true
  // For now, we'll keep it simple: if ttml is missing or markers, it's auto-fetch.
  return false; // Will refine in player logic
}

export async function goToUpload() {
  await clearQueue();
  window.location.href = 'index.html';
}

// ── PLAYLIST FUNCTIONS ──
export async function getPlaylists() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('playlists', 'readonly');
    const request = tx.objectStore('playlists').getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function createPlaylist(name, coverUrl = null) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('playlists', 'readwrite');
    const request = tx.objectStore('playlists').add({ name, coverUrl: coverUrl || null, createdAt: Date.now() });
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = () => reject(request.error);
  });
}

export async function deletePlaylist(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['playlists', 'playlist_tracks'], 'readwrite');
    tx.objectStore('playlists').delete(id);

    // delete associated tracks
    const pTrackStore = tx.objectStore('playlist_tracks');
    const index = pTrackStore.index('playlistId');
    const req = index.openCursor(IDBKeyRange.only(id));
    req.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function addTrackToPlaylist(playlistId, metadata, buffer) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('playlist_tracks', 'readwrite');
    const request = tx.objectStore('playlist_tracks').add({
      playlistId,
      name: metadata.name,
      artist: metadata.artist || 'Unknown Artist',
      album: metadata.album || null,
      artUrl: metadata.artUrl || null,
      type: metadata.type,
      ttml: metadata.ttml || null,
      amTrackId: metadata.amTrackId || null,
      buffer: buffer, // For simplicity storing binary directly here
      addedAt: Date.now()
    });
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getPlaylistTracks(playlistId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('playlist_tracks', 'readonly');
    const index = tx.objectStore('playlist_tracks').index('playlistId');
    const request = index.getAll(IDBKeyRange.only(playlistId));
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function findTrackInPlaylist(playlistId, amTrackId, name, artist) {
  const tracks = await getPlaylistTracks(playlistId);
  return tracks.find(t =>
    (amTrackId && t.amTrackId === amTrackId) ||
    (t.name === name && t.artist === artist)
  );
}

export async function removeTrackFromPlaylist(playlistTrackId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('playlist_tracks', 'readwrite');
    const request = tx.objectStore('playlist_tracks').delete(playlistTrackId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function updatePlaylistTrack(id, patch) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('playlist_tracks', 'readwrite');
    const store = tx.objectStore('playlist_tracks');
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const data = getReq.result;
      if (data) {
        Object.assign(data, patch);
        store.put(data);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
}

export async function playPlaylist(playlistId) {
  const tracks = await getPlaylistTracks(playlistId);
  if (!tracks.length) return false;

  await clearQueue();
  for (const t of tracks) {
    await addTrackToQueue(t.buffer, t);
  }
  setCurrentIndex(0);
  const drawer = document.getElementById('player-drawer');
  const drawerIframe = document.getElementById('player-drawer-iframe');
  if (drawer && drawerIframe) {
    drawerIframe.src = 'player.html';
    drawer.classList.add('open');
  } else {
    window.location.href = 'player.html';
  }
  return true;
}

