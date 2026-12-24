/**
 * LyricsFlow — Library Manager
 * Handles user Library (Songs, Albums, Artists),
 * recently added collection, and playlist helpers.
 */

import { getPlaylists, getPlaylistTracks } from './router.js';
import { recordLibraryRemoval } from './taste-signals.js';

const STORAGE_KEY = 'lyricsflow_user_library';

function getRawLibrary() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { songs: [], albums: [], artists: [], pins: [] };
    const parsed = JSON.parse(raw);
    return {
      songs: Array.isArray(parsed.songs) ? parsed.songs : [],
      albums: Array.isArray(parsed.albums) ? parsed.albums : [],
      artists: Array.isArray(parsed.artists) ? parsed.artists : [],
      pins: Array.isArray(parsed.pins) ? parsed.pins : []
    };
  } catch (e) {
    console.error('[Library] Failed to parse library:', e);
    return { songs: [], albums: [], artists: [], pins: [] };
  }
}

function saveRawLibrary(lib) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lib));
    window.dispatchEvent(new CustomEvent('lyricsflow-library-changed', { detail: lib }));
  } catch (e) {
    console.error('[Library] Failed to save library:', e);
  }
}

// ── Song Operations ──
export function addSongToLibrary(song) {
  const lib = getRawLibrary();
  const id = String(song.trackId || song.id || song.amTrackId);
  if (!id) return;

  // Remove existing duplicate
  lib.songs = lib.songs.filter(s => String(s.id) !== id);

  const entry = {
    id,
    type: 'song',
    name: song.trackName || song.name || song.title || 'Unknown Song',
    artist: song.artistName || song.artist || 'Unknown Artist',
    album: song.collectionName || song.album || '',
    artUrl: (song.artworkUrl100 || song.artUrl || 'favicon.svg').replace('100x100', '600x600'),
    addedAt: Date.now()
  };

  lib.songs.unshift(entry);
  saveRawLibrary(lib);
  return entry;
}

export function removeSongFromLibrary(songId) {
  const lib = getRawLibrary();
  const id = String(songId);
  lib.songs = lib.songs.filter(s => String(s.id) !== id);
  saveRawLibrary(lib);
  recordLibraryRemoval('tracks', id);
}

export function isSongInLibrary(songId) {
  const lib = getRawLibrary();
  const id = String(songId);
  return lib.songs.some(s => String(s.id) === id);
}

// ── Album Operations ──
export function addAlbumToLibrary(album) {
  const lib = getRawLibrary();
  const id = String(album.id || album.albumId);
  if (!id) return;

  lib.albums = lib.albums.filter(a => String(a.id) !== id);

  const entry = {
    id,
    type: 'album',
    name: album.name || album.title || album.collectionName || 'Album',
    artist: album.artistName || album.artist || 'Artist',
    artUrl: (album.artworkUrl100 || album.artUrl || album.artwork?.url || 'favicon.svg').replace('{w}', '600').replace('{h}', '600').replace('100x100', '600x600'),
    releaseDate: album.releaseDate || '',
    addedAt: Date.now()
  };

  lib.albums.unshift(entry);
  saveRawLibrary(lib);
  return entry;
}

export function removeAlbumFromLibrary(albumId) {
  const lib = getRawLibrary();
  const id = String(albumId);
  lib.albums = lib.albums.filter(a => String(a.id) !== id);
  saveRawLibrary(lib);
  recordLibraryRemoval('albums', id);
}

export function isAlbumInLibrary(albumId) {
  const lib = getRawLibrary();
  const id = String(albumId);
  return lib.albums.some(a => String(a.id) === id);
}

// ── Artist Operations ──
export function addArtistToLibrary(artist) {
  const lib = getRawLibrary();
  const id = String(artist.id || artist.artistId);
  if (!id) return;

  lib.artists = lib.artists.filter(a => String(a.id) !== id);

  const entry = {
    id,
    type: 'artist',
    name: artist.name || artist.artistName || 'Artist',
    artUrl: (artist.artworkUrl100 || artist.artUrl || artist.artwork?.url || 'favicon.svg').replace('{w}', '600').replace('{h}', '600'),
    genre: artist.genre || artist.genreNames?.[0] || 'Music',
    addedAt: Date.now()
  };

  lib.artists.unshift(entry);
  saveRawLibrary(lib);
  return entry;
}

