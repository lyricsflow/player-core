/**
 * LyricsFlow — RTL / Arabic Localized Apple Music Metadata Overlay
 *
 * Keeps all audio/video playback and primary catalog IDs on the `kz` storefront
 * (so streaming never breaks), while overlaying Arabic display metadata (names,
 * artist names, album names, editorial notes, bios, genres, curator names) by
 * querying the `sa` storefront with `l=ar`, falling back to `eg` with `l=ar`
 * when `sa` does not have an entry or lacks Arabic text.
 */

const ARABIC_STOREFRONTS = ['sa', 'eg'];
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const BATCH_CHUNK_SIZE = 50;

// Resource types supported by Apple Music /v1/catalog/{storefront}/{type}?ids=...
const LOCALIZABLE_TYPES = new Set([
  'songs',
  'albums',
  'artists',
  'playlists',
  'music-videos',
  'stations',
]);

// Cache: `${type}:${id}` -> localized attributes object | null
const metadataCache = new Map();
// In-flight deduplication: `${type}:${id}` -> Promise<object | null>
const inflightRequests = new Map();

export function hasArabicText(value) {
  return typeof value === 'string' && ARABIC_CHAR_RE.test(value);
}

/**
 * Returns true when the app is currently in Arabic / RTL mode.
 */
export function isArabicLocaleActive() {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('lyricsflow_app_lang') : null;
    if (saved && saved.toLowerCase().startsWith('ar')) return true;
  } catch { /* ignore storage errors */ }

  if (typeof document !== 'undefined' && document.documentElement) {
    const lang = (document.documentElement.lang || document.documentElement.getAttribute('data-lang') || '').toLowerCase();
    const dir = (document.documentElement.dir || document.documentElement.getAttribute('dir') || '').toLowerCase();
    if (lang.startsWith('ar') || dir === 'rtl') return true;
  }

  return false;
}

function getDefaultApiBase() {
  if (typeof window !== 'undefined') {
    if (window.parent && window.parent !== window && window.parent.API_BASE) {
      return window.parent.API_BASE;
    }
    if (window.API_BASE) return window.API_BASE;
  }
  return 'https://api.trylyricsflow.com';
}

function normalizeResourceType(type) {
  if (!type) return null;
  const t = String(type).toLowerCase();
  if (t === 'song' || t === 'songs' || t === 'track' || t === 'tracks') return 'songs';
  if (t === 'album' || t === 'albums') return 'albums';
  if (t === 'artist' || t === 'artists') return 'artists';
  if (t === 'playlist' || t === 'playlists') return 'playlists';
  if (t === 'music-video' || t === 'music-videos' || t === 'music_video') return 'music-videos';
  if (t === 'station' || t === 'stations') return 'stations';
  return LOCALIZABLE_TYPES.has(t) ? t : null;
}

function extractLocalizedFields(attrs) {
  if (!attrs || typeof attrs !== 'object') return null;
  const out = {};
  if (typeof attrs.name === 'string' && attrs.name.trim()) out.name = attrs.name.trim();
  if (typeof attrs.artistName === 'string' && attrs.artistName.trim()) out.artistName = attrs.artistName.trim();
  if (typeof attrs.albumName === 'string' && attrs.albumName.trim()) out.albumName = attrs.albumName.trim();
  if (typeof attrs.curatorName === 'string' && attrs.curatorName.trim()) out.curatorName = attrs.curatorName.trim();
  if (typeof attrs.composerName === 'string' && attrs.composerName.trim()) out.composerName = attrs.composerName.trim();
  if (typeof attrs.shortName === 'string' && attrs.shortName.trim()) out.shortName = attrs.shortName.trim();
  if (Array.isArray(attrs.genreNames) && attrs.genreNames.length > 0) out.genreNames = attrs.genreNames;
  if (attrs.editorialNotes && typeof attrs.editorialNotes === 'object') out.editorialNotes = attrs.editorialNotes;
  if (attrs.plainEditorialNotes && typeof attrs.plainEditorialNotes === 'object') out.plainEditorialNotes = attrs.plainEditorialNotes;
  if (typeof attrs.artistBio === 'string' && attrs.artistBio.trim()) out.artistBio = attrs.artistBio.trim();
  if (typeof attrs.bornOrFormed === 'string' && attrs.bornOrFormed.trim()) out.bornOrFormed = attrs.bornOrFormed.trim();
  if (typeof attrs.origin === 'string' && attrs.origin.trim()) out.origin = attrs.origin.trim();
  if (attrs.description) out.description = attrs.description;
  return Object.keys(out).length > 0 ? out : null;
}

