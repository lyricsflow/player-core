/**
 * LyricsFlow — Apple Music Style Multi-Shelf Recommendation Engine
 * Uses exact Apple Music artist IDs (never fuzzy name collisions like ADÉLA -> Adele),
 * listening history, library favorites, and per-mix curation algorithms for all 10 .m3u8 mixes.
 */

import { localizeEntityListInPlace, fetchLocalizedEntity, applyArabicMetadataToEntity, isArabicLocaleActive } from './arabic-metadata.js';
import { t } from './i18n.js';
import { GeniusService } from './genius-service.js';
import {
  getTotalListeningMs,
  getTasteSnapshot,
  isTrackAllowed,
  pickPreferredEdition,
  getFavoriteMultiplier,
  exponentialTimeDecay,
  computeMultiHorizonVectors,
  getContextAffinityBonus,
  getCurrentObsessions,
  getDormantFavorites,
  isWithinAntiFatigueCooldown,
  computeReleaseAgeDecay,
  getTuners,
  setTuners,
  recordShelfMetric,
  getRecommendationMetrics,
  classifyPlayOutcome
} from './taste-signals.js';

const CREDITS_CACHE_KEY = 'lyricsflow_credits_cache_v1';
const CATALOG_BATCH_SIZE = 25;
const SESSION_BUFFER_MAX = 5;
const sessionBuffer = [];
const liveMixCandidateCache = new Map();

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
  const title = attr.name || 'Song';
  return {
    type: 'song',
    id: String(s.id),
    title,
    subtitle: attr.artistName || 'Artist',
    artist: attr.artistName || 'Artist',
    album: attr.albumName || '',
    albumId: s.relationships?.albums?.data?.[0]?.id || attr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null,
    artistId: fallbackArtistId || s.relationships?.artists?.data?.[0]?.id || null,
    releaseDate: attr.releaseDate || '',
    genreNames: attr.genreNames || [],
    genres: attr.genreNames || [],
    durationInMillis: attr.durationInMillis || 0,
    trackNumber: attr.trackNumber || null,
    recordLabel: attr.recordLabel || '',
    audioTraits: attr.audioTraits || [],
    contentRating: attr.contentRating || null,
    is_explicit: attr.contentRating === 'explicit',
    variantTag: tagTrackVariant(title),
    featuredArtists: parseFeaturedArtists(title),
    artUrl: cleanArtUrl(attr.artwork?.url, 600, 600),
    raw: s
  };
}

/**
 * #50: Live / acoustic / remix variant tagging
 */
export function tagTrackVariant(title) {
  const t = String(title || '').toLowerCase();
  if (/\b(live|en vivo|unplugged|session)\b/.test(t)) return 'live';
  if (/\b(acoustic|stripped|piano version)\b/.test(t)) return 'acoustic';
  if (/\b(remix|rework|edit|club mix|sped up|slowed)\b/.test(t)) return 'remix';
  return 'standard';
}

/**
 * #42: Collaborator / featured-artist parsing from track titles
 */