export function removeArtistFromLibrary(artistId) {
  const lib = getRawLibrary();
  const id = String(artistId);
  lib.artists = lib.artists.filter(a => String(a.id) !== id);
  saveRawLibrary(lib);
  recordLibraryRemoval('artists', id);
}

export function isArtistInLibrary(artistId) {
  const lib = getRawLibrary();
  const id = String(artistId);
  return lib.artists.some(a => String(a.id) === id);
}

// ── Getters ──
export function getLibrarySongs() {
  return getRawLibrary().songs;
}

export function getLibraryAlbums() {
  return getRawLibrary().albums;
}

export function getLibraryArtists() {
  return getRawLibrary().artists;
}

// ── Pins Operations ──
export function getPins() {
  return getRawLibrary().pins;
}

export function isPinned(id, type = 'song') {
  if (!id) return false;
  const sid = String(id);
  const stype = String(type || 'song');
  return getRawLibrary().pins.some(p => String(p.id) === sid && String(p.type || 'song') === stype);
}

export function pinItem(item) {
  const lib = getRawLibrary();
  const id = String(item?.id || item?.trackId || item?.albumId || item?.artistId || item?.amTrackId || '');
  if (!id) return null;
  const type = String(item?.type || 'song');
  lib.pins = lib.pins.filter(p => !(String(p.id) === id && String(p.type || 'song') === type));
  const entry = {
    id,
    type,
    name: item.name || item.trackName || item.title || 'Untitled',
    artist: item.artist || item.artistName || '',
    album: item.album || item.collectionName || '',
    albumId: item.albumId || null,
    artistId: item.artistId || null,
    artUrl: (item.artUrl || item.artworkUrl100 || item.artwork?.url || 'favicon.svg')
      .replace('{w}', '200').replace('{h}', '200').replace('100x100', '200x200'),
    pinnedAt: Date.now()
  };
  lib.pins.unshift(entry);
  if (lib.pins.length > 20) lib.pins.length = 20;
  saveRawLibrary(lib);
  return entry;
}

export function unpinItem(id, type = 'song') {
  const lib = getRawLibrary();
  const sid = String(id);
  const stype = String(type || 'song');
  lib.pins = lib.pins.filter(p => !(String(p.id) === sid && String(p.type || 'song') === stype));
  saveRawLibrary(lib);
}

export function togglePinItem(item) {
  const id = String(item?.id || item?.trackId || item?.albumId || item?.artistId || item?.amTrackId || '');
  const type = String(item?.type || 'song');
  if (isPinned(id, type)) {
    unpinItem(id, type);
    return false;
  }
  pinItem(item);
  return true;
}

/**
 * Get all items in library combined, sorted by addedAt descending
 */
export async function getRecentlyAdded(limit = 100) {
  const lib = getRawLibrary();
  const combined = [
    ...lib.songs.map(s => ({ ...s, itemType: 'song' })),
    ...lib.albums.map(a => ({ ...a, itemType: 'album' })),
    ...lib.artists.map(ar => ({ ...ar, itemType: 'artist' }))
  ];

  // Also include user playlists
  try {
    const playlists = await getPlaylists();
    for (const p of playlists) {
      if (p.name !== 'Favorites') {
        const pTracks = await getPlaylistTracks(p.id);
        const firstArt = pTracks[0]?.artUrl || 'favicon.svg';
        combined.push({
          id: p.id,
          type: 'playlist',
          itemType: 'playlist',
          name: p.name,
          artist: `${pTracks.length} tracks`,
          artUrl: firstArt,
          addedAt: p.createdAt || Date.now()
        });
      }
    }
  } catch (e) {
    console.warn('[Library] Failed to fetch playlists for recently added:', e);
  }

  combined.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  return combined.slice(0, limit);
}