function hasAnyArabicField(fields) {
  if (!fields) return false;
  return (
    hasArabicText(fields.name) ||
    hasArabicText(fields.artistName) ||
    hasArabicText(fields.albumName) ||
    hasArabicText(fields.curatorName) ||
    hasArabicText(fields.artistBio) ||
    hasArabicText(fields.editorialNotes?.standard) ||
    hasArabicText(fields.editorialNotes?.short) ||
    hasArabicText(fields.plainEditorialNotes?.standard) ||
    hasArabicText(fields.plainEditorialNotes?.short) ||
    (Array.isArray(fields.genreNames) && fields.genreNames.some(hasArabicText))
  );
}

async function fetchStorefrontBatch(storefront, type, ids, apiBase, extraParams = '') {
  const resultMap = new Map();
  if (!ids.length) return resultMap;

  const qs = `ids=${encodeURIComponent(ids.join(','))}&l=ar${extraParams ? `&${extraParams}` : ''}`;
  const url = `${apiBase}/v1/catalog/${storefront}/${type}?${qs}`;

  try {
    const res = await fetch(url);
    if (!res.ok) return resultMap;
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    for (const item of list) {
      if (!item?.id) continue;
      const fields = extractLocalizedFields(item.attributes || item);
      if (fields) resultMap.set(String(item.id), fields);
    }
  } catch {
    // Graceful fallback: never break caller if Arabic overlay request fails
  }
  return resultMap;
}

/**
 * Fetches localized Arabic metadata for a batch of IDs of a given Apple Music
 * resource type (`songs`, `albums`, `artists`, `playlists`, `music-videos`, `stations`).
 * Queries `sa` first with `l=ar`, and falls back to `eg` with `l=ar` for any IDs
 * missing from `sa` or lacking Arabic text.
 *
 * @param {string} rawType
 * @param {Array<string|number>} rawIds
 * @param {string} [apiBase]
 * @param {Object} [options]
 * @param {boolean} [options.force=false] - Bypass active-locale check
 * @param {string} [options.extraParams=''] - Optional query string suffix (e.g. 'extend=artistBio,editorialNotes')
 * @returns {Promise<Map<string, Object>>}
 */
export async function fetchLocalizedMetadataBatch(rawType, rawIds, apiBase = getDefaultApiBase(), options = {}) {
  const out = new Map();
  if (!options.force && !isArabicLocaleActive()) return out;

  const type = normalizeResourceType(rawType);
  if (!type || !Array.isArray(rawIds) || rawIds.length === 0) return out;

  const uniqueIds = [...new Set(rawIds.map((id) => (id == null ? '' : String(id).trim())).filter(Boolean))];
  if (!uniqueIds.length) return out;

  const toFetch = [];
  const pendingPromises = [];

  for (const id of uniqueIds) {
    const cacheKey = `${type}:${id}`;
    if (metadataCache.has(cacheKey)) {
      const cached = metadataCache.get(cacheKey);
      if (cached) out.set(id, cached);
      continue;
    }
    if (inflightRequests.has(cacheKey)) {
      pendingPromises.push(
        inflightRequests.get(cacheKey).then((val) => {
          if (val) out.set(id, val);
        })
      );
      continue;
    }
    toFetch.push(id);
  }

  if (toFetch.length > 0) {
    const chunks = [];
    for (let i = 0; i < toFetch.length; i += BATCH_CHUNK_SIZE) {
      chunks.push(toFetch.slice(i, i + BATCH_CHUNK_SIZE));
    }

    const chunkWork = Promise.all(
      chunks.map(async (chunk) => {
        const primarySf = ARABIC_STOREFRONTS[0]; // 'sa'
        const fallbackSf = ARABIC_STOREFRONTS[1]; // 'eg'

        const saMap = await fetchStorefrontBatch(primarySf, type, chunk, apiBase, options.extraParams || '');

        // Fallback to `eg` for IDs not found in `sa` or whose text has no Arabic script
        const needFallback = chunk.filter((id) => {
          const entry = saMap.get(id);
          return !entry || !hasAnyArabicField(entry);
        });

        let egMap = new Map();
        if (needFallback.length > 0 && fallbackSf) {
          egMap = await fetchStorefrontBatch(fallbackSf, type, needFallback, apiBase, options.extraParams || '');
        }

        for (const id of chunk) {
          const saEntry = saMap.get(id) || null;
          const egEntry = egMap.get(id) || null;

          let best = null;
          if (egEntry && hasAnyArabicField(egEntry) && (!saEntry || !hasAnyArabicField(saEntry))) {
            best = egEntry;
          } else if (saEntry && egEntry) {
            // Merge: prefer whichever has Arabic text per field
            best = { ...saEntry };
            for (const [k, v] of Object.entries(egEntry)) {
              if (!best[k] || (typeof v === 'string' && hasArabicText(v) && !hasArabicText(best[k]))) {
                best[k] = v;
              }
            }
          } else {
            best = saEntry || egEntry || null;
          }

          const cacheKey = `${type}:${id}`;
          metadataCache.set(cacheKey, best);
          if (best) out.set(id, best);
        }
      })
    );

    for (const id of toFetch) {
      const cacheKey = `${type}:${id}`;
      const p = chunkWork.then(() => metadataCache.get(cacheKey) || null);
      inflightRequests.set(cacheKey, p);
      p.finally(() => inflightRequests.delete(cacheKey));
    }

    await chunkWork;
  }

  if (pendingPromises.length > 0) {
    await Promise.all(pendingPromises);
  }

  return out;
}

