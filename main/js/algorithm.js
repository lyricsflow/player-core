/**
 * LyricsFlow — Apple Music Style Multi-Shelf Recommendation Engine
 * Uses exact Apple Music artist IDs (never fuzzy name collisions like ADÉLA -> Adele),
 * listening history, library favorites, and per-mix curation algorithms for all 10 .m3u8 mixes.
 */

import { localizeEntityListInPlace, fetchLocalizedEntity, applyArabicMetadataToEntity, isArabicLocaleActive } from './arabic-metadata.js';

const API_BASE = "https://api.trylyricsflow.com";
const DEFAULT_STOREFRONT = "us";
const ARTIST_ID_CACHE_KEY = "lyricsflow_artist_id_map_v1";
const MIX_CACHE_PREFIX = "lyricsflow_mfy_mix_v2_";
const MIX_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MIN_UNIQUE_TRACKS_FOR_MIX = 3;

const artistDataMemoryCache = new Map();

function cleanArtUrl(url, w = 600, h = 600) {
  if (!url || typeof url !== 'string') return 'favicon.svg';
  let cleaned = url
    .replace('{w}', String(w))
    .replace('{h}', String(h))
    .replace('{c}', '')
    .replace('{f}', 'jpg');
  if (w > 100 && /\/\d+x\d+bb\./.test(cleaned)) {
    cleaned = cleaned.replace(/\/\d+x\d+bb\./, `/${w}x${h}bb.`);
  }
  return /^https?:\/\//i.test(cleaned) ? cleaned : 'favicon.svg';
}

function normalizeName(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\u0400-\u04ff]+/g, ' ')
    .trim();
}