export function parseFeaturedArtists(title) {
  const m = String(title || '').match(/(?:\(|\[|\s)(?:feat\.?|ft\.?|with)\s+([^\)\]]+)/i);
  if (!m) return [];
  return m[1]
    .split(/,|&|\band\b|\bx\b/i)
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * #97: Chunked Apple Music catalog batch fetch (?ids=... up to 25 IDs per call)
 */
export async function fetchCatalogBatch(type, ids = [], storefront = DEFAULT_STOREFRONT) {
  const cleanIds = [...new Set((ids || []).map(x => String(x || '').trim()).filter(x => /^\d+$/.test(x)))];
  if (cleanIds.length === 0) return [];
  const results = [];
  for (let i = 0; i < cleanIds.length; i += CATALOG_BATCH_SIZE) {
    const chunk = cleanIds.slice(i, i + CATALOG_BATCH_SIZE);
    try {
      const res = await fetch(`${API_BASE}/v1/catalog/${storefront}/${type}?ids=${chunk.join(',')}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) results.push(...json.data);
      }
    } catch {}
  }
  return results;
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
 * Builds ranked top listened artists with timestamp exponential decay (#21) & multi-horizon (#22).
 */
async function getResolvedTopArtists(limit = 5, storefront = DEFAULT_STOREFRONT) {
  const history = getListeningHistory();
  const { blended } = computeMultiHorizonVectors();
  const byArtist = new Map();
  const now = Date.now();

  history.forEach((t) => {
    const name = String(t.artistName || t.artist || '').trim();
    if (!name) return;
    const key = normalizeName(name);
    if (!byArtist.has(key)) {
      byArtist.set(key, { name, count: 0, score: 0, sampleTrack: t, artistId: t.artistId || null });
    }
    const entry = byArtist.get(key);
    entry.count += 1;
    const ts = t.playedAt || t.timestamp || now;
    entry.score += exponentialTimeDecay(ts, 14, now);
    if (!entry.artistId && t.artistId) entry.artistId = t.artistId;
  });

  for (const entry of byArtist.values()) {
    const vecKey = entry.artistId || `name:${normalizeName(entry.name)}`;
    const vecBoost = blended.artists.get(vecKey) || 0;
    entry.score += vecBoost * 0.5;
  }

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
          title: sAttr.name || t('badge_artist'),
          subtitle: t('home_similar_to', { artist: cat.name }),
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

    const storeSnap = getTasteSnapshot();
    const allowedItems = mixItems.filter(item => item.type !== 'song' || isTrackAllowed(item, storeSnap));
    const shuffled = allowedItems.sort(() => 0.5 - Math.random());
    for (const item of shuffled) {
      const key = `${item.type}:${String(item.id)}`;
      if (item.id && !seen.has(key)) {
        seen.add(key);
        picks.push(attachReasonAndBadge(item, { source: 'top-picks' }));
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

function dedupeTracks(tracks, limit = 25, { filterAllowed = true } = {}) {
  const storeSnap = filterAllowed ? getTasteSnapshot() : null;
  const groups = new Map();
  for (const tr of tracks) {
    if (!tr) continue;
    if (filterAllowed && !isTrackAllowed(tr, storeSnap)) continue;
    const id = String(tr.id || '');
    const titleKey = `${normalizeName(tr.title)}::${normalizeName(tr.artist)}`;
    const key = titleKey !== '::' ? titleKey : id;
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tr);
  }
  const out = [];
  for (const cands of groups.values()) {
    const picked = pickPreferredEdition(cands) || cands[0];
    if (picked) out.push(picked);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * #81 & #82: Attach human-readable `reason` and `badge` to recommendation items
 */
export function attachReasonAndBadge(item, ctx = {}) {
  if (!item || typeof item !== 'object') return item;
  const now = Date.now();
  const relTs = item.releaseDate ? Date.parse(item.releaseDate) : NaN;
  const isNewRelease = Number.isFinite(relTs) && (now - relTs) <= 45 * 24 * 60 * 60 * 1000;

  let badge = item.badge || null;
  if (!badge) {
    if (item.isLatest) badge = 'Just Played';
    else if (isNewRelease) badge = 'New release';
    else if (item.variantTag === 'live') badge = 'Live';
    else if (item.variantTag === 'acoustic') badge = 'Acoustic';
    else if (item.variantTag === 'remix') badge = 'Remix';
    else if (ctx.isDeepCut) badge = 'Deep cut';
    else if (ctx.matchPct) badge = `${ctx.matchPct}% match`;
    else if (Array.isArray(item.audioTraits) && item.audioTraits.some(t => /atmos|spatial/i.test(t))) badge = 'Dolby Atmos';
  }

  let reason = item.reason || null;
  if (!reason) {
    if (ctx.reason) reason = ctx.reason;
    else if (ctx.seedArtist) reason = `Because you listened to ${ctx.seedArtist}`;
    else if (ctx.producerName) reason = `Same producer as ${ctx.producerSeed || 'your favorites'}`;
    else if (ctx.labelName) reason = `From ${ctx.labelName}`;
    else if (ctx.mixId === 'discovery-only') reason = 'Unheard discovery';
    else if (ctx.mixId === 'comfort-only') reason = 'Comfort favorite';
    else if (item.subtitle && item.subtitle.startsWith('Similar to ')) reason = item.subtitle;
    else if (item.artist) reason = `Matched with ${item.artist}`;
  }

  return { ...item, reason, badge };
}

// ── Phase 5: Real-Time Session Buffer & Pivot (#61) ──

export function recordSessionTrackEvent(track, ev = {}) {
  if (!track) return;
  const { completed, fastSkip } = classifyPlayOutcome(ev.played || 0, ev.dur || track.durationMs || 0);
  sessionBuffer.push({
    ts: ev.ts || Date.now(),
    id: String(track.id || track.trackId || ''),
    artist: String(track.artist || track.artistName || ''),
    artistId: track.artistId || null,
    genres: Array.isArray(track.genres || track.genreNames) ? (track.genres || track.genreNames) : [],
    completed,
    fastSkip
  });
  if (sessionBuffer.length > SESSION_BUFFER_MAX) {
    sessionBuffer.shift();
  }
}

if (typeof window !== 'undefined') {
  window.__lyricsflowRecordSessionTrack = recordSessionTrackEvent;
}

export function getSessionVector() {
  const artistWeights = new Map();
  const genreWeights = new Map();
  let consecutiveSkips = 0;
  for (let i = sessionBuffer.length - 1; i >= 0; i--) {
    if (sessionBuffer[i].fastSkip) consecutiveSkips++;
    else break;
  }
  const skippedArtists = new Set();
  const skippedGenres = new Set();

  for (const item of sessionBuffer) {
    const aKey = item.artistId || normalizeName(item.artist);
    if (item.fastSkip) {
      if (aKey) skippedArtists.add(aKey);
      item.genres.forEach(g => skippedGenres.add(normalizeName(g)));
      artistWeights.set(aKey, (artistWeights.get(aKey) || 0) - 1.2);
    } else {
      const w = item.completed ? 1.5 : 0.7;
      if (aKey) artistWeights.set(aKey, (artistWeights.get(aKey) || 0) + w);
      item.genres.forEach(g => {
        const gk = normalizeName(g);
        genreWeights.set(gk, (genreWeights.get(gk) || 0) + w);
      });
    }
  }
  return { artistWeights, genreWeights, consecutiveSkips, skippedArtists, skippedGenres };
}

export function getAutoplayNextTrack(currentTrack, candidates = []) {
  const storeSnap = getTasteSnapshot();
  const allowed = (candidates || []).filter(c => isTrackAllowed(c, storeSnap));
  if (allowed.length === 0) return null;
  const sv = getSessionVector();
  const pivotActive = sv.consecutiveSkips >= 2;
  const curArtistKey = currentTrack?.artistId || normalizeName(currentTrack?.artist || '');

  const scored = allowed.map(c => {
    const aKey = c.artistId || normalizeName(c.artist || '');
    const cGenres = (c.genres || c.genreNames || []).map(normalizeName);
    let score = Math.random() * 0.15;
    if (pivotActive) {
      if (sv.skippedArtists.has(aKey) || aKey === curArtistKey) score -= 5;
      if (cGenres.some(g => sv.skippedGenres.has(g))) score -= 2;
    } else {
      score += (sv.artistWeights.get(aKey) || 0) * 0.55;
      for (const g of cGenres) score += (sv.genreWeights.get(g) || 0) * 0.35;
    }
    score += getContextAffinityBonus(c);
    return { track: c, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.track || allowed[0];
}

// ── Phase 4: Graph & Catalog Expansion Helpers (#41-#48) ──

function loadCreditsCache() {
  try { return JSON.parse(localStorage.getItem(CREDITS_CACHE_KEY) || '{}'); } catch { return {}; }
}

function saveCreditsCache(cache) {
  try { localStorage.setItem(CREDITS_CACHE_KEY, JSON.stringify(cache)); } catch {}
}

async function fetchCachedGeniusCredits(tracks = []) {
  const cache = loadCreditsCache();
  const producers = new Map();
  let updated = false;
  const targets = tracks.slice(0, 10);

  for (const tr of targets) {
    const key = String(tr.id || `${tr.artist}::${tr.title}`);
    let entry = cache[key];
    if (!entry && tr.title && tr.artist) {
      try {
        const hit = await GeniusService.searchSong(tr.title, tr.artist);
        if (hit?.id) {
          const details = await GeniusService.getSongDetails(hit.id);
          const names = [
            ...(details?.producer_artists || []).map(p => p.name),
            ...(details?.writer_artists || []).map(w => w.name)
          ].filter(Boolean);
          entry = { ts: Date.now(), names: [...new Set(names)].slice(0, 6), title: tr.title };
          cache[key] = entry;
          updated = true;
        }
      } catch {}
    }
    if (entry?.names) {
      for (const name of entry.names) {
        if (!producers.has(name)) producers.set(name, entry.title || tr.title);
      }
    }
  }
  if (updated) saveCreditsCache(cache);
  return producers;
}

async function fetchAlbumDeepCutsAndNeighbors(catalogs = [], storefront = DEFAULT_STOREFRONT) {
  const albumIds = [];
  for (const cat of catalogs.slice(0, 4)) {
    for (const alb of (cat.albums || []).slice(0, 2)) {
      if (alb?.id) albumIds.push(String(alb.id));
    }
  }
  if (albumIds.length === 0) return [];
  const fullAlbums = await fetchCatalogBatch('albums', albumIds, storefront);
  const deepCuts = [];
  for (const alb of fullAlbums) {
    const label = alb.attributes?.recordLabel || '';
    const tracks = alb.relationships?.tracks?.data || [];
    for (const s of tracks) {
      const norm = normalizeCatalogSong(s, alb.relationships?.artists?.data?.[0]?.id || null);
      if (label && !norm.recordLabel) norm.recordLabel = label;
      deepCuts.push(norm);
    }
  }
  return deepCuts;
}

async function fetchPlaylistCoOccurrence(seedArtists = [], storefront = DEFAULT_STOREFRONT) {
  const seed = seedArtists[0]?.name;
  if (!seed) return [];
  try {
    const res = await fetch(`${API_BASE}/v1/catalog/${storefront}/search?term=${encodeURIComponent(seed)}&types=playlists&limit=3`);
    if (!res.ok) return [];
    const data = await res.json();
    const plIds = (data.results?.playlists?.data || []).map(p => String(p.id)).slice(0, 2);
    if (plIds.length === 0) return [];
    const playlists = await fetchCatalogBatch('playlists', plIds, storefront);
    const tracks = [];
    for (const pl of playlists) {
      (pl.relationships?.tracks?.data || []).slice(0, 10).forEach(s => {
        if (s.type === 'songs') tracks.push(normalizeCatalogSong(s));
      });
    }
    return tracks;
  } catch {
    return [];
  }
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
  const realTotalMs = getTotalListeningMs();
  const estMinutes = realTotalMs >= 60000
    ? Math.max(1, Math.round(realTotalMs / 60000))
    : Math.max(1, Math.round(totalPlays * 3.4));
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

  // Pull 1-hop and 2-hop similar artists with common-neighbor boost (#41)
  const simNeighborCounts = new Map();
  catalogs.forEach(c => {
    c.similarArtists.slice(0, 4).forEach(s => {
      const sid = String(s.id);
      simNeighborCounts.set(sid, (simNeighborCounts.get(sid) || 0) + 1);
    });
  });
  const simArtistIds = [...simNeighborCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .slice(0, 6);
  const simCatalogs = (await Promise.all(simArtistIds.map(id => fetchArtistCatalogById(id, storefront)))).filter(Boolean);

  // 2-hop similar artists (#41)
  const hop2Counts = new Map();
  const topIdsSet = new Set([...catalogs.map(c => c.id), ...simArtistIds]);
  simCatalogs.forEach(sc => {
    sc.similarArtists.slice(0, 3).forEach(s2 => {
      const id2 = String(s2.id);
      if (!topIdsSet.has(id2)) hop2Counts.set(id2, (hop2Counts.get(id2) || 0) + 1);
    });
  });
  const hop2Ids = [...hop2Counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 3);
  const hop2Catalogs = (await Promise.all(hop2Ids.map(id => fetchArtistCatalogById(id, storefront)))).filter(Boolean);

  const [albumDeepCuts, playlistCoTracks] = await Promise.all([
    fetchAlbumDeepCutsAndNeighbors(catalogs, storefront),
    fetchPlaylistCoOccurrence(topArtists, storefront)
  ]);

  const historyTracks = history.map(historyToTrack);
  const libraryTracks = library.map(historyToTrack);
  const listenedIds = new Set(historyTracks.map(t => t.id).filter(Boolean));
  const listenedTitles = new Set(historyTracks.map(t => `${normalizeName(t.title)}::${normalizeName(t.artist)}`));

  const isUnheard = (tr) => {
    if (tr.id && listenedIds.has(String(tr.id))) return false;
    return !listenedTitles.has(`${normalizeName(tr.title)}::${normalizeName(tr.artist)}`);
  };

  const artistTopTracks = catalogs.flatMap(c => c.topSongs.map(s => attachReasonAndBadge(normalizeCatalogSong(s, c.id), { seedArtist: c.name })));
  const simTopTracks = [...simCatalogs, ...hop2Catalogs].flatMap(c => c.topSongs.map(s => attachReasonAndBadge(normalizeCatalogSong(s, c.id), { seedArtist: c.name })));
  const deepCutTracks = albumDeepCuts.map(s => attachReasonAndBadge(s, { isDeepCut: true, labelName: s.recordLabel || '' }));
  const unheardArtistTracks = [...artistTopTracks, ...deepCutTracks].filter(isUnheard);
  const unheardSimTracks = [...simTopTracks, ...playlistCoTracks].filter(isUnheard);
  const topGenres = [...new Set(catalogs.flatMap(c => c.genreNames || []).filter(g => g && !/music/i.test(g)))].slice(0, 3);
  const primaryGenre = topGenres[0] || 'Pop';

  // Compute frequency + exponential timestamp decay + favorite multiplier (#12, #20, #21)
  const trackScores = new Map();
  const favIdSet = new Set(libraryTracks.map(t => t.id).filter(Boolean));
  const nowTs = Date.now();
  historyTracks.forEach((tr) => {
    const key = tr.id || `${normalizeName(tr.title)}::${normalizeName(tr.artist)}`;
    const prev = trackScores.get(key) || { track: tr, count: 0, recencyScore: 0 };
    const favMult = getFavoriteMultiplier(tr.id, favIdSet);
    prev.count += 1;
    prev.recencyScore += exponentialTimeDecay(tr.playedAt || nowTs, 14, nowTs) * favMult;
    trackScores.set(key, prev);
  });

  // Trigger background-safe Genius credits warm-up on top favorites (#43)
  fetchCachedGeniusCredits(libraryTracks.slice(0, 5)).catch(() => {});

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
      // #30: Smooth release-age decay for new-music
      const freshReleases = [...unheardArtistTracks, ...unheardSimTracks]
        .filter(tr => !isWithinAntiFatigueCooldown(tr.id, 24))
        .sort((a, b) => computeReleaseAgeDecay(b.releaseDate, 60) - computeReleaseAgeDecay(a.releaseDate, 60));
      tracks = interleaveByArtist(freshReleases, 25);
      description = 'The newest releases from artists you listen to and similar new picks.';
      break;
    }

    case 'discovery-only': {
      // #86: 100% unheard tracks from similar artists & deep cuts
      const pool = [...unheardSimTracks, ...deepCutTracks.filter(isUnheard)]
        .filter(tr => !isWithinAntiFatigueCooldown(tr.id, 24));
      tracks = interleaveByArtist(pool, 25).map(t => attachReasonAndBadge(t, { mixId: 'discovery-only' }));
      description = 'Pure discovery: unheard tracks from similar artists and deep album cuts.';
      break;
    }

    case 'comfort-only': {
      // #87: Your proven comfort favorites, super-favorites, and top replayed tracks
      const comfortPool = [...trackScores.values()]
        .sort((a, b) => b.recencyScore - a.recencyScore)
        .map(x => x.track);
      tracks = dedupeTracks([...comfortPool, ...libraryTracks], 25)
        .map(t => attachReasonAndBadge(t, { mixId: 'comfort-only' }));
      description = 'Your comfort zone: songs you always come back to and never skip.';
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

  const storeSnap = getTasteSnapshot();
  tracks = tracks
    .filter(tr => isTrackAllowed(tr, storeSnap))
    .map(tr => attachReasonAndBadge(tr, { mixId }));

  if (mixId === 'personal-station') {
    const sv = getSessionVector();
    if (sv.consecutiveSkips >= 2 || sessionBuffer.length > 0) {
      tracks.sort((a, b) => {
        const sa = (sv.artistWeights.get(a.artistId || normalizeName(a.artist)) || 0) * 0.5 + getContextAffinityBonus(a);
        const sb = (sv.artistWeights.get(b.artistId || normalizeName(b.artist)) || 0) * 0.5 + getContextAffinityBonus(b);
        return sb - sa;
      });
    }
  }

  liveMixCandidateCache.set(mixId, { mixId, tracks: [...tracks], description });
  const tuners = getTuners();
  tracks = scoreAndSortWithTuners(tracks, tuners, listenedIds);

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

// ── Phase 6 & 7A: New Shelves, Live Tuners (#90) & Metrics (#99) ──

function scoreAndSortWithTuners(tracks, tuners, listenedIds = new Set()) {
  const famVsDisc = Number(tuners?.familiarVsDiscovery ?? 0.5);
  const chillVsHype = Number(tuners?.chillVsHype ?? 0.5);
  const classicVsNew = Number(tuners?.classicVsNew ?? 0.5);

  const upbeatRe = /pop|hip-hop|rap|dance|electronic|house|club|trap|rock|phonk|hyperpop/i;
  const chillRe = /r&b|soul|indie|alternative|acoustic|lo-fi|jazz|ambient|folk|singer/i;

  return [...tracks].sort((a, b) => {
    const score = (tr) => {
      let s = 0;
      const isFam = listenedIds.has(String(tr.id));
      s += isFam ? (1 - famVsDisc) * 2 : famVsDisc * 2;
      const gStr = (tr.genreNames || tr.genres || []).join(' ');
      if (upbeatRe.test(gStr)) s += chillVsHype * 1.5;
      if (chillRe.test(gStr)) s += (1 - chillVsHype) * 1.5;
      const decay = computeReleaseAgeDecay(tr.releaseDate, 365);
      s += classicVsNew * decay * 1.5 + (1 - classicVsNew) * (1 - decay) * 1.5;
      return s;
    };
    return score(b) - score(a);
  });
}

export function rerankMixLive(mixId, newTuners = null) {
  const tuners = newTuners ? setTuners(newTuners) : getTuners();
  const cached = liveMixCandidateCache.get(mixId);
  if (!cached) return null;
  const history = getListeningHistory();
  const listenedIds = new Set(history.map(t => String(t.trackId || t.id || t.amTrackId)));
  return {
    unlocked: true,
    mixId,
    tracks: scoreAndSortWithTuners(cached.tracks, tuners, listenedIds),
    description: cached.description
  };
}

export async function generateCurrentObsessionsShelf(storefront = DEFAULT_STOREFRONT) {
  const obsessions = getCurrentObsessions(12);
  if (obsessions.length === 0) return [];
  const rawSongs = await fetchCatalogBatch('songs', obsessions.map(o => o.id), storefront);
  const byId = new Map(rawSongs.map(s => [String(s.id), normalizeCatalogSong(s)]));
  return obsessions
    .map(o => {
      const s = byId.get(String(o.id));
      if (!s) return null;
      return attachReasonAndBadge(s, { reason: `${o.streakDays}-day streak`, badge: `${o.recentPlays}x` });
    })
    .filter(Boolean);
}

export async function generateRediscoverShelf(storefront = DEFAULT_STOREFRONT) {
  const dormant = getDormantFavorites(30, 180, 12);
  if (dormant.length === 0) return [];
  const rawSongs = await fetchCatalogBatch('songs', dormant.map(d => d.id), storefront);
  const byId = new Map(rawSongs.map(s => [String(s.id), normalizeCatalogSong(s)]));
  return dormant
    .map(d => {
      const s = byId.get(String(d.id));
      if (!s) return null;
      return attachReasonAndBadge(s, { reason: `Played ${d.ageDays}d ago`, badge: 'Rediscover' });
    })
    .filter(Boolean);
}

export async function generateEraShelves(storefront = DEFAULT_STOREFRONT) {
  const eras = [
    { id: 'era-2020s', title: '2020s Essentials', query: '2020s Hits' },
    { id: 'era-2010s', title: '2010s Throwbacks', query: '2010s Hits' },
    { id: 'era-2000s', title: '2000s Classics', query: '2000s Hits' }
  ];
  const shelves = await Promise.all(
    eras.map(async (era) => {
      const items = await generateCategoryShelf(era.query, storefront, 10);
      return { ...era, items };
    })
  );
  return shelves.filter(s => s.items.length > 0);
}

export async function generateMusicVideoShelf(storefront = DEFAULT_STOREFRONT) {
  try {
    const topArtists = await getResolvedTopArtists(4, storefront);
    if (topArtists.length === 0) return [];
    const results = await Promise.all(
      topArtists.map(a =>
        fetch(`${API_BASE}/v1/catalog/${storefront}/artists/${a.artistId}/view/music-videos?limit=4`)
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
      )
    );
    const videos = [];
    results.filter(Boolean).forEach(data => {
      (data.data || []).forEach(mv => {
        const attr = mv.attributes || {};
        videos.push({
          type: 'music-video',
          id: String(mv.id),
          title: attr.name || 'Music Video',
          subtitle: attr.artistName || 'Artist',
          artist: attr.artistName || 'Artist',
          artUrl: cleanArtUrl(attr.artwork?.url, 600, 338),
          reason: `Music video by ${attr.artistName || 'your favorite'}`,
          badge: 'Video',
          raw: mv
        });
      });
    });
    return videos.slice(0, 12);
  } catch {
    return [];
  }
}

export { getTuners, setTuners, recordShelfMetric, getRecommendationMetrics };