/**
 * Fetches localized Arabic metadata for a single entity by type and ID (`sa` -> `eg`).
 */
export async function fetchLocalizedEntity(rawType, id, apiBase = getDefaultApiBase(), options = {}) {
  if (!id) return null;
  const map = await fetchLocalizedMetadataBatch(rawType, [String(id)], apiBase, options);
  return map.get(String(id)) || null;
}

function preferField(currentVal, localizedVal) {
  if (localizedVal == null) return currentVal;
  if (typeof localizedVal === 'string') {
    if (!localizedVal.trim()) return currentVal;
    if (hasArabicText(localizedVal) || !currentVal) return localizedVal;
    return currentVal;
  }
  return localizedVal;
}

/**
 * Safely overlays Arabic display metadata onto an entity object (either JSON:API
 * `{ id, type, attributes: {...} }` or flat `{ id, title/name, artist/artistName, album/albumName }`),
 * without touching playback IDs, URLs, playParams, artwork, or streams.
 */
export function applyArabicMetadataToEntity(entity, arFields) {
  if (!entity || !arFields) return entity;

  const target = entity.attributes && typeof entity.attributes === 'object' ? entity.attributes : entity;

  if (arFields.name) {
    if ('name' in target || entity.attributes) target.name = preferField(target.name, arFields.name);
    if ('title' in entity && typeof entity.title === 'string') {
      entity.title = preferField(entity.title, arFields.name);
    }
    if ('name' in entity && entity.attributes) {
      entity.name = preferField(entity.name, arFields.name);
    }
  }

  if (arFields.artistName) {
    if ('artistName' in target || entity.attributes) target.artistName = preferField(target.artistName, arFields.artistName);
    if ('artist' in entity && typeof entity.artist === 'string') {
      entity.artist = preferField(entity.artist, arFields.artistName);
    }
    if ('artistName' in entity && entity.attributes) {
      entity.artistName = preferField(entity.artistName, arFields.artistName);
    }
  }

  if (arFields.albumName) {
    if ('albumName' in target || entity.attributes) target.albumName = preferField(target.albumName, arFields.albumName);
    if ('album' in entity && typeof entity.album === 'string') {
      entity.album = preferField(entity.album, arFields.albumName);
    }
    if ('albumName' in entity && entity.attributes) {
      entity.albumName = preferField(entity.albumName, arFields.albumName);
    }
  }

  if (arFields.curatorName) {
    if ('curatorName' in target || entity.attributes) target.curatorName = preferField(target.curatorName, arFields.curatorName);
    if ('curator_name' in entity) entity.curator_name = preferField(entity.curator_name, arFields.curatorName);
  }

  if (arFields.composerName && ('composerName' in target || entity.attributes)) {
    target.composerName = preferField(target.composerName, arFields.composerName);
  }

  if (arFields.shortName && ('shortName' in target || entity.attributes)) {
    target.shortName = preferField(target.shortName, arFields.shortName);
  }

  if (Array.isArray(arFields.genreNames) && arFields.genreNames.some(hasArabicText)) {
    target.genreNames = arFields.genreNames;
  }

  if (arFields.editorialNotes && (hasArabicText(arFields.editorialNotes.standard) || hasArabicText(arFields.editorialNotes.short) || hasArabicText(arFields.editorialNotes.tagline))) {
    target.editorialNotes = { ...(target.editorialNotes || {}), ...arFields.editorialNotes };
  }

  if (arFields.plainEditorialNotes && (hasArabicText(arFields.plainEditorialNotes.standard) || hasArabicText(arFields.plainEditorialNotes.short))) {
    target.plainEditorialNotes = { ...(target.plainEditorialNotes || {}), ...arFields.plainEditorialNotes };
  }

  if (arFields.artistBio && hasArabicText(arFields.artistBio)) {
    target.artistBio = arFields.artistBio;
  }

  if (arFields.bornOrFormed && hasArabicText(arFields.bornOrFormed)) {
    target.bornOrFormed = arFields.bornOrFormed;
  }

  if (arFields.origin && hasArabicText(arFields.origin)) {
    target.origin = arFields.origin;
  }

  if (arFields.description) {
    if (typeof arFields.description === 'string' && hasArabicText(arFields.description)) {
      target.description = arFields.description;
    } else if (typeof arFields.description === 'object' && (hasArabicText(arFields.description.standard) || hasArabicText(arFields.description.short))) {
      target.description = { ...(typeof target.description === 'object' ? target.description : {}), ...arFields.description };
    }
  }

  return entity;
}