function loadArtistIdCache() {
  try {
    return JSON.parse(localStorage.getItem(ARTIST_ID_CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveArtistIdCache(map) {
  try {
    localStorage.setItem(ARTIST_ID_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

export function getListeningHistory() {
  try {
    const raw = localStorage.getItem('lyricsflow_recent_tracks');
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('[Algorithm] Failed to parse recent tracks:', e);
    return [];
  }
}

function getLibrarySongsSafe() {
  try {
    const raw = localStorage.getItem('lyricsflow_library_songs');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function hasListenedSongs() {
  return getListeningHistory().length > 0;
}

/**
 * Resolves the exact numeric Apple Music artistId for a listening history track.
 * 1. Direct numeric track.artistId
 * 2. Cached trackId / exact artistName mapping
 * 3. Exact song lookup (/v1/catalog/{sf}/songs/{id}?include=artists)
 * 4. Strict exact-name match from artist search (never loose fuzzy match)
 */
export async function resolveExactArtistId(track, storefront = DEFAULT_STOREFRONT) {
  if (!track) return null;
  const direct = track.artistId || track.raw?.artistId || track.raw?.relationships?.artists?.data?.[0]?.id;
  if (direct && /^\d+$/.test(String(direct))) return String(direct);

  const cache = loadArtistIdCache();
  const trackId = String(track.trackId || track.id || track.amTrackId || '').trim();
  const artistName = String(track.artistName || track.artist || '').trim();
  const trackKey = trackId ? `t:${trackId}` : '';
  const nameKey = artistName ? `n:${normalizeName(artistName)}` : '';

  if (trackKey && cache[trackKey]) return cache[trackKey];
  if (nameKey && cache[nameKey]) return cache[nameKey];

  // 1. Exact song-to-artist relationship lookup
  if (trackId && /^\d+$/.test(trackId)) {
    try {
      const res = await fetch(`${API_BASE}/v1/catalog/${storefront}/songs/${trackId}?include=artists`);
      if (res.ok) {
        const data = await res.json();
        const songObj = data.data?.[0];
        const relArtist = songObj?.relationships?.artists?.data?.[0];
        if (relArtist?.id && /^\d+$/.test(String(relArtist.id))) {
          const id = String(relArtist.id);
          if (trackKey) cache[trackKey] = id;
          if (nameKey) cache[nameKey] = id;
          saveArtistIdCache(cache);
          return id;
        }
      }
    } catch {}
  }

  // 2. Strict exact normalized name match (prevents ADÉLA -> Adele)
  if (artistName) {
    try {
      const res = await fetch(`${API_BASE}/v1/catalog/${storefront}/search?term=${encodeURIComponent(artistName)}&types=artists&limit=10`);
      if (res.ok) {
        const data = await res.json();
        const candidates = data.results?.artists?.data || [];
        const targetNorm = normalizeName(artistName);
        const exact = candidates.find(a => normalizeName(a.attributes?.name) === targetNorm);
        if (exact?.id) {
          const id = String(exact.id);
          if (trackKey) cache[trackKey] = id;
          if (nameKey) cache[nameKey] = id;
          saveArtistIdCache(cache);
          return id;
        }
      }
    } catch {}
  }

  return null;
}

/**
 * Fetches an artist's real catalog data by numeric Apple Music artistId.
 */
export async function fetchArtistCatalogById(artistId, storefront = DEFAULT_STOREFRONT) {
  if (!artistId || !/^\d+$/.test(String(artistId))) return null;
  const isAr = isArabicLocaleActive();
  const cacheKey = `${storefront}:${isAr ? 'ar' : 'default'}:${artistId}`;
  if (artistDataMemoryCache.has(cacheKey)) return artistDataMemoryCache.get(cacheKey);

  try {
    const url = `${API_BASE}/artist?id=${encodeURIComponent(artistId)}&storefront=${storefront}&l=en-US&include=albums,playlists,station&views=top-songs,full-albums,singles-eps,latest-release,similar-artists`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const artistObj = data.data?.[0] || null;
    if (!artistObj) return null;

    const views = artistObj.views || {};
    const rel = artistObj.relationships || {};
    const attr = artistObj.attributes || {};

    const parsed = {
      id: String(artistObj.id),
      name: attr.name || 'Artist',
      genreNames: attr.genreNames || [],
      artUrl: cleanArtUrl(attr.artwork?.url, 600, 600),
      topSongs: views['top-songs']?.data || [],
      albums: views['full-albums']?.data || rel.albums?.data || [],
      singles: views['singles-eps']?.data || [],
      latestRelease: views['latest-release']?.data || [],
      similarArtists: views['similar-artists']?.data || [],
      station: rel.station?.data?.[0] || null
    };

    if (isAr) {
      await Promise.all([
        fetchLocalizedEntity('artists', parsed.id, API_BASE).then((arArt) => {
          if (arArt) applyArabicMetadataToEntity(parsed, arArt);
        }),
        localizeEntityListInPlace('songs', parsed.topSongs, API_BASE),
        localizeEntityListInPlace('albums', parsed.albums, API_BASE),
        localizeEntityListInPlace('albums', parsed.singles, API_BASE),
        localizeEntityListInPlace('albums', parsed.latestRelease, API_BASE),
        localizeEntityListInPlace('artists', parsed.similarArtists, API_BASE),
        parsed.station?.id
          ? fetchLocalizedEntity('stations', parsed.station.id, API_BASE).then((arSt) => {
              if (arSt) applyArabicMetadataToEntity(parsed.station, arSt);
            })
          : Promise.resolve(),
      ]);
    }

    artistDataMemoryCache.set(cacheKey, parsed);
    return parsed;
  } catch (e) {
    console.warn(`[Algorithm] Failed artist lookup for id=${artistId}:`, e.message);
    return null;
  }
}

function normalizeCatalogSong(s, fallbackArtistId = null) {
  const attr = s.attributes || {};
  return {
    type: 'song',
    id: String(s.id),
    title: attr.name || 'Song',
    subtitle: attr.artistName || 'Artist',
    artist: attr.artistName || 'Artist',
    album: attr.albumName || '',
    artistId: fallbackArtistId || s.relationships?.artists?.data?.[0]?.id || null,
    releaseDate: attr.releaseDate || '',
    genreNames: attr.genreNames || [],
    durationInMillis: attr.durationInMillis || 0,
    artUrl: cleanArtUrl(attr.artwork?.url, 600, 600),
    raw: s
  };
}

function normalizeCatalogAlbum(alb, fallbackArtistId = null) {
  const attr = alb.attributes || {};
  return {
    type: 'album',
    id: String(alb.id),
    title: attr.name || 'Album',
    subtitle: attr.artistName || 'Artist',
    artistId: fallbackArtistId || alb.relationships?.artists?.data?.[0]?.id || null,
    releaseDate: attr.releaseDate || '',
    artUrl: cleanArtUrl(attr.artwork?.url, 600, 600),
    raw: alb
  };
}

/**
 * Returns up to 10 recently played songs (latest to oldest)
 */
export function getRecentlyPlayed10() {
  const history = getListeningHistory();
  return history.slice(0, 10).map(t => ({
    id: t.trackId || t.id || t.amTrackId,
    title: t.trackName || t.name || t.title || 'Song',
    artist: t.artistName || t.artist || 'Unknown Artist',
    album: t.collectionName || t.album || '',
    albumId: t.albumId || null,
    artistId: t.artistId || null,
    artUrl: cleanArtUrl(t.artworkUrl100 || t.artUrl, 600, 600),
    raw: t
  }));
}

/**
 * Builds ranked top listened artists with resolved exact Apple Music artist IDs.
 */
async function getResolvedTopArtists(limit = 5, storefront = DEFAULT_STOREFRONT) {
  const history = getListeningHistory();
  const byArtist = new Map();

  history.forEach((t, idx) => {
    const name = String(t.artistName || t.artist || '').trim();
    if (!name) return;
    const key = normalizeName(name);
    if (!byArtist.has(key)) {
      byArtist.set(key, { name, count: 0, score: 0, sampleTrack: t, artistId: t.artistId || null });
    }
    const entry = byArtist.get(key);
    entry.count += 1;
    entry.score += 1 / (1 + idx * 0.12);
    if (!entry.artistId && t.artistId) entry.artistId = t.artistId;
  });

  const ranked = [...byArtist.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  const resolved = await Promise.all(
    ranked.map(async (entry) => {
      const id = entry.artistId && /^\d+$/.test(String(entry.artistId))
        ? String(entry.artistId)
        : await resolveExactArtistId(entry.sampleTrack, storefront);
      return { ...entry, artistId: id };
    })
  );
  return resolved.filter(a => !!a.artistId);
}

/**
 * "More From {Artist}" shelf — fetches strictly by resolved Apple Music artistId
 * so artists like ADÉLA only show ADÉLA's actual releases, never Adele.
 */
export async function generateMoreFromArtist(track, storefront = DEFAULT_STOREFRONT) {
  if (!track) return null;
  const artistId = await resolveExactArtistId(track, storefront);
  if (!artistId) return null;

  const catalog = await fetchArtistCatalogById(artistId, storefront);
  if (!catalog) return null;

  const seen = new Set();
  const items = [];
  const pushUnique = (item) => {
    const key = `${item.type}:${item.id}`;
    if (!item.id || seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // Prefer latest release, then full albums, then singles & EPs
  [...catalog.latestRelease, ...catalog.albums, ...catalog.singles].forEach(alb => {
    pushUnique(normalizeCatalogAlbum(alb, catalog.id));
  });

  if (items.length < 4) {
    catalog.topSongs.forEach(s => pushUnique(normalizeCatalogSong(s, catalog.id)));
  }

  return {
    artistId: catalog.id,
    artistName: catalog.name,
    artUrl: catalog.artUrl,
    items: items.slice(0, 12)
  };
}

/**
 * 1. "Top Picks for You" Shelf
 * Uses exact artist IDs (real albums, top songs, and similar artists) instead of fuzzy search.
 */
export async function generateTopPicks(storefront = DEFAULT_STOREFRONT) {
  const history = getListeningHistory();
  const picks = [];
  const seen = new Set();

  if (history.length > 0) {
    const latestSong = history[0];
    const latestId = String(latestSong.trackId || latestSong.id || latestSong.amTrackId || '');
    if (latestId) seen.add(`song:${latestId}`);
    picks.push({
      type: 'song',
      isLatest: true,
      id: latestId,
      title: latestSong.trackName || latestSong.name || latestSong.title || 'Latest Track',
      subtitle: latestSong.artistName || latestSong.artist || 'Unknown Artist',
      album: latestSong.collectionName || latestSong.album || '',
      artistId: latestSong.artistId || null,
      artUrl: cleanArtUrl(latestSong.artworkUrl100 || latestSong.artUrl, 600, 600),
      raw: latestSong
    });
  }

  const mixItems = [];

  try {
    const topArtists = await getResolvedTopArtists(4, storefront);
    const catalogs = (await Promise.all(topArtists.map(a => fetchArtistCatalogById(a.artistId, storefront)))).filter(Boolean);

    catalogs.forEach(cat => {
      // Exact artist spotlight
      mixItems.push({
        type: 'artist',
        id: cat.id,
        title: cat.name,
        subtitle: 'Artist',
        artistId: cat.id,
        artUrl: cat.artUrl,
        raw: cat
      });

      // Actual albums & singles from this artist
      [...cat.latestRelease, ...cat.albums, ...cat.singles].slice(0, 4).forEach(alb => {
        mixItems.push(normalizeCatalogAlbum(alb, cat.id));
      });

      // Actual top songs from this artist
      cat.topSongs.slice(0, 4).forEach(s => {
        mixItems.push(normalizeCatalogSong(s, cat.id));
      });

      // Real Apple Music similar artists
      cat.similarArtists.slice(0, 2).forEach(sim => {
        const sAttr = sim.attributes || {};
        mixItems.push({
          type: 'artist',
          id: String(sim.id),
          title: sAttr.name || 'Artist',
          subtitle: `Similar to ${cat.name}`,
          artistId: String(sim.id),
          artUrl: cleanArtUrl(sAttr.artwork?.url, 600, 600),
          raw: sim
        });
      });
    });

    // Fallback to catalog charts only if user has very little listening history
    if (mixItems.length < 8) {
      try {
        const chartsRes = await fetch(`${API_BASE}/v1/catalog/${storefront}/charts?types=songs,albums&limit=15`);
        if (chartsRes.ok) {
          const chartsData = await chartsRes.json();
          (chartsData.results?.albums || []).forEach(group => {
            (group.data || []).forEach(alb => mixItems.push(normalizeCatalogAlbum(alb)));
          });
          (chartsData.results?.songs || []).forEach(group => {
            (group.data || []).forEach(s => mixItems.push(normalizeCatalogSong(s)));
          });
        }
      } catch {}
    }

    const shuffled = mixItems.sort(() => 0.5 - Math.random());
    for (const item of shuffled) {
      const key = `${item.type}:${String(item.id)}`;
      if (item.id && !seen.has(key)) {
        seen.add(key);
        picks.push(item);
        if (picks.length >= 11) break;
      }
    }
    if (isArabicLocaleActive() && picks.length > 0) {
      await Promise.all([
        localizeEntityListInPlace('songs', picks.filter(i => i.type === 'song'), API_BASE),
        localizeEntityListInPlace('albums', picks.filter(i => i.type === 'album'), API_BASE),
        localizeEntityListInPlace('artists', picks.filter(i => i.type === 'artist'), API_BASE),
      ]);
      for (const item of picks) {
        if (item.artist) item.subtitle = item.artist;
      }
    }

  } catch (e) {
    console.error('[Algorithm] Failed to build Top Picks:', e);
  }

  return picks;
}

/**
 * 2. "Stations for You" Shelf — uses actual artist stations by artistId first.
 */
export async function generateStationsForYou(storefront = DEFAULT_STOREFRONT) {
  const stations = [];
  const seen = new Set();

  try {
    const topArtists = await getResolvedTopArtists(5, storefront);
    const catalogs = (await Promise.all(topArtists.map(a => fetchArtistCatalogById(a.artistId, storefront)))).filter(Boolean);

    catalogs.forEach(cat => {
      if (cat.station) {
        const attr = cat.station.attributes || {};
        const id = String(cat.station.id);
        if (!seen.has(id)) {
          seen.add(id);
          stations.push({
            type: 'station',
            id,
            title: attr.name || `${cat.name} Station`,
            subtitle: attr.editorialNotes?.short || `Featuring ${cat.name} & similar artists`,
            artistId: cat.id,
            artUrl: cleanArtUrl(attr.artwork?.url || cat.artUrl, 600, 600),
            raw: cat.station
          });
        }
      }
    });
  } catch (e) {
    console.error('[Algorithm] Error building stations shelf:', e);
  }

  return stations;
}

/**
 * 3. Categorized Era / Genre Shelves
 */
export async function generateCategoryShelf(query, storefront = DEFAULT_STOREFRONT, limit = 10) {
  try {
    const res = await fetch(`${API_BASE}/v1/catalog/${storefront}/search?term=${encodeURIComponent(query)}&types=albums,songs,playlists&limit=${limit}`);
    if (!res.ok) return [];
    const data = await res.json();
    const results = data.results || {};

    const shelfItems = [];
    const pool = [...(results.albums?.data || []), ...(results.playlists?.data || [])];

    pool.forEach(item => {
      const attr = item.attributes || {};
      shelfItems.push({
        type: item.type,
        id: item.id,
        title: attr.name || query,
        subtitle: attr.artistName || attr.curatorName || '',
        artUrl: cleanArtUrl(attr.artwork?.url, 600, 600),
        raw: item
      });
    });

    if (isArabicLocaleActive() && shelfItems.length > 0) {
      await Promise.all([
        localizeEntityListInPlace('albums', shelfItems.filter(i => i.type === 'albums'), API_BASE),
        localizeEntityListInPlace('playlists', shelfItems.filter(i => i.type === 'playlists'), API_BASE),
      ]);
      for (const item of shelfItems) {
        if (item.artistName || item.curatorName) item.subtitle = item.artistName || item.curatorName;
      }
    }

    return shelfItems;
  } catch (e) {
    console.error(`[Algorithm] Failed shelf generation for query: ${query}`, e);
    return [];
  }
}

/**
 * 4. Full 90 Recommendation Batch (using real artistId catalogs + similar artists + charts)
 */
export async function generate90Recommendations(storefront = DEFAULT_STOREFRONT) {
  const history = getListeningHistory();
  const listenedIds = new Set(history.map(t => String(t.trackId || t.id || t.amTrackId)));
  const allItems = [];

  try {
    const topArtists = await getResolvedTopArtists(6, storefront);
    const catalogs = (await Promise.all(topArtists.map(a => fetchArtistCatalogById(a.artistId, storefront)))).filter(Boolean);

    // Collect top songs from listened artists & their similar artists
    const similarIds = [];
    catalogs.forEach(cat => {
      cat.topSongs.forEach(s => {
        if (!listenedIds.has(String(s.id))) allItems.push(normalizeCatalogSong(s, cat.id));
      });
      cat.similarArtists.slice(0, 2).forEach(sim => {
        if (sim?.id) similarIds.push(String(sim.id));
      });
    });

    const uniqueSimilar = [...new Set(similarIds)].slice(0, 4);
    const simCatalogs = (await Promise.all(uniqueSimilar.map(id => fetchArtistCatalogById(id, storefront)))).filter(Boolean);
    simCatalogs.forEach(cat => {
      cat.topSongs.slice(0, 8).forEach(s => {
        if (!listenedIds.has(String(s.id))) allItems.push(normalizeCatalogSong(s, cat.id));
      });
    });

    // Pad with storefront charts if needed
    if (allItems.length < 60) {
      try {
        const chartsRes = await fetch(`${API_BASE}/v1/catalog/${storefront}/charts?types=songs,albums&limit=25`);
        if (chartsRes.ok) {
          const charts = await chartsRes.json();
          (charts.results?.songs || []).forEach(group => {
            (group.data || []).forEach(s => {
              if (!listenedIds.has(String(s.id))) allItems.push(normalizeCatalogSong(s));
            });
          });
        }
      } catch {}
    }

    const seen = new Set();
    const finalRecommendations = [];
    const shuffled = allItems.sort(() => 0.5 - Math.random());

    for (const item of shuffled) {
      if (!seen.has(String(item.id))) {
        seen.add(String(item.id));
        finalRecommendations.push(item);
        if (finalRecommendations.length >= 90) break;
      }
    }

    if (isArabicLocaleActive() && finalRecommendations.length > 0) {
      await localizeEntityListInPlace('songs', finalRecommendations, API_BASE);
      for (const item of finalRecommendations) {
        if (item.artist) item.subtitle = item.artist;
      }
    }

    return finalRecommendations;
  } catch (e) {
    console.error('[Algorithm] Failed 90 recommendations generation:', e);
    return [];
  }
}

/**
 * 5. Apple Music Made for You / Replay / Personal Station Algorithms
 * Covers all 10 .m3u8 files in main/m3u8/manifest.json with a real data gate.
 */
export function getMadeForYouEligibility() {
  const history = getListeningHistory();
  const lib = getLibrarySongsSafe();
  const uniqueIds = new Set();
  history.forEach(t => {
    const id = String(t.trackId || t.id || t.amTrackId || '');
    if (id) uniqueIds.add(id);
  });
  lib.forEach(t => {
    const id = String(t.trackId || t.id || t.amTrackId || '');
    if (id) uniqueIds.add(id);
  });
  return {
    unlocked: uniqueIds.size >= MIN_UNIQUE_TRACKS_FOR_MIX,
    current: uniqueIds.size,
    required: MIN_UNIQUE_TRACKS_FOR_MIX
  };
}

function historyToTrack(t) {
  return {
    type: 'song',
    id: String(t.trackId || t.id || t.amTrackId || ''),
    title: t.trackName || t.name || t.title || 'Song',
    subtitle: t.artistName || t.artist || 'Artist',
    artist: t.artistName || t.artist || 'Artist',
    album: t.collectionName || t.album || '',
    artistId: t.artistId || null,
    releaseDate: t.releaseDate || '',
    playedAt: t.playedAt || t.timestamp || 0,
    artUrl: cleanArtUrl(t.artworkUrl100 || t.artUrl, 600, 600),
    raw: t
  };
}

function dedupeTracks(tracks, limit = 25) {
  const seen = new Set();
  const out = [];
  for (const tr of tracks) {
    const id = String(tr.id || '');
    const key = id || `${normalizeName(tr.title)}::${normalizeName(tr.artist)}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(tr);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Round-robin interleaving by artist so no playlist clumps tracks by one artist
 * or mirrors Recently Played order.
 */
function interleaveByArtist(tracks, limit = 25) {
  const buckets = new Map();
  for (const tr of tracks) {
    const key = normalizeName(tr.artist || tr.subtitle || 'unknown');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(tr);
  }
  const queues = [...buckets.values()];
  const result = [];
  let added = true;
  while (added && result.length < limit) {
    added = false;
    for (const q of queues) {
      if (q.length > 0 && result.length < limit) {
        result.push(q.shift());
        added = true;
      }
    }
  }
  return dedupeTracks(result, limit);
}

async function fetchMoodSeedSongs(queries, storefront = DEFAULT_STOREFRONT) {
  const responses = await Promise.all(
    queries.map(q =>
      fetch(`${API_BASE}/v1/catalog/${storefront}/search?term=${encodeURIComponent(q)}&types=songs&limit=15`)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
    )
  );
  const songs = [];
  responses.filter(Boolean).forEach(data => {
    (data.results?.songs?.data || []).forEach(s => songs.push(normalizeCatalogSong(s)));
  });
  return songs;
}

/**
 * Computes Spotify Wrapped-style listening stats from history & library.
 */
export function getWrappedStats() {
  const history = getListeningHistory();
  const library = getLibrarySongsSafe();
  const artistCounts = new Map();
  const songCounts = new Map();

  history.forEach(t => {
    const artist = String(t.artistName || t.artist || '').trim();
    const title = String(t.trackName || t.name || t.title || '').trim();
    const id = String(t.trackId || t.id || t.amTrackId || '');
    if (artist) {
      const prev = artistCounts.get(artist) || { name: artist, count: 0, artUrl: cleanArtUrl(t.artworkUrl100 || t.artUrl, 300, 300), artistId: t.artistId || null };
      prev.count += 1;
      artistCounts.set(artist, prev);
    }
    if (title) {
      const key = id || `${title}::${artist}`;
      const prev = songCounts.get(key) || { id, title, artist, count: 0, artUrl: cleanArtUrl(t.artworkUrl100 || t.artUrl, 300, 300) };
      prev.count += 1;
      songCounts.set(key, prev);
    }
  });

  const topArtists = [...artistCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  const topSongs = [...songCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  const totalPlays = history.length;
  const estMinutes = Math.max(1, Math.round(totalPlays * 3.4));
  const uniqueArtists = artistCounts.size;

  let vibe = 'Explorer';
  if (uniqueArtists <= 3 && totalPlays >= 8) vibe = 'Devotee';
  else if (uniqueArtists >= 10) vibe = 'Genre Hopper';
  else if (library.length >= 10) vibe = 'Curator';

  return {
    totalPlays,
    estMinutes,
    uniqueArtists,
    libraryCount: library.length,
    topArtist: topArtists[0] || null,
    topSong: topSongs[0] || null,
    topArtists,
    topSongs,
    vibe
  };
}

export async function generateMadeForYouMix(mixId, { forceRefresh = false, storefront = DEFAULT_STOREFRONT } = {}) {
  const eligibility = getMadeForYouEligibility();
  if (!eligibility.unlocked) {
    return {
      unlocked: false,
      mixId,
      current: eligibility.current,
      required: eligibility.required,
      tracks: [],
      artistsSummary: '',
      description: `Listen to at least ${eligibility.required} songs to unlock this personalized mix (${eligibility.current}/${eligibility.required}).`
    };
  }

  const cacheKey = `${MIX_CACHE_PREFIX}${isArabicLocaleActive() ? 'ar_' : ''}${mixId}`;
  if (!forceRefresh) {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cached && cached.ts && Date.now() - cached.ts < MIX_CACHE_TTL_MS && Array.isArray(cached.tracks) && cached.tracks.length >= 5) {
        return { unlocked: true, ...cached };
      }
    } catch {}
  }

  const history = getListeningHistory();
  const library = getLibrarySongsSafe();
  const topArtists = await getResolvedTopArtists(6, storefront);
  const catalogs = (await Promise.all(topArtists.map(a => fetchArtistCatalogById(a.artistId, storefront)))).filter(Boolean);

  // Pull up to 6 similar artists' catalogs for real discovery
  const simArtistIds = [...new Set(catalogs.flatMap(c => c.similarArtists.slice(0, 3).map(s => String(s.id))))].slice(0, 6);
  const simCatalogs = (await Promise.all(simArtistIds.map(id => fetchArtistCatalogById(id, storefront)))).filter(Boolean);

  const historyTracks = history.map(historyToTrack);
  const libraryTracks = library.map(historyToTrack);
  const listenedIds = new Set(historyTracks.map(t => t.id).filter(Boolean));
  const listenedTitles = new Set(historyTracks.map(t => `${normalizeName(t.title)}::${normalizeName(t.artist)}`));

  const isUnheard = (tr) => {
    if (tr.id && listenedIds.has(String(tr.id))) return false;
    return !listenedTitles.has(`${normalizeName(tr.title)}::${normalizeName(tr.artist)}`);
  };

  const artistTopTracks = catalogs.flatMap(c => c.topSongs.map(s => normalizeCatalogSong(s, c.id)));
  const simTopTracks = simCatalogs.flatMap(c => c.topSongs.map(s => normalizeCatalogSong(s, c.id)));
  const unheardArtistTracks = artistTopTracks.filter(isUnheard);
  const unheardSimTracks = simTopTracks.filter(isUnheard);
  const topGenres = [...new Set(catalogs.flatMap(c => c.genreNames || []).filter(g => g && !/music/i.test(g)))].slice(0, 3);
  const primaryGenre = topGenres[0] || 'Pop';

  // Compute frequency + recency scores across history
  const trackScores = new Map();
  historyTracks.forEach((tr, idx) => {
    const key = tr.id || `${normalizeName(tr.title)}::${normalizeName(tr.artist)}`;
    const prev = trackScores.get(key) || { track: tr, count: 0, recencyScore: 0 };
    prev.count += 1;
    prev.recencyScore += 1 / (1 + idx * 0.15);
    trackScores.set(key, prev);
  });

  let tracks = [];
  let description = '';

  switch (mixId) {
    case 'personal-station': {
      // 75% unheard tracks from top artists + similar artists, 25% familiar anchors
      const discoveryPool = interleaveByArtist(
        [...unheardSimTracks, ...unheardArtistTracks].sort(() => 0.5 - Math.random()),
        24
      );
      const familiarAnchors = dedupeTracks(historyTracks, 6);
      const mixed = [];
      let fi = 0;
      discoveryPool.forEach((tr, idx) => {
        mixed.push(tr);
        if (idx % 4 === 2 && familiarAnchors[fi]) {
          mixed.push(familiarAnchors[fi++]);
        }
      });
      tracks = dedupeTracks(mixed, 30);
      description = 'An endless personalized station blending unheard tracks from your favourite artists and similar discoveries.';
      break;
    }

    case 'heavy-rotation': {
      // Top 4 most-replayed songs + unheard deep cuts from your most-played artists, artist-interleaved
      const topReplayed = [...trackScores.values()]
        .sort((a, b) => (b.count * 1.5 + b.recencyScore) - (a.count * 1.5 + a.recencyScore))
        .map(x => x.track)
        .slice(0, 4);
      const artistDeepCuts = interleaveByArtist(unheardArtistTracks, 22);
      tracks = interleaveByArtist([...topReplayed, ...artistDeepCuts, ...unheardSimTracks.slice(0, 6)], 25);
      description = 'Your most-replayed tracks mixed with signature cuts from the artists on repeat right now.';
      break;
    }

    case 'your-essentials': {
      // Library favorites + essential hits from your top artists & similar artists
      const essentialsPool = interleaveByArtist(
        [...libraryTracks.slice(0, 6), ...unheardArtistTracks, ...unheardSimTracks],
        25
      );
      tracks = dedupeTracks(essentialsPool, 25);
      description = 'Essential hits and favourites curated around your signature artists.';
      break;
    }

    case 'get-up': {
      // Zero recently played duplicates: upbeat mood seeds + energetic similar-artist tracks
      const moodSongs = await fetchMoodSeedSongs([`${primaryGenre} upbeat`, 'Dance Pop Energy', 'Hip-Hop Workout'], storefront);
      const upbeatGenres = /pop|hip-hop|rap|dance|electronic|house|club|trap|rock|phonk|hyperpop/i;
      const pool = [...unheardSimTracks, ...moodSongs, ...unheardArtistTracks].filter(isUnheard);
      const energetic = pool.filter(tr => upbeatGenres.test((tr.genreNames || []).join(' ')));
      const rest = pool.filter(tr => !upbeatGenres.test((tr.genreNames || []).join(' ')));
      tracks = interleaveByArtist([...energetic.sort(() => 0.5 - Math.random()), ...rest], 25);
      description = `High-energy ${primaryGenre} and upbeat tracks tailored to your taste.`;
      break;
    }

    case 'chill': {
      // Zero recently played duplicates: mellow mood seeds + chilled similar-artist tracks
      const moodSongs = await fetchMoodSeedSongs([`${primaryGenre} chill`, 'Chill R&B', 'Late Night Indie Acoustic'], storefront);
      const chillGenres = /r&b|soul|indie|alternative|acoustic|lo-fi|jazz|ambient|folk|singer|arabic/i;
      const pool = [...moodSongs, ...unheardSimTracks, ...unheardArtistTracks].filter(isUnheard);
      const mellow = pool.filter(tr => chillGenres.test((tr.genreNames || []).join(' ')));
      const rest = pool.filter(tr => !chillGenres.test((tr.genreNames || []).join(' ')));
      tracks = interleaveByArtist([...mellow.sort(() => 0.5 - Math.random()), ...rest], 25);
      description = `Laid-back ${primaryGenre}, R&B, and mellow tracks for relaxing and unwinding.`;
      break;
    }

    case 'new-music': {
      // Zero recently played duplicates: newest 2025/2026 releases from top artists & similar artists
      const freshReleases = [...unheardArtistTracks, ...unheardSimTracks]
        .sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')));
      tracks = interleaveByArtist(freshReleases, 25);
      description = 'The newest releases from artists you listen to and similar new picks.';
      break;
    }

    case 'replay-2026-hero':
    case 'replay-2026': {
      const topPlayed2026 = [...trackScores.values()]
        .sort((a, b) => b.count - a.count)
        .map(x => x.track)
        .slice(0, 8);
      const rel2026 = [...unheardArtistTracks, ...unheardSimTracks]
        .filter(tr => String(tr.releaseDate || '').startsWith('2026'));
      tracks = dedupeTracks([...topPlayed2026, ...interleaveByArtist(rel2026, 25), ...interleaveByArtist(unheardArtistTracks, 20)], 35);
      description = 'Your 2026 Wrapped soundtrack: top played hits and defining 2026 releases from your favourite artists.';
      break;
    }

    case 'replay-2025': {
      const rel2025 = [...artistTopTracks, ...simTopTracks]
        .filter(tr => String(tr.releaseDate || '').startsWith('2025'));
      tracks = interleaveByArtist(rel2025.length >= 6 ? rel2025 : [...rel2025, ...unheardSimTracks], 30);
      description = 'Your 2025 Wrapped throwbacks and standout 2025 releases from your favourite artists.';
      break;
    }

    case 'replay-all-time':
    default: {
      const topPlayed = [...trackScores.values()]
        .sort((a, b) => b.count - a.count)
        .map(x => x.track)
        .slice(0, 10);
      tracks = dedupeTracks([...topPlayed, ...libraryTracks, ...interleaveByArtist([...unheardArtistTracks, ...unheardSimTracks], 40)], 50);
      description = 'Your All-Time Wrapped: signature songs from your listening history and favourite artists.';
      break;
    }
  }

  if (isArabicLocaleActive() && tracks.length > 0) {
    await localizeEntityListInPlace('songs', tracks, API_BASE);
    for (const tr of tracks) {
      if (tr.artist) tr.subtitle = tr.artist;
    }
  }

  const uniqueArtists = [...new Set(tracks.map(t => t.artist).filter(Boolean))];
  const artistsSummary = uniqueArtists.length > 0
    ? `${uniqueArtists.slice(0, 5).join(', ')}${uniqueArtists.length > 5 ? ' and more' : ''}`
    : description;

  const result = {
    unlocked: true,
    mixId,
    tracks,
    artistsSummary,
    description,
    ts: Date.now()
  };

  try {
    localStorage.setItem(cacheKey, JSON.stringify(result));
  } catch {}

  return result;
}