/**
 * Localizes all supported entities inside an Apple Music AMP API response
 * (`rawResponse.resources` and `rawResponse.data`) in place when Arabic/RTL is active.
 * Keeps all KZ IDs, streams, artwork, and relationships untouched.
 */
export async function localizeAmpResponseInPlace(rawResponse, apiBase = getDefaultApiBase()) {
  if (!rawResponse || typeof rawResponse !== 'object' || !isArabicLocaleActive()) {
    return rawResponse;
  }

  const idsByType = new Map();
  const addId = (rawType, id) => {
    const type = normalizeResourceType(rawType);
    if (!type || !id) return;
    if (!idsByType.has(type)) idsByType.set(type, new Set());
    idsByType.get(type).add(String(id));
  };

  if (rawResponse.resources && typeof rawResponse.resources === 'object') {
    for (const [typeKey, group] of Object.entries(rawResponse.resources)) {
      if (!group || typeof group !== 'object') continue;
      for (const [idKey, entity] of Object.entries(group)) {
        addId(entity?.type || typeKey, entity?.id || idKey);
      }
    }
  }

  if (Array.isArray(rawResponse.data)) {
    for (const item of rawResponse.data) {
      addId(item?.type, item?.id);
    }
  } else if (rawResponse.data && typeof rawResponse.data === 'object') {
    addId(rawResponse.data.type, rawResponse.data.id);
  }

  if (idsByType.size === 0) return rawResponse;

  const fetchedByType = new Map();
  await Promise.all(
    [...idsByType.entries()].map(async ([type, idSet]) => {
      const extraParams = type === 'artists'
        ? 'extend=artistBio,editorialNotes,plainEditorialNotes'
        : (type === 'albums' || type === 'playlists' ? 'extend=editorialNotes,plainEditorialNotes' : '');
      const map = await fetchLocalizedMetadataBatch(type, [...idSet], apiBase, { extraParams });
      fetchedByType.set(type, map);
    })
  );

  if (rawResponse.resources && typeof rawResponse.resources === 'object') {
    for (const [typeKey, group] of Object.entries(rawResponse.resources)) {
      const type = normalizeResourceType(typeKey);
      if (!type || !group || typeof group !== 'object') continue;
      const map = fetchedByType.get(type);
      if (!map || map.size === 0) continue;
      for (const [idKey, entity] of Object.entries(group)) {
        const arFields = map.get(String(entity?.id || idKey));
        if (arFields) applyArabicMetadataToEntity(entity, arFields);
      }
    }
  }

  if (Array.isArray(rawResponse.data)) {
    for (const item of rawResponse.data) {
      const type = normalizeResourceType(item?.type);
      const map = type ? fetchedByType.get(type) : null;
      const arFields = map?.get(String(item?.id));
      if (arFields) applyArabicMetadataToEntity(item, arFields);
      autoLocalizeArabicEntityFallback(item);
    }
  } else if (rawResponse.data && typeof rawResponse.data === 'object') {
    const type = normalizeResourceType(rawResponse.data.type);
    const map = type ? fetchedByType.get(type) : null;
    const arFields = map?.get(String(rawResponse.data.id));
    if (arFields) applyArabicMetadataToEntity(rawResponse.data, arFields);
    autoLocalizeArabicEntityFallback(rawResponse.data);
  }

  if (rawResponse.resources && typeof rawResponse.resources === 'object') {
    for (const bucket of Object.values(rawResponse.resources)) {
      if (bucket && typeof bucket === 'object') {
        for (const entity of Object.values(bucket)) {
          autoLocalizeArabicEntityFallback(entity);
        }
      }
    }
  }

  return rawResponse;
}

/**
 * Localizes a list of flat or JSON:API entities (e.g., tracks in an album/playlist,
 * algorithm shelves, queue items) in place when Arabic/RTL is active.
 */
export async function localizeEntityListInPlace(rawType, items, apiBase = getDefaultApiBase(), idExtractor = null) {
  if (!Array.isArray(items) || items.length === 0 || !isArabicLocaleActive()) return items;
  const type = normalizeResourceType(rawType);
  if (!type) return items;

  const getId = idExtractor || ((item) => item?.amTrackId || item?.id || item?.playParams?.id || item?.attributes?.playParams?.id);
  const ids = items.map(getId).filter((v) => v != null && String(v).trim() !== '').map(String);
  if (!ids.length) return items;

  const map = await fetchLocalizedMetadataBatch(type, ids, apiBase);
  if (map.size === 0) return items;

  for (const item of items) {
    const id = getId(item);
    if (!id) continue;
    const arFields = map.get(String(id));
    if (arFields) applyArabicMetadataToEntity(item, arFields);
    autoLocalizeArabicEntityFallback(item);
  }
  return items;
}

const _LATIN_AR_WORDS = {
  el: 'ال', al: 'ال', w: 'و', we: 'و', wa: 'و', fe: 'في', fi: 'في',
  men: 'من', min: 'من', ala: 'على', ya: 'يا', ana: 'أنا', enta: 'أنت',
  ma: 'ما', la: 'لا', hob: 'حب', hobak: 'حبك', habibi: 'حبيبي', habiby: 'حبيبي',
  habebe: 'حبيبي', alby: 'قلبي', albe: 'قلبي', leila: 'ليلة', lealy: 'ليلي',
  leily: 'ليلي', nahary: 'نهاري', ayam: 'أيام', youm: 'يوم', omry: 'عمري',
  hayaty: 'حياتي', allah: 'الله', eeh: 'إيه', eh: 'إيه', maah: 'معاه',
  maak: 'معاك', menak: 'منك', heya: 'هي', illa: 'إلا', einy: 'عيني',
  bab: 'باب', baly: 'بالي', wahda: 'واحدة', dayman: 'دايما', khaleena: 'خلينا',
  khalina: 'خلينا', qusad: 'قصاد', wahashtiny: 'وحشتيني', tinsa: 'تنسى',
  wayah: 'وياه', malak: 'مالك', banadek: 'بناديك', taala: 'تعالى',
  yehemak: 'يهمك', wehyati: 'وحياتي', khaliki: 'خليكي', ene: 'عيني',
  shayfo: 'شايفه', baadem: 'بقدم', helwa: 'حلوة', tameny: 'طمني',
  baedet: 'بعدت', baedt: 'بعدت', leih: 'ليه', leh: 'ليه',
  ah: 'آه', fora: 'فراق', foraq: 'فراق', bayen: 'باين', habeit: 'حبيت',
  maaya: 'معايا', ma3aya: 'معايا', khalik: 'خليك', rihet: 'ريحة', rehet: 'ريحة',
  habayib: 'حبايب', habayeb: 'حبايب', lilady: 'ليلة دي', lelady: 'ليلة دي',
};

function _levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[n];
}

function _latinWordToAr(raw) {
  const low = raw.toLowerCase().replace(/[^a-z0-9']/g, '');
  if (!low) return raw;
  if (_LATIN_AR_WORDS[low]) return _LATIN_AR_WORDS[low];
  if (low.length >= 4) {
    const maxDist = low.length >= 6 ? 2 : 1;
    let best = null, bestD = maxDist + 1;
    for (const k of Object.keys(_LATIN_AR_WORDS)) {
      if (k.length < 4) continue;
      const d = _levenshtein(low, k);
      if (d < bestD) { bestD = d; best = _LATIN_AR_WORDS[k]; if (d === 1) break; }
    }
    if (best) return best;
  }
  let out = '';
  for (let i = 0; i < low.length; ) {
    const two = low.slice(i, i + 2);
    if (two === 'sh' || two === 'ch') { out += 'ش'; i += 2; continue; }
    if (two === 'kh') { out += 'خ'; i += 2; continue; }
    if (two === 'gh') { out += 'غ'; i += 2; continue; }
    if (two === 'th') { out += 'ث'; i += 2; continue; }
    if (two === 'dh') { out += 'ذ'; i += 2; continue; }
    if (two === 'ee' || two === 'ei' || two === 'ey' || two === 'ay') { out += 'ي'; i += 2; continue; }
    if (two === 'oo' || two === 'ou' || two === 'aw') { out += 'و'; i += 2; continue; }
    if (two === 'aa') { out += 'ا'; i += 2; continue; }
    const ch = low[i];
    const m = { a: i === 0 ? 'أ' : 'ا', b: 'ب', c: 'ك', d: 'د', e: i === 0 ? 'إ' : 'ي', f: 'ف', g: 'ج', h: 'ه', i: i === 0 ? 'إ' : 'ي', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', o: 'و', p: 'ب', q: 'ق', r: 'ر', s: 'س', t: 'ت', u: 'و', v: 'ف', w: 'و', x: 'كس', y: 'ي', z: 'ز', '2': 'أ', '3': 'ع', '5': 'خ', '6': 'ط', '7': 'ح', '8': 'ق', '9': 'ص' };
    out += m[ch] || '';
    i++;
  }
  return out || raw;
}

function autoLatinToArabic(text) {
  if (!text || /[\u0600-\u06FF]/.test(text) || !/[A-Za-z]/.test(text)) return text;
  let suffix = '';
  let body = text.trim();
  const singleMatch = /\s*-\s*(Single|EP)$/i.exec(body);
  if (singleMatch) {
    suffix = singleMatch[1].toLowerCase() === 'single' ? ' - أغنية منفردة' : ' - EP';
    body = body.slice(0, singleMatch.index).trim();
  }
  const tokens = body.split(/\s+/);
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const low = tokens[i].toLowerCase().replace(/[^a-z0-9']/g, '');
    if (!low || /^(feat\.?|ft\.?|remix|live|deluxe|version|edit|radio|acoustic|instrumental|remastered)$/i.test(low)) {
      out.push(tokens[i]);
      continue;
    }
    if ((low === 'el' || low === 'al') && i + 1 < tokens.length) {
      const nextLow = tokens[i + 1].toLowerCase().replace(/[^a-z0-9']/g, '');
      const nextAr = _LATIN_AR_WORDS[nextLow];
      if (!nextAr) return text;
      out.push('ال' + nextAr);
      i++;
      continue;
    }
    const ar = _LATIN_AR_WORDS[low];
    if (!ar) return text;
    out.push(ar);
  }
  return out.join(' ').trim() + suffix;
}

function autoLocalizeArabicEntityFallback(item, forceArabic = false) {
  if (!item || typeof item !== 'object') return;
  const attrs = item.attributes || item;
  const genres = Array.isArray(attrs.genreNames) ? attrs.genreNames.join(' ') : '';
  const artistStr = String(attrs.artistName || attrs.artist || '');
  const isArabicItem =
    forceArabic ||
    /arabic|عربي|khaleeji|tarab|middle east/i.test(genres) ||
    /[\u0600-\u06FF]/.test(artistStr) ||
    /amr diab|fairuz|umm kulthum|tamer hosny|hamaki|sherine|nancy ajram|elissa|kadim|assala|angham/i.test(artistStr);
  if (!isArabicItem) return;
  if (typeof attrs.name === 'string' && !/[\u0600-\u06FF]/.test(attrs.name)) {
    attrs.name = autoLatinToArabic(attrs.name);
  }
  if (typeof attrs.title === 'string' && !/[\u0600-\u06FF]/.test(attrs.title)) {
    attrs.title = autoLatinToArabic(attrs.title);
  }
  if (typeof attrs.albumName === 'string' && !/[\u0600-\u06FF]/.test(attrs.albumName)) {
    attrs.albumName = autoLatinToArabic(attrs.albumName);
  }
  if (typeof attrs.album === 'string' && !/[\u0600-\u06FF]/.test(attrs.album)) {
    attrs.album = autoLatinToArabic(attrs.album);
  }
  if (/^amr diab$/i.test(artistStr.trim())) {
    if (attrs.artistName) attrs.artistName = 'عمرو دياب';
    if (attrs.artist) attrs.artist = 'عمرو دياب';
  }
}

export function clearArabicMetadataCache() {
  metadataCache.clear();
}
