import { showToast } from './toast.js';

function buildStreamUrl(songId, lang = 'en-US') {
  const base = typeof API_BASE !== 'undefined' ? API_BASE : 'https://api.trylyricsflow.com';
  let quality = 'Lossless (ALAC)';
  try {
    quality = window.settingsManager?.get?.('audioQuality')
      || JSON.parse(localStorage.getItem('lyricsflow_settings') || '{}').audioQuality
      || quality;
  } catch {}
  if (quality === 'Hi-Res Lossless (ALAC)') {
    return `${base}/stream?song=${songId}&codec=hi-alac&fallback=false&l=${lang}&websupport=true`;
  }
  if (quality === 'Dolby Atmos (Binaural)') {
    return `${base}/stream?song=${songId}&codec=atmos-binaural&l=${lang}&websupport=true`;
  }
  if (quality === 'Dolby Atmos / Spatial') {
    return `${base}/stream?song=${songId}&codec=atmos&fallback=false&l=${lang}&websupport=true`;
  }
  if (quality === 'Lossless (ALAC)') {
    return `${base}/stream?song=${songId}&codec=alac&l=${lang}&websupport=true`;
  }
  return `${base}/stream?song=${songId}&codec=aac&l=${lang}`;
}
if (typeof window !== 'undefined') window.buildStreamUrl = buildStreamUrl;
import { aeroPrompt, aeroConfirm } from './aero-dialog.js';
import { addTrackToQueue, clearQueue, bulkReplaceQueue, setCurrentIndex, getPlaylists, createPlaylist, addTrackToPlaylist, getPlaylistTracks, deletePlaylist, updatePlaylistTrack, findTrackInPlaylist } from './router.js';
import { parseAudioMetadata } from './metadata-parser.js';
import { robustFetch } from './network-utils.js';
import { parseAmpResponse, resolveArtworkUrl } from './amp-parser.js';
import { TTMLDownloader } from './ttml-downloader.js';
import isRtl from './is-rtl.js';
import { escapeHTML } from './security-utils.js';
import { t, getCurrentLang, setLanguage, applyDOMTranslations, formatLocalizedDate, formatLocalizedYear } from './i18n.js';
import { localizeAmpResponseInPlace, localizeEntityListInPlace, fetchLocalizedEntity, applyArabicMetadataToEntity, isArabicLocaleActive } from './arabic-metadata.js';
import { checkFirstTimeSetup, getUserProfile, openProfileSettingsModal, updateProfileUI, enforceAuthLock, isUserAuthenticated } from './user-profile.js';
import {
  hasListenedSongs,
  getListeningHistory,
  generateTopPicks,
  getRecentlyPlayed10,
  generateMoreFromArtist,
  generateStationsForYou,
  generateMadeForYouMix,
  getMadeForYouEligibility,
  getWrappedStats,
  generate90Recommendations,
  generateCurrentObsessionsShelf,
  generateRediscoverShelf,
  generateEraShelves,
  generateMusicVideoShelf,
  rerankMixLive,
  getTuners,
  setTuners,
  recordShelfMetric
} from './algorithm.js';
import { recordQueueAdd, recordLyricsEngagement, recordSearchPlay, markSuggestLess, muteArtist, muteTrack, toggleSuperFavorite, isSuperFavorite } from './taste-signals.js';
import { renderExtendedCardBlur, mountHeroVideoProgressiveBlur } from './progressive-blur-surface.js';
import { LiquidGlassMenuView } from '../vendor/yourlyrics/src/renderer/solarium/index.js';
import { capturePreviewBackdrop } from './preview-player.js';
import {
  addSongToLibrary,
  removeSongFromLibrary,
  isSongInLibrary,
  addAlbumToLibrary,
  removeAlbumFromLibrary,
  isAlbumInLibrary,
  addArtistToLibrary,
  removeArtistFromLibrary,
  isArtistInLibrary,
  getLibrarySongs,
  getLibraryAlbums,
  getLibraryArtists,
  getRecentlyAdded,
  getPins,
  isPinned,
  pinItem,
  unpinItem,
  togglePinItem
} from './library-manager.js';

function copyTextSyncFallback(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = String(text);
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

async function copyTextToClipboard(text) {
  const str = String(text ?? '');
  if (!str) return false;
  // Run synchronous fallback first when clipboard API is unavailable (e.g. non-HTTPS HTTP origin)
  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function' || !window.isSecureContext) {
    return copyTextSyncFallback(str);
  }
  try {
    await navigator.clipboard.writeText(str);
    return true;
  } catch (_) {
    return copyTextSyncFallback(str);
  }
}

async function copyImageToClipboard(imageUrl) {
  if (!imageUrl) return false;
  const loadPngBlob = async () => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = imageUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 600;
    canvas.height = img.naturalHeight || 600;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
    });
  };
  if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined' && window.isSecureContext) {
    try {
      // Pass Promise<Blob> directly so the browser preserves user activation during fetch
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': loadPngBlob() })]);
      return true;
    } catch (_) { }
  }
  return copyTextToClipboard(imageUrl);
}

function sanitizeEditorialHTML(raw) {
  if (!raw) return '';
  const escaped = escapeHTML(String(raw));
  return escaped
    .replace(/&lt;(\/?)(b|strong|i|em)&gt;/gi, '<$1$2>')
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    .replace(/&amp;nbsp;/gi, ' ');
}

function generateArtistInitial(name) {
  const letter = (name || '?').trim().charAt(0).toUpperCase();
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 300, 300);
  grad.addColorStop(0, '#3a3a3c');
  grad.addColorStop(1, '#1c1c1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 300, 300);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 140px "SF Pro Rounded", "SF Pro Display", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 150, 158);
  return canvas.toDataURL();
}

function getCardName(img) {
  if (img.dataset.artistName) return img.dataset.artistName;
  const card = img.closest('.am-media-card, .am-standard-media-card, .am-artist-card, .am-artist-song-card, .am-top-card, .am-song-row, .am-chip, .playlist-card, .am-album-art-container, .am-artist-view');
  if (!card) return '';
  const titleEl = card.querySelector('.am-media-card-title, .am-media-card-sub, .am-artist-name, .am-song-row-artist, .am-category-title, h2, h3, h4, p');
  return titleEl ? titleEl.textContent.trim() : '';
}

document.addEventListener('error', function (e) {
  const img = e.target;
  if (img.tagName !== 'IMG') return;
  if (img.dataset.initialFallback) return;
  img.dataset.initialFallback = '1';
  const name = getCardName(img);
  if (name) img.src = generateArtistInitial(name);
}, true);
import { previewPlayer } from './preview-player.js';

const isLocalEnv = typeof window !== 'undefined' && (
  ['localhost', '127.0.0.1'].includes(window.location.hostname) ||
  window.location.protocol === 'file:' ||
  (navigator.userAgent && navigator.userAgent.includes('Electron'))
);
const API_BASE = (typeof window !== 'undefined' && (window.API_BASE || localStorage.getItem('lyricsflow_api_base') || (isLocalEnv ? 'https://api.trylyricsflow.com' : 'https://api.trylyricsflow.com'))) || 'https://api.trylyricsflow.com';
if (typeof window !== 'undefined') {
  window.API_BASE = API_BASE;
}

function cleanArtworkUrl(url, w = 300, h = 300, format = null) {
  if (!url || typeof url !== 'string') return '';
  const isPng = format === 'png' || /\.png(?:\/|$)/i.test(url) || /Logo/i.test(url);
  const targetExt = format || (isPng ? 'png' : 'jpg');
  let cleaned = url
    .replace('{w}', String(w))
    .replace('{h}', String(h))
    .replace('{c}', '')
    .replace('{f}', targetExt);
  if (w > 100 && /\/\d+x\d+bb\./.test(cleaned)) {
    cleaned = cleaned.replace(/\/\d+x\d+bb\./, `/${w}x${h}bb.`);
  }
  if (!/^https?:\/\//i.test(cleaned) && !/^(icons\/|\/|data:image\/|blob:)/i.test(cleaned) && !cleaned.endsWith('.png') && !cleaned.endsWith('.svg') && !cleaned.endsWith('.jpg') && !cleaned.endsWith('.jpeg')) return '';
  return cleaned.replace(/["'<>\s]/g, c => encodeURIComponent(c));
}

function cleanLogoUrl(url, w = 600, h = 200) {
  if (!url || typeof url !== 'string') return '';
  let cleaned = url
    .replace('{w}', String(w))
    .replace('{h}', String(h))
    .replace('{c}', 'sr')
    .replace('{f}', 'webp');
  if (/\/\d+x\d+[a-z0-9-]*\.[a-z0-9]+$/i.test(cleaned)) {
    cleaned = cleaned.replace(/\/\d+x\d+[a-z0-9-]*\.[a-z0-9]+$/i, `/${w}x${h}sr.webp`);
  } else if (/\.(jpg|jpeg|png)$/i.test(cleaned)) {
    cleaned = cleaned.replace(/\.(jpg|jpeg|png)$/i, '.webp');
  }
  if (!/^https?:\/\//i.test(cleaned)) return '';
  return cleaned.replace(/["'<>\s]/g, c => encodeURIComponent(c));
}

// ── Sidebar Mirrored Variable Blur (uses yourlyrics WebGL2 ProgressiveBlur) ──
let _sidebarProgressiveBlur = null;
let _sidebarBlurLoadPromise = null;
let _sidebarBlurRenderToken = 0;

function ensureSidebarBlurCanvas() {
  const sidebar = document.getElementById('app-sidebar');
  if (!sidebar) return null;
  let canvas = document.getElementById('am-sidebar-variable-blur');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'am-sidebar-variable-blur';
    canvas.className = 'am-sidebar-variable-blur';
    canvas.setAttribute('aria-hidden', 'true');
    sidebar.prepend(canvas);
  }
  return canvas;
}

async function getSidebarProgressiveBlur(canvas) {
  if (_sidebarProgressiveBlur) return _sidebarProgressiveBlur;
  if (!_sidebarBlurLoadPromise) {
    _sidebarBlurLoadPromise = import('../vendor/yourlyrics/src/renderer/vendor/progressive-blur/progressive-blur.js')
      .then(mod => {
        if (mod?.ProgressiveBlur) {
          _sidebarProgressiveBlur = new mod.ProgressiveBlur(canvas);
        }
        return _sidebarProgressiveBlur;
      })
      .catch(() => null);
  }
  return _sidebarBlurLoadPromise;
}

async function updateSidebarVariableBlur({ imageUrl = null, tintColor = '#1f1f1f' } = {}) {
  const token = ++_sidebarBlurRenderToken;
  const canvas = ensureSidebarBlurCanvas();
  if (!canvas) return;
  const blur = await getSidebarProgressiveBlur(canvas);
  if (!blur || token !== _sidebarBlurRenderToken) return;

  const w = 260;
  const h = Math.max(400, Math.min(900, window.innerHeight || 800));
  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const ctx = src.getContext('2d');
  if (!ctx) return;

  const drawBase = () => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, tintColor || '#262628');
    grad.addColorStop(0.55, '#191716');
    grad.addColorStop(1, '#121110');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  };

  drawBase();

  const renderBlur = () => {
    if (token !== _sidebarBlurRenderToken) return;
    try {
      blur.render(src, {
        radius: 96,
        minRadius: 48,
        rampStart: 0.0,
        rampEnd: 1.0,
        directionX: 0,
        directionY: 1,
        transparentBorder: false,
      });
    } catch (_) { }
  };

  if (imageUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (token !== _sidebarBlurRenderToken) return;
      drawBase();
      ctx.save();
      ctx.globalAlpha = 0.42;
      // Horizontally mirror the left edge of the full-bleed hero backdrop into the sidebar
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      const scale = Math.max(w / (img.naturalWidth || w), h / (img.naturalHeight || h));
      const dw = (img.naturalWidth || w) * scale;
      const dh = (img.naturalHeight || h) * scale;
      ctx.drawImage(img, 0, (h - dh) / 2, dw, dh);
      ctx.restore();
      renderBlur();
    };
    img.onerror = renderBlur;
    img.src = imageUrl;
  } else {
    renderBlur();
  }
}

function cleanMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (!/^(https?:|blob:)/i.test(url)) return '';
  return url.replace(/["'<>\s]/g, c => encodeURIComponent(c));
}

let _hlsScriptLoadingPromise = null;
function loadHlsLibrary() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (_hlsScriptLoadingPromise) return _hlsScriptLoadingPromise;
  _hlsScriptLoadingPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/hls.js@latest';
    script.async = true;
    script.onload = () => resolve(window.Hls);
    script.onerror = (e) => {
      console.warn('[HLS] Failed to load hls.js from CDN:', e);
      resolve(null);
    };
    document.head.appendChild(script);
  });
  return _hlsScriptLoadingPromise;
}

/**
 * Loads and plays an HLS or MP4 stream on a video element.
 * Tries hls.js first for any m3u8 stream, then falls back to native playback.
 */
async function playHlsStream(videoEl, streamUrl, { autoplay = true, isMuted = false, loop = false } = {}) {
  if (!videoEl || !streamUrl) return;

  // Clean up any existing Hls instance attached to this element
  if (videoEl._hlsInstance) {
    try {
      videoEl._hlsInstance.destroy();
    } catch (_) { }
    videoEl._hlsInstance = null;
  }

  videoEl.muted = isMuted;
  if (isMuted) videoEl.setAttribute('muted', '');
  videoEl.playsInline = true;
  videoEl.setAttribute('playsinline', '');
  if (loop) videoEl.loop = true;

  const isHlsStream = streamUrl.includes('.m3u8') || streamUrl.includes('/hls/') || streamUrl.includes('mvod.itunes.apple.com');

  if (isHlsStream) {
    try {
      const HlsLib = await loadHlsLibrary();
      if (HlsLib && HlsLib.isSupported()) {
        const hls = new HlsLib({
          enableWorker: true,
          lowLatencyMode: false,
          capLevelToPlayerSize: true,
          backBufferLength: 60
        });
        videoEl._hlsInstance = hls;
        hls.loadSource(streamUrl);
        hls.attachMedia(videoEl);
        hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
          if (autoplay) {
            videoEl.play().catch(e => console.warn('[HLS] Autoplay prevented:', e));
          }
        });
        if (loop && !videoEl._hlsLoopBound) {
          videoEl._hlsLoopBound = true;
          videoEl.addEventListener('ended', () => {
            videoEl.currentTime = 0;
            videoEl.play().catch(() => {});
          });
        }
        hls.on(HlsLib.Events.ERROR, (event, data) => {
          if (data.fatal) {
            console.warn('[HLS] Fatal error, falling back to native player:', data.type);
            hls.destroy();
            videoEl._hlsInstance = null;
            videoEl.src = streamUrl;
            if (autoplay) videoEl.play().catch(() => { });
          }
        });
        return;
      }
    } catch (err) {
      console.warn('[HLS] hls.js setup error, falling back to native:', err);
    }
  }

  // Fallback to browser built-in player
  videoEl.src = streamUrl;
  if (autoplay) {
    videoEl.play().catch(e => console.warn('[Video] Playback failed:', e));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Enforce mandatory unbypassable auth lock immediately
  enforceAuthLock();
  // First-time setup assistant check & Profile init
  checkFirstTimeSetup();
  updateProfileUI();

  // Profile button click events (desktop and mobile)
  const userProfileBtn = document.getElementById('user-profile-btn');
  const mobileUserProfileBtn = document.getElementById('mobile-user-profile-btn');
  if (userProfileBtn) userProfileBtn.addEventListener('click', openProfileSettingsModal);
  if (mobileUserProfileBtn) mobileUserProfileBtn.addEventListener('click', openProfileSettingsModal);

  window.addEventListener('lyricsflow-profile-updated', () => {
    updateProfileUI();
    const profile = getUserProfile();
    const homeGreetingHeading = document.getElementById('home-greeting-heading');
    if (homeGreetingHeading) {
      homeGreetingHeading.textContent = `${t('home_welcome', { name: profile.name })} 👋`;
    }
    const homeGreetingTitle = document.getElementById('home-recommended-title');
    if (homeGreetingTitle) {
      homeGreetingTitle.textContent = t('home_recommended_for', { name: profile.name });
    }
  });

  window.addEventListener('lyricsflow-lang-changed', () => {
    applyDOMTranslations();
    updateSidebarPlaylists();
    updateProfileUI();
  });

  const ttmlZone = document.getElementById('ttml-zone');
  const audioZone = document.getElementById('audio-zone');
  const ttmlInput = document.getElementById('ttml-input');
  const audioInput = document.getElementById('audio-input');
  const startBtn = document.getElementById('start-button');
  const errorEl = document.getElementById('upload-error');

  const queuePreview = document.getElementById('queue-preview');
  const queueList = document.getElementById('queue-list');
  const queueCount = document.getElementById('queue-count');
  const clearQueueBtn = document.getElementById('clear-queue-btn');

  const prepOverlay = document.getElementById('prep-overlay');
  const prepStatus = document.getElementById('prep-status');

  // Search Elements
  const catalogSearch = document.getElementById('catalog-search');
  const searchBarWrapper = document.querySelector('.am-apple-search-bar');
  const searchClearBtn = document.getElementById('search-clear-btn');
  const listenInitialContent = document.getElementById('listen-initial-content');
  const searchResultsContainer = document.getElementById('search-results-container');
  const recentlySearchedSection = document.getElementById('recently-searched-section');
  const recentlySearchedGrid = document.getElementById('recently-searched-grid');
  const clearRecentSearchesBtn = document.getElementById('clear-recent-searches-btn');
  const categoriesGrid = document.getElementById('categories-grid');

  // Categorized Search Grid Elements
  const sectionTopResults = document.getElementById('section-top-results');
  const topResultsGrid = document.getElementById('top-results-grid');

  const sectionArtists = document.getElementById('section-artists');
  const artistsGrid = document.getElementById('artists-grid');

  const sectionSongs = document.getElementById('section-songs');
  const songsGrid = document.getElementById('songs-grid');

  const sectionAlbums = document.getElementById('section-albums');
  const albumsGrid = document.getElementById('albums-grid');

  const sectionPlaylists = document.getElementById('section-playlists');
  const playlistsSearchGrid = document.getElementById('playlists-search-grid');

  const sectionVideos = document.getElementById('section-videos');
  const videosGrid = document.getElementById('videos-grid');

  const sectionStations = document.getElementById('section-stations');
  const stationsGrid = document.getElementById('stations-grid');

  const sectionLabels = document.getElementById('section-labels');
  const labelsGrid = document.getElementById('labels-grid');

  const sectionCurators = document.getElementById('section-curators');
  const curatorsGrid = document.getElementById('curators-grid');

  // Album View
  const albumViewContainer = document.getElementById('album-view-container');
  const albumHeader = document.getElementById('album-header');
  const albumTracksGrid = document.getElementById('album-tracks-grid');

  // Artist View
  const artistViewContainer = document.getElementById('artist-view-container');
  const artistViewContent = document.getElementById('artist-view-content');

  // Song View
  const songViewContainer = document.getElementById('song-view-container');
  const songViewContent = document.getElementById('song-view-content');

  // Context Menu & Playlists
  const songContextMenu = document.getElementById('song-context-menu');
  const ctxPlay = document.getElementById('ctx-play');
  const ctxAddLib = document.getElementById('ctx-add-library');
  const ctxAddPlaylist = document.getElementById('ctx-add-playlist');
  const ctxViewAlbum = document.getElementById('ctx-view-album');
  const ctxViewArtist = document.getElementById('ctx-view-artist');
  const ctxFavorite = document.getElementById('ctx-favorite');
  const ctxCopyId = document.getElementById('ctx-copy-id');

  // Mobile Context Modal
  const mobileContextModal = document.getElementById('mobile-context-modal');
  const mobModalArt = document.getElementById('mob-modal-art');
  const mobModalTitle = document.getElementById('mob-modal-title');
  const mobModalSub = document.getElementById('mob-modal-sub');
  const mobModalCloseBtn = document.getElementById('mob-modal-close-btn');
  const mobCtxPlay = document.getElementById('mob-ctx-play');
  const mobCtxAddLib = document.getElementById('mob-ctx-add-lib');
  const mobCtxLibLabel = document.getElementById('mob-ctx-lib-label');
  const mobCtxAddPlaylist = document.getElementById('mob-ctx-add-playlist');
  const mobCtxViewAlbum = document.getElementById('mob-ctx-view-album');
  const mobCtxViewArtist = document.getElementById('mob-ctx-view-artist');
  const mobCtxFavorite = document.getElementById('mob-ctx-favorite');
  const mobCtxFavLabel = document.getElementById('mob-ctx-fav-label');
  const mobCtxCopyId = document.getElementById('mob-ctx-copy-id');

  const playlistModal = document.getElementById('playlist-select-modal');
  const playlistOptionsList = document.getElementById('playlist-options-list');
  const modalCreatePlaylistBtn = document.getElementById('modal-create-playlist-btn');
  const closePlaylistModal = document.getElementById('close-playlist-modal');

  const playlistsGrid = document.getElementById('playlists-grid');
  const playlistDetail = document.getElementById('playlist-detail');
  const playlistDetailTitle = document.getElementById('playlist-detail-title');
  const playlistTracksGrid = document.getElementById('playlist-tracks-grid');
  const playlistBackBtn = document.getElementById('playlist-back-btn');
  const createPlaylistBtn = document.getElementById('create-playlist-btn');

  // Remote playlist detail view (Apple Music playlists from search results)
  const playlistViewContainer = document.getElementById('playlist-view-container');
  const playlistViewContent = document.getElementById('playlist-view-content');

  // TTML Downloader Elements
  const fetchTtmlBtn = document.getElementById('fetch-ttml-btn');
  const ttmlSongIdInput = document.getElementById('ttml-song-id');
  const ttmlResultContainer = document.getElementById('ttml-result-preview');
  const ttmlPreviewName = document.getElementById('ttml-preview-name');
  const ttmlPreviewArtist = document.getElementById('ttml-preview-artist');
  const ttmlPreviewArt = document.getElementById('ttml-preview-art');
  const ttmlCodeBlock = document.getElementById('ttml-code-block');
  const ttmlStatus = document.getElementById('ttml-status');
  const downloadTtmlBtn = document.getElementById('download-ttml-file-btn');

  let currentFetchedTTML = null;
  let currentFetchedSong = null;
  let contextMenuTrack = null;

  let stagedAudio = [];
  let stagedTTML = [];

  // ── Zone Click ──
  if (ttmlZone) {
    ttmlZone.addEventListener('click', (e) => {
      if (e.target === ttmlInput) return;
      ttmlInput.click();
    });
  }

  if (audioZone) {
    audioZone.addEventListener('click', (e) => {
      if (e.target === audioInput) return;
      audioInput.click();
    });
  }

  // ── File Input Change ──
  if (ttmlInput) ttmlInput.addEventListener('change', (e) => handleTTMLFiles(Array.from(e.target.files)));
  if (audioInput) audioInput.addEventListener('change', (e) => handleAudioFiles(Array.from(e.target.files)));

  // ── Drag & Drop ──
  [ttmlZone, audioZone].forEach(zone => {
    if (!zone) return;
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const files = Array.from(e.dataTransfer.files);
      if (files.length === 0) return;
      if (zone === ttmlZone) handleTTMLFiles(files);
      else handleAudioFiles(files);
    });
  });

  function handleTTMLFiles(files) {
    const validFiles = files.filter(f => {
      const ext = f.name.split('.').pop().toLowerCase();
      return ext === 'ttml' || ext === 'xml';
    });
    if (validFiles.length < files.length) showError('Skipped non-TTML files.');
    stagedTTML = [...stagedTTML, ...validFiles];
    matchAndRender();
  }

  function handleAudioFiles(files) {
    const audioExts = ['mp3', 'flac', 'wav', 'ogg', 'm4a', 'aac', 'mp4', 'm4b', 'opus', 'webm'];
    const validAudio = [];
    files.forEach(f => {
      const ext = f.name.split('.').pop().toLowerCase();
      if (audioExts.includes(ext)) {
        validAudio.push({ file: f, ttmlFile: null });
      }
    });
    if (validAudio.length === 0 && files.length > 0) showError('No valid audio files found.');
    stagedAudio = [...stagedAudio, ...validAudio];
    matchAndRender();
  }

  function matchAndRender() {
    clearError();
    stagedAudio.forEach(item => {
      const baseName = item.file.name.replace(/\.[^/.]+$/, "");
      if (!item.ttmlFile) {
        const match = stagedTTML.find(tf => tf.name.replace(/\.[^/.]+$/, "") === baseName);
        if (match) item.ttmlFile = match;
      }
    });
    renderQueue();
    checkReady();
  }

  function renderQueue() {
    if (!queueList) return;
    queueList.innerHTML = '';

    stagedAudio.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'queue-item';

      const info = document.createElement('div');
      info.className = 'queue-info';
      info.innerHTML = `
        <span class="queue-title">${escapeHTML(item.file.name)}</span>
        <span class="queue-status ${item.ttmlFile ? 'has-ttml' : 'no-ttml'}">
          ${item.ttmlFile ? '✓ TTML Attached' : '⚡ Auto-fetch lyrics on play'}
        </span>
      `;

      const removeBtn = document.createElement('button');
      removeBtn.className = 'queue-remove-btn';
      removeBtn.innerHTML = '✕';
      removeBtn.onclick = (e) => {
        e.stopPropagation();
        stagedAudio.splice(index, 1);
        matchAndRender();
      };

      row.appendChild(info);
      row.appendChild(removeBtn);
      queueList.appendChild(row);
    });

    if (queueCount) queueCount.textContent = `${stagedAudio.length} tracks`;
    if (queuePreview) {
      if (stagedAudio.length > 0) queuePreview.classList.add('visible');
      else queuePreview.classList.remove('visible');
    }
  }

  function checkReady() {
    if (startBtn) startBtn.disabled = (stagedAudio.length === 0);
  }

  if (clearQueueBtn) {
    clearQueueBtn.onclick = () => {
      stagedAudio = [];
      stagedTTML = [];
      matchAndRender();
    };
  }

  if (startBtn) {
    startBtn.addEventListener('click', async () => {
      if (stagedAudio.length === 0) return;

      startBtn.disabled = true;
      if (prepOverlay) {
        prepOverlay.classList.add('active');
        prepStatus.textContent = "Processing Queue...";
      }

      try {
        await clearQueue();

        for (let i = 0; i < stagedAudio.length; i++) {
          const item = stagedAudio[i];
          if (prepStatus) prepStatus.textContent = `Reading ${i + 1}/${stagedAudio.length}: ${item.file.name}...`;

          const audioBuffer = await readFileAsArrayBuffer(item.file);
          let ttmlContent = null;
          if (item.ttmlFile) {
            ttmlContent = await readFileAsText(item.ttmlFile);
          } else {
            ttmlContent = '__AUTO_FETCH__';
          }

          let metadata = { name: item.file.name, artist: 'Unknown Artist', album: null, type: item.file.type || 'audio/mpeg' };
          try {
            const parsed = await parseAudioMetadata(audioBuffer, item.file.type);
            metadata = { ...metadata, ...parsed };
          } catch (e) {
            console.warn("Local parse failed, fallback:", e);
          }

          metadata.ttml = ttmlContent;
          await addTrackToQueue(audioBuffer, metadata);
        }

        setCurrentIndex(0);
        const drawer = document.getElementById('player-drawer');
        const drawerIframe = document.getElementById('player-drawer-iframe');
        if (drawer && drawerIframe) {
          drawerIframe.src = 'player.html';
          drawer.classList.add('open');
          startBtn.disabled = false;
          if (prepOverlay) prepOverlay.classList.remove('active');
        } else {
          window.location.href = 'player.html';
        }

      } catch (err) {
        showError('Failed to prepare queue: ' + err.message);
        startBtn.disabled = false;
        if (prepOverlay) prepOverlay.classList.remove('active');
      }
    });
  }

  // ── Slug & URL Routing Helper ──
  function toSlug(text) {
    if (!text) return '';
    return String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[\s_]+/g, '-')
      .replace(/[^\w-]+/g, '')
      .replace(/--+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  }

  // Universal Share Helper using slug URLs & Web Share API
  async function shareEntity({ title, text, url }) {
    let clean = url || '';
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      try {
        const u = new URL(clean);
        clean = u.pathname + u.search;
      } catch (_) { }
    }
    clean = clean.replace(/^#\/?/, '');
    if (!clean.startsWith('/')) clean = '/' + clean;
    const fullUrl = `${window.location.origin}${clean}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: title || 'LyricsFlow',
          text: text || title || 'Check this out on LyricsFlow',
          url: fullUrl
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    // Fallback: Copy to clipboard
    const copied = await copyTextToClipboard(fullUrl);
    showToast({ message: copied ? (t('ctx_link_copied') || 'Link copied to clipboard!') : fullUrl });
  }
  window.lyricsflowShare = shareEntity;

  let isHandlingPopState = false;

  function syncUrl(pathname, search = '', replace = false) {
    if (isHandlingPopState) return;
    try {
      let cleanPath = pathname.replace(/^#\/?/, '');
      if (!cleanPath.startsWith('/')) cleanPath = '/' + cleanPath;
      const targetSearch = search ? (search.startsWith('?') ? search : `?${search}`) : '';
      const targetFull = cleanPath + targetSearch;
      const currentFull = window.location.pathname + window.location.search;
      if (currentFull !== targetFull) {
        if (replace) {
          window.history.replaceState({ path: cleanPath, search: targetSearch }, '', targetFull);
        } else {
          window.history.pushState({ path: cleanPath, search: targetSearch }, '', targetFull);
        }
      }
    } catch (_) { }
  }

  // ── Navigation & Page Management ──
  const navItems = document.querySelectorAll('.am-sidebar-nav .am-nav-item');
  const mobNavBtns = document.querySelectorAll('.am-mob-nav-btn');
  const pages = document.querySelectorAll('.am-page');

  // ── Dynamic Detail Page Theme Color Scheme ──
  let _currentThemeImg = null;
  function clearPageThemeColor() {
    if (_currentThemeImg) {
      _currentThemeImg.onload = null;
      _currentThemeImg.onerror = null;
      _currentThemeImg = null;
    }
    const mainEl = document.querySelector('.am-main') || document.body;
    mainEl.style.removeProperty('--am-page-theme-bg');
    mainEl.style.removeProperty('--am-page-theme-accent');
    document.body.classList.remove('am-has-album-tint');
    document.documentElement.style.removeProperty('--am-album-bg');
    document.documentElement.style.removeProperty('--am-album-alt-bg');
    document.documentElement.style.removeProperty('--am-album-secondary');
    if (typeof updateSidebarVariableBlur === 'function') {
      updateSidebarVariableBlur({ imageUrl: null, tintColor: '#262628' });
    }
    window.dispatchEvent(new CustomEvent('am-theme-change'));
  }

  function applyAlbumCanvasTheme(r, g, b, rawSecondaryHex = null) {
    // Derive Apple Music 1:1 deep tinted album canvas & darker alternate shelf band
    const lum = (r * 299 + g * 587 + b * 114) / 1000;
    const scale = lum > 110 ? (72 / Math.max(lum, 1)) : (lum < 28 ? 1.15 : 0.72);
    const bgR = Math.min(115, Math.max(18, Math.round(r * scale)));
    const bgG = Math.min(115, Math.max(18, Math.round(g * scale)));
    const bgB = Math.min(115, Math.max(18, Math.round(b * scale)));
    const altR = Math.max(12, Math.round(bgR * 0.84));
    const altG = Math.max(12, Math.round(bgG * 0.84));
    const altB = Math.max(12, Math.round(bgB * 0.84));

    let secColor = `rgb(${Math.min(255, bgR + 150)}, ${Math.min(255, bgG + 142)}, ${Math.min(255, bgB + 138)})`;
    if (rawSecondaryHex) {
      const ch = String(rawSecondaryHex).replace(/^#/, '');
      if (/^[0-9a-f]{6}$/i.test(ch)) {
        const sr = parseInt(ch.substring(0, 2), 16);
        const sg = parseInt(ch.substring(2, 4), 16);
        const sb = parseInt(ch.substring(4, 6), 16);
        const sLum = (sr * 299 + sg * 587 + sb * 114) / 1000;
        if (sLum >= 120) secColor = `rgb(${sr}, ${sg}, ${sb})`;
      }
    }

    document.documentElement.style.setProperty('--am-album-bg', `rgb(${bgR}, ${bgG}, ${bgB})`);
    document.documentElement.style.setProperty('--am-album-alt-bg', `rgb(${altR}, ${altG}, ${altB})`);
    document.documentElement.style.setProperty('--am-album-secondary', secColor);
    document.body.classList.add('am-has-album-tint');
    document.body.classList.remove('am-has-artist-tint');
    updateSidebarVariableBlur({ imageUrl: null, tintColor: `rgb(${bgR}, ${bgG}, ${bgB})` });
    window.dispatchEvent(new CustomEvent('am-theme-change'));
  }

  function applyPageThemeColor(artUrl, rawBgColorHex = null, options = {}) {
    const mainEl = document.querySelector('.am-main') || document.body;
    const isAlbumCanvas = Boolean(options && options.albumCanvas);
    const rawSecondaryHex = options?.secondaryHex || null;

    if (rawBgColorHex) {
      const cleanHex = String(rawBgColorHex).replace(/^#/, '');
      const r = parseInt(cleanHex.substring(0, 2), 16);
      const g = parseInt(cleanHex.substring(2, 4), 16);
      const b = parseInt(cleanHex.substring(4, 6), 16);
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
        mainEl.style.setProperty('--am-page-theme-bg', `radial-gradient(ellipse 110% 70% at 50% -10%, rgba(${r}, ${g}, ${b}, 0.5) 0%, rgba(${Math.round(r * 0.4)}, ${Math.round(g * 0.4)}, ${Math.round(b * 0.4)}, 0.25) 55%, #0a0a0a 100%)`);
        mainEl.style.setProperty('--am-page-theme-accent', `rgb(${r}, ${g}, ${b})`);
        if (isAlbumCanvas) applyAlbumCanvasTheme(r, g, b, rawSecondaryHex);
        else if (typeof updateSidebarVariableBlur === 'function') {
          updateSidebarVariableBlur({ imageUrl: artUrl || null, tintColor: `rgb(${Math.round(r * 0.6)}, ${Math.round(g * 0.6)}, ${Math.round(b * 0.6)})` });
        }
        return;
      }
    }

    if (!artUrl) return;

    if (_currentThemeImg) {
      _currentThemeImg.onload = null;
      _currentThemeImg.onerror = null;
    }

    const img = new Image();
    _currentThemeImg = img;
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 40, 40);
        const data = ctx.getImageData(0, 0, 40, 40).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 16) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
        if (count > 0) {
          r = Math.round(r / count);
          g = Math.round(g / count);
          b = Math.round(b / count);
          // Darken if overly bright for ideal background aesthetics
          const brightness = (r * 299 + g * 587 + b * 114) / 1000;
          const factor = brightness > 180 ? 0.7 : 1;
          const dr = Math.round(r * factor);
          const dg = Math.round(g * factor);
          const db = Math.round(b * factor);
          mainEl.style.setProperty('--am-page-theme-bg', `radial-gradient(ellipse 110% 70% at 50% -10%, rgba(${dr}, ${dg}, ${db}, 0.45) 0%, rgba(${Math.round(dr * 0.4)}, ${Math.round(dg * 0.4)}, ${Math.round(db * 0.4)}, 0.2) 60%, #0a0a0a 100%)`);
          mainEl.style.setProperty('--am-page-theme-accent', `rgb(${dr}, ${dg}, ${db})`);
          if (isAlbumCanvas) applyAlbumCanvasTheme(r, g, b, rawSecondaryHex);
          else if (typeof updateSidebarVariableBlur === 'function') {
            updateSidebarVariableBlur({ imageUrl: artUrl || null, tintColor: `rgb(${Math.round(dr * 0.6)}, ${Math.round(dg * 0.6)}, ${Math.round(db * 0.6)})` });
          }
        }
      } catch (_) { }
    };
    img.src = artUrl;
  }

  function switchPage(pageId, options = {}) {
    if (!pageId) return;

    // Reset page theme color when navigating between top-level pages
    clearPageThemeColor();
    if (pageId !== 'artist') {
      document.body.classList.remove('am-has-artist-tint');
      document.documentElement.style.removeProperty('--am-artist-tint');
      updateSidebarVariableBlur({ imageUrl: null, tintColor: '#262628' });
    }

    // If navigating to home without any listening history, redirect to /new
    if (pageId === 'home' && !hasListenedSongs()) {
      pageId = 'new';
    }

    // Update sidebar nav items
    navItems.forEach(i => {
      if (i.dataset.page === pageId) i.classList.add('am-nav-active');
      else i.classList.remove('am-nav-active');
    });

    // Update mobile bottom nav (Solarium LiquidGlassTabBar + legacy buttons)
    if (window.lyricsflowMobileTabBar) {
      window.lyricsflowMobileTabBar.setSelectedKey(pageId, !options.skipTransition);
    }
    document.querySelectorAll('.am-mob-nav-btn').forEach(btn => {
      if (btn.dataset.page === pageId) btn.classList.add('am-mob-active');
      else btn.classList.remove('am-mob-active');
    });

    // Hide all pages, show target page (with View Transitions API #27)
    const applyPageSwap = () => {
      pages.forEach(p => p.classList.remove('active'));
      const targetPage = document.getElementById(`page-${pageId}`);
      if (targetPage) targetPage.classList.add('active');
    };
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (typeof document.startViewTransition === 'function' && !prefersReduced && !options.skipTransition) {
      try {
        document.startViewTransition(applyPageSwap);
      } catch (_) {
        applyPageSwap();
      }
    } else {
      applyPageSwap();
    }

    // Sync URL slug for top-level pages
    if (!options.skipUrlSync) {
      if (pageId === 'home') {
        syncUrl('/home', '', options.replaceUrl);
      } else if (pageId === 'listen') {
        const q = catalogSearch?.value?.trim() || '';
        syncUrl('/search', q ? `q=${encodeURIComponent(q)}` : '', options.replaceUrl);
      } else if (pageId === 'new') {
        syncUrl('/new', '', options.replaceUrl);
      } else if (pageId === 'upload') {
        syncUrl('/upload', '', options.replaceUrl);
      } else if (pageId === 'download-song') {
        syncUrl('/download', '', options.replaceUrl);
      } else if (pageId === 'download-ttml') {
        syncUrl('/download/ttml', '', options.replaceUrl);
      } else if (pageId === 'playlists') {
        syncUrl('/playlists', '', options.replaceUrl);
      } else if (pageId === 'recently-added') {
        syncUrl('/recently-added', '', options.replaceUrl);
      } else if (pageId === 'library-hub') {
        syncUrl('/library', '', options.replaceUrl);
      } else if (pageId === 'library-artists') {
        syncUrl('/library/artists', '', options.replaceUrl);
      } else if (pageId === 'library-albums') {
        syncUrl('/library/albums', '', options.replaceUrl);
      } else if (pageId === 'songs') {
        syncUrl('/library/songs', '', options.replaceUrl);
      } else if (pageId === 'recent') {
        syncUrl('/recently-listened', '', options.replaceUrl);
      }
    }

    // Page-specific loaders
    if (pageId === 'home') renderHomePage();
    if (pageId === 'new') renderNewPage();
    if (pageId === 'listen') {
      clearSearchUI();
      loadLandingView();
    }
    if (pageId === 'recently-added') renderRecentlyAddedPage();
    if (pageId === 'library-hub') renderLibraryHubPage();
    if (pageId === 'library-artists') renderLibraryArtistsPage();
    if (pageId === 'library-albums') renderLibraryAlbumsPage();
    if (pageId === 'playlists' && !options.skipRender) renderPlaylistsPage();
    if (pageId === 'songs') renderFavoritesPage();
    if (pageId === 'recent') renderRecentPage();

    // Update Mobile Liquid Glass View Icon
    updateLiquidDockViewIcon(pageId);
  }

  // ── Mobile Liquid Glass Dock View & Scroll Controls ──
  const VIEW_ICONS = {
    home: '<path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />',
    new: '<path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zm-9 9h7v7H4v-7zm9 0h7v7h-7v-7z" />',
    listen: '<path d="M12 1a9 9 0 0 0-9 9c0 3.82 2.38 7.08 5.74 8.37.13.05.26-.04.26-.18v-1.74c0-.12-.08-.22-.19-.26A7.004 7.004 0 0 1 5 10a7 7 0 1 1 14 0c0 2.82-1.67 5.25-4.07 6.36-.11.05-.18.15-.18.27v1.57c0 .15.13.25.27.2 3.26-1.34 5.56-4.54 5.56-8.27a9 9 0 0 0-9-9zm-3.2 6.8a4.5 4.5 0 0 0 0 6.4.25.25 0 0 0 .35 0l1.06-1.06a.25.25 0 0 0 0-.35 2.5 2.5 0 0 1 0-3.54.25.25 0 0 0 0-.35l-1.06-1.06a.25.25 0 0 0-.35 0zm6.4 0a.25.25 0 0 0-.35 0l-1.06 1.06a.25.25 0 0 0 0 .35 2.5 2.5 0 0 1 0 3.54.25.25 0 0 0 0 .35l1.06 1.06a.25.25 0 0 0 .35 0 4.5 4.5 0 0 0 0-6.4zM12 9a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" />',
    'download-song': '<path fill-rule="evenodd" clip-rule="evenodd" d="M50 2C23.49 2 2 23.49 2 50s21.49 48 48 48 48-21.49 48-48S76.51 2 50 2zm0 10c20.987 0 38 17.013 38 38S70.987 88 50 88 12 70.987 12 50 29.013 12 50 12z" /><path d="M46 28a4 4 0 0 1 8 0v37.343l13.172-13.171a4 4 0 1 1 5.656 5.656l-20 20a4 4 0 0 1-5.656 0l-20-20a4 4 0 1 1 5.656-5.656L46 65.343V28z" />',
    'library-hub': '<path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />',
    upload: '<path d="M50 24.172a4 4 0 0 1 2.828 1.171l20 20a4 4 0 0 1-5.656 5.657L54 37.828V72a4 4 0 1 1-8 0V37.828L32.828 51a4 4 0 0 1-5.656-5.657l20-20A4 4 0 0 1 50 24.172z" />',
    playlists: '<path d="M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H8V4h12v12z" />'
  };

  let _activePageId = 'home';
  function updateLiquidDockViewIcon(pageId) {
    _activePageId = pageId || _activePageId;
    const svgEl = document.getElementById('am-liquid-view-svg');
    if (svgEl) {
      svgEl.innerHTML = VIEW_ICONS[pageId] || VIEW_ICONS.home;
    }
  }

  // Scroll Detection for Collapsing/Expanding Mobile Dock
  const liquidDock = document.getElementById('mobile-bottom-nav');
  let _lastScrollY = 0;
  let _scrollTicking = false;

  function initMobileDockScroll() {
    const scrollContainer = document.querySelector('.am-main') || window;
    const getScrollTop = () => scrollContainer === window ? (window.pageYOffset || document.documentElement.scrollTop) : scrollContainer.scrollTop;

    scrollContainer.addEventListener('scroll', () => {
      if (!_scrollTicking) {
        requestAnimationFrame(() => {
          const currentY = getScrollTop();
          const diff = currentY - _lastScrollY;

          if (liquidDock && window.innerWidth <= 900) {
            // Scroll down past 40px -> collapse into mini player view
            if (diff > 8 && currentY > 40) {
              liquidDock.classList.add('collapsed');
            } else if (diff < -8 || currentY <= 30) {
              // Scroll up -> expand back to full navigation bar
              liquidDock.classList.remove('collapsed');
            }
          }

          _lastScrollY = Math.max(0, currentY);
          _scrollTicking = false;
        });
        _scrollTicking = true;
      }
    }, { passive: true });
  }
  initMobileDockScroll();

  // Click on View Icon in collapsed pill expands back to full nav
  const viewIconBtn = document.getElementById('am-liquid-view-icon-btn');
  if (viewIconBtn) {
    viewIconBtn.addEventListener('click', () => {
      if (liquidDock) liquidDock.classList.remove('collapsed');
    });
  }

  // Sync track information to mobile liquid bar
  window.addEventListener('lyricsflow-track-change', (e) => {
    const track = e.detail;
    if (!track) return;
    const artEl = document.getElementById('am-liquid-track-art');
    const titleEl = document.getElementById('am-liquid-track-title');
    const artistEl = document.getElementById('am-liquid-track-artist');
    if (artEl && (track.artworkUrl100 || track.artUrl)) {
      artEl.src = cleanArtworkUrl(track.artworkUrl100 || track.artUrl, 100, 100);
    }
    if (titleEl) titleEl.textContent = track.trackName || track.name || 'Now Playing';
    if (artistEl) artistEl.textContent = track.artistName || track.artist || 'LyricsFlow';
  });

  // Track info click opens full player drawer
  const trackInfoCapsule = document.getElementById('am-liquid-track-info');
  if (trackInfoCapsule) {
    trackInfoCapsule.addEventListener('click', (e) => {
      if (e.target.closest('#am-liquid-play-btn')) return;
      if (window.openPlayerDrawer) window.openPlayerDrawer();
      else if (window.previewPlayer?.openFullScreenPlayer) window.previewPlayer.openFullScreenPlayer();
    });
  }

  // Mobile Liquid Play/Pause button
  const liquidPlayBtn = document.getElementById('am-liquid-play-btn');
  const liquidPlaySvg = document.getElementById('am-liquid-play-svg');
  if (liquidPlayBtn) {
    liquidPlayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (window.previewPlayer) {
        window.previewPlayer.togglePlayPause();
      }
    });
  }

  window.addEventListener('lyricsflow-playback-state', (e) => {
    const isPlaying = e.detail?.playing;
    if (liquidPlaySvg) {
      liquidPlaySvg.innerHTML = isPlaying
        ? '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>'
        : '<path d="M8 5v14l11-7z"/>';
    }
  });

  // Attach nav item clicks
  window.__lyricsflowSwitchPage = switchPage;

  navItems.forEach(item => {
    item.addEventListener('click', () => switchPage(item.dataset.page));
  });

  mobNavBtns.forEach(btn => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });

  const mobNavSearch = document.getElementById('mob-nav-search');
  if (mobNavSearch) {
    mobNavSearch.addEventListener('click', () => {
      switchPage('listen');
      const catalogSearch = document.getElementById('catalog-search');
      if (catalogSearch) {
        setTimeout(() => {
          catalogSearch.focus();
          catalogSearch.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
      }
    });
  }

  // Library Hub Pill clicks
  document.querySelectorAll('.am-hub-pill-btn').forEach(pill => {
    pill.addEventListener('click', () => {
      const target = pill.dataset.target;
      if (target) switchPage(target);
    });
  });

  // ── Show Detail Views Helpers (Clean View Transitions) ──
  function showAlbumView(albumId, albumName = '', trackId = null, options = {}) {
    if (!albumId) return;
    pages.forEach(p => p.classList.remove('active'));
    const listenPage = document.getElementById('page-listen');
    if (listenPage) listenPage.classList.add('active');

    navItems.forEach(i => {
      if (i.dataset.page === 'listen') i.classList.add('am-nav-active');
      else i.classList.remove('am-nav-active');
    });
    mobNavBtns.forEach(btn => {
      if (btn.dataset.page === 'listen') btn.classList.add('am-mob-active');
      else btn.classList.remove('am-mob-active');
    });

    if (!options.skipUrlSync) {
      const slug = toSlug(albumName || 'album');
      const search = trackId ? `i=${trackId}` : '';
      syncUrl(`/album/${slug}/${albumId}`, search, options.replaceUrl);
    }

    fetchAlbumDetails(albumId, albumName, trackId);
  }

  function showArtistView(artistId, artistName, options = {}) {
    if (!artistId) return;
    pages.forEach(p => p.classList.remove('active'));
    const listenPage = document.getElementById('page-listen');
    if (listenPage) listenPage.classList.add('active');

    navItems.forEach(i => {
      if (i.dataset.page === 'listen') i.classList.add('am-nav-active');
      else i.classList.remove('am-nav-active');
    });
    mobNavBtns.forEach(btn => {
      if (btn.dataset.page === 'listen') btn.classList.add('am-mob-active');
      else btn.classList.remove('am-mob-active');
    });

    if (!options.skipUrlSync) {
      const slug = toSlug(artistName || 'artist');
      syncUrl(`/artist/${slug}/${artistId}`, '', options.replaceUrl);
    }

    openArtistView(artistId, artistName);
  }

  function showRemotePlaylistView(playlistId, playlistName, options = {}) {
    if (!playlistId) return;
    pages.forEach(p => p.classList.remove('active'));
    const listenPage = document.getElementById('page-listen');
    if (listenPage) listenPage.classList.add('active');

    navItems.forEach(i => {
      if (i.dataset.page === 'listen') i.classList.add('am-nav-active');
      else i.classList.remove('am-nav-active');
    });
    mobNavBtns.forEach(btn => {
      if (btn.dataset.page === 'listen') btn.classList.add('am-mob-active');
      else btn.classList.remove('am-mob-active');
    });

    if (!options.skipUrlSync) {
      const slug = toSlug(playlistName || 'playlist');
      syncUrl(`/playlist/${slug}/${playlistId}`, '', options.replaceUrl);
    }

    openRemotePlaylistView(playlistId, playlistName);
  }

  function showSongView(songId, songName = '', options = {}) {
    if (!songId) return;
    pages.forEach(p => p.classList.remove('active'));
    const listenPage = document.getElementById('page-listen');
    if (listenPage) listenPage.classList.add('active');

    navItems.forEach(i => {
      if (i.dataset.page === 'listen') i.classList.add('am-nav-active');
      else i.classList.remove('am-nav-active');
    });
    mobNavBtns.forEach(btn => {
      if (btn.dataset.page === 'listen') btn.classList.add('am-mob-active');
      else btn.classList.remove('am-mob-active');
    });

    if (!options.skipUrlSync) {
      const slug = toSlug(songName || 'song');
      syncUrl(`/song/${slug}/${songId}`, '', options.replaceUrl);
    }

    openSongView(songId, songName);
  }
  window.showSongView = showSongView;

  async function openSongView(songId, preferredSongName = '') {
    if (searchBarWrapper) searchBarWrapper.classList.add('hidden');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.remove('hidden');

    document.body.classList.remove('am-has-artist-tint');
    document.documentElement.style.removeProperty('--am-artist-tint');

    songViewContent.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;

    try {
      const lang = isArabicLocaleActive() ? 'ar' : (getCurrentLang() || 'en-GB');
      const catalogUrl = `${API_BASE}/v1/catalog/kz/songs/${songId}?art[url]=f&extend=audioTraits,lyricsExcerpt,offers&fields[albums]=artistName,artistUrl,artwork,name,url&fields[artists]=name,url&format[resources]=map&include=albums,artists,credits,lyrics,music-videos&l=${lang}&platform=web`;
      const res = await fetch(catalogUrl);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const data = await res.json();
      await localizeAmpResponseInPlace(data, API_BASE);
      const resources = data.resources || {};
      const songData = resources.songs?.[String(songId)] || data.data?.[0];
      if (!songData) throw new Error('Song not found');

      const attr = songData.attributes || {};
      const rels = songData.relationships || {};

      const songTitle = attr.name || preferredSongName || 'Song';
      const songSlug = toSlug(songTitle);
      syncUrl(`/song/${songSlug}/${songId}`, '', true);

      const coverArt = cleanArtworkUrl(attr.artwork?.url, 600, 600);
      const isSongExplicit = attr.contentRating === 'explicit';

      // Apply 1:1 Apple Music Full-Page Artwork Tinted Canvas + Sidebar + Solarium redraw
      applyPageThemeColor(coverArt, attr.artwork?.bgColor || null, {
        albumCanvas: true,
        secondaryHex: attr.artwork?.textColor2 || attr.artwork?.textColor3 || null
      });

      const relArtistsRaw = rels.artists?.data || [];
      const artistLinksList = relArtistsRaw
        .map(a => {
          const resolved = resources.artists?.[String(a.id)] || a;
          return { id: resolved?.id || a.id, name: resolved?.attributes?.name || resolved?.name || '' };
        })
        .filter(a => a.name);

      const artistName = attr.artistName || artistLinksList.map(a => a.name).join(', ') || '';
      const artistId = artistLinksList[0]?.id || rels.artists?.data?.[0]?.id || null;

      const artistLinksHTML = artistLinksList.length > 0
        ? artistLinksList.map((a, idx) => `${idx > 0 ? '<span class="am-album-artist-sep">, </span>' : ''}<a href="javascript:void(0)" class="am-album-artist-link" data-artist-id="${escapeHTML(String(a.id || ''))}" data-artist-name="${escapeHTML(a.name)}">${escapeHTML(a.name)}</a>`).join('')
        : `<a href="javascript:void(0)" class="am-album-artist-link" data-artist-id="${escapeHTML(String(artistId || ''))}" data-artist-name="${escapeHTML(artistName)}">${escapeHTML(artistName)}</a>`;

      const albumRel = rels.albums?.data?.[0];
      const authenticAlbumId = albumRel?.id || attr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
      const authenticAlbumObj = authenticAlbumId ? resources.albums?.[authenticAlbumId] : null;
      const albumName = authenticAlbumObj?.attributes?.name || attr.albumName || 'Album';

      const releaseDate = attr.releaseDate || authenticAlbumObj?.attributes?.releaseDate || '';
      const releaseYear = releaseDate ? new Date(releaseDate).getFullYear() : '';
      const genre = (attr.genreNames || []).find(g => g && g.toLowerCase() !== 'music') || attr.genreNames?.[0] || '';

      const traits = Array.isArray(attr.audioTraits) ? attr.audioTraits : [];
      const traitBadges = [];
      if (traits.includes('atmos') || traits.includes('spatial')) traitBadges.push('<span class="am-album-meta-badge">Dolby Atmos</span>');
      if (traits.includes('hi-res-lossless')) traitBadges.push('<span class="am-album-meta-badge">Hi-Res Lossless</span>');
      else if (traits.includes('lossless')) traitBadges.push('<span class="am-album-meta-badge">Lossless</span>');

      // Exact Apple Music inline SVGs
      const songExplicitSvg = `<span class="am-explicit-tag am-explicit-am" aria-label="Explicit" title="Explicit"><svg width="11" height="11" viewBox="0 0 9 9" fill="currentColor" aria-hidden="true"><path d="M3.9 7h1.9c.4 0 .7-.2.7-.5s-.3-.4-.7-.4H4.1V4.9h1.5c.4 0 .7-.1.7-.4S6 4 5.6 4H4.1V2.9h1.7c.4 0 .7-.2.7-.5 0-.2-.3-.4-.7-.4H3.9c-.6 0-.9.3-.9.7v3.7c0 .3.3.6.9.6M1.6 0h5.8C8.5 0 9 .5 9 1.6v5.9C9 8.5 8.5 9 7.4 9H1.6C.5 9 0 8.5 0 7.4V1.6C0 .5.5 0 1.6 0"/></svg></span>`;
      const songPlaySvg = `<svg viewBox="0 0 16 16" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="m4.4 15.14 10.386-6.096c.842-.459.794-1.64 0-2.097L4.401.85c-.87-.53-2-.12-2 .82v12.625c0 .966 1.06 1.4 2 .844z"/></svg>`;
      const songAddSvg = `<svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path fill-rule="nonzero" d="M.784 5.784h3.432v3.432c0 .43.354.784.784.784s.784-.354.784-.784V5.784h3.432a.784.784 0 1 0 0-1.568H5.784V.784A.79.79 0 0 0 5 0a.79.79 0 0 0-.784.784v3.432H.784a.784.784 0 1 0 0 1.568"/></svg>`;
      const songMoreSvg = `<svg width="22" height="22" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>`;
      const songChevronSvg = `<svg class="am-header-chevron" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M19.817 61.863c1.48 0 2.672-.515 3.702-1.546l24.243-23.63c1.352-1.385 1.996-2.737 2.028-4.443 0-1.674-.644-3.09-2.028-4.443L23.519 4.138c-1.03-.998-2.253-1.513-3.702-1.513-2.994 0-5.409 2.382-5.409 5.344 0 1.481.612 2.833 1.739 3.96l20.99 20.347-20.99 20.283c-1.127 1.126-1.739 2.478-1.739 3.96 0 2.93 2.415 5.344 5.409 5.344"/></svg>`;

      const songMusicVideos = Object.values(resources['music-videos'] || {});

      const lyricsExcerpt = attr.lyricsExcerpt || '';
      const lyricsObj = resources.lyrics?.[String(songId)] || rels.lyrics?.data?.[0];
      const ttml = lyricsObj?.attributes?.ttml || lyricsObj?.ttml || null;

      let lyricsPreviewText = lyricsExcerpt;
      if (!lyricsPreviewText && ttml) {
        try {
          const doc = new DOMParser().parseFromString(ttml, 'application/xml');
          const pEls = Array.from(doc.querySelectorAll('p')).slice(0, 4);
          lyricsPreviewText = pEls.map(p => p.textContent.trim()).filter(Boolean).join('\n');
        } catch (_) { }
      }

      const creditArtists = resources['credit-artists'] || {};
      const roleCategories = resources['role-categories'] || {};

      const groupedCredits = {
        performing: [],
        composition: [],
        production: []
      };

      for (const catId of Object.keys(roleCategories)) {
        const cat = roleCategories[catId];
        const kind = cat.attributes?.kind || '';
        const credArtistList = cat.relationships?.['credit-artists']?.data || [];
        const artistItems = credArtistList.map(ca => creditArtists[ca.id]).filter(Boolean);

        if (kind.includes('performer')) {
          groupedCredits.performing.push(...artistItems);
        } else if (kind.includes('composer') || kind.includes('lyrics')) {
          groupedCredits.composition.push(...artistItems);
        } else if (kind.includes('production') || kind.includes('engineering')) {
          groupedCredits.production.push(...artistItems);
        }
      }

      const getInitials = (name) => {
        if (!name) return 'AM';
        const parts = name.trim().split(/\s+/);
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      };

      const renderCreditItems = (items) => {
        if (!items || items.length === 0) return '';
        return items.map(it => {
          const cAttr = it.attributes || {};
          const cName = cAttr.name || 'Artist';
          const cRoles = (cAttr.roleNames || []).join(', ') || 'Contributor';
          const cArt = cAttr.artwork?.url ? cleanArtworkUrl(cAttr.artwork.url, 120, 120) : null;
          const avatarMarkup = cArt
            ? `<img src="${cArt}" class="am-credit-avatar" alt="${escapeHTML(cName)}" onerror="this.outerHTML='<div class=\\'am-credit-avatar\\'>${getInitials(cName)}</div>'">`
            : `<div class="am-credit-avatar">${getInitials(cName)}</div>`;

          return `
            <div class="am-credit-item am-credit-item-am">
              ${avatarMarkup}
              <div class="am-credit-info">
                <span class="am-credit-name">${escapeHTML(cName)}</span>
                <span class="am-credit-role">${escapeHTML(cRoles)}</span>
              </div>
            </div>
          `;
        }).join('');
      };

      const songVideosHTML = songMusicVideos.map(vid => {
        const vAttr = vid.attributes || vid || {};
        const vArt = cleanArtworkUrl(vAttr.artwork?.url, 600, 338);
        return `
          <div class="am-standard-media-card am-video-card-item am-am-video-card animate-fade" data-id="${vid.id}">
            <img src="${vArt}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(vAttr.name || songTitle)}</span>
              ${vAttr.contentRating === 'explicit' ? songExplicitSvg : ''}
            </div>
            <div class="am-media-card-sub">${escapeHTML(vAttr.artistName || artistName)}</div>
          </div>
        `;
      }).join('');

      const inLib = authenticAlbumId ? isAlbumInLibrary(authenticAlbumId) : false;

      songViewContent.innerHTML = `
        <div class="am-album-header am-album-header-am am-song-header-am">
          <div class="am-album-art-container am-album-art-am">
            <img src="${coverArt}" class="am-album-cover" referrerpolicy="no-referrer" onerror="this.src='favicon.svg'" alt="${escapeHTML(songTitle)}">
          </div>
          <div class="am-album-details am-album-details-am">
            <div class="am-album-headings-am">
              <h1 class="am-album-title am-album-title-am">${escapeHTML(songTitle)}${isSongExplicit ? ` ${songExplicitSvg}` : ''}</h1>
              <div class="am-album-artist am-album-artist-am">${artistLinksHTML}</div>
              <div class="am-album-meta am-album-meta-am">
                <a href="javascript:void(0)" class="am-album-artist-link am-song-album-link" id="song-view-album-btn">${escapeHTML(albumName)}</a>
                ${genre ? `<span> · ${escapeHTML(genre)}</span>` : ''}
                ${releaseYear ? `<span> · ${releaseYear}</span>` : ''}
                ${attr.durationInMillis ? `<span> · ${formatDuration(attr.durationInMillis)}</span>` : ''}
                ${traitBadges.length ? `<span class="am-album-meta-badges">${traitBadges.join('')}</span>` : ''}
              </div>
            </div>
            <div class="am-album-actions am-album-actions-am">
              <button type="button" class="am-album-play-pill-btn" id="song-view-play-btn">
                ${songPlaySvg}
                <span>Play</span>
              </button>
              <button type="button" class="am-album-glass-circle-btn ${inLib ? 'is-in-lib' : ''}" id="song-view-add-btn" title="${inLib ? t('ctx_in_library') : t('ctx_add_library')}" aria-label="${t('ctx_add_library')}">
                <span id="song-lib-icon">${inLib ? '✓' : songAddSvg}</span>
              </button>
              <button type="button" class="am-album-glass-circle-btn ${isPinned(songId, 'song') ? 'is-pinned' : ''}" id="song-view-pin-btn" title="${isPinned(songId, 'song') ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}" aria-label="${t('ctx_pin') || 'Pin'}">
                ${PIN_ICON_SVG}
              </button>
              <button type="button" class="am-album-glass-circle-btn" id="song-view-more-btn" title="More" aria-label="More">
                ${songMoreSvg}
              </button>
            </div>
          </div>
        </div>

        ${lyricsPreviewText ? `
          <div class="am-song-section am-song-section-am">
            <h3 class="am-song-section-heading am-has-chevron"><span>Lyrics</span>${songChevronSvg}</h3>
            <div class="am-song-lyrics-preview am-song-lyrics-preview-am">${escapeHTML(lyricsPreviewText)}</div>
            <button type="button" class="am-song-view-full-lyrics-btn am-song-view-full-lyrics-am" id="song-view-full-lyrics-btn">
              <span>View Full Lyrics</span>
              ${songChevronSvg}
            </button>
          </div>
        ` : ''}

        ${groupedCredits.performing.length > 0 ? `
          <div class="am-song-section am-song-section-am">
            <h3 class="am-song-section-heading">Performing Artists</h3>
            <div class="am-credits-grid">
              ${renderCreditItems(groupedCredits.performing)}
            </div>
          </div>
        ` : ''}

        ${groupedCredits.composition.length > 0 ? `
          <div class="am-song-section am-song-section-am">
            <h3 class="am-song-section-heading">Composition & Lyrics</h3>
            <div class="am-credits-grid">
              ${renderCreditItems(groupedCredits.composition)}
            </div>
          </div>
        ` : ''}

        ${groupedCredits.production.length > 0 ? `
          <div class="am-song-section am-song-section-am">
            <h3 class="am-song-section-heading">Production & Engineering</h3>
            <div class="am-credits-grid">
              ${renderCreditItems(groupedCredits.production)}
            </div>
          </div>
        ` : ''}

        <div class="am-album-alternate-shelves am-song-alternate-shelves">
          ${songVideosHTML ? `
            <div class="am-search-section am-album-shelf-sec">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>Music Videos</span>${songChevronSvg}</h3>
              </div>
              <div class="am-cards-horizontal-scroll" id="song-music-videos-grid">${songVideosHTML}</div>
            </div>
          ` : ''}

          <div class="am-search-section am-album-shelf-sec" id="song-more-by-section">
            <div class="am-section-header-row">
              <h3 class="am-search-section-title am-has-chevron" id="song-more-by-heading" style="cursor: pointer;">
                <span>More by ${escapeHTML(artistLinksList[0]?.name || artistName)}</span>${songChevronSvg}
              </h3>
            </div>
            <div class="am-cards-horizontal-scroll" id="song-more-by-grid">
              <div class="am-loading-msg">${t('loading')}</div>
            </div>
          </div>
        </div>
      `;

      songViewContent.querySelectorAll('.am-album-artist-link:not(#song-view-album-btn)').forEach(link => {
        link.onclick = (e) => {
          e.preventDefault();
          const aId = link.dataset.artistId || link.dataset.artistName;
          const aName = link.dataset.artistName || artistName;
          if (aId || aName) showArtistView(aId, aName);
        };
      });

      const songAddBtn = songViewContent.querySelector('#song-view-add-btn');
      if (songAddBtn && authenticAlbumId) {
        songAddBtn.onclick = () => {
          const iconEl = document.getElementById('song-lib-icon');
          if (isAlbumInLibrary(authenticAlbumId)) {
            removeAlbumFromLibrary(authenticAlbumId);
            songAddBtn.classList.remove('is-in-lib');
            if (iconEl) iconEl.innerHTML = songAddSvg;
            showToast({ message: t('ctx_removed_from_lib') });
          } else {
            addAlbumToLibrary({ id: authenticAlbumId, name: albumName, artistName, artUrl: coverArt, releaseDate });
            songAddBtn.classList.add('is-in-lib');
            if (iconEl) iconEl.textContent = '✓';
            showToast({ message: t('ctx_added_to_lib') });
          }
        };
      }

      const songPinBtn = songViewContent.querySelector('#song-view-pin-btn');
      if (songPinBtn) {
        songPinBtn.onclick = () => {
          const nowPinned = togglePinItem({
            id: songId,
            type: 'song',
            name: songTitle,
            artist: artistName,
            album: albumName,
            albumId: authenticAlbumId,
            artistId,
            artUrl: coverArt
          });
          songPinBtn.classList.toggle('is-pinned', nowPinned);
          songPinBtn.title = nowPinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin');
          showToast({ message: nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_unpinned') || 'Unpinned') });
        };
      }

      const songMoreBtn = songViewContent.querySelector('#song-view-more-btn');
      if (songMoreBtn) {
        songMoreBtn.onclick = (e) => {
          e.stopPropagation();
          showContextMenu(e, {
            trackId: songId,
            trackName: songTitle,
            artistName,
            collectionName: albumName,
            albumId: authenticAlbumId,
            artistId,
            artworkUrl100: coverArt
          });
        };
      }

      songViewContent.querySelectorAll('#song-music-videos-grid .am-video-card-item').forEach(card => {
        card.onclick = () => {
          const vTitle = card.querySelector('.am-media-card-title')?.textContent || songTitle;
          const vArtist = card.querySelector('.am-media-card-sub')?.textContent || artistName;
          playMusicVideo(card.dataset.id, vTitle, vArtist);
        };
      });

      const albumBtn = songViewContent.querySelector('#song-view-album-btn');
      if (albumBtn) {
        albumBtn.onclick = () => {
          if (authenticAlbumId) {
            showAlbumView(authenticAlbumId, albumName, songId);
          } else {
            lyricsflowShowAlbumByName(albumName, songId);
          }
        };
      }

      const moreByHeading = songViewContent.querySelector('#song-more-by-heading');
      if (moreByHeading) {
        moreByHeading.onclick = () => showArtistView(artistId || artistName, artistName);
      }

      const fullLyricsBtn = songViewContent.querySelector('#song-view-full-lyrics-btn');
      if (fullLyricsBtn) {
        fullLyricsBtn.onclick = () => {
          recordLyricsEngagement({
            id: songId,
            title: songTitle,
            artist: artistName,
            artistId
          }, 'open');
          openAppleMusicLyricsModal({
            title: songTitle,
            artist: artistName,
            album: albumName,
            releaseDate: releaseDate,
            ttml: ttml,
            lyricsExcerpt: lyricsExcerpt
          });
        };
      }

      const playBtn = songViewContent.querySelector('#song-view-play-btn');
      if (playBtn) {
        playBtn.onclick = () => {
          queueContextualWithSimilar({
            trackId: songId,
            trackName: songTitle,
            artistName: artistName,
            collectionName: albumName,
            albumId: authenticAlbumId,
            artistId: artistId,
            artworkUrl100: coverArt,
            ttml: ttml,
            lyricsExcerpt: lyricsExcerpt,
            durationMs: attr.durationInMillis
          }, [{
            id: songId,
            title: songTitle,
            artist: artistName,
            album: albumName,
            artUrl: coverArt,
            durationMs: attr.durationInMillis || 180000
          }], 0);
        };
      }

      fetchArtistOtherAlbumsForSong(artistId, artistName, authenticAlbumId);

    } catch (err) {
      console.error('[SongView] Failed to load song view:', err);
      songViewContent.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  function openAppleMusicLyricsModal({ title, artist, album, releaseDate, ttml, lyricsExcerpt }) {
    const existing = document.querySelector('.am-full-lyrics-modal-backdrop');
    if (existing) existing.remove();

    // Format release date (e.g. 1 January 2000)
    let formattedDate = '';
    if (releaseDate) {
      try {
        const d = new Date(releaseDate);
        if (!isNaN(d.getTime())) {
          formattedDate = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
        }
      } catch (_) { }
    }

    // Build metadata subtitle: Album • Artist • Date
    const metaParts = [];
    if (album) metaParts.push(album);
    if (artist) metaParts.push(artist);
    if (formattedDate) metaParts.push(formattedDate);
    const subtitle = metaParts.join(' • ');

    // Parse stanzas and lines
    let stanzas = [];
    let isRTL = false;

    if (ttml) {
      try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(ttml, 'application/xml');
        const rootLang = doc.documentElement?.getAttribute('xml:lang') || '';
        if (rootLang.toLowerCase().startsWith('ar') || rootLang.toLowerCase().startsWith('he') || rootLang.toLowerCase().startsWith('fa')) {
          isRTL = true;
        }

        const divEls = Array.from(doc.querySelectorAll('body div'));
        if (divEls.length > 0) {
          divEls.forEach(div => {
            const pEls = Array.from(div.querySelectorAll('p'));
            const lines = pEls.map(p => p.textContent.trim()).filter(Boolean);
            if (lines.length > 0) {
              stanzas.push(lines);
            }
          });
        } else {
          const pEls = Array.from(doc.querySelectorAll('p'));
          const lines = pEls.map(p => p.textContent.trim()).filter(Boolean);
          if (lines.length > 0) {
            stanzas.push(lines);
          }
        }
      } catch (e) {
        console.warn('[LyricsModal] Failed to parse TTML:', e);
      }
    }

    if (stanzas.length === 0 && lyricsExcerpt) {
      const lines = lyricsExcerpt.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length > 0) {
        stanzas.push(lines);
      }
    }

    // RTL detection heuristic across lyrics text if not already determined
    if (!isRTL && stanzas.length > 0) {
      const sampleText = stanzas.slice(0, 3).flat().join(' ');
      if (/[\u0600-\u06FF\u0750-\u077F\u0590-\u05FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(sampleText)) {
        isRTL = true;
      }
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'am-full-lyrics-modal-backdrop';

    const card = document.createElement('div');
    card.className = 'am-full-lyrics-modal-card';

    const header = document.createElement('div');
    header.className = 'am-full-lyrics-modal-header';
    header.innerHTML = `
      <button class="am-full-lyrics-modal-close-btn" aria-label="Close">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
      <h2 class="am-full-lyrics-modal-title">${escapeHTML(title || 'Lyrics')}</h2>
      ${subtitle ? `<div class="am-full-lyrics-modal-meta">${escapeHTML(subtitle)}</div>` : ''}
    `;

    const body = document.createElement('div');
    body.className = 'am-full-lyrics-modal-body';
    body.setAttribute('dir', isRTL ? 'rtl' : 'ltr');

    if (stanzas.length > 0) {
      stanzas.forEach(stanzaLines => {
        const stanzaEl = document.createElement('div');
        stanzaEl.className = 'am-full-lyrics-stanza';
        stanzaLines.forEach(line => {
          const lineEl = document.createElement('p');
          lineEl.className = 'am-full-lyrics-line';
          lineEl.textContent = line;
          stanzaEl.appendChild(lineEl);
        });
        body.appendChild(stanzaEl);
      });
    } else {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'am-full-lyrics-line';
      emptyEl.style.opacity = '0.5';
      emptyEl.textContent = 'No full lyrics available for this song.';
      body.appendChild(emptyEl);
    }

    card.appendChild(header);
    card.appendChild(body);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);

    const closeModal = () => {
      document.removeEventListener('keydown', handleKeyDown);
      backdrop.remove();
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeModal();
    };

    const closeBtn = header.querySelector('.am-full-lyrics-modal-close-btn');
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      closeModal();
    };

    backdrop.onclick = (e) => {
      if (e.target === backdrop) closeModal();
    };

    document.addEventListener('keydown', handleKeyDown);
  }

  async function fetchArtistOtherAlbumsForSong(artistId, artistName, currentAlbumId) {
    const moreGrid = document.getElementById('song-more-by-grid');
    if (!moreGrid) return;

    try {
      let otherAlbums = [];
      if (artistId && /^\d+$/.test(String(artistId))) {
        try {
          const res = await fetch(`${API_BASE}/artist/albums?artist=${artistId}&limit=100&l=${getCurrentLang()}`);
          if (res.ok) {
            const data = await res.json();
            otherAlbums = data.data || [];
          }
        } catch (_) { }
      }

      if (otherAlbums.length === 0 && artistName) {
        try {
          const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(artistName)}&types=albums&limit=25&l=${getCurrentLang()}`);
          if (sRes.ok) {
            const sData = await sRes.json();
            otherAlbums = sData.results?.albums?.data || [];
          }
        } catch (_) { }
      }

      const filtered = otherAlbums.filter(a => String(a.id) !== String(currentAlbumId));
      const randomized = filtered.sort(() => 0.5 - Math.random()).slice(0, 15);

      if (randomized.length === 0) {
        moreGrid.innerHTML = `<p class="am-empty-msg">${t('empty_other_albums')}</p>`;
        return;
      }

      moreGrid.innerHTML = randomized.map(alb => {
        const attr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(attr.artwork?.url || attr.artworkUrl100, 300, 300);
        const y = attr.releaseDate ? new Date(attr.releaseDate).getFullYear() : '';
        return `
          <div class="am-standard-media-card animate-fade" data-id="${alb.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title">${escapeHTML(attr.name || attr.collectionName || '')}</div>
            <div class="am-media-card-sub">${escapeHTML(y || t('badge_album'))}</div>
          </div>
        `;
      }).join('');

      moreGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          showAlbumView(card.dataset.id, title);
        };
      });
    } catch (_) {
      moreGrid.innerHTML = `<p class="am-empty-msg">${t('empty_other_albums')}</p>`;
    }
  }

  // Global navigation helpers for player dialog
  window.lyricsflowShowArtistByName = async (artistName) => {
    if (!artistName) return;
    showArtistView(artistName, artistName);
  };

  window.lyricsflowShowAlbumByName = async (albumName, amTrackId = null) => {
    const trackLookupId = amTrackId || (window.__waveCurrentTrack?.amTrackId || window.__waveCurrentTrack?.trackId || window.__waveCurrentTrack?.id);
    if (trackLookupId && !isNaN(Number(trackLookupId))) {
      try {
        const sRes = await fetch(`${API_BASE}/v1/catalog/kz/songs/${trackLookupId}?art[url]=f&fields[albums]=name,url&format[resources]=map&include=albums&l=en-GB&platform=web`);
        if (sRes.ok) {
          const sData = await sRes.json();
          const songObj = sData.resources?.songs?.[String(trackLookupId)] || sData.data?.[0];
          const albRel = songObj?.relationships?.albums?.data?.[0];
          const albId = albRel?.id || songObj?.attributes?.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1];
          const authenticAlb = albId ? sData.resources?.albums?.[albId] : null;
          const targetAlbumName = authenticAlb?.attributes?.name || songObj?.attributes?.albumName || albumName;
          if (albId) {
            showAlbumView(albId, targetAlbumName, trackLookupId);
            return;
          }
        }
      } catch (_) { }
    }

    if (!albumName) return;
    try {
      const res = await fetch(`${API_BASE}/search?term=${encodeURIComponent(albumName)}&types=albums&limit=5&l=en-US`);
      if (res.ok) {
        const d = await res.json();
        const alb = d.results?.albums?.data?.[0];
        if (alb) {
          showAlbumView(alb.id, alb.attributes?.name || albumName, amTrackId);
          return;
        }
      }
    } catch (_) { }
    switchPage('listen');
    if (catalogSearch) {
      catalogSearch.value = albumName;
      performCatalogSearch(albumName);
    }
  };

  // ── Smart Algorithm & Home Page ──
  function syncHomeNavVisibility() {
    const hasHistory = hasListenedSongs();
    const homeNavItem = document.getElementById('nav-item-home');
    const mobHomeBtn = document.getElementById('mob-nav-home');

    if (hasHistory) {
      if (homeNavItem) homeNavItem.classList.remove('hidden');
      if (mobHomeBtn) mobHomeBtn.classList.remove('hidden');
    } else {
      if (homeNavItem) homeNavItem.classList.add('hidden');
      if (mobHomeBtn) mobHomeBtn.classList.add('hidden');
    }
  }

  let homeM3u8ManifestCache = null;
  async function loadHomeM3u8Manifest() {
    if (homeM3u8ManifestCache) return homeM3u8ManifestCache;
    try {
      const res = await fetch('m3u8/manifest.json');
      if (res.ok) {
        homeM3u8ManifestCache = await res.json();
        return homeM3u8ManifestCache;
      }
    } catch {}
    return [];
  }

  function wireHomeShelfArrows() {
    const pageHome = document.getElementById('page-home');
    if (!pageHome) return;
    pageHome.querySelectorAll('.am-shelf-arrow-btn').forEach(btn => {
      btn.onclick = () => {
        const targetSel = btn.dataset.target;
        const container = targetSel ? pageHome.querySelector(targetSel) : null;
        if (!container) return;
        const step = Math.max(320, Math.round(container.clientWidth * 0.75));
        container.scrollBy({
          left: btn.classList.contains('prev') ? -step : step,
          behavior: 'smooth'
        });
      };
    });
  }

  const HOME_PLAY_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72c0 .93 1.02 1.5 1.81 1.01l11.02-6.86a1.19 1.19 0 0 0 0-2.02L9.81 4.13A1.19 1.19 0 0 0 8 5.14z"/></svg>`;
  const PIN_ICON_SVG = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;

  function buildPowerswooshEyebrow(item, idx) {
    if (item.isLatest) return t('home_listen_again');
    if (item.type === 'artist') return t('home_artist_spotlight');
    if (item.type === 'album') return idx % 2 === 0 ? t('home_featured_album') : t('home_based_on_listening');
    return idx % 2 === 0 ? t('home_picked_for_you') : t('home_new_for_you');
  }

  async function showMadeForYouMixView(entry, { forceRefresh = false } = {}) {
    if (!entry) return;
    switchPage('listen');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.remove('hidden');

    const profile = getUserProfile();
    const displayTitle = entry.id === 'personal-station'
      ? (profile.name ? t('home_user_station', { name: profile.name }) : t('home_your_station'))
      : entry.title;

    playlistViewContent.innerHTML = `
      <div class="am-mfy-hero">
        <div class="am-mfy-cover-wrap">
          <img src="${escapeHTML(entry.poster || 'favicon.svg')}" alt="">
          <video autoplay loop muted playsinline poster="${escapeHTML(entry.poster || '')}" data-m3u8="${escapeHTML(entry.file)}"></video>
        </div>
        <div class="am-mfy-meta">
          <span class="am-mfy-eyebrow">${escapeHTML(entry.eyebrow || t('home_made_for_you_eyebrow'))}</span>
          <h1 class="am-mfy-title">${escapeHTML(displayTitle)}</h1>
          <p class="am-mfy-subtitle">Building your personalized mix from your listening history...</p>
        </div>
      </div>
      <div class="am-loading-msg">${t('loading')}</div>
    `;

    const initVid = playlistViewContent.querySelector('video[data-m3u8]');
    if (initVid) {
      playHlsStream(initVid, initVid.dataset.m3u8, { autoplay: true, isMuted: true, loop: true });
    }

    const mix = await generateMadeForYouMix(entry.id, { forceRefresh });

    if (!mix.unlocked) {
      playlistViewContent.innerHTML = `
        <div class="am-mfy-hero">
          <div class="am-mfy-cover-wrap">
            <img src="${escapeHTML(entry.poster || 'favicon.svg')}" alt="">
            <video autoplay loop muted playsinline poster="${escapeHTML(entry.poster || '')}" data-m3u8="${escapeHTML(entry.file)}"></video>
          </div>
          <div class="am-mfy-meta">
            <span class="am-mfy-eyebrow">${escapeHTML(entry.eyebrow || t('home_made_for_you_eyebrow'))}</span>
            <h1 class="am-mfy-title">${escapeHTML(displayTitle)}</h1>
            <p class="am-mfy-subtitle">${escapeHTML(mix.description)}</p>
          </div>
        </div>
        <div class="am-mfy-locked-card">
          <h3 class="am-mfy-locked-title">Not Enough Listening History Yet</h3>
          <p class="am-mfy-locked-desc">Play at least ${mix.required} unique songs (${mix.current}/${mix.required} played so far) so we can build ${escapeHTML(displayTitle)} from your real taste.</p>
        </div>
      `;
      const lockedVid = playlistViewContent.querySelector('video[data-m3u8]');
      if (lockedVid) playHlsStream(lockedVid, lockedVid.dataset.m3u8, { autoplay: true, isMuted: true, loop: true });
      return;
    }

    const trackRowsHTML = mix.tracks.map((tr, i) => `
      <div class="am-mfy-track-row" data-idx="${i}">
        <span class="am-mfy-track-num">${i + 1}</span>
        <img class="am-mfy-track-art" src="${cleanArtworkUrl(tr.artUrl, 120, 120)}" loading="lazy" referrerpolicy="no-referrer" alt="">
        <div class="am-mfy-track-info">
          <div class="am-mfy-track-name">${escapeHTML(tr.title)}${tr.badge ? ` <span class="am-mfy-track-badge">${escapeHTML(tr.badge)}</span>` : ''}</div>
          <div class="am-mfy-track-artist">${escapeHTML(tr.artist)}${tr.reason ? ` · <span class="am-rec-reason">${escapeHTML(tr.reason)}</span>` : ''}</div>
        </div>
        <div class="am-mfy-track-album">${escapeHTML(tr.album || '')}</div>
      </div>
    `).join('');
    recordShelfMetric(entry.id, 'impressions');

    const isWrapped = entry.section === 'replay' || String(entry.id || '').startsWith('replay-');
    const wrappedStats = isWrapped ? getWrappedStats() : null;
    const wrappedStatsHTML = wrappedStats ? `
      <div class="am-wrapped-stats-grid">
        <div class="am-wrapped-stat-card">
          <span class="am-wrapped-stat-label">Top Artist</span>
          <strong class="am-wrapped-stat-value">${escapeHTML(wrappedStats.topArtist?.name || '—')}</strong>
          <span class="am-wrapped-stat-meta">${wrappedStats.topArtist ? `${wrappedStats.topArtist.count} plays` : ''}</span>
        </div>
        <div class="am-wrapped-stat-card">
          <span class="am-wrapped-stat-label">Top Song</span>
          <strong class="am-wrapped-stat-value">${escapeHTML(wrappedStats.topSong?.title || '—')}</strong>
          <span class="am-wrapped-stat-meta">${escapeHTML(wrappedStats.topSong?.artist || '')}</span>
        </div>
        <div class="am-wrapped-stat-card">
          <span class="am-wrapped-stat-label">Minutes Listened</span>
          <strong class="am-wrapped-stat-value">${wrappedStats.estMinutes} min</strong>
          <span class="am-wrapped-stat-meta">${wrappedStats.totalPlays} plays • ${wrappedStats.uniqueArtists} artists</span>
        </div>
        <div class="am-wrapped-stat-card">
          <span class="am-wrapped-stat-label">Listening Vibe</span>
          <strong class="am-wrapped-stat-value">${escapeHTML(wrappedStats.vibe)}</strong>
          <span class="am-wrapped-stat-meta">${wrappedStats.libraryCount} saved in library</span>
        </div>
      </div>
    ` : '';

    playlistViewContent.innerHTML = `
      <div class="am-mfy-hero">
        <div class="am-mfy-cover-wrap">
          <img src="${escapeHTML(entry.poster || 'favicon.svg')}" alt="">
          <video autoplay loop muted playsinline poster="${escapeHTML(entry.poster || '')}" data-m3u8="${escapeHTML(entry.file)}"></video>
        </div>
        <div class="am-mfy-meta">
          <span class="am-mfy-eyebrow">${escapeHTML(entry.eyebrow || t('home_made_for_you_eyebrow'))}</span>
          <h1 class="am-mfy-title">${escapeHTML(displayTitle)}</h1>
          <p class="am-mfy-subtitle">${escapeHTML(mix.description)}</p>
          <p class="am-mfy-subtitle" style="font-size: 12px; opacity: 0.72;">${escapeHTML(mix.artistsSummary)} • ${mix.tracks.length} songs</p>
          <div class="am-mfy-actions">
            <button class="am-mfy-btn am-mfy-btn--primary" id="mfy-play-all-btn" type="button">${HOME_PLAY_SVG}<span>Play</span></button>
            <button class="am-mfy-btn am-mfy-btn--secondary" id="mfy-shuffle-btn" type="button">Shuffle</button>
            <button class="am-mfy-btn am-mfy-btn--secondary" id="mfy-refresh-btn" type="button">Refresh Mix</button>
          </div>
        </div>
      </div>
      ${wrappedStatsHTML}
      <div class="am-mfy-track-list">${trackRowsHTML}</div>
    `;

    const heroVid = playlistViewContent.querySelector('video[data-m3u8]');
    if (heroVid) {
      playHlsStream(heroVid, heroVid.dataset.m3u8, { autoplay: true, isMuted: true, loop: true });
    }

    const playFromList = (list, startIndex = 0) => {
      if (!list || list.length === 0) return;
      const queueItems = list.map(tr => ({
        trackId: tr.id,
        trackName: tr.title,
        artistName: tr.artist,
        collectionName: tr.album || '',
        artistId: tr.artistId || null,
        artworkUrl100: tr.artUrl
      }));
      bulkReplaceQueue(queueItems, startIndex);
      loadRemoteTrack(queueItems[startIndex]);
    };

    const playAllBtn = playlistViewContent.querySelector('#mfy-play-all-btn');
    if (playAllBtn) playAllBtn.onclick = () => playFromList(mix.tracks, 0);

    const shuffleBtn = playlistViewContent.querySelector('#mfy-shuffle-btn');
    if (shuffleBtn) {
      shuffleBtn.onclick = () => {
        const shuffled = [...mix.tracks].sort(() => 0.5 - Math.random());
        playFromList(shuffled, 0);
      };
    }

    const refreshBtn = playlistViewContent.querySelector('#mfy-refresh-btn');
    if (refreshBtn) refreshBtn.onclick = () => showMadeForYouMixView(entry, { forceRefresh: true });

    playlistViewContent.querySelectorAll('.am-mfy-track-row').forEach(row => {
      row.onclick = () => {
        const idx = parseInt(row.dataset.idx, 10);
        playFromList(mix.tracks, idx);
      };
    });
  }

  async function renderHomePage() {
    const topPicksContainer = document.getElementById('home-top-picks-scroll');
    const recentContainer = document.getElementById('home-recent-scroll');
    const moreFromSection = document.getElementById('home-section-more-from');
    const moreFromScroll = document.getElementById('home-more-from-scroll');
    const moreFromHeader = document.getElementById('home-more-from-header');
    const moreFromAvatar = document.getElementById('home-more-from-avatar');
    const moreFromName = document.getElementById('home-more-from-name');
    const madeForYouScroll = document.getElementById('home-made-for-you-scroll');
    const stationsSection = document.getElementById('home-section-stations');
    const stationsScroll = document.getElementById('home-stations-scroll');
    const replaySection = document.getElementById('home-section-replay');
    const replayScroll = document.getElementById('home-replay-scroll');
    const recommendedGrid = document.getElementById('home-recommended-grid');
    const profile = getUserProfile();
    const history = getListeningHistory();
    const m3u8Manifest = await loadHomeM3u8Manifest();
    const eligibility = getMadeForYouEligibility();

    const homeGreetingHeading = document.getElementById('home-greeting-heading');
    if (homeGreetingHeading) {
      homeGreetingHeading.textContent = t('nav_home') || 'Home';
      mountHomeTunerControl(homeGreetingHeading);
    }

    const homeGreetingTitle = document.getElementById('home-recommended-title');
    if (homeGreetingTitle) {
      homeGreetingTitle.textContent = t('home_recommended_for', { name: profile.name });
    }

    wireHomeShelfArrows();

    const topArtistNames = [...new Set(history.map(h => h.artistName || h.artist).filter(Boolean))];
    const stationEntry = m3u8Manifest.find(m => m.id === 'personal-station') || null;
    const madeForYouEntries = m3u8Manifest.filter(m => m.section === 'made-for-you');
    const replayEntries = m3u8Manifest.filter(m => m.section === 'replay');

    // 1. Top Picks for You (Apple Music 220x293 Powerswoosh cards with WebGL2 ProgressiveBlur)
    if (topPicksContainer) {
      topPicksContainer.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;
      try {
        const picks = await generateTopPicks();
        if (picks.length === 0) {
          topPicksContainer.innerHTML = `<p class="am-empty-msg">${t('empty_picks')}</p>`;
        } else {
          const cards = [];
          picks.forEach((item, i) => {
            const artUrl = cleanArtworkUrl(item.artUrl, 600, 600);
            const eyebrow = buildPowerswooshEyebrow(item, i);
            cards.push(`
              <article class="am-powerswoosh-card animate-fade" data-kind="pick" data-type="${item.type}" data-id="${escapeHTML(String(item.id))}" data-idx="${i}">
                <div class="am-powerswoosh-media">
                  <img src="${artUrl}" loading="lazy" referrerpolicy="no-referrer" class="am-powerswoosh-fallback-img" alt="">
                  <canvas class="am-powerswoosh-canvas" data-art-url="${escapeHTML(artUrl)}" width="440" height="586" aria-hidden="true"></canvas>
                  <div class="am-powerswoosh-scrim" aria-hidden="true"></div>
                </div>
                <button class="am-powerswoosh-play-btn" type="button" title="${t('ctx_play') || 'Play'}" aria-label="Play ${escapeHTML(item.title)}">${HOME_PLAY_SVG}</button>
                <div class="am-powerswoosh-chin">
                  <p class="am-powerswoosh-eyebrow">${escapeHTML(eyebrow)}</p>
                  <p class="am-powerswoosh-title">${escapeHTML(item.title)}</p>
                  <p class="am-powerswoosh-sub">${escapeHTML(item.subtitle)}</p>
                </div>
              </article>
            `);

            if (i === 0 && stationEntry) {
              const stationName = profile.name ? t('home_user_station', { name: profile.name }) : t('home_your_station');
              cards.push(`
                <article class="am-powerswoosh-card am-powerswoosh-card--video animate-fade" data-kind="station-mix">
                  <div class="am-powerswoosh-media">
                    <img src="${escapeHTML(stationEntry.poster)}" loading="lazy" referrerpolicy="no-referrer" class="am-powerswoosh-fallback-img" alt="">
                    <video class="am-powerswoosh-video" autoplay loop muted playsinline poster="${escapeHTML(stationEntry.poster)}" data-m3u8="${escapeHTML(stationEntry.file)}"></video>
                    <div class="am-powerswoosh-scrim" aria-hidden="true"></div>
                  </div>
                  <button class="am-powerswoosh-play-btn" type="button" title="${t('ctx_play') || 'Play'}" aria-label="${t('ctx_play') || 'Play'} ${escapeHTML(stationName)}">${HOME_PLAY_SVG}</button>
                  <div class="am-powerswoosh-chin">
                    <p class="am-powerswoosh-eyebrow">${escapeHTML(t('home_made_for_you_eyebrow'))}</p>
                    <p class="am-powerswoosh-title">${escapeHTML(stationName)}</p>
                    <p class="am-powerswoosh-sub">${escapeHTML(topArtistNames.slice(0, 3).join(', ') || t('home_personalized_mix'))}</p>
                  </div>
                </article>
              `);
            }
          });

          topPicksContainer.innerHTML = cards.join('');

          topPicksContainer.querySelectorAll('.am-powerswoosh-canvas[data-art-url]').forEach(canvas => {
            const url = canvas.dataset.artUrl;
            if (url) renderExtendedCardBlur(canvas, url, { width: 220, height: 293 });
          });

          topPicksContainer.querySelectorAll('.am-powerswoosh-video[data-m3u8]').forEach(vid => {
            playHlsStream(vid, vid.dataset.m3u8, { autoplay: true, isMuted: true, loop: true });
          });

          topPicksContainer.querySelectorAll('.am-powerswoosh-card').forEach(card => {
            card.onclick = (e) => {
              const isPlayBtn = !!e.target.closest('.am-powerswoosh-play-btn');
              if (card.dataset.kind === 'station-mix' && stationEntry) {
                showMadeForYouMixView(stationEntry);
                return;
              }
              const idx = parseInt(card.dataset.idx, 10);
              const pick = picks[idx];
              if (!pick) return;
              if (isPlayBtn && pick.type === 'song') {
                loadRemoteTrack({
                  trackId: pick.id,
                  trackName: pick.title,
                  artistName: pick.subtitle,
                  collectionName: pick.album || '',
                  artistId: pick.artistId || null,
                  artworkUrl100: pick.artUrl
                });
                return;
              }
              if (pick.type === 'song') showSongView(pick.id, pick.title);
              else if (pick.type === 'album') showAlbumView(pick.id, pick.title);
              else if (pick.type === 'artist') showArtistView(pick.id, pick.title);
            };
          });
        }
      } catch (e) {
        topPicksContainer.innerHTML = `<p class="am-error-msg">${t('error')}</p>`;
      }
    }

    // 2. Recently Played (Apple Music 172x172 square lockups + chevron link)
    if (recentContainer) {
      const recent10 = getRecentlyPlayed10();
      if (recent10.length === 0) {
        recentContainer.innerHTML = `<p class="am-empty-msg">${t('recent_empty')}</p>`;
      } else {
        recentContainer.innerHTML = recent10.map((song, i) => `
          <div class="am-home-square-card animate-fade" data-id="${escapeHTML(String(song.id))}" data-idx="${i}">
            <div class="am-home-square-art-wrap">
              <img src="${cleanArtworkUrl(song.artUrl, 360, 360)}" loading="lazy" referrerpolicy="no-referrer" class="am-home-square-art" alt="">
              <button class="am-home-square-play-btn" type="button" aria-label="Play ${escapeHTML(song.title)}">${HOME_PLAY_SVG}</button>
              <button class="am-card-3dots-btn" type="button" data-id="${escapeHTML(String(song.id))}" data-idx="${i}">•••</button>
            </div>
            <div class="am-home-square-title">${escapeHTML(song.title)}</div>
            <div class="am-home-square-sub">${escapeHTML(song.artist)}</div>
          </div>
        `).join('');

        recentContainer.querySelectorAll('.am-home-square-card').forEach(card => {
          card.onclick = (e) => {
            const idx = parseInt(card.dataset.idx, 10);
            const song = recent10[idx];
            if (!song) return;
            if (e.target.closest('.am-card-3dots-btn')) {
              e.stopPropagation();
              showContextMenu(e, {
                trackId: song.id,
                trackName: song.title,
                artistName: song.artist,
                collectionName: song.album,
                artworkUrl100: song.artUrl
              });
              return;
            }
            loadRemoteTrack({
              trackId: song.id,
              trackName: song.title,
              artistName: song.artist,
              collectionName: song.album,
              albumId: song.albumId || null,
              artistId: song.artistId || null,
              artworkUrl100: song.artUrl
            });
          };
        });
      }
    }

    const homeRecentHeader = document.getElementById('home-recent-header');
    if (homeRecentHeader) {
      homeRecentHeader.onclick = () => switchPage('recent');
    }

    // 3. More From {Top Artist} — uses exact resolved artistId (never fuzzy search collisions)
    if (moreFromSection && moreFromScroll && history.length > 0) {
      generateMoreFromArtist(history[0]).then(artistShelf => {
        if (!artistShelf || !artistShelf.items || artistShelf.items.length === 0) {
          moreFromSection.classList.add('hidden');
          return;
        }
        moreFromSection.classList.remove('hidden');
        if (moreFromName) moreFromName.textContent = artistShelf.artistName;
        if (moreFromAvatar) moreFromAvatar.src = cleanArtworkUrl(artistShelf.artUrl, 160, 160);
        if (moreFromHeader) {
          moreFromHeader.onclick = () => showArtistView(artistShelf.artistId, artistShelf.artistName);
        }
        moreFromScroll.innerHTML = artistShelf.items.map((item, i) => `
          <div class="am-home-square-card animate-fade" data-type="${escapeHTML(item.type)}" data-id="${escapeHTML(String(item.id))}" data-idx="${i}">
            <div class="am-home-square-art-wrap">
              <img src="${cleanArtworkUrl(item.artUrl, 360, 360)}" loading="lazy" referrerpolicy="no-referrer" class="am-home-square-art" alt="">
              <button class="am-home-square-play-btn" type="button" aria-label="Open ${escapeHTML(item.title)}">${HOME_PLAY_SVG}</button>
            </div>
            <div class="am-home-square-title">${escapeHTML(item.title)}</div>
            <div class="am-home-square-sub">${escapeHTML(item.subtitle || artistShelf.artistName)}</div>
          </div>
        `).join('');
        moreFromScroll.querySelectorAll('.am-home-square-card').forEach(card => {
          card.onclick = () => {
            const item = artistShelf.items[parseInt(card.dataset.idx, 10)];
            if (!item) return;
            if (item.type === 'albums' || item.type === 'album') showAlbumView(item.id, item.title);
            else showSongView(item.id, item.title);
          };
        });
      }).catch(() => moreFromSection.classList.add('hidden'));
    } else if (moreFromSection) {
      moreFromSection.classList.add('hidden');
    }

    // 4. Playlists Made for You (Animated Apple m3u8 Powerswoosh Shelf -> Real Algorithmic Mixes)
    if (madeForYouScroll && madeForYouEntries.length > 0) {
      const artistSummary = eligibility.unlocked && topArtistNames.length > 0
        ? `${topArtistNames.slice(0, 4).join(', ')} and more`
        : `Listen to ${eligibility.required} songs to unlock (${eligibility.current}/${eligibility.required})`;
      madeForYouScroll.innerHTML = madeForYouEntries.map((entry, idx) => `
        <article class="am-powerswoosh-card am-powerswoosh-card--video animate-fade" data-mix-id="${escapeHTML(entry.id)}" data-idx="${idx}">
          <div class="am-powerswoosh-media">
            <img src="${escapeHTML(entry.poster)}" loading="lazy" referrerpolicy="no-referrer" class="am-powerswoosh-fallback-img" alt="">
            <video class="am-powerswoosh-video" autoplay loop muted playsinline poster="${escapeHTML(entry.poster)}" data-m3u8="${escapeHTML(entry.file)}"></video>
            <div class="am-powerswoosh-scrim" aria-hidden="true"></div>
          </div>
          <button class="am-powerswoosh-play-btn" type="button" title="${t('ctx_play') || 'Play'}" aria-label="Play ${escapeHTML(entry.title)}">${HOME_PLAY_SVG}</button>
          <div class="am-powerswoosh-chin">
            <p class="am-powerswoosh-title">${escapeHTML(entry.title)}</p>
            <p class="am-powerswoosh-sub am-powerswoosh-sub--clamp">${escapeHTML(artistSummary)}</p>
          </div>
        </article>
      `).join('');

      madeForYouScroll.querySelectorAll('.am-powerswoosh-video[data-m3u8]').forEach(vid => {
        playHlsStream(vid, vid.dataset.m3u8, { autoplay: true, isMuted: true, loop: true });
      });

      madeForYouScroll.querySelectorAll('.am-powerswoosh-card').forEach(card => {
        card.onclick = () => {
          const entry = madeForYouEntries[parseInt(card.dataset.idx, 10)];
          if (entry) showMadeForYouMixView(entry);
        };
      });
    }

    // 5. Stations for You (exact artistId stations)
    if (stationsSection && stationsScroll) {
      generateStationsForYou().then(stations => {
        if (!stations || stations.length === 0) {
          stationsSection.classList.add('hidden');
          return;
        }
        stationsSection.classList.remove('hidden');
        stationsScroll.innerHTML = stations.slice(0, 12).map((st, i) => `
          <div class="am-home-square-card animate-fade" data-idx="${i}">
            <div class="am-home-square-art-wrap">
              <img src="${cleanArtworkUrl(st.artUrl, 360, 360)}" loading="lazy" referrerpolicy="no-referrer" class="am-home-square-art" alt="">
              <button class="am-home-square-play-btn" type="button" aria-label="Play ${escapeHTML(st.title)}">${HOME_PLAY_SVG}</button>
            </div>
            <div class="am-home-square-title">${escapeHTML(st.title)}</div>
            <div class="am-home-square-sub">${escapeHTML(st.subtitle)}</div>
          </div>
        `).join('');
        stationsScroll.querySelectorAll('.am-home-square-card').forEach(card => {
          card.onclick = () => {
            const st = stations[parseInt(card.dataset.idx, 10)];
            if (st?.artistId) showArtistView(st.artistId, st.title.replace(/\s*Station$/i, ''));
          };
        });
      }).catch(() => stationsSection.classList.add('hidden'));
    }

    // 6. Replay: Your Top Music (Animated Apple m3u8 Replay Shelf)
    if (replaySection && replayScroll && replayEntries.length > 0) {
      replaySection.classList.remove('hidden');
      const replaySub = eligibility.unlocked && topArtistNames.length > 0
        ? `${topArtistNames.slice(0, 4).join(', ')} and more`
        : `Listen to ${eligibility.required} songs to unlock Replay`;
      replayScroll.innerHTML = replayEntries.map((entry, idx) => `
        <article class="am-powerswoosh-card am-powerswoosh-card--video animate-fade" data-mix-id="${escapeHTML(entry.id)}" data-idx="${idx}">
          <div class="am-powerswoosh-media">
            <img src="${escapeHTML(entry.poster)}" loading="lazy" referrerpolicy="no-referrer" class="am-powerswoosh-fallback-img" alt="">
            <video class="am-powerswoosh-video" autoplay loop muted playsinline poster="${escapeHTML(entry.poster)}" data-m3u8="${escapeHTML(entry.file)}"></video>
            <div class="am-powerswoosh-scrim" aria-hidden="true"></div>
          </div>
          <button class="am-powerswoosh-play-btn" type="button" title="${t('ctx_play') || 'Play'}" aria-label="Play ${escapeHTML(entry.title)}">${HOME_PLAY_SVG}</button>
          <div class="am-powerswoosh-chin">
            <p class="am-powerswoosh-eyebrow">${escapeHTML(entry.eyebrow || 'Replay')}</p>
            <p class="am-powerswoosh-title">${escapeHTML(entry.title)}</p>
            <p class="am-powerswoosh-sub am-powerswoosh-sub--clamp">${escapeHTML(replaySub)}</p>
          </div>
        </article>
      `).join('');

      replayScroll.querySelectorAll('.am-powerswoosh-video[data-m3u8]').forEach(vid => {
        playHlsStream(vid, vid.dataset.m3u8, { autoplay: true, isMuted: true, loop: true });
      });

      replayScroll.querySelectorAll('.am-powerswoosh-card').forEach(card => {
        card.onclick = () => {
          const entry = replayEntries[parseInt(card.dataset.idx, 10)];
          if (entry) showMadeForYouMixView(entry);
        };
      });
    }

    // 7. Recommended for {Name} (90 recommendations grid)
    if (recommendedGrid) {
      try {
        const rec90 = await generate90Recommendations();
        if (rec90.length === 0) {
          recommendedGrid.innerHTML = `<p class="am-empty-msg">${t('empty_recommendations')}</p>`;
        } else {
          recommendedGrid.innerHTML = rec90.map((item, i) => `
            <div class="am-home-square-card animate-fade" data-type="${item.type}" data-id="${item.id}" data-idx="${i}">
              <div class="am-home-square-art-wrap">
                <img src="${cleanArtworkUrl(item.artUrl, 360, 360)}" loading="lazy" referrerpolicy="no-referrer" class="am-home-square-art ${item.type === 'artist' ? 'artist-circle' : ''}" alt="">
                ${item.badge ? `<span class="am-rec-badge">${escapeHTML(item.badge)}</span>` : ''}
                <button class="am-home-square-play-btn" type="button" aria-label="Play ${escapeHTML(item.title)}">${HOME_PLAY_SVG}</button>
                <button class="am-card-3dots-btn" type="button" data-id="${item.id}" data-idx="${i}">•••</button>
              </div>
              <div class="am-home-square-title">${escapeHTML(item.title)}</div>
              <div class="am-home-square-sub">${escapeHTML(item.subtitle)}</div>
              ${item.reason ? `<div class="am-rec-reason">${escapeHTML(item.reason)}</div>` : ''}
            </div>
          `).join('');

          recommendedGrid.querySelectorAll('.am-home-square-card').forEach(card => {
            card.onclick = (e) => {
              const idx = parseInt(card.dataset.idx, 10);
              const item = rec90[idx];
              if (!item) return;

              if (e.target.closest('.am-card-3dots-btn')) {
                e.stopPropagation();
                showContextMenu(e, {
                  trackId: item.id,
                  trackName: item.title,
                  artistName: item.subtitle,
                  collectionName: item.album || '',
                  albumId: item.albumId || null,
                  artistId: item.artistId || null,
                  artworkUrl100: item.artUrl
                });
                return;
              }

              if (e.target.closest('.am-home-square-play-btn') && item.type === 'song') {
                loadRemoteTrack({
                  trackId: item.id,
                  trackName: item.title,
                  artistName: item.subtitle,
                  collectionName: item.album || '',
                  artistId: item.artistId || null,
                  artworkUrl100: item.artUrl
                });
                return;
              }

              if (item.type === 'song') {
                showSongView(item.id, item.title);
              } else if (item.type === 'album') {
                showAlbumView(item.id, item.title);
              } else if (item.type === 'artist') {
                showArtistView(item.id, item.title);
              }
            };
          });
        }
      } catch (e) {
        recommendedGrid.innerHTML = `<p class="am-error-msg">${t('error')}</p>`;
      }
    }

    renderDynamicHomeShelves(recommendedGrid?.closest('.am-home-section') || document.getElementById('page-home'));
  }

  function mountHomeTunerControl(headingEl) {
    const parent = headingEl?.parentElement;
    if (!parent || parent.querySelector('.am-home-tuner-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'am-home-tuner-wrap';
    const tuners = getTuners();
    wrap.innerHTML = `
      <button type="button" class="am-home-tuner-btn" title="Tune Recommendations">Tune Mix</button>
      <div class="am-home-tuner-popover hidden">
        <div class="am-tuner-row">
          <div class="am-tuner-labels"><span>Familiar</span><span>Discovery</span></div>
          <input type="range" min="0" max="1" step="0.05" data-tuner="familiarVsDiscovery" value="${tuners.familiarVsDiscovery}">
        </div>
        <div class="am-tuner-row">
          <div class="am-tuner-labels"><span>Chill</span><span>Hype</span></div>
          <input type="range" min="0" max="1" step="0.05" data-tuner="chillVsHype" value="${tuners.chillVsHype}">
        </div>
        <div class="am-tuner-row">
          <div class="am-tuner-labels"><span>Classic</span><span>New</span></div>
          <input type="range" min="0" max="1" step="0.05" data-tuner="classicVsNew" value="${tuners.classicVsNew}">
        </div>
      </div>
    `;
    parent.appendChild(wrap);
    const btn = wrap.querySelector('.am-home-tuner-btn');
    const pop = wrap.querySelector('.am-home-tuner-popover');
    btn.onclick = (e) => {
      e.stopPropagation();
      pop.classList.toggle('hidden');
    };
    pop.querySelectorAll('input[data-tuner]').forEach(inp => {
      inp.oninput = () => {
        const key = inp.dataset.tuner;
        const updated = setTuners({ [key]: parseFloat(inp.value) });
        rerankMixLive('personal-station', updated);
      };
    });
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) pop.classList.add('hidden');
    });
  }

  async function renderDynamicHomeShelves(anchorEl) {
    const pageHome = document.getElementById('page-home');
    if (!pageHome) return;
    let host = document.getElementById('home-dynamic-shelves');
    if (!host) {
      host = document.createElement('div');
      host.id = 'home-dynamic-shelves';
      if (anchorEl && anchorEl.parentNode === pageHome) {
        anchorEl.after(host);
      } else {
        pageHome.appendChild(host);
      }
    }

    const [obsessions, rediscover, eras, videos] = await Promise.all([
      generateCurrentObsessionsShelf(),
      generateRediscoverShelf(),
      generateEraShelves(),
      generateMusicVideoShelf()
    ]);

    const shelfBlocks = [];
    const renderSquareShelf = (id, title, items) => {
      if (!items || items.length === 0) return '';
      recordShelfMetric(id, 'impressions');
      return `
        <section class="am-home-section am-dynamic-shelf" data-shelf-id="${escapeHTML(id)}">
          <h2 class="am-home-section-title">${escapeHTML(title)}</h2>
          <div class="am-home-scroll">
            ${items.map((item, idx) => `
              <div class="am-home-square-card" data-shelf="${escapeHTML(id)}" data-idx="${idx}">
                <div class="am-home-square-art-wrap">
                  <img src="${cleanArtworkUrl(item.artUrl, 360, 360)}" loading="lazy" referrerpolicy="no-referrer" class="am-home-square-art" alt="">
                  ${item.badge ? `<span class="am-rec-badge">${escapeHTML(item.badge)}</span>` : ''}
                </div>
                <div class="am-home-square-title">${escapeHTML(item.title)}</div>
                <div class="am-home-square-sub">${escapeHTML(item.subtitle || item.artist || '')}</div>
                ${item.reason ? `<div class="am-rec-reason">${escapeHTML(item.reason)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </section>
      `;
    };

    if (obsessions.length > 0) shelfBlocks.push(renderSquareShelf('current-obsessions', 'Current Obsessions', obsessions));
    if (rediscover.length > 0) shelfBlocks.push(renderSquareShelf('rediscover', 'Rediscover', rediscover));

    // Special mixes: Discovery Only (#86) & Comfort Zone (#87)
    shelfBlocks.push(`
      <section class="am-home-section am-dynamic-shelf" data-shelf-id="special-mixes">
        <h2 class="am-home-section-title">Tailored Modes</h2>
        <div class="am-home-scroll">
          <div class="am-home-square-card am-special-mix-card" data-mix-id="discovery-only">
            <div class="am-home-square-art-wrap">
              <img src="favicon.svg" class="am-home-square-art" alt="">
              <span class="am-rec-badge">100% New</span>
            </div>
            <div class="am-home-square-title">Discovery Only</div>
            <div class="am-home-square-sub">Unheard tracks & deep cuts</div>
          </div>
          <div class="am-home-square-card am-special-mix-card" data-mix-id="comfort-only">
            <div class="am-home-square-art-wrap">
              <img src="favicon.svg" class="am-home-square-art" alt="">
              <span class="am-rec-badge">Comfort</span>
            </div>
            <div class="am-home-square-title">Comfort Zone</div>
            <div class="am-home-square-sub">Zero-skip proven favorites</div>
          </div>
        </div>
      </section>
    `);

    eras.forEach(era => shelfBlocks.push(renderSquareShelf(era.id, era.title, era.items)));
    if (videos.length > 0) shelfBlocks.push(renderSquareShelf('music-videos', 'Music Videos For You', videos));

    host.innerHTML = shelfBlocks.join('');
    const shelfMap = new Map([
      ['current-obsessions', obsessions],
      ['rediscover', rediscover],
      ['music-videos', videos],
      ...eras.map(e => [e.id, e.items])
    ]);

    host.querySelectorAll('.am-special-mix-card').forEach(card => {
      card.onclick = () => {
        const mixId = card.dataset.mixId;
        showMadeForYouMixView({
          id: mixId,
          title: mixId === 'discovery-only' ? 'Discovery Only' : 'Comfort Zone',
          eyebrow: 'Tailored Mode',
          poster: 'favicon.svg',
          file: ''
        });
      };
    });

    host.querySelectorAll('.am-home-square-card[data-shelf]').forEach(card => {
      card.onclick = () => {
        const shelfId = card.dataset.shelf;
        const idx = parseInt(card.dataset.idx, 10);
        const item = (shelfMap.get(shelfId) || [])[idx];
        if (!item) return;
        recordShelfMetric(shelfId, 'clicks');
        if (item.type === 'song') {
          loadRemoteTrack({
            trackId: item.id,
            trackName: item.title,
            artistName: item.subtitle || item.artist,
            artistId: item.artistId || null,
            artworkUrl100: item.artUrl,
            _shelf: shelfId
          });
        } else if (item.type === 'album' || item.type === 'albums') {
          showAlbumView(item.id, item.title);
        } else if (item.type === 'playlists') {
          showPlaylistView(item.id, item.title);
        }
      };
    });
  }

  // ── "New" Page (Apple Music /kz/new 1:1 Editorial Layout) ──
  async function renderNewPage() {
    const pageNew = document.getElementById('page-new');
    if (!pageNew) return;

    pageNew.innerHTML = `
      <div class="am-new-page">
        <header class="am-new-header">
          <h1 class="am-new-title" data-i18n="nav_new">${escapeHTML(t('nav_new'))}</h1>
        </header>
        <div id="new-page-content" class="am-new-content">
          <div class="am-loading-msg">${t('loading')}</div>
        </div>
      </div>
    `;

    const contentEl = pageNew.querySelector('#new-page-content');

    try {
      const editorialLang = encodeURIComponent(getCurrentLang() || 'en-GB');
      const url = `${API_BASE}/v1/editorial/eg/groupings?art%5Burl%5D=c%2Cf&extend=artistUrl%2CeditorialArtwork%2CplainEditorialNotes&extend%5Bstation-events%5D=editorialVideo&fields%5Balbums%5D=artistName%2CartistUrl%2Cartwork%2CcontentRating%2CeditorialArtwork%2CplainEditorialNotes%2Cname%2CplayParams%2CreleaseDate%2Curl%2CtrackCount&fields%5Bartists%5D=name%2Curl%2Cartwork%2CeditorialArtwork%2CgenreNames%2CplainEditorialNotes&format%5Bresources%5D=map&include%5Balbums%5D=artists&include%5Bmusic-videos%5D=artists&include%5Bsongs%5D=artists&include%5Bstations%5D=events%2Cradio-show&l=${editorialLang}&name=music&omit%5Bresource%3Aartists%5D=autos&platform=web&relate%5Bsongs%5D=albums&tabs=subscriber`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      await localizeAmpResponseInPlace(data, API_BASE);

      const resources = data.resources || {};
      const tab = resources['editorial-elements']?.['default'] || {};
      const sectionRefs = tab.relationships?.children?.data || [];

      const sections = sectionRefs.map((ref, idx) => {
        const sec = resources['editorial-elements']?.[ref.id];
        if (!sec) return null;
        const attrs = sec.attributes || {};
        const title = attrs.name || attrs.title || '';
        const items = sec.relationships?.contents?.data || [];
        if (items.length === 0) return null;
        return {
          id: ref.id,
          title,
          designTag: attrs.designTag || '',
          isHero: idx === 0 && (!title || /featured|hero/i.test(title) || /hero|featured/i.test(attrs.designTag || '')),
          items
        };
      }).filter(Boolean);

      if (sections.length === 0) {
        contentEl.innerHTML = `<p class="am-empty-msg">${escapeHTML(t('new_empty_highlights'))}</p>`;
        return;
      }

      const resolveItem = (it) => {
        const pool = resources[it.type] || {};
        const found = pool[it.id] || it;
        if (found.type === 'editorial-items' && found.relationships?.contents?.data?.[0]) {
          const innerRef = found.relationships.contents.data[0];
          const innerPool = resources[innerRef.type] || {};
          const inner = innerPool[innerRef.id] || innerRef;
          return {
            ...inner,
            _editorial: found.attributes || {}
          };
        }
        return found;
      };

      const eyebrowFor = (item, attr) => {
        if (item._editorial?.badgeName) return item._editorial.badgeName;
        if (attr.editorialNotes?.tagline) return attr.editorialNotes.tagline;
        if (item.type === 'playlists') return t('new_eyebrow_playlist');
        if (item.type === 'albums') return t('new_eyebrow_album');
        if (item.type === 'stations') return t('new_eyebrow_station');
        if (item.type === 'music-videos') return t('new_eyebrow_video');
        return t('new_eyebrow_featured');
      };

      const playSvg = `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>`;
      const chevronLeft = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M10 3L5 8l5 5"/></svg>`;
      const chevronRight = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M6 3l5 5-5 5"/></svg>`;

      contentEl.innerHTML = sections.map((sec, sIdx) => {
        const resolved = sec.items.map(resolveItem);
        const songCount = resolved.filter(it => it.type === 'songs').length;
        const isSongGrid = songCount >= Math.max(4, Math.floor(resolved.length * 0.6));

        // 1. Apple Music Hero Editorial Carousel (first section)
        if (sIdx === 0 || sec.isHero) {
          return `
            <section class="am-new-shelf am-new-shelf--hero" data-shelf-idx="${sIdx}">
              <div class="am-new-shelf-body">
                <button type="button" class="am-new-arrow am-new-arrow--left" aria-label="Previous">${chevronLeft}</button>
                <div class="am-new-hero-track" id="new-shelf-${sIdx}">
                  ${resolved.map((item, i) => {
                    const attr = item.attributes || item || {};
                    const ed = item._editorial || {};
                    const rawArt =
                      attr.editorialArtwork?.superHeroWide?.url ||
                      attr.editorialArtwork?.subscriptionHero?.url ||
                      attr.editorialArtwork?.bannerUber?.url ||
                      attr.editorialArtwork?.storeArtworkUber?.url ||
                      ed.artwork?.url ||
                      attr.artwork?.url;
                    const art = cleanArtworkUrl(rawArt, 920, 528);
                    const name = ed.name || attr.name || attr.title || 'Featured';
                    const sub = attr.artistName || attr.curatorName || ed.subtitle || (attr.genreNames && attr.genreNames[0]) || '';
                    const blurb = ed.editorialNotes?.short || attr.plainEditorialNotes?.short || attr.editorialNotes?.short || '';
                    const eyebrow = eyebrowFor(item, attr);
                    return `
                      <article class="am-new-editorial-card animate-fade" data-type="${item.type}" data-id="${item.id}" data-idx="${i}">
                        <div class="am-new-editorial-meta">
                          <div class="am-new-editorial-eyebrow">${escapeHTML(eyebrow)}</div>
                          <h2 class="am-new-editorial-title">${escapeHTML(name)}</h2>
                          <div class="am-new-editorial-sub">${escapeHTML(sub)}</div>
                        </div>
                        <div class="am-new-editorial-media">
                          <img src="${art}" loading="lazy" referrerpolicy="no-referrer" alt="${escapeHTML(name)}" onerror="this.src='favicon.svg'">
                          <div class="am-new-editorial-scrim">
                            <p class="am-new-editorial-blurb">${escapeHTML(blurb)}</p>
                            <button type="button" class="am-new-play-pill" aria-label="Play ${escapeHTML(name)}">${playSvg}</button>
                          </div>
                        </div>
                      </article>
                    `;
                  }).join('')}
                </div>
                <button type="button" class="am-new-arrow am-new-arrow--right" aria-label="Next">${chevronRight}</button>
              </div>
            </section>
          `;
        }

        // 2. Apple Music 4-Row Compact Song Grid (e.g. "Best New Songs")
        if (isSongGrid) {
          return `
            <section class="am-new-shelf am-new-shelf--songs" data-shelf-idx="${sIdx}">
              ${sec.title ? `
                <div class="am-new-shelf-header">
                  <h2 class="am-new-shelf-title">${escapeHTML(sec.title)} <span class="am-new-chevron" aria-hidden="true">›</span></h2>
                </div>
              ` : ''}
              <div class="am-new-shelf-body">
                <button type="button" class="am-new-arrow am-new-arrow--left" aria-label="Previous">${chevronLeft}</button>
                <div class="am-new-song-grid" id="new-shelf-${sIdx}">
                  ${resolved.map((item, i) => {
                    const attr = item.attributes || item || {};
                    const rawArt = attr.artwork?.url;
                    const art = cleanArtworkUrl(rawArt, 120, 120);
                    const name = attr.name || attr.title || 'Song';
                    const sub = attr.artistName || '';
                    const isExplicit = attr.contentRating === 'explicit';
                    return `
                      <div class="am-new-song-row animate-fade" data-type="${item.type}" data-id="${item.id}" data-idx="${i}">
                        <div class="am-new-song-art-wrap">
                          <img src="${art}" loading="lazy" referrerpolicy="no-referrer" alt="${escapeHTML(name)}" onerror="this.src='favicon.svg'">
                          <div class="am-new-song-play-overlay">${playSvg}</div>
                        </div>
                        <div class="am-new-song-info">
                          <div class="am-new-song-title-line">
                            <span class="am-new-song-title">${escapeHTML(name)}</span>
                            ${isExplicit ? '<span class="am-explicit-badge" title="Explicit">E</span>' : ''}
                          </div>
                          <div class="am-new-song-artist">${escapeHTML(sub)}</div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <button type="button" class="am-new-arrow am-new-arrow--right" aria-label="Next">${chevronRight}</button>
              </div>
            </section>
          `;
        }

        // 3. Standard Apple Music Square Artwork Shelf
        return `
          <section class="am-new-shelf" data-shelf-idx="${sIdx}">
            ${sec.title ? `
              <div class="am-new-shelf-header">
                <h2 class="am-new-shelf-title">${escapeHTML(sec.title)} <span class="am-new-chevron" aria-hidden="true">›</span></h2>
              </div>
            ` : ''}
            <div class="am-new-shelf-body">
              <button type="button" class="am-new-arrow am-new-arrow--left" aria-label="Previous">${chevronLeft}</button>
              <div class="am-new-card-track" id="new-shelf-${sIdx}">
                ${resolved.map((item, i) => {
                  const attr = item.attributes || item || {};
                  const rawArt = attr.artwork?.url || attr.editorialArtwork?.bannerUber?.url || attr.editorialArtwork?.storeArtworkUber?.url;
                  const art = cleanArtworkUrl(rawArt, 400, 400);
                  const name = attr.name || attr.title || 'Release';
                  const sub = attr.artistName || attr.curatorName || (attr.genreNames && attr.genreNames[0]) || '';
                  const isExplicit = attr.contentRating === 'explicit';
                  return `
                    <div class="am-new-media-card animate-fade" data-type="${item.type}" data-id="${item.id}" data-idx="${i}">
                      <div class="am-new-media-art-wrap">
                        <img src="${art}" loading="lazy" referrerpolicy="no-referrer" alt="${escapeHTML(name)}" onerror="this.src='favicon.svg'">
                        <button type="button" class="am-new-card-play" aria-label="Play ${escapeHTML(name)}">${playSvg}</button>
                      </div>
                      <div class="am-new-media-title-row">
                        <span class="am-new-media-title">${escapeHTML(name)}</span>
                        ${isExplicit ? '<span class="am-explicit-badge" title="Explicit">E</span>' : ''}
                      </div>
                      <div class="am-new-media-sub">${escapeHTML(sub)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
              <button type="button" class="am-new-arrow am-new-arrow--right" aria-label="Next">${chevronRight}</button>
            </div>
          </section>
        `;
      }).join('');

      // Wire left/right shelf scroll arrows
      contentEl.querySelectorAll('.am-new-shelf').forEach(shelf => {
        const track = shelf.querySelector('.am-new-hero-track, .am-new-card-track, .am-new-song-grid');
        const leftBtn = shelf.querySelector('.am-new-arrow--left');
        const rightBtn = shelf.querySelector('.am-new-arrow--right');
        if (!track || !leftBtn || !rightBtn) return;

        const updateArrows = () => {
          leftBtn.disabled = track.scrollLeft <= 4;
          rightBtn.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
        };
        leftBtn.onclick = () => track.scrollBy({ left: -Math.max(track.clientWidth * 0.8, 360), behavior: 'smooth' });
        rightBtn.onclick = () => track.scrollBy({ left: Math.max(track.clientWidth * 0.8, 360), behavior: 'smooth' });
        track.addEventListener('scroll', updateArrows, { passive: true });
        updateArrows();
      });

      // Wire card/row clicks
      const openItem = (el) => {
        const type = el.dataset.type;
        const id = el.dataset.id;
        const title = el.querySelector('.am-new-editorial-title, .am-new-media-title, .am-new-song-title')?.textContent || '';
        if (type === 'albums') {
          showAlbumView(id, title);
        } else if (type === 'playlists') {
          showRemotePlaylistView(id, title);
        } else if (type === 'songs') {
          if (typeof queueContextualWithSimilar === 'function') {
            queueContextualWithSimilar(id, [{ id, name: title }]);
          } else {
            showSongView(id, title);
          }
        } else if (type === 'artists') {
          showArtistView(id, title);
        } else if (type === 'music-videos') {
          if (typeof playMusicVideo === 'function') {
            playMusicVideo(id, title);
          }
        }
      };

      contentEl.querySelectorAll('.am-new-editorial-card, .am-new-media-card, .am-new-song-row').forEach(el => {
        el.onclick = () => openItem(el);
      });

    } catch (err) {
      console.error('[New Page] Error fetching editorial groupings:', err);
      contentEl.innerHTML = `<p class="am-error-msg">Could not load New releases: ${err.message}</p>`;
    }
  }

  // ── Recently Added Page ──
  async function renderRecentlyAddedPage() {
    const mixGrid = document.getElementById('recently-added-mix-grid');
    const songsGrid = document.getElementById('recently-added-songs-grid');
    const albumsGrid = document.getElementById('recently-added-albums-grid');
    const artistsGrid = document.getElementById('recently-added-artists-grid');

    // 1. Top Section: Big Grid of all items
    if (mixGrid) {
      const items = await getRecentlyAdded(60);
      if (items.length === 0) {
        mixGrid.innerHTML = buildEmptyStateHTML({
          icon: 'music',
          title: t('rec_added_empty') || 'Nothing Added Yet',
          desc: 'Songs, albums, and playlists you add to your library will appear here.',
          actions: [
            { label: 'Explore New', primary: true, action: 'new' },
            { label: 'Search Music', primary: false, action: 'listen' }
          ]
        });
        wireEmptyStateActions(mixGrid);
      } else {
        mixGrid.innerHTML = items.map((item, i) => {
          const itemTypeLabel = item.itemType === 'artist' ? t('badge_artist') :
            item.itemType === 'album' ? t('badge_album') :
              item.itemType === 'playlist' ? t('badge_playlist') :
                t('badge_song');
          return `
            <div class="am-standard-media-card animate-fade" data-type="${item.itemType}" data-id="${item.id}" data-idx="${i}">
              <div style="position: relative;">
                <img src="${cleanArtworkUrl(item.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art ${item.itemType === 'artist' ? 'artist-circle' : ''}">
                <span class="am-media-badge-tag">${itemTypeLabel}</span>
              </div>
              <div class="am-media-card-title">${escapeHTML(item.name)}</div>
              <div class="am-media-card-sub">${escapeHTML(item.artist || '')}</div>
            </div>
          `;
        }).join('');

        mixGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
          card.onclick = () => {
            const idx = parseInt(card.dataset.idx, 10);
            const it = items[idx];
            if (!it) return;
            if (it.itemType === 'song') {
              loadRemoteTrack({
                trackId: it.id,
                trackName: it.name,
                artistName: it.artist,
                collectionName: it.album || '',
                albumId: it.albumId || null,
                artistId: it.artistId || null,
                artworkUrl100: it.artUrl
              });
            } else if (it.itemType === 'album') {
              showAlbumView(it.id, it.name);
            } else if (it.itemType === 'artist') {
              showArtistView(it.id, it.name);
            } else if (it.itemType === 'playlist') {
              switchPage('playlists');
              openLocalPlaylistDetail(it.id);
            }
          };
        });
      }
    }

    // 2. Songs
    if (songsGrid) {
      const songs = getLibrarySongs();
      if (songs.length === 0) {
        songsGrid.innerHTML = `<p class="am-empty-msg">${t('empty_library')}</p>`;
      } else {
        songsGrid.innerHTML = songs.map((s, i) => `
          <div class="am-song-row-item animate-fade" data-id="${s.id}" data-idx="${i}">
            <div class="am-song-row-num">${i + 1}</div>
            <img src="${cleanArtworkUrl(s.artUrl, 100, 100)}" loading="lazy" referrerpolicy="no-referrer" class="am-song-row-art">
            <div class="am-song-row-info">
              <div class="am-song-row-title">${escapeHTML(s.name)}</div>
              <div class="am-song-row-artist">${escapeHTML(s.artist)}</div>
            </div>
            <button class="am-song-more-btn" data-id="${s.id}" data-idx="${i}" aria-label="More">
              <svg width="22" height="22" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>
            </button>
          </div>
        `).join('');

        songsGrid.querySelectorAll('.am-song-row-item').forEach(row => {
          row.onclick = (e) => {
            const idx = parseInt(row.dataset.idx, 10);
            const song = songs[idx];
            if (e.target.classList.contains('am-song-more-btn')) {
              e.stopPropagation();
              showContextMenu(e, {
                trackId: song.id,
                trackName: song.name,
                artistName: song.artist,
                collectionName: song.album,
                albumId: song.albumId || null,
                artistId: song.artistId || null,
                artworkUrl100: song.artUrl
              });
              return;
            }
            loadRemoteTrack({
              trackId: song.id,
              trackName: song.name,
              artistName: song.artist,
              collectionName: song.album,
              albumId: song.albumId || null,
              artistId: song.artistId || null,
              artworkUrl100: song.artUrl
            });
          };
        });
      }
    }

    // 3. Albums
    if (albumsGrid) {
      const albums = getLibraryAlbums();
      if (albums.length === 0) {
        albumsGrid.innerHTML = `<p class="am-empty-msg">${t('empty_library')}</p>`;
      } else {
        albumsGrid.innerHTML = albums.map((a, i) => `
          <div class="am-standard-media-card animate-fade" data-id="${a.id}" data-idx="${i}">
            <img src="${cleanArtworkUrl(a.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
            <div class="am-media-card-title">${escapeHTML(a.name)}</div>
            <div class="am-media-card-sub">${escapeHTML(a.artist)}</div>
          </div>
        `).join('');

        albumsGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
          card.onclick = () => {
            const idx = parseInt(card.dataset.idx, 10);
            const alb = albums[idx];
            if (alb) {
              showAlbumView(alb.id);
            }
          };
        });
      }
    }

    // 4. Artists
    if (artistsGrid) {
      const artists = getLibraryArtists();
      if (artists.length === 0) {
        artistsGrid.innerHTML = `<p class="am-empty-msg">${t('empty_library')}</p>`;
      } else {
        artistsGrid.innerHTML = artists.map((art, i) => `
          <div class="am-standard-media-card animate-fade" data-id="${art.id}" data-idx="${i}">
            <img src="${cleanArtworkUrl(art.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art artist-circle">
            <div class="am-media-card-title">${escapeHTML(art.name)}</div>
            <div class="am-media-card-sub">${escapeHTML(art.genre || t('badge_artist'))}</div>
          </div>
        `).join('');

        artistsGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
          card.onclick = () => {
            const idx = parseInt(card.dataset.idx, 10);
            const art = artists[idx];
            if (art) {
              showArtistView(art.id, art.name);
            }
          };
        });
      }
    }
  }

  // ── Library Hub Page (Mobile) ──
  async function renderLibraryHubPage() {
    const recentAddedRow = document.getElementById('hub-recent-added-row');
    const playlistsRow = document.getElementById('hub-playlists-row');
    const recentListenedRow = document.getElementById('hub-recent-listened-row');

    if (recentAddedRow) {
      const items = await getRecentlyAdded(15);
      if (items.length === 0) {
        recentAddedRow.innerHTML = `<p class="am-empty-msg">${t('rec_added_empty')}</p>`;
      } else {
        recentAddedRow.innerHTML = items.map((item, i) => `
          <div class="am-standard-media-card animate-fade" data-type="${item.itemType}" data-id="${item.id}" data-idx="${i}">
            <img src="${cleanArtworkUrl(item.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art ${item.itemType === 'artist' ? 'artist-circle' : ''}">
            <div class="am-media-card-title">${escapeHTML(item.name)}</div>
            <div class="am-media-card-sub">${escapeHTML(item.artist || '')}</div>
          </div>
        `).join('');

        recentAddedRow.querySelectorAll('.am-standard-media-card').forEach(card => {
          card.onclick = () => {
            const idx = parseInt(card.dataset.idx, 10);
            const it = items[idx];
            if (it.itemType === 'song') {
              loadRemoteTrack({ trackId: it.id, trackName: it.name, artistName: it.artist, collectionName: it.album || '', albumId: it.albumId || null, artistId: it.artistId || null, artworkUrl100: it.artUrl });
            } else if (it.itemType === 'album') {
              showAlbumView(it.id, it.name);
            } else if (it.itemType === 'artist') {
              showArtistView(it.id, it.name);
            }
          };
        });
      }
    }

    if (playlistsRow) {
      const playlists = await getPlaylists();
      if (playlists.length === 0) {
        playlistsRow.innerHTML = `<p class="am-empty-msg">${t('playlists_empty')}</p>`;
      } else {
        const cardsHTML = await Promise.all(playlists.map(async (p, i) => {
          const pTracks = await getPlaylistTracks(p.id);
          const firstArt = (p.name === 'Favorites' ? 'icons/favorites-playlist.png' : null) || p.coverUrl || pTracks[0]?.artUrl || (p.name === 'Favorites' ? 'icons/favorites-playlist.png' : 'favicon.svg');
          return `
            <div class="am-standard-media-card animate-fade" data-id="${p.id}" data-idx="${i}">
              <img src="${cleanArtworkUrl(firstArt, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
              <div class="am-media-card-title">${escapeHTML(p.name)}</div>
              <div class="am-media-card-sub">${t('lib_tracks_count', { count: pTracks.length })}</div>
            </div>
          `;
        }));
        playlistsRow.innerHTML = cardsHTML.join('');

        playlistsRow.querySelectorAll('.am-standard-media-card').forEach(card => {
          card.onclick = () => {
            switchPage('playlists', { skipRender: true });
            openLocalPlaylistDetail(parseInt(card.dataset.id, 10));
          };
        });
      }
    }

    if (recentListenedRow) {
      const recent10 = getRecentlyPlayed10();
      if (recent10.length === 0) {
        recentListenedRow.innerHTML = `<p class="am-empty-msg">${t('recent_empty')}</p>`;
      } else {
        recentListenedRow.innerHTML = recent10.map((song, i) => `
          <div class="am-standard-media-card animate-fade" data-id="${song.id}" data-idx="${i}">
            <img src="${cleanArtworkUrl(song.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
            <div class="am-media-card-title">${escapeHTML(song.title)}</div>
            <div class="am-media-card-sub">${escapeHTML(song.artist)}</div>
          </div>
        `).join('');

        recentListenedRow.querySelectorAll('.am-standard-media-card').forEach(card => {
          card.onclick = () => {
            const idx = parseInt(card.dataset.idx, 10);
            const song = recent10[idx];
            if (song) {
              loadRemoteTrack({ trackId: song.id, trackName: song.title, artistName: song.artist, collectionName: song.album, albumId: song.albumId || null, artistId: song.artistId || null, artworkUrl100: song.artUrl });
            }
          };
        });
      }
    }

    const hubCreateBtn = document.getElementById('hub-create-playlist-btn');
    if (hubCreateBtn) {
      hubCreateBtn.onclick = async () => {
        const name = await aeroPrompt({
          title: t('prompt_enter_playlist_name'),
          placeholder: 'Playlist Name'
        });
        if (name && name.trim()) {
          createPlaylist(name.trim()).then(() => renderLibraryHubPage());
        }
      };
    }
  }

  // ── Library Artists & Albums Pages ──
  function renderLibraryArtistsPage() {
    const grid = document.getElementById('library-artists-grid');
    if (!grid) return;
    const artists = getLibraryArtists();
    if (artists.length === 0) {
      grid.innerHTML = `<p class="am-empty-msg">${t('empty_library')}</p>`;
    } else {
      grid.innerHTML = artists.map((art, i) => `
        <div class="am-standard-media-card animate-fade" data-id="${art.id}" data-idx="${i}">
          <img src="${cleanArtworkUrl(art.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art artist-circle">
          <div class="am-media-card-title">${escapeHTML(art.name)}</div>
          <div class="am-media-card-sub">${escapeHTML(art.genre || t('badge_artist'))}</div>
        </div>
      `).join('');

      grid.querySelectorAll('.am-standard-media-card').forEach(card => {
        card.onclick = () => {
          const idx = parseInt(card.dataset.idx, 10);
          const art = artists[idx];
          if (art) {
            showArtistView(art.id, art.name);
          }
        };
      });
    }
  }

  function renderLibraryAlbumsPage() {
    const grid = document.getElementById('library-albums-grid');
    if (!grid) return;
    const albums = getLibraryAlbums();
    if (albums.length === 0) {
      grid.innerHTML = `<p class="am-empty-msg">${t('empty_library')}</p>`;
    } else {
      grid.innerHTML = albums.map((alb, i) => `
        <div class="am-standard-media-card animate-fade" data-id="${alb.id}" data-idx="${i}">
          <img src="${cleanArtworkUrl(alb.artUrl, 300, 300)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
          <div class="am-media-card-title">${escapeHTML(alb.name)}</div>
          <div class="am-media-card-sub">${escapeHTML(alb.artist)}</div>
        </div>
      `).join('');

      grid.querySelectorAll('.am-standard-media-card').forEach(card => {
        card.onclick = () => {
          const idx = parseInt(card.dataset.idx, 10);
          const alb = albums[idx];
          if (alb) {
            showAlbumView(alb.id, alb.name);
          }
        };
      });
    }
  }

  // ── Update Sidebar Top 4 Playlists ──
  async function updateSidebarPlaylists() {
    const container = document.getElementById('sidebar-playlists-list');
    if (!container) return;

    try {
      const playlists = await getPlaylists();
      const userPlaylists = playlists.filter(p => p.name !== 'Favorites').slice(0, 4);

      if (userPlaylists.length === 0) {
        container.innerHTML = '';
        return;
      }

      const itemsHTML = await Promise.all(userPlaylists.map(async p => {
        const tracks = await getPlaylistTracks(p.id);
        const firstArt = (p.name === 'Favorites' ? 'icons/favorites-playlist.png' : null) || p.coverUrl || tracks[0]?.artUrl || (p.name === 'Favorites' ? 'icons/favorites-playlist.png' : 'favicon.svg');
        return `
          <div class="am-sidebar-playlist-item" data-id="${p.id}">
            <img src="${cleanArtworkUrl(firstArt, 60, 60)}" loading="lazy" referrerpolicy="no-referrer" class="am-sidebar-playlist-cover" alt="">
            <span class="am-sidebar-playlist-name">${escapeHTML(p.name)}</span>
          </div>
        `;
      }));

      container.innerHTML = itemsHTML.join('');

      container.querySelectorAll('.am-sidebar-playlist-item').forEach(item => {
        item.onclick = (e) => {
          e.stopPropagation();
          const pId = parseInt(item.dataset.id, 10);
          switchPage('playlists', { skipRender: true });
          openLocalPlaylistDetail(pId);
        };
      });
    } catch (e) {
      console.warn('[Sidebar] Error loading top 4 playlists:', e);
    }
  }

  // ── Categories & Landing View ──
  async function loadLandingView() {
    renderRecentlySearched();
    fetchCategories();
    syncHomeNavVisibility();
  }

  function cleanCategoryHex(hex, fallback = '#2c2c2e') {
    if (!hex || typeof hex !== 'string') return fallback;
    const trimmed = hex.trim().replace(/^#/, '');
    return /^[0-9A-Fa-f]{6}$/.test(trimmed) ? `#${trimmed}` : fallback;
  }

  function resolveCategoryImageUrl(url, w, h) {
    if (!url || typeof url !== 'string') return '';
    const resolved = url
      .replace(/\{w\}/g, String(w))
      .replace(/\{h\}/g, String(h))
      .replace(/\{c\}/g, '')
      .replace(/\{f\}/g, 'jpg');
    if (!/^https?:\/\//i.test(resolved)) return '';
    return resolved.replace(/["'<>\s]/g, c => encodeURIComponent(c));
  }

  function normalizeCategoryCard(item) {
    const attrs = item?.attributes || {};
    const type = item?.type || 'apple-curators';
    const notes = attrs.editorialNotes || {};

    let artworkObj = {};
    let imageUrl = '';
    let isSquareBrandFallback = false;

    if (type === 'editorial-items' || attrs.editorialArtwork) {
      const ed = attrs.editorialArtwork || {};
      if (ed.subscriptionHero?.url) {
        artworkObj = ed.subscriptionHero;
        imageUrl = resolveCategoryImageUrl(artworkObj.url, 1200, 680);
      } else if (ed.superHeroWide?.url) {
        artworkObj = ed.superHeroWide;
        imageUrl = resolveCategoryImageUrl(artworkObj.url, 1200, 680);
      } else if (ed.subscriptionCover?.url) {
        artworkObj = ed.subscriptionCover;
        imageUrl = resolveCategoryImageUrl(artworkObj.url, 1200, 680);
      } else if (ed.brandLogo?.url) {
        artworkObj = ed.brandLogo;
        imageUrl = resolveCategoryImageUrl(artworkObj.url, 1080, 1080);
        isSquareBrandFallback = true;
      }
    } else {
      artworkObj = attrs.artwork || {};
      imageUrl = resolveCategoryImageUrl(artworkObj.url, 800, 800);
    }

    const displayTitle =
      attrs.shortName ||
      notes.name ||
      attrs.name ||
      artworkObj.alt ||
      t('nav_search');

    const fullTitle = attrs.name || notes.name || displayTitle;

    return {
      raw: item,
      id: item?.id || '',
      type,
      displayTitle,
      fullTitle,
      tagline: notes.tagline || attrs.kind || (type === 'editorial-items' ? 'Editorial' : 'Genre'),
      shortNote: notes.short || '',
      standardNote: notes.standard || '',
      bgColor: cleanCategoryHex(artworkObj.bgColor, '#2c2c2e'),
      imageUrl,
      isSquareBrandFallback,
      linkUrl: attrs.url || attrs.link?.url || ''
    };
  }

  function getMergedCategoryItems(payload) {
    const shelves = Array.isArray(payload?.data) ? payload.data : [];
    const merged = [];
    shelves.forEach((shelf) => {
      const items = shelf?.relationships?.contents?.data;
      if (Array.isArray(items)) {
        items.forEach((entry) => merged.push(normalizeCategoryCard(entry)));
      }
    });
    if (merged.length === 0 && payload?.resources?.['apple-curators']) {
      Object.values(payload.resources['apple-curators']).forEach((entry) => {
        merged.push(normalizeCategoryCard(entry));
      });
    }
    return merged;
  }

  async function fetchCategories() {
    if (!categoriesGrid) return;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`${API_BASE}/recommendations?name=search-landing&l=${getCurrentLang()}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const data = await res.json();

      const categories = getMergedCategoryItems(data);

      if (categories.length === 0) {
        categoriesGrid.innerHTML = `<p class="am-empty-msg">${t('empty_categories')}</p>`;
        return;
      }

      categoriesGrid.innerHTML = categories.map(card => {
        const imgClass = card.isSquareBrandFallback
          ? 'am-category-bg am-category-bg--brand'
          : 'am-category-bg';
        return `
          <div class="am-category-card animate-fade" data-curator="${escapeHTML(card.id)}" data-type="${escapeHTML(card.type)}" data-query="${escapeHTML(card.displayTitle)}" style="background: ${card.bgColor};">
            ${card.imageUrl ? `<img src="${card.imageUrl}" class="${imgClass}" loading="lazy" referrerpolicy="no-referrer" alt="${escapeHTML(card.displayTitle)}" onerror="this.style.display='none'">` : ''}
            <div class="am-category-title">${escapeHTML(card.displayTitle)}</div>
          </div>
        `;
      }).join('');

      categoriesGrid.querySelectorAll('.am-category-card').forEach(card => {
        card.onclick = () => {
          const title = card.dataset.query || card.querySelector('.am-category-title')?.textContent || '';
          catalogSearch.value = title;
          performCatalogSearch(title);
        };
      });

    } catch (err) {
      console.error(err);
      categoriesGrid.innerHTML = `<p class="am-error-msg">${t('error')}</p>`;
    }
  }

  // ── Recent Searches (Direct Navigation to Entity) ──
  function getRecentSearches() {
    try {
      const parsed = JSON.parse(localStorage.getItem('lyricsflow_recent_searches') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveRecentSearches(items) {
    try {
      localStorage.setItem('lyricsflow_recent_searches', JSON.stringify(items.slice(0, 12)));
    } catch (_) {}
  }

  function renderRecentlySearched() {
    if (!recentlySearchedGrid || !recentlySearchedSection) return;
    const recents = getRecentSearches();
    if (recents.length === 0) {
      recentlySearchedSection.classList.add('hidden');
      recentlySearchedGrid.innerHTML = '';
      return;
    }
    recentlySearchedSection.classList.remove('hidden');

    recentlySearchedGrid.innerHTML = recents.map((item, idx) => `
      <div class="am-recent-search-chip" data-idx="${idx}" data-id="${escapeHTML(String(item.id || ''))}" data-type="${escapeHTML(item.type || '')}" data-query="${escapeHTML(item.query || '')}" data-title="${escapeHTML(item.title || '')}" data-artist="${escapeHTML(item.artistName || '')}" data-album="${escapeHTML(item.albumName || '')}" data-art="${escapeHTML(item.artUrl || '')}">
        <img src="${cleanArtworkUrl(item.artUrl, 80, 80)}" class="am-chip-art" loading="lazy" referrerpolicy="no-referrer" alt="" onerror="this.src='favicon.svg';">
        <div class="am-chip-info">
          <span class="am-chip-title">${escapeHTML(item.title || item.query)}</span>
          <span class="am-chip-sub">${escapeHTML(item.subtitle || item.type || t('nav_search'))}</span>
        </div>
        <button type="button" class="am-recent-search-remove" data-remove-idx="${idx}" aria-label="Remove from search history" title="Remove">✕</button>
      </div>
    `).join('');

    recentlySearchedGrid.querySelectorAll('.am-recent-search-remove').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.removeIdx, 10);
        if (Number.isNaN(idx)) return;
        const next = getRecentSearches();
        next.splice(idx, 1);
        saveRecentSearches(next);
        renderRecentlySearched();
      };
    });

    recentlySearchedGrid.querySelectorAll('.am-recent-search-chip').forEach(chip => {
      chip.onclick = (e) => {
        if (e.target.closest('.am-recent-search-remove')) return;
        const id = chip.dataset.id;
        const type = (chip.dataset.type || '').toLowerCase();
        const title = chip.dataset.title;
        const query = chip.dataset.query;

        // If it was a specific entity, navigate directly to it!
        if (id && type) {
          if (type.includes('song')) {
            loadRemoteTrack({
              trackId: id,
              trackName: title,
              artistName: chip.dataset.artist || '',
              collectionName: chip.dataset.album || '',
              artworkUrl100: chip.dataset.art || ''
            });
            return;
          } else if (type.includes('album')) {
            showAlbumView(id, title);
            return;
          } else if (type.includes('artist')) {
            showArtistView(id, title);
            return;
          } else if (type.includes('playlist')) {
            showRemotePlaylistView(id, title);
            return;
          } else if (type.includes('video')) {
            playMusicVideo(id, title);
            return;
          } else if (type.includes('label')) {
            showRecordLabelView(id, title);
            return;
          } else if (type.includes('curator')) {
            showCuratorView(id, title);
            return;
          }
        }

        // Fallback to searching the query term
        const q = query || title;
        if (q) {
          catalogSearch.value = q;
          performCatalogSearch(q);
        }
      };
    });
  }

  if (clearRecentSearchesBtn) {
    clearRecentSearchesBtn.onclick = () => {
      localStorage.removeItem('lyricsflow_recent_searches');
      renderRecentlySearched();
    };
  }

  function addRecentSearch(query, title, type, artUrl, id = null, extra = {}) {
    const cleanQuery = String(query || title || '').trim();
    if (!cleanQuery && !id) return;
    let recents = getRecentSearches();
    recents = recents.filter(r => (id ? String(r.id) !== String(id) : String(r.query || '').toLowerCase() !== cleanQuery.toLowerCase()));

    let subtitle = type || 'Search';
    if (type === 'songs' || type === 'song') subtitle = extra.artistName ? `Song • ${extra.artistName}` : 'Song';
    else if (type === 'albums' || type === 'album') subtitle = extra.artistName ? `Album • ${extra.artistName}` : 'Album';
    else if (type === 'artists' || type === 'artist') subtitle = 'Artist';
    else if (type === 'record-labels' || type === 'record-label') subtitle = 'Record Label';
    else if (type === 'playlists' || type === 'playlist') subtitle = 'Playlist';

    recents.unshift({
      id: id || null,
      query: cleanQuery,
      title: title || cleanQuery,
      type: type || 'search',
      subtitle,
      artUrl: artUrl || '',
      artistName: extra.artistName || '',
      albumName: extra.albumName || '',
      ts: Date.now(),
    });
    saveRecentSearches(recents);
    renderRecentlySearched();
  }

  // ── Search Handling (with Scope Toggle & Live Suggestions Popover) ──
  let searchDebounce = null;
  let suggestDebounce = null;
  let currentSearchScope = 'catalog'; // 'catalog' | 'library'
  const searchScopeGroup = document.getElementById('search-scope-group');
  const suggestionsPopover = document.getElementById('search-suggestions-popover');

  function hideSearchSuggestions() {
    if (suggestionsPopover) {
      suggestionsPopover.classList.add('hidden');
      suggestionsPopover.innerHTML = '';
    }
    if (catalogSearch) catalogSearch.setAttribute('aria-expanded', 'false');
  }

  function renderLibrarySearchResults(query) {
    const q = query.toLowerCase();
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.remove('hidden');
    [sectionTopResults, sectionArtists, sectionSongs, sectionAlbums, sectionPlaylists, sectionVideos, sectionStations, sectionLabels, sectionCurators].forEach(s => s && s.classList.add('hidden'));

    const songs = getLibrarySongs().filter(s => `${s.name} ${s.artist} ${s.album}`.toLowerCase().includes(q));
    const albums = getLibraryAlbums().filter(a => `${a.name} ${a.artist}`.toLowerCase().includes(q));
    const artists = getLibraryArtists().filter(a => `${a.name}`.toLowerCase().includes(q));

    if (artists.length && sectionArtists && artistsGrid) {
      sectionArtists.classList.remove('hidden');
      renderArtists(artists.map(a => ({ id: a.id, name: a.name, attributes: { name: a.name, artwork: { url: a.artUrl } } })));
    }
    if (albums.length && sectionAlbums && albumsGrid) {
      sectionAlbums.classList.remove('hidden');
      renderAlbums(albums.map(a => ({ id: a.id, name: a.name, artistName: a.artist, attributes: { name: a.name, artistName: a.artist, artwork: { url: a.artUrl } } })));
    }
    if (songs.length && sectionSongs && songsGrid) {
      sectionSongs.classList.remove('hidden');
      renderSongs(songs.map(s => ({ id: s.id, attributes: { name: s.name, artistName: s.artist, albumName: s.album, artwork: { url: s.artUrl } } })));
    }
    if (!songs.length && !albums.length && !artists.length && sectionTopResults && topResultsGrid) {
      sectionTopResults.classList.remove('hidden');
      topResultsGrid.innerHTML = `<div class="am-empty-msg">${t('search_no_results') || 'No results found in your library.'}</div>`;
    }
  }

  async function fetchAndRenderSuggestions(query) {
    if (!suggestionsPopover || !query || query.length < 2) {
      hideSearchSuggestions();
      return;
    }
    if (currentSearchScope === 'library') {
      const q = query.toLowerCase();
      const hits = [
        ...getLibraryArtists().filter(a => a.name?.toLowerCase().includes(q)).slice(0, 2).map(a => ({ kind: 'artist', id: a.id, title: a.name, sub: t('badge_artist') || 'Artist', art: a.artUrl })),
        ...getLibrarySongs().filter(s => `${s.name} ${s.artist}`.toLowerCase().includes(q)).slice(0, 3).map(s => ({ kind: 'song', id: s.id, title: s.name, sub: `${t('badge_song') || 'Song'} · ${s.artist}`, art: s.artUrl, raw: s })),
        ...getLibraryAlbums().filter(a => a.name?.toLowerCase().includes(q)).slice(0, 2).map(a => ({ kind: 'album', id: a.id, title: a.name, sub: `${t('badge_album') || 'Album'} · ${a.artist}`, art: a.artUrl }))
      ];
      if (!hits.length) { hideSearchSuggestions(); return; }
      suggestionsPopover.innerHTML = hits.map((h, i) => `
        <button type="button" class="am-suggest-lockup" role="option" data-idx="${i}">
          <img src="${cleanArtworkUrl(h.art, 100, 100)}" class="am-suggest-art ${h.kind === 'artist' ? 'is-circle' : ''}" onerror="this.src='favicon.svg'" alt="">
          <span class="am-suggest-meta">
            <span class="am-suggest-title">${escapeHTML(h.title)}</span>
            <span class="am-suggest-sub">${escapeHTML(h.sub)}</span>
          </span>
        </button>
      `).join('');
      suggestionsPopover.querySelectorAll('.am-suggest-lockup').forEach(btn => {
        btn.onmousedown = (ev) => {
          ev.preventDefault();
          const h = hits[Number(btn.dataset.idx)];
          hideSearchSuggestions();
          if (h.kind === 'artist') showArtistView(h.id, h.title);
          else if (h.kind === 'album') showAlbumView(h.id, h.title);
          else if (h.kind === 'song') loadRemoteTrack({ id: h.id, trackId: h.id, trackName: h.title, artistName: h.raw.artist, artUrl: h.art });
        };
      });
      suggestionsPopover.classList.remove('hidden');
      catalogSearch?.setAttribute('aria-expanded', 'true');
      return;
    }

    try {
      const lang = getCurrentLang() || 'en-GB';
      const url = `${API_BASE}/v1/catalog/kz/search/suggestions?kinds=terms,topResults&limit[results:terms]=4&limit[results:topResults]=4&l=${encodeURIComponent(lang)}&platform=web&term=${encodeURIComponent(query)}&types=albums,artists,playlists,songs,record-labels`;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = await res.json();
      const rawSuggs = json.results?.suggestions || [];
      if (!rawSuggs.length || catalogSearch.value.trim() !== query) {
        if (!rawSuggs.length) hideSearchSuggestions();
        return;
      }
      const terms = rawSuggs.filter(s => s.kind === 'terms').slice(0, 3);
      const lockups = rawSuggs.filter(s => s.kind === 'topResults' && s.content).slice(0, 3);
      let html = terms.map(tm => `
        <button type="button" class="am-suggest-term" role="option" data-term="${escapeHTML(tm.searchTerm || tm.displayTerm || '')}">
          <span class="am-svg-icon am-suggest-icon" style="--svg-url: url('/svg/search-small.svg')" aria-hidden="true"></span>
          <span>${escapeHTML(tm.displayTerm || tm.searchTerm || '')}</span>
        </button>
      `).join('');
      if (terms.length && lockups.length) html += '<div class="am-suggest-divider"></div>';
      html += lockups.map((lk, i) => {
        const c = lk.content;
        const a = c.attributes || {};
        const isArt = c.type === 'artists';
        const subMap = {
          artists: t('badge_artist') || 'Artist',
          songs: `${t('badge_song') || 'Song'}${a.artistName ? ` · ${a.artistName}` : ''}`,
          albums: `${t('badge_album') || 'Album'}${a.artistName ? ` · ${a.artistName}` : ''}`,
          playlists: t('badge_playlist') || 'Playlist',
          'record-labels': t('label_record_label_title') || 'Record Label'
        };
        const artUrl = cleanArtworkUrl(a.artwork?.url, 100, 100);
        return `
          <button type="button" class="am-suggest-lockup" role="option" data-lockup-idx="${i}">
            <img src="${artUrl}" class="am-suggest-art ${isArt ? 'is-circle' : ''}" onerror="this.src='favicon.svg'" alt="">
            <span class="am-suggest-meta">
              <span class="am-suggest-title">${escapeHTML(a.name || '')}</span>
              <span class="am-suggest-sub">${escapeHTML(subMap[c.type] || c.type)}</span>
            </span>
          </button>
        `;
      }).join('');
      suggestionsPopover.innerHTML = html;
      suggestionsPopover.querySelectorAll('.am-suggest-term').forEach(btn => {
        btn.onmousedown = (ev) => {
          ev.preventDefault();
          const term = btn.dataset.term;
          catalogSearch.value = term;
          hideSearchSuggestions();
          performCatalogSearch(term);
        };
      });
      suggestionsPopover.querySelectorAll('.am-suggest-lockup').forEach(btn => {
        btn.onmousedown = (ev) => {
          ev.preventDefault();
          const c = lockups[Number(btn.dataset.lockupIdx)]?.content;
          if (!c) return;
          const a = c.attributes || {};
          hideSearchSuggestions();
          if (c.type === 'artists') showArtistView(c.id, a.name);
          else if (c.type === 'albums') showAlbumView(c.id, a.name);
          else if (c.type === 'record-labels') showRecordLabelView(c.id, a.name);
          else if (c.type === 'playlists') showPlaylistView(c.id, a.name);
          else if (c.type === 'songs') loadRemoteTrack({ id: c.id, trackId: c.id, trackName: a.name, artistName: a.artistName, collectionName: a.albumName, artworkUrl100: cleanArtworkUrl(a.artwork?.url, 600, 600) });
        };
      });
      suggestionsPopover.classList.remove('hidden');
      catalogSearch?.setAttribute('aria-expanded', 'true');
    } catch (_) { }
  }

  if (searchScopeGroup) {
    searchScopeGroup.querySelectorAll('.am-search-scope-btn').forEach(btn => {
      btn.onclick = () => {
        const scope = btn.dataset.scope === 'library' ? 'library' : 'catalog';
        if (scope === currentSearchScope) return;
        currentSearchScope = scope;
        searchScopeGroup.querySelectorAll('.am-search-scope-btn').forEach(b => {
          const active = b.dataset.scope === scope;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-checked', String(active));
        });
        const q = catalogSearch?.value.trim();
        if (q) {
          hideSearchSuggestions();
          if (scope === 'library') renderLibrarySearchResults(q);
          else performCatalogSearch(q);
        }
      };
    });
  }

  if (catalogSearch) {
    catalogSearch.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      if (searchClearBtn) {
        if (q.length > 0) searchClearBtn.classList.remove('hidden');
        else searchClearBtn.classList.add('hidden');
      }

      clearTimeout(searchDebounce);
      clearTimeout(suggestDebounce);
      if (!q) {
        hideSearchSuggestions();
        clearSearchUI();
        return;
      }
      suggestDebounce = setTimeout(() => fetchAndRenderSuggestions(q), 180);
      searchDebounce = setTimeout(() => {
        if (currentSearchScope === 'library') renderLibrarySearchResults(q);
        else performCatalogSearch(q);
      }, 450);
    });

    catalogSearch.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        clearTimeout(searchDebounce);
        clearTimeout(suggestDebounce);
        hideSearchSuggestions();
        const q = catalogSearch.value.trim();
        if (q) {
          if (currentSearchScope === 'library') renderLibrarySearchResults(q);
          else performCatalogSearch(q);
        }
      }
    });

    catalogSearch.addEventListener('blur', () => {
      setTimeout(hideSearchSuggestions, 160);
    });
  }

  if (searchClearBtn) {
    searchClearBtn.onclick = () => {
      catalogSearch.value = '';
      searchClearBtn.classList.add('hidden');
      clearSearchUI();
      catalogSearch.focus();
    };
  }

  function clearSearchUI() {
    if (searchBarWrapper) searchBarWrapper.classList.remove('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (listenInitialContent) listenInitialContent.classList.remove('hidden');
  }

  async function performCatalogSearch(query, options = {}) {
    if (!query) return;

    if (!options.skipUrlSync) {
      syncUrl('/search', `q=${encodeURIComponent(query)}`, options.replaceUrl);
    }

    if (searchBarWrapper) searchBarWrapper.classList.remove('hidden');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.remove('hidden');

    [sectionTopResults, sectionArtists, sectionSongs, sectionAlbums, sectionPlaylists, sectionVideos, sectionStations, sectionLabels, sectionCurators].forEach(s => {
      if (s) {
        s.classList.remove('hidden');
        const grid = s.querySelector('div');
        if (grid) grid.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;
      }
    });

    try {
      const searchUrl = `${API_BASE}/v1/catalog/kz/search?art[music-videos:url]=c&art[url]=f&extend=artistUrl&fields[albums]=artistName,artistUrl,artwork,contentRating,editorialArtwork,editorialNotes,name,playParams,releaseDate,url,trackCount&fields[artists]=url,name,artwork&format[resources]=map&include[albums]=artists&include[music-videos]=artists&include[songs]=artists&include[stations]=radio-show&l=${isArabicLocaleActive() ? 'ar' : (getCurrentLang() || 'en-GB')}&limit=21&omit[resource]=autos&platform=web&relate[albums]=artists&relate[songs]=albums&term=${encodeURIComponent(query)}&types=activities,albums,apple-curators,artists,curators,editorial-items,music-movies,music-videos,playlists,record-labels,songs,stations,tv-episodes,uploaded-videos&with=lyricHighlights,lyrics,naturalLanguage,serverBubbles,subtitles`;
      const res = await fetch(searchUrl);
      if (!res.ok) throw new Error(`Search error ${res.status}`);
      const rawData = await res.json();
      await localizeAmpResponseInPlace(rawData, API_BASE);
      const parsed = parseAmpResponse(rawData);
      const results = parsed.results || rawData.results || {};

      // Support 'top', 'topResults', or primary category fallback
      const topData = results.top?.data || results.topResults?.data || results.songs?.data?.slice(0, 1) || results.artists?.data?.slice(0, 1) || [];
      const topResult = topData[0];
      if (topResult) {
        const attr = topResult.attributes || topResult;
        const art = resolveArtworkUrl(attr.artwork || attr.editorialArtwork, { width: 100, height: 100 });
        addRecentSearch(query, attr.name || query, topResult.type, art);
      }

      const artistData = results.artists?.data || [];
      const songData = results.songs?.data || [];
      const albumData = results.albums?.data || [];
      const playlistData = results.playlists?.data || [];
      const videoData = results.music_video?.data || results['music-videos']?.data || results['uploaded-videos']?.data || [];
      const stationData = results.stations?.data || [];
      const labelData = results['record-labels']?.data || results.record_label?.data || results['record-label']?.data || [];
      const curatorData = results.curators?.data || results['apple-curators']?.data || results.activities?.data || [];

      renderTopResults(topData);
      renderArtists(artistData);
      renderSongs(songData);
      renderAlbums(albumData);
      renderPlaylists(playlistData);
      renderMusicVideos(videoData);
      renderStations(stationData);
      renderRecordLabels(labelData);
      renderCurators(curatorData);

    } catch (err) {
      console.error(err);
      if (topResultsGrid) topResultsGrid.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  function renderTopResults(items) {
    if (!sectionTopResults || !topResultsGrid) return;
    if (items.length === 0) {
      sectionTopResults.classList.add('hidden');
      return;
    }
    sectionTopResults.classList.remove('hidden');

    topResultsGrid.innerHTML = items.slice(0, 4).map((item, i) => {
      const attr = item.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 300, 300);
      const isArtist = item.type === 'artists';
      const badgeMap = {
        artists: 'badge_artist',
        albums: 'badge_album',
        songs: 'badge_song',
        playlists: 'badge_playlist',
        music_video: 'badge_video',
        'music-videos': 'badge_video',
        'uploaded-videos': 'badge_video',
        stations: 'badge_station',
        curators: 'badge_curator',
        'apple-curators': 'badge_curator',
        'record-labels': 'badge_record_label',
        record_label: 'badge_record_label',
        'record-label': 'badge_record_label',
        'radio-shows': 'badge_radio_show',
        activities: 'badge_activity',
        'editorial-items': 'badge_editorial',
        'music-movies': 'badge_movie',
        'tv-episodes': 'badge_episode'
      };
      const badgeKey = badgeMap[item.type];
      const badgeLabel = badgeKey
        ? t(badgeKey)
        : String(item.type || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || t('badge_song');

      return `
        <div class="am-top-card animate-fade" data-type="${item.type}" data-id="${item.id}" data-idx="${i}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-top-card-art ${isArtist ? 'artist-circle' : ''}">
          <div class="am-top-card-info">
            <h3 class="am-top-card-title">${escapeHTML(attr.name || '')}</h3>
            <p class="am-top-card-subtitle">${escapeHTML(attr.artistName || (isArtist ? t('badge_artist') : ''))}</p>
            <span class="am-top-card-badge">${escapeHTML(badgeLabel)}</span>
          </div>
        </div>
      `;
    }).join('');

    topResultsGrid.querySelectorAll('.am-top-card').forEach(card => {
      card.onclick = () => {
        const type = card.dataset.type;
        const id = card.dataset.id;
        const title = card.querySelector('.am-top-card-title')?.textContent || '';
        if (type === 'songs') {
          showSongView(id, title);
        } else if (type === 'albums') {
          showAlbumView(id, title);
        } else if (type === 'artists') {
          showArtistView(id, title);
        } else if (type === 'playlists') {
          showRemotePlaylistView(id, title);
        } else if (type === 'music_video' || type === 'music-videos' || type === 'uploaded-videos') {
          playMusicVideo(id, title);
        } else if (type === 'record-labels' || type === 'record_label' || type === 'record-label') {
          showRecordLabelView(id, title);
        } else if (type === 'curators' || type === 'apple-curators' || type === 'activities') {
          showCuratorView(id, title);
        } else if (type === 'stations' || type === 'radio-shows') {
          showToast('Live radio stations are not supported yet.', 'info');
        }
      };
    });
  }

  function renderArtists(artists) {
    if (!sectionArtists || !artistsGrid) return;
    if (artists.length === 0) {
      sectionArtists.classList.add('hidden');
      return;
    }
    sectionArtists.classList.remove('hidden');

    artistsGrid.innerHTML = artists.map(art => {
      const attr = art.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 240, 240);

      return `
        <div class="am-artist-card animate-fade" data-id="${art.id}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-artist-art" alt="">
          <div class="am-artist-name">${escapeHTML(attr.name || '')}</div>
          <div class="am-artist-sub">${t('badge_artist')}</div>
        </div>
      `;
    }).join('');

    artistsGrid.querySelectorAll('.am-artist-card').forEach(card => {
      card.onclick = () => {
        const name = card.querySelector('.am-artist-name')?.textContent || '';
        showArtistView(card.dataset.id, name);
      };
    });
  }

  function renderSongs(songs) {
    if (!sectionSongs || !songsGrid) return;
    if (songs.length === 0) {
      sectionSongs.classList.add('hidden');
      return;
    }
    sectionSongs.classList.remove('hidden');

    songsGrid.innerHTML = songs.map((s, i) => {
      const attr = s.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 60, 60);

      return `
        <div class="am-song-row-item animate-fade" data-id="${s.id}" data-idx="${i}">
          <div class="am-song-row-num">${i + 1}</div>
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-song-row-art">
          <div class="am-song-row-info">
            <div class="am-song-row-title">${escapeHTML(attr.name || '')}</div>
            <div class="am-song-row-artist">${escapeHTML(attr.artistName || '')}</div>
          </div>
          <button class="am-song-more-btn" data-id="${s.id}" data-idx="${i}">•••</button>
        </div>
      `;
    }).join('');

    songsGrid.querySelectorAll('.am-song-row-item').forEach(row => {
      row.onclick = (e) => {
        const idx = parseInt(row.dataset.idx, 10);
        const song = songs[idx];
        const attr = song?.attributes || {};
        const albumId = song?.relationships?.albums?.data?.[0]?.id || attr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
        const artistId = song?.relationships?.artists?.data?.[0]?.id || null;

        if (e.target.classList.contains('am-song-more-btn')) {
          e.stopPropagation();
          showContextMenu(e, {
            trackId: song.id,
            trackName: attr.name,
            artistName: attr.artistName,
            collectionName: attr.albumName,
            albumId,
            artistId,
            artworkUrl100: cleanArtworkUrl(attr.artwork?.url, 100, 100)
          });
          return;
        }

        addRecentSearch(attr.name, attr.name, 'songs', cleanArtworkUrl(attr.artwork?.url, 100, 100), song.id, {
          artistName: attr.artistName,
          albumName: attr.albumName
        });

        recordSearchPlay({
          id: song.id,
          title: attr.name,
          artist: attr.artistName,
          artistId
        }, attr.name || '');

        showSongView(song.id, attr.name);

        // Fetch recommended songs by similar artists + the same artist using songs endpoint
        (async () => {
          try {
            const queryTerm = attr.artistName || attr.name || '';
            const recRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(queryTerm)}&types=songs&limit=20&l=en-US`);
            if (recRes.ok) {
              const recData = await recRes.json();
              const recSongs = recData?.results?.songs?.data || [];
              const existingIds = new Set(previewPlayer.queue.map(x => String(x.id)));
              const addQueue = [];
              for (const r of recSongs) {
                if (!existingIds.has(String(r.id))) {
                  existingIds.add(String(r.id));
                  const rAttr = r.attributes || {};
                  addQueue.push({
                    id: r.id,
                    title: rAttr.name,
                    artist: rAttr.artistName,
                    album: rAttr.albumName,
                    artUrl: cleanArtworkUrl(rAttr.artwork?.url, 300, 300),
                    previewUrl: `${API_BASE}/stream?song=${r.id}&l=en-US`,
                    durationMs: rAttr.durationInMillis || 180000
                  });
                }
              }
              if (addQueue.length > 0) {
                previewPlayer.queue.push(...addQueue);
              }
            }
          } catch (_) { }
        })();
      };
    });
  }

  function renderAlbums(albums) {
    if (!sectionAlbums || !albumsGrid) return;
    if (albums.length === 0) {
      sectionAlbums.classList.add('hidden');
      return;
    }
    sectionAlbums.classList.remove('hidden');

    albumsGrid.innerHTML = albums.map(alb => {
      const attr = alb.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 300, 300);

      return `
        <div class="am-standard-media-card animate-fade" data-id="${alb.id}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
          <div class="am-media-card-title">${escapeHTML(attr.name || '')}</div>
          <div class="am-media-card-sub">${escapeHTML(attr.artistName || '')}</div>
        </div>
      `;
    }).join('');

    albumsGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
      card.onclick = () => {
        const title = card.querySelector('.am-media-card-title')?.textContent || 'Album';
        const artist = card.querySelector('.am-media-card-sub')?.textContent || '';
        const img = card.querySelector('img')?.src || '';
        addRecentSearch(title, title, 'albums', img, card.dataset.id, { artistName: artist });
        showAlbumView(card.dataset.id, title);
      };
    });
  }

  function renderPlaylists(playlists) {
    if (!sectionPlaylists || !playlistsSearchGrid) return;
    if (playlists.length === 0) {
      sectionPlaylists.classList.add('hidden');
      return;
    }
    sectionPlaylists.classList.remove('hidden');

    playlistsSearchGrid.innerHTML = playlists.map(pl => {
      const attr = pl.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 300, 300);

      return `
        <div class="am-standard-media-card animate-fade" data-id="${pl.id}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
          <div class="am-media-card-title">${escapeHTML(attr.name || '')}</div>
          <div class="am-media-card-sub">${escapeHTML(attr.curatorName || 'Apple Music')}</div>
        </div>
      `;
    }).join('');

    playlistsSearchGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
      card.onclick = () => {
        const name = card.querySelector('.am-media-card-title')?.textContent || 'Playlist';
        showRemotePlaylistView(card.dataset.id, name);
      };
    });
  }

  function renderMusicVideos(videos) {
    if (!sectionVideos || !videosGrid) return;
    if (videos.length === 0) {
      sectionVideos.classList.add('hidden');
      return;
    }
    sectionVideos.classList.remove('hidden');

    videosGrid.innerHTML = videos.map(vid => {
      const attr = vid.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 320, 180);

      return `
        <div class="am-standard-media-card animate-fade" data-id="${vid.id}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" style="aspect-ratio: 16/9;">
          <div class="am-media-card-title">${escapeHTML(attr.name || '')}</div>
          <div class="am-media-card-sub">${escapeHTML(attr.artistName || '')}</div>
        </div>
      `;
    }).join('');

    videosGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
      card.onclick = () => {
        const title = card.querySelector('.am-media-card-title')?.textContent || '';
        const artist = card.querySelector('.am-media-card-sub')?.textContent || '';
        playMusicVideo(card.dataset.id, title, artist);
      };
    });
  }

  function renderStations(stations) {
    if (!sectionStations || !stationsGrid) return;
    if (stations.length === 0) {
      sectionStations.classList.add('hidden');
      return;
    }
    sectionStations.classList.remove('hidden');

    stationsGrid.innerHTML = stations.map(st => {
      const attr = st.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 300, 300);

      return `
        <div class="am-standard-media-card animate-fade" data-id="${st.id}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
          <div class="am-media-card-title">${escapeHTML(attr.name || 'Station')}</div>
          <div class="am-media-card-sub">${escapeHTML(attr.mediaKind || 'Radio')}</div>
        </div>
      `;
    }).join('');
  }

  function renderRecordLabels(labels) {
    if (!sectionLabels || !labelsGrid) return;
    if (labels.length === 0) {
      sectionLabels.classList.add('hidden');
      return;
    }
    sectionLabels.classList.remove('hidden');

    labelsGrid.innerHTML = labels.map(rl => {
      const attr = rl.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 300, 300);

      return `
        <div class="am-standard-media-card animate-fade" data-id="${rl.id}" data-name="${escapeHTML(attr.name || 'Record Label')}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
          <div class="am-media-card-title">${escapeHTML(attr.name || 'Record Label')}</div>
          <div class="am-media-card-sub">Record Label</div>
        </div>
      `;
    }).join('');

    labelsGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
      card.onclick = () => {
        showRecordLabelView(card.dataset.id, card.dataset.name);
      };
    });
  }

  function renderCurators(curators) {
    if (!sectionCurators || !curatorsGrid) return;
    if (curators.length === 0) {
      sectionCurators.classList.add('hidden');
      return;
    }
    sectionCurators.classList.remove('hidden');

    curatorsGrid.innerHTML = curators.map(cr => {
      const attr = cr.attributes || {};
      const artUrl = cleanArtworkUrl(attr.artwork?.url, 300, 300);

      return `
        <div class="am-standard-media-card animate-fade" data-id="${cr.id}" data-name="${escapeHTML(attr.name || 'Curator')}">
          <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art">
          <div class="am-media-card-title">${escapeHTML(attr.name || 'Curator')}</div>
          <div class="am-media-card-sub">${escapeHTML(cr.type || 'Curator')}</div>
        </div>
      `;
    }).join('');

    curatorsGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
      card.onclick = () => {
        showCuratorView(card.dataset.id, card.dataset.name);
      };
    });
  }

  async function playMusicVideo(vidId, videoTitle = '', videoArtist = '', options = {}) {
    if (!prepOverlay) return;
    prepOverlay.classList.add('active');
    prepStatus.textContent = t('loading');

    try {
      let data = {};
      const customUrl = options.customUrl;
      const extractVideoId = (input) => {
        const raw = String(input || '').trim();
        if (!raw) return '';
        if (/^\d+$/.test(raw)) return raw;
        const urlMatch = raw.match(/\/(?:music-video|post)\/(?:[^\/\?#]+\/)?([^\/\?#]+)/i);
        if (urlMatch && urlMatch[1]) return urlMatch[1];
        const queryMatch = raw.match(/[?&](?:song|id)=([^&#]+)/i);
        if (queryMatch && queryMatch[1]) return decodeURIComponent(queryMatch[1]);
        return raw;
      };

      const resolvedId = extractVideoId(vidId) || extractVideoId(customUrl);
      if (!resolvedId) {
        throw new Error('Missing music video ID');
      }

      // First fetch metadata (title, artist, download link) if needed
      try {
        const queryParam = `song=${encodeURIComponent(resolvedId)}`;
        const res = await fetch(`${API_BASE}/musicvideo?${queryParam}&l=${getCurrentLang()}`);
        if (res.ok) data = await res.json();
      } catch (_) { }

      prepOverlay.classList.remove('active');

      const title = data.title || data.name || videoTitle || 'Video';
      const artist = data.artist || data.artist_name || videoArtist || '';
      const artUrl = data.artwork_url || data.artwork || (data.attributes && data.attributes.artwork ? resolveArtworkUrl(data.attributes.artwork, 600) : null) || '';

      const videoUrl = `${API_BASE}/musicvideo/stream?song=${encodeURIComponent(resolvedId)}`;

      if (!options.skipUrlSync) {
        syncUrl(`/video/${toSlug(title)}/${resolvedId}`, '', options.replaceUrl);
      }

      // Play directly in yourLyrics fullscreen player
      const videoTrack = {
        name: title,
        artist: artist,
        album: data.album || 'Music Video',
        artUrl: artUrl,
        type: 'video/mp4',
        isVideo: true,
        videoUrl: videoUrl,
        amTrackId: String(resolvedId),
        song_id: data.song_id || null,
        ttml: data.ttml || '__AUTO_FETCH__',
        duration: data.duration || 0
      };

      await bulkReplaceQueue([videoTrack]);
      setCurrentIndex(0);

      const drawer = document.getElementById('player-drawer');
      const drawerIframe = document.getElementById('player-drawer-iframe');
      if (drawer && drawerIframe) {
        const yourLyricsUrl = 'vendor/yourlyrics/src/renderer/index.html?mode=lyricsflow';
        const isYourLyricsLoaded = drawerIframe.src && drawerIframe.src.includes('vendor/yourlyrics/src/renderer/index.html');
        if (!isYourLyricsLoaded) {
          drawerIframe.addEventListener('load', () => {
            try {
              drawerIframe.contentWindow?.postMessage({ action: 'loadTrack', index: 0, autoPlay: true }, '*');
            } catch (_) { }
          }, { once: true });
          drawerIframe.src = yourLyricsUrl;
        } else {
          drawerIframe.contentWindow?.postMessage({ action: 'loadTrack', index: 0, autoPlay: true }, '*');
        }
        drawer.classList.add('open');
        document.body.classList.add('player-drawer-open');
      } else {
        window.location.href = 'vendor/yourlyrics/src/renderer/index.html?mode=lyricsflow';
      }

    } catch (err) {
      console.error("Music video load failed:", err);
      prepOverlay.classList.remove('active');
      showToast({ message: `Could not load music video: ${err.message}` });
    }
  }

  // ── Album Detail View (Apple Music 1:1 Layout, Compound AMP Parsing & Full Shelves) ──
  function formatAlbumTotalDuration(totalMs) {
    const totalMins = Math.max(1, Math.round((totalMs || 0) / 60000));
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hours > 0) {
      return `${hours} ${hours === 1 ? 'hour' : 'hours'}${mins > 0 ? ` ${mins} ${mins === 1 ? 'minute' : 'minutes'}` : ''}`;
    }
    return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }

  function formatAlbumReleaseDate(dateStr) {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      const locale = getCurrentLang() === 'ru' ? 'ru-RU' : (isArabicLocaleActive() ? 'ar-SA' : 'en-GB');
      return d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (_) {
      return String(dateStr);
    }
  }

  async function fetchAlbumDetails(albumId, preferredAlbumName = '', targetTrackId = null) {
    if (searchBarWrapper) searchBarWrapper.classList.add('hidden');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.remove('hidden');

    document.body.classList.remove('am-has-artist-tint');
    document.documentElement.style.removeProperty('--am-artist-tint');

    albumHeader.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;
    albumTracksGrid.innerHTML = '';
    const prevFooter = document.getElementById('album-footer-info');
    if (prevFooter) prevFooter.innerHTML = '';
    const prevShelves = document.getElementById('album-alternate-shelves');
    if (prevShelves) prevShelves.remove();
    const prevMoreBy = document.getElementById('album-more-by-section');
    if (prevMoreBy) prevMoreBy.remove();

    try {
      let data = null;
      let parsedAmpAlbum = null;

      // 1. Primary: Apple Music Catalog Compound AMP Request (matches live music.apple.com album page)
      try {
        const langCode = isArabicLocaleActive() ? 'ar' : (getCurrentLang() === 'ru' ? 'ru' : 'en-GB');
        const catalogAlbumUrl = `${API_BASE}/v1/catalog/kz/albums/${encodeURIComponent(albumId)}?art[url]=c,f&format[resources]=map&include=artists,tracks,record-labels,music-videos&views=other-versions,related-albums,appears-on,related-videos,more-by-artist&extend=artistUrl,audioTraits,editorialArtwork,editorialNotes,editorialVideo,keyColor,plainEditorialNotes,composerName&l=${langCode}&platform=web`;
        const catRes = await fetch(catalogAlbumUrl);
        if (catRes.ok) {
          const catRaw = await catRes.json();
          if (catRaw && !catRaw.error && (catRaw.resources?.albums || catRaw.data?.length)) {
            await localizeAmpResponseInPlace(catRaw, API_BASE);
            const parsed = parseAmpResponse(catRaw);
            parsedAmpAlbum = parsed.data?.[0] || parsed.resources?.albums?.[String(albumId)] || null;
            if (parsedAmpAlbum) {
              data = {
                album_id: albumId,
                raw_data: catRaw,
                data: [parsedAmpAlbum._raw || parsedAmpAlbum],
                parsedAmpAlbum
              };
            }
          }
        }
      } catch (_) { }

      // 2. Secondary: Standard /album proxy endpoint
      if (!data) {
        try {
          const albumApiUrl = `${API_BASE}/album?album=${albumId}&l=${getCurrentLang()}&include=artists,tracks,record-labels,music-videos&views=appears-on,other-versions,related-albums,related-videos&extend=artistUrl,audioTraits,editorialArtwork,editorialNotes,editorialVideo,composerName`;
          const res = await fetch(albumApiUrl);
          if (res.ok) {
            data = await res.json();
            if (data && data.error) data = null;
          }
        } catch (e) { }
      }

      // 3. Fallback to iTunes lookup if both endpoints failed
      if (!data || (!data.raw_data && !data.data && !data.results && !data.parsed_tracks)) {
        try {
          const lRes = await fetch(`${API_BASE}/itunes/lookup?id=${albumId}&entity=song&l=en-US`);
          if (lRes.ok) {
            const lData = await lRes.json();
            const results = lData.results || [];
            if (results.length > 0) {
              const col = results[0];
              const tracks = results.slice(1).map((tItem, idx) => ({
                id: String(tItem.trackId || idx),
                title: tItem.trackName,
                name: tItem.trackName,
                artist: tItem.artistName,
                artistName: tItem.artistName,
                discNumber: tItem.discNumber || 1,
                track_number: tItem.trackNumber || idx + 1,
                trackNumber: tItem.trackNumber || idx + 1,
                duration_ms: tItem.trackTimeMillis,
                durationInMillis: tItem.trackTimeMillis,
                artwork_url: cleanArtworkUrl(tItem.artworkUrl100, 300, 300),
                is_explicit: tItem.trackExplicitness === 'explicit',
                preview_url: tItem.previewUrl
              }));
              const art = cleanArtworkUrl(col.artworkUrl100, 600, 600);
              const albumObj = {
                id: String(albumId),
                type: 'albums',
                attributes: {
                  name: col.collectionName,
                  artistName: col.artistName,
                  releaseDate: col.releaseDate,
                  genreNames: [col.primaryGenreName].filter(Boolean),
                  artwork: { url: art },
                  copyright: col.copyright,
                  contentRating: col.collectionExplicitness === 'explicit' ? 'explicit' : 'clean'
                },
                relationships: {
                  artists: {
                    data: col.artistId ? [{ id: String(col.artistId), type: 'artists', attributes: { name: col.artistName } }] : []
                  },
                  tracks: {
                    data: tracks.map(tr => ({
                      id: tr.id,
                      type: 'songs',
                      attributes: {
                        name: tr.title,
                        artistName: tr.artist,
                        discNumber: tr.discNumber,
                        trackNumber: tr.track_number,
                        durationInMillis: tr.duration_ms,
                        contentRating: tr.is_explicit ? 'explicit' : 'clean',
                        previews: tr.preview_url ? [{ url: tr.preview_url }] : [],
                        artwork: { url: tr.artwork_url }
                      }
                    }))
                  }
                }
              };
              data = {
                album_id: albumId,
                total_parsed_tracks: tracks.length,
                parsed_tracks: tracks,
                raw_data: { data: [albumObj] },
                data: [albumObj]
              };
            }
          }
        } catch (e) { }
      }

      if (!data) throw new Error('Album not found');

      // Robust extraction compatible with parsedAmpAlbum, raw_data, or standard data envelopes
      const albumObj = parsedAmpAlbum || data.raw_data?.data?.[0] || data.data?.[0] || data.results?.albums?.data?.[0] || data;
      if (!albumObj || (!albumObj.attributes && !albumObj.name)) throw new Error('Album not found in response');

      if (isArabicLocaleActive() && albumId) {
        const arAlbum = await fetchLocalizedEntity('albums', albumId, API_BASE, { extraParams: 'extend=editorialNotes,plainEditorialNotes' });
        if (arAlbum) applyArabicMetadataToEntity(albumObj, arAlbum);
      }

      const attr = albumObj.attributes || albumObj;
      const albumDisplayName = attr.name || preferredAlbumName || 'Album';
      const albumSlug = toSlug(albumDisplayName);
      const artUrl = cleanArtworkUrl(attr.artwork?.url || data.artwork_url, 600, 600);
      const isAlbumExplicit = attr.contentRating === 'explicit';

      // Extract ALL linked artists (supports collaborative albums like JAŸ-Z, Kanye West)
      const relArtistsRaw = Array.isArray(albumObj.relationships?.artists)
        ? albumObj.relationships.artists
        : (albumObj.relationships?.artists?.data || []);
      const artistLinksList = relArtistsRaw
        .map(a => ({
          id: a?.id || null,
          name: a?.attributes?.name || a?.name || ''
        }))
        .filter(a => a.name);

      const artistId = artistLinksList[0]?.id || data.artist_id || attr.artistId || null;
      const artistName = attr.artistName || artistLinksList.map(a => a.name).join(', ') || data.artist_name || '';

      const artistLinksHTML = artistLinksList.length > 0
        ? artistLinksList.map((a, idx) => `${idx > 0 ? '<span class="am-album-artist-sep">, </span>' : ''}<a href="javascript:void(0)" class="am-album-artist-link" data-artist-id="${escapeHTML(String(a.id || ''))}" data-artist-name="${escapeHTML(a.name)}">${escapeHTML(a.name)}</a>`).join('')
        : `<a href="javascript:void(0)" class="am-album-artist-link" data-artist-id="${escapeHTML(String(artistId || ''))}" data-artist-name="${escapeHTML(artistName)}">${escapeHTML(artistName)}</a>`;

      // Update slug URL with actual album name if not already matching
      const targetSearch = targetTrackId ? `i=${targetTrackId}` : '';
      syncUrl(`/album/${albumSlug}/${albumId}`, targetSearch, true);

      // Animated artwork check (editorialVideo first, then /animatedart fallback)
      const edVid = attr.editorialVideo || {};
      let videoUrl = edVid.motionDetailTall?.video || edVid.motionSquareVideo1x1?.video || edVid.motionDetailSquare?.video || null;
      if (!videoUrl) {
        try {
          const animRes = await fetch(`${API_BASE}/animatedart?album=${albumId}&l=${getCurrentLang()}`);
          if (animRes.ok) {
            const animData = await animRes.json();
            videoUrl = animData.videoUrl || animData.url;
          }
        } catch (e) { }
      }

      const year = attr.releaseDate ? new Date(attr.releaseDate).getFullYear() : '';
      const genre = (attr.genreNames || []).find(g => g && g.toLowerCase() !== 'music') || attr.genreNames?.[0] || 'Music';
      const inLib = isAlbumInLibrary(albumId);
      const editorialReviewRaw = attr.editorialNotes?.standard || attr.editorialNotes?.short || attr.plainEditorialNotes?.standard || attr.plainEditorialNotes?.short || '';
      const editorialReviewClean = editorialReviewRaw.replace(/<[^>]*>/g, '').trim();
      const editorialTagline = attr.editorialNotes?.tagline || '';

      // Audio quality traits (Lossless / Hi-Res Lossless / Dolby Atmos / Apple Digital Master)
      const traits = Array.isArray(attr.audioTraits) ? attr.audioTraits : [];
      const traitBadges = [];
      if (traits.includes('atmos') || traits.includes('spatial')) traitBadges.push('<span class="am-album-meta-badge">Dolby Atmos</span>');
      if (traits.includes('hi-res-lossless')) traitBadges.push('<span class="am-album-meta-badge">Hi-Res Lossless</span>');
      else if (traits.includes('lossless')) traitBadges.push('<span class="am-album-meta-badge">Lossless</span>');
      if (attr.isMasteredForItunes) traitBadges.push('<span class="am-album-meta-badge">Apple Digital Master</span>');

      // Exact Apple Music Web inline SVGs
      const explicitBadgeSvg = `<span class="am-explicit-tag am-explicit-am" aria-label="Explicit" title="Explicit"><svg width="11" height="11" viewBox="0 0 9 9" fill="currentColor" aria-hidden="true"><path d="M3.9 7h1.9c.4 0 .7-.2.7-.5s-.3-.4-.7-.4H4.1V4.9h1.5c.4 0 .7-.1.7-.4S6 4 5.6 4H4.1V2.9h1.7c.4 0 .7-.2.7-.5 0-.2-.3-.4-.7-.4H3.9c-.6 0-.9.3-.9.7v3.7c0 .3.3.6.9.6M1.6 0h5.8C8.5 0 9 .5 9 1.6v5.9C9 8.5 8.5 9 7.4 9H1.6C.5 9 0 8.5 0 7.4V1.6C0 .5.5 0 1.6 0"/></svg></span>`;
      const amShuffleSvg = `<svg width="16" height="13" viewBox="0 0 18 14" fill="currentColor" aria-hidden="true"><path d="M.012 10.903c0 .43.333.732.79.732H2.54c1.272 0 2.019-.37 2.89-1.397l1.79-2.13 1.767 2.093c.894 1.065 1.737 1.434 3.009 1.434h1.478v1.782c0 .355.214.562.57.562.162 0 .31-.06.435-.155l2.898-2.418c.281-.23.281-.584 0-.828L14.48 8.161a.67.67 0 0 0-.436-.156c-.355 0-.569.2-.569.562v1.597H12.04c-.872 0-1.442-.288-2.07-1.042L8.166 6.985l1.811-2.144c.643-.761 1.161-1.035 2.019-1.035h1.478v1.627c0 .355.214.562.57.562.162 0 .31-.06.435-.156l2.898-2.417c.281-.23.281-.584 0-.828L14.48.177a.67.67 0 0 0-.436-.156c-.355 0-.569.2-.569.562v1.745h-1.471c-1.316 0-2.122.362-3.06 1.486L7.22 5.862l-1.79-2.13c-.87-1.027-1.67-1.397-2.933-1.397H.803c-.458 0-.791.303-.791.732s.333.74.79.74h1.635c.828 0 1.404.288 2.04 1.042l1.797 2.136-1.797 2.137c-.636.754-1.168 1.042-1.988 1.042H.803c-.458 0-.791.31-.791.74Z"/></svg>`;
      const amAddSvg = `<svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path fill-rule="nonzero" d="M.784 5.784h3.432v3.432c0 .43.354.784.784.784s.784-.354.784-.784V5.784h3.432a.784.784 0 1 0 0-1.568H5.784V.784A.79.79 0 0 0 5 0a.79.79 0 0 0-.784.784v3.432H.784a.784.784 0 1 0 0 1.568"/></svg>`;
      const amMoreSvg = `<svg width="22" height="22" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>`;
      const amPopDotSvg = `<svg width="6" height="6" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M31.948 61.587c16.185 0 29.587-13.43 29.587-29.587 0-16.186-13.43-29.587-29.616-29.587C15.762 2.413 2.36 15.814 2.36 32c0 16.157 13.43 29.587 29.587 29.587Z"/></svg>`;
      const amCloseSvg = `<svg width="14" height="14" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M1.2 18C.6 18 0 17.5 0 16.8c0-.4.1-.6.4-.8l7-7-7-7c-.3-.2-.4-.5-.4-.8C0 .5.6 0 1.2 0c.3 0 .6.1.8.3l7 7 7-7c.2-.2.5-.3.8-.3.6 0 1.2.5 1.2 1.2 0 .3-.1.6-.4.8l-7 7 7 7c.2.2.4.5.4.8 0 .7-.6 1.2-1.2 1.2-.3 0-.6-.1-.8-.3l-7-7-7 7c-.2.1-.5.3-.8.3"/></svg>`;
      const amChevronSvg = `<svg class="am-header-chevron" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M19.817 61.863c1.48 0 2.672-.515 3.702-1.546l24.243-23.63c1.352-1.385 1.996-2.737 2.028-4.443 0-1.674-.644-3.09-2.028-4.443L23.519 4.138c-1.03-.998-2.253-1.513-3.702-1.513-2.994 0-5.409 2.382-5.409 5.344 0 1.481.612 2.833 1.739 3.96l20.99 20.347-20.99 20.283c-1.127 1.126-1.739 2.478-1.739 3.96 0 2.93 2.415 5.344 5.409 5.344"/></svg>`;

      // Apply 1:1 Apple Music Full-Page Artwork Tinted Canvas
      applyPageThemeColor(artUrl, attr.keyColor || attr.artwork?.bgColor || null, {
        albumCanvas: true,
        secondaryHex: attr.artwork?.textColor2 || attr.artwork?.textColor3 || null
      });

      // Render 1:1 Apple Music Album Header (238x238 art, 26px title + E, 26px artist links, 12px meta, 3-line editorial note + MORE, 36px glass Shuffle + 130x36 white Play + 36px glass +)
      albumHeader.className = `am-album-header am-album-header-am${videoUrl ? ' am-album-has-animated-hero' : ''}`;
      albumHeader.innerHTML = `
        <div class="am-album-mobile-nav-bar">
          <button type="button" class="am-album-mob-nav-btn back-btn" id="album-mob-back-btn" title="Back" aria-label="Back">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </button>
          <div class="am-album-mob-nav-right">
            <button type="button" class="am-album-mob-nav-btn share-btn" id="album-mob-share-btn" title="Share" aria-label="Share">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg>
            </button>
            <button type="button" class="am-album-mob-nav-btn more-btn" id="album-mob-more-btn" title="More" aria-label="More">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="12" r="2"/></svg>
            </button>
          </div>
        </div>
        <div class="am-album-art-container am-album-art-am">
          ${videoUrl ? `<video src="${cleanMediaUrl(videoUrl)}" crossorigin="anonymous" autoplay loop muted playsinline poster="${cleanArtworkUrl(artUrl, 900, 900)}" class="am-album-cover am-album-animated-video"></video>` : `<img src="${cleanArtworkUrl(artUrl, 600, 600)}" referrerpolicy="no-referrer" class="am-album-cover" onerror="this.src='favicon.svg'">`}
        </div>
        <div class="am-album-details am-album-details-am">
          <div class="am-album-headings-am">
            <h1 class="am-album-title am-album-title-am">${escapeHTML(albumDisplayName)}${isAlbumExplicit ? ` ${explicitBadgeSvg}` : ''}</h1>
            <div class="am-album-artist am-album-artist-am">${artistLinksHTML}</div>
            <div class="am-album-meta am-album-meta-am">
              <span>${escapeHTML(genre)}${year ? ` · ${year}` : ''}</span>
              ${traitBadges.length ? `<span class="am-album-meta-badges">${traitBadges.join('')}</span>` : ''}
            </div>
          </div>
          ${editorialReviewClean ? `
            <div class="am-album-editorial-inline" id="album-editorial-inline">
              <p class="am-album-editorial-text" dir="auto">${editorialTagline ? `<strong>${escapeHTML(editorialTagline)}</strong> ` : ''}${sanitizeEditorialHTML(editorialReviewRaw)}</p>
              <button type="button" class="am-album-editorial-more-btn" id="album-editorial-more-btn">${t('btn_more') || 'MORE'}</button>
            </div>
          ` : ''}
          <div class="am-album-actions am-album-actions-am">
            <button type="button" class="am-album-glass-circle-btn" id="album-shuffle-btn" title="Shuffle" aria-label="Shuffle">
              ${amShuffleSvg}
            </button>
            <button type="button" class="am-album-play-pill-btn" id="album-play-btn">
              <svg viewBox="0 0 16 16" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="m4.4 15.14 10.386-6.096c.842-.459.794-1.64 0-2.097L4.401.85c-.87-.53-2-.12-2 .82v12.625c0 .966 1.06 1.4 2 .844z"/></svg>
              <span>Play</span>
            </button>
            <button type="button" class="am-album-glass-circle-btn ${inLib ? 'is-in-lib' : ''}" id="album-add-lib-btn" title="${inLib ? t('ctx_in_library') : t('ctx_add_library')}" aria-label="${inLib ? t('ctx_in_library') : t('ctx_add_library')}">
              <span id="album-lib-icon">${inLib ? '✓' : amAddSvg}</span>
            </button>
            <button type="button" class="am-album-glass-circle-btn ${isPinned(albumId, 'album') ? 'is-pinned' : ''}" id="album-pin-btn" title="${isPinned(albumId, 'album') ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}" aria-label="${t('ctx_pin') || 'Pin'}">
              ${PIN_ICON_SVG}
            </button>
          </div>
        </div>
      `;

      // Wire clickable artist links
      albumHeader.querySelectorAll('.am-album-artist-link').forEach(link => {
        link.onclick = (e) => {
          e.preventDefault();
          const aId = link.dataset.artistId || link.dataset.artistName;
          const aName = link.dataset.artistName || artistName;
          if (aId || aName) showArtistView(aId, aName);
        };
      });

      // Dispose any previous album animated hero progressive blur instance
      if (typeof window.__waveAlbumBlurCleanup === 'function') {
        try { window.__waveAlbumBlurCleanup(); } catch {}
        window.__waveAlbumBlurCleanup = null;
      }

      // Wire animated cover art HLS stream + WebGL2 ProgressiveBlur on mobile fullscreen hero
      if (videoUrl) {
        const albumVideoEl = albumHeader.querySelector('.am-album-animated-video');
        if (albumVideoEl) {
          playHlsStream(albumVideoEl, cleanMediaUrl(videoUrl), { autoplay: true, isMuted: true, loop: true });
          const albumPosterUrl = cleanArtworkUrl(artUrl, 900, 900);
          window.__waveAlbumBlurCleanup = mountHeroVideoProgressiveBlur(albumHeader, albumVideoEl, albumPosterUrl);
        }
      }

      // Wire Mobile Album Navigation Buttons (Back, Share, More)
      const albumMobBackBtn = albumHeader.querySelector('#album-mob-back-btn');
      if (albumMobBackBtn) {
        albumMobBackBtn.onclick = (e) => {
          e.stopPropagation();
          if (window.history.length > 1) {
            window.history.back();
          } else {
            switchPage('listen');
          }
        };
      }

      const albumMobShareBtn = albumHeader.querySelector('#album-mob-share-btn');
      if (albumMobShareBtn) {
        albumMobShareBtn.onclick = (e) => {
          e.stopPropagation();
          shareEntity({
            title: `${albumDisplayName} - ${artistName}`,
            text: `Listen to "${albumDisplayName}" by ${artistName} on LyricsFlow`,
            url: `/album/${toSlug(albumDisplayName)}/${encodeURIComponent(albumId)}`
          });
        };
      }

      const albumMobMoreBtn = albumHeader.querySelector('#album-mob-more-btn');
      if (albumMobMoreBtn) {
        albumMobMoreBtn.onclick = (e) => {
          e.stopPropagation();
          const moreNotes = document.getElementById('album-editorial-more-btn');
          if (moreNotes) {
            moreNotes.click();
          } else {
            shareEntity({
              title: `${albumDisplayName} - ${artistName}`,
              text: `Listen to "${albumDisplayName}" by ${artistName} on LyricsFlow`,
              url: `/album/${toSlug(albumDisplayName)}/${encodeURIComponent(albumId)}`
            });
          }
        };
      }

      // Wire Editorial Notes MORE modal (Apple Music 691px dark sheet)
      const moreNotesBtn = document.getElementById('album-editorial-more-btn');
      if (moreNotesBtn && editorialReviewClean) {
        moreNotesBtn.onclick = () => {
          let sheet = document.getElementById('am-album-notes-sheet');
          if (!sheet) {
            sheet = document.createElement('div');
            sheet.id = 'am-album-notes-sheet';
            sheet.className = 'am-about-sheet-backdrop hidden';
            document.body.appendChild(sheet);
          }
          const paragraphs = editorialReviewRaw
            .replace(/<\/p>/gi, '\n\n')
            .replace(/<p[^>]*>/gi, '')
            .replace(/<br\s*\/?>/gi, '\n')
            .split(/\n{2,}/)
            .map(p => p.trim())
            .filter(Boolean)
            .map(p => `<p dir="auto">${sanitizeEditorialHTML(p)}</p>`)
            .join('');
          const subLine = [artistName, year].filter(Boolean).join(' · ');
          sheet.innerHTML = `
            <div class="am-notes-modal-card" role="dialog" aria-modal="true" aria-label="${escapeHTML(albumDisplayName)}">
              <button class="am-notes-modal-close-btn" id="close-album-notes-btn" aria-label="${t('profile_close') || 'Close'}">${amCloseSvg}</button>
              <div class="am-notes-modal-header">
                <h1 class="am-notes-modal-title">${escapeHTML(albumDisplayName)}</h1>
                ${subLine ? `<h2 class="am-notes-modal-sub">${escapeHTML(subLine)}</h2>` : ''}
              </div>
              <div class="am-notes-modal-body">${paragraphs}</div>
            </div>
          `;
          sheet.classList.remove('hidden');
          sheet.style.display = 'flex';
          const closeModal = () => {
            sheet.classList.add('hidden');
            sheet.style.display = 'none';
          };
          sheet.querySelector('#close-album-notes-btn').onclick = closeModal;
          sheet.onclick = (ev) => { if (ev.target === sheet) closeModal(); };
        };
      }

      const addLibBtn = document.getElementById('album-add-lib-btn');
      if (addLibBtn) {
        addLibBtn.onclick = () => {
          const iconEl = document.getElementById('album-lib-icon');
          if (isAlbumInLibrary(albumId)) {
            removeAlbumFromLibrary(albumId);
            addLibBtn.classList.remove('is-in-lib');
            if (iconEl) iconEl.innerHTML = amAddSvg;
            showToast({ message: t('ctx_removed_from_lib') });
          } else {
            addAlbumToLibrary({ id: albumId, name: attr.name, artistName, artUrl, releaseDate: attr.releaseDate });
            addLibBtn.classList.add('is-in-lib');
            if (iconEl) iconEl.textContent = '✓';
            showToast({ message: t('ctx_added_to_lib') });
          }
        };
      }

      const albumPinBtn = document.getElementById('album-pin-btn');
      if (albumPinBtn) {
        albumPinBtn.onclick = () => {
          const nowPinned = togglePinItem({
            id: albumId,
            type: 'album',
            name: attr.name || albumName,
            artist: artistName,
            albumId,
            artUrl
          });
          albumPinBtn.classList.toggle('is-pinned', nowPinned);
          albumPinBtn.title = nowPinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin');
          showToast({ message: nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_unpinned') || 'Unpinned') });
        };
      }

      // Extract tracks from parsedAmpAlbum, parsed_tracks, or relationships.tracks.data
      const relTracks = Array.isArray(albumObj.relationships?.tracks)
        ? albumObj.relationships.tracks
        : (albumObj.relationships?.tracks?.data || []);

      const tracks = (data.parsed_tracks && data.parsed_tracks.length > 0)
        ? data.parsed_tracks.map((tItem, idx) => ({
          id: tItem.id,
          name: tItem.title || tItem.name,
          artistName: tItem.artist || tItem.artistName || artistName,
          discNumber: tItem.discNumber || tItem.disc_number || 1,
          trackNumber: tItem.track_number || tItem.trackNumber || (idx + 1),
          durationInMillis: tItem.duration_ms || tItem.durationInMillis,
          is_explicit: Boolean(tItem.is_explicit),
          isPopular: Boolean(tItem.isPopular)
        }))
        : relTracks.map((tItem, idx) => {
          const ta = tItem.attributes || tItem || {};
          return {
            id: tItem.id,
            name: ta.name,
            artistName: ta.artistName || artistName,
            discNumber: ta.discNumber || 1,
            trackNumber: ta.trackNumber || (idx + 1),
            durationInMillis: ta.durationInMillis,
            is_explicit: ta.contentRating === 'explicit',
            isPopular: Boolean(ta.isPopular || (typeof ta.popularity === 'number' && ta.popularity >= 0.7))
          };
        });

      await localizeEntityListInPlace('songs', tracks, API_BASE);

      // Determine if tracks should use 2-line layout (collaborative / multi-artist album like Watch the Throne)
      const normAlbumArtist = artistName.toLowerCase().trim();
      const hasMultiArtistTracks = tracks.some(tr => {
        const ta = (tr.artistName || '').toLowerCase().trim();
        return ta && normAlbumArtist && ta !== normAlbumArtist;
      }) || artistLinksList.length > 1;

      // Determine multi-disc structure (like MBDTF Disc 1 / Disc 2)
      const discNumbers = [...new Set(tracks.map(tr => tr.discNumber || 1))].sort((a, b) => a - b);
      const isMultiDisc = discNumbers.length > 1;

      const renderTrackRow = (tItem, idx) => `
        <div class="am-track-row am-track-row-am ${hasMultiArtistTracks ? 'is-two-line' : ''} animate-fade" data-id="${tItem.id}" data-index="${idx}">
          <div class="am-track-pop-dot">${tItem.isPopular ? amPopDotSvg : ''}</div>
          <div class="am-track-num am-track-num-am">${tItem.trackNumber || idx + 1}</div>
          <div class="am-track-title ${hasMultiArtistTracks ? 'am-track-title-stack' : ''}">
            <div class="am-track-title-main">
              <span class="am-track-title-link" data-id="${tItem.id}" data-title="${escapeHTML(tItem.name || 'Song')}">${escapeHTML(tItem.name || 'Unknown')}</span>
              ${tItem.is_explicit ? explicitBadgeSvg : ''}
            </div>
            ${hasMultiArtistTracks && tItem.artistName ? `<div class="am-track-artist-sub am-track-artist-sub-am">${escapeHTML(tItem.artistName)}</div>` : ''}
          </div>
          <div class="am-track-duration am-track-duration-am">${formatDuration(tItem.durationInMillis)}</div>
          <button type="button" class="am-song-more-btn am-song-more-btn-am" data-id="${tItem.id}" aria-label="More">${amMoreSvg}</button>
        </div>
      `;

      if (isMultiDisc) {
        albumTracksGrid.innerHTML = discNumbers.map(discNum => {
          const discRows = tracks
            .map((tr, idx) => ({ tr, idx }))
            .filter(({ tr }) => (tr.discNumber || 1) === discNum)
            .map(({ tr, idx }) => renderTrackRow(tr, idx))
            .join('');
          return `<div class="am-album-disc-header">Disc ${discNum}</div>${discRows}`;
        }).join('');
      } else {
        albumTracksGrid.innerHTML = tracks.map((tItem, idx) => renderTrackRow(tItem, idx)).join('');
      }

      // Title link click: open song view (/song/songid)
      albumTracksGrid.querySelectorAll('.am-track-title-link').forEach(link => {
        link.onclick = (e) => {
          e.stopPropagation();
          showSongView(link.dataset.id, link.dataset.title);
        };
      });

      const buildAlbumQueue = (list) => list.map(tItem => ({
        id: tItem.id,
        title: tItem.name,
        artist: tItem.artistName || artistName,
        album: attr.name,
        artUrl: artUrl,
        previewUrl: `${API_BASE}/stream?song=${tItem.id}&l=en-US`,
        durationMs: tItem.durationInMillis || 180000,
        is_explicit: Boolean(tItem.is_explicit || tItem.contentRating === 'explicit')
      }));

      const startAlbumPlayback = async (orderedTracks) => {
        if (!orderedTracks.length) return;
        const first = orderedTracks[0];
        const albumQueue = buildAlbumQueue(orderedTracks);
        await loadRemoteTrack({
          trackId: first.id,
          trackName: first.name,
          artistName: first.artistName || artistName,
          collectionName: attr.name,
          albumId: albumId,
          artistId: artistId,
          artworkUrl100: artUrl,
          durationMs: first.durationInMillis,
          is_explicit: Boolean(first.is_explicit || first.contentRating === 'explicit')
        }, albumQueue);

        if (orderedTracks.length > 1) {
          (async () => {
            try {
              const { addTrackToQueue } = await import('./router.js');
              for (let i = 1; i < orderedTracks.length; i++) {
                const tr = orderedTracks[i];
                await addTrackToQueue(null, {
                  name: tr.name,
                  artist: tr.artistName || artistName,
                  album: attr.name,
                  artUrl: artUrl,
                  type: 'audio/mp4',
                  ttml: '__AUTO_FETCH__',
                  amTrackId: tr.id,
                  is_explicit: Boolean(tr.is_explicit || tr.contentRating === 'explicit')
                });
              }
            } catch (_) { }
          })();
        }
      };

      const playAlbumBtn = document.getElementById('album-play-btn');
      if (playAlbumBtn && tracks.length > 0) {
        playAlbumBtn.onclick = () => startAlbumPlayback(tracks);
      }

      const shuffleAlbumBtn = document.getElementById('album-shuffle-btn');
      if (shuffleAlbumBtn && tracks.length > 0) {
        shuffleAlbumBtn.onclick = () => {
          const shuffled = [...tracks].sort(() => Math.random() - 0.5);
          startAlbumPlayback(shuffled);
        };
      }

      // Track clicks: play full song with contextual album queue
      albumTracksGrid.querySelectorAll('.am-track-row').forEach(row => {
        row.onclick = (e) => {
          if (e.target.closest('.am-track-title-link')) return;
          const id = row.dataset.id;
          const idx = parseInt(row.dataset.index, 10);
          const tItem = tracks[idx] || tracks.find(x => x.id === id);

          if (e.target.closest('.am-song-more-btn')) {
            e.stopPropagation();
            showContextMenu(e, {
              trackId: id,
              trackName: tItem?.name,
              artistName: tItem?.artistName || artistName,
              collectionName: attr.name,
              albumId: albumId,
              artistId: artistId,
              artworkUrl100: artUrl
            });
            return;
          }

          syncUrl(`/album/${albumSlug}/${albumId}`, `i=${id}`);
          queueContextualWithSimilar({
            trackId: id,
            trackName: tItem?.name,
            artistName: tItem?.artistName || artistName,
            collectionName: attr.name,
            albumId: albumId,
            artistId: artistId,
            artworkUrl100: artUrl,
            durationMs: tItem?.durationInMillis,
            is_explicit: Boolean(tItem?.is_explicit || tItem?.contentRating === 'explicit')
          }, buildAlbumQueue(tracks), idx);
        };
      });

      if (targetTrackId) {
        const foundTrack = tracks.find(t => String(t.id) === String(targetTrackId));
        if (foundTrack) {
          loadRemoteTrack({
            trackId: foundTrack.id,
            trackName: foundTrack.name,
            artistName: foundTrack.artistName || artistName,
            collectionName: attr.name,
            albumId: albumId,
            artistId: artistId,
            artworkUrl100: artUrl,
            durationMs: foundTrack.durationInMillis
          });
        }
      }

      // 1:1 Apple Music Album Footer (Full Date, Song Count + Human Duration, Copyright)
      let footerContainer = document.getElementById('album-footer-info');
      if (!footerContainer) {
        footerContainer = document.createElement('div');
        footerContainer.id = 'album-footer-info';
        footerContainer.className = 'am-album-footer-info am-album-footer-am';
        albumTracksGrid.after(footerContainer);
      } else {
        footerContainer.className = 'am-album-footer-info am-album-footer-am';
      }

      const totalMs = tracks.reduce((acc, tItem) => acc + (tItem.durationInMillis || 0), 0);
      const recordLabelObj = Array.isArray(albumObj.relationships?.['record-labels'])
        ? albumObj.relationships['record-labels'][0]
        : (albumObj.relationships?.['record-labels']?.data?.[0] || data.record_label || {});
      const recordLabelId = recordLabelObj?.id || null;
      const recordLabelName = recordLabelObj?.attributes?.name || recordLabelObj?.name || attr.recordLabel || '';
      const copyrightText = attr.copyright || (recordLabelName ? `℗ ${recordLabelName}` : '');
      const fullDateStr = formatAlbumReleaseDate(attr.releaseDate) || String(year || '');

      const songWord = tracks.length === 1 ? (t('word_song') || 'song') : (t('word_songs') || 'songs');
      footerContainer.innerHTML = `
        <div class="am-tracklist-footer-desc">
          ${fullDateStr ? `<div>${escapeHTML(fullDateStr)}</div>` : ''}
          <div>${tracks.length} ${escapeHTML(songWord)}, ${escapeHTML(formatAlbumTotalDuration(totalMs))}</div>
          ${copyrightText ? `<div>${escapeHTML(copyrightText)}</div>` : ''}
        </div>
        ${recordLabelName ? `
          <div class="am-tracklist-footer-label-section">
            <h2 class="am-tracklist-footer-label-heading">${t('label_record_label') || 'RECORD LABEL'}</h2>
            ${recordLabelId ? `
            <a href="javascript:void(0)" id="album-record-label-link" data-id="${escapeHTML(String(recordLabelId))}" class="am-tracklist-footer-label-link">
              <span>${escapeHTML(recordLabelName)}</span>
              <span class="am-svg-icon am-tracklist-footer-chevron" style="--svg-url: url('/svg/chevron-thin.svg')" aria-hidden="true"></span>
            </a>
            ` : `<span class="am-tracklist-footer-label-link" style="cursor:default;pointer-events:none;">${escapeHTML(recordLabelName)}</span>`}
          </div>
        ` : ''}
      `;

      const rlLink = document.getElementById('album-record-label-link');
      if (rlLink && recordLabelId) {
        rlLink.onclick = (e) => {
          e.preventDefault();
          showRecordLabelView(recordLabelId, recordLabelName);
        };
      }

      // 1:1 Apple Music Darker Alternate Bottom Shelves (Other Versions, Music Videos, More by Artist, Featured On, You Might Also Like)
      const getViewItems = (viewName) => {
        const v = albumObj.views?.[viewName];
        if (Array.isArray(v)) return v;
        if (Array.isArray(v?.data)) return v.data;
        return [];
      };

      const otherVersions = getViewItems('other-versions').filter(x => String(x?.id) !== String(albumId));
      const relVideosRaw = Array.isArray(albumObj.relationships?.['music-videos'])
        ? albumObj.relationships['music-videos']
        : (albumObj.relationships?.['music-videos']?.data || []);
      const musicVideos = [...relVideosRaw, ...getViewItems('related-videos')]
        .filter((v, idx, arr) => v?.id && arr.findIndex(x => x.id === v.id) === idx);
      const featuredOnPlaylists = getViewItems('appears-on');
      const relatedAlbums = getViewItems('related-albums').filter(x => String(x?.id) !== String(albumId));
      const moreByViewAlbums = getViewItems('more-by-artist').filter(x => String(x?.id) !== String(albumId));

      const renderShelfAlbumCard = (alb, subMode = 'year') => {
        const aAttr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(aAttr.artwork?.url || aAttr.artworkUrl100, 360, 360);
        const y = aAttr.releaseDate ? new Date(aAttr.releaseDate).getFullYear() : '';
        const isExp = aAttr.contentRating === 'explicit';
        const sub = subMode === 'artist' ? (aAttr.artistName || '') : (y || aAttr.artistName || '');
        return `
          <div class="am-standard-media-card am-am-card animate-fade" data-card-type="album" data-id="${alb.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(aAttr.name || aAttr.collectionName || '')}</span>
              ${isExp ? explicitBadgeSvg : ''}
            </div>
            <div class="am-media-card-sub">${escapeHTML(String(sub))}</div>
          </div>
        `;
      };

      const renderShelfPlaylistCard = (pl) => {
        const pAttr = pl.attributes || pl || {};
        const art = cleanArtworkUrl(pAttr.artwork?.url, 360, 360);
        return `
          <div class="am-standard-media-card am-am-card am-playlist-card animate-fade" data-card-type="playlist" data-id="${pl.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(pAttr.name || '')}</span>
            </div>
            <div class="am-media-card-sub">${escapeHTML(pAttr.curatorName || 'Apple Music')}</div>
          </div>
        `;
      };

      const renderShelfVideoCard = (vid) => {
        const vAttr = vid.attributes || vid || {};
        const art = cleanArtworkUrl(vAttr.artwork?.url, 600, 338);
        return `
          <div class="am-standard-media-card am-video-card-item am-am-video-card animate-fade" data-card-type="video" data-id="${vid.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(vAttr.name || '')}</span>
              ${vAttr.contentRating === 'explicit' ? explicitBadgeSvg : ''}
            </div>
            <div class="am-media-card-sub">${escapeHTML(vAttr.artistName || artistName)}</div>
          </div>
        `;
      };

      const buildShelfSection = (id, title, cardsHTML) => `
        <div class="am-search-section am-album-shelf-sec" id="${id}">
          <div class="am-section-header-row">
            <h3 class="am-search-section-title am-has-chevron"><span>${title}</span>${amChevronSvg}</h3>
          </div>
          <div class="am-cards-horizontal-scroll" id="${id}-grid">${cardsHTML}</div>
        </div>
      `;

      const shelvesWrapper = document.createElement('div');
      shelvesWrapper.id = 'album-alternate-shelves';
      shelvesWrapper.className = 'am-album-alternate-shelves';

      let shelvesHTML = '';
      if (otherVersions.length > 0) {
        shelvesHTML += buildShelfSection('album-other-versions', 'Other Versions', otherVersions.map(a => renderShelfAlbumCard(a, 'year')).join(''));
      }
      if (musicVideos.length > 0) {
        shelvesHTML += buildShelfSection('album-music-videos', 'Music Videos', musicVideos.map(renderShelfVideoCard).join(''));
      }
      shelvesHTML += buildShelfSection(
        'album-more-by-section',
        t('album_more_by', { artist: escapeHTML(artistLinksList[0]?.name || artistName) }),
        moreByViewAlbums.length > 0
          ? moreByViewAlbums.map(a => renderShelfAlbumCard(a, 'year')).join('')
          : `<div class="am-loading-msg">${t('loading')}</div>`
      );
      if (featuredOnPlaylists.length > 0) {
        shelvesHTML += buildShelfSection('album-featured-on', 'Featured On', featuredOnPlaylists.map(renderShelfPlaylistCard).join(''));
      }
      if (relatedAlbums.length > 0) {
        shelvesHTML += buildShelfSection('album-related', 'You Might Also Like', relatedAlbums.map(a => renderShelfAlbumCard(a, 'artist')).join(''));
      }

      shelvesWrapper.innerHTML = shelvesHTML;
      footerContainer.after(shelvesWrapper);

      // Wire clicks across all album shelves
      shelvesWrapper.querySelectorAll('[data-card-type="album"]').forEach(card => {
        card.onclick = () => showAlbumView(card.dataset.id, card.querySelector('.am-media-card-title')?.textContent || '');
      });
      shelvesWrapper.querySelectorAll('[data-card-type="playlist"]').forEach(card => {
        card.onclick = () => showRemotePlaylistView(card.dataset.id, card.querySelector('.am-media-card-title')?.textContent || '');
      });
      shelvesWrapper.querySelectorAll('[data-card-type="video"]').forEach(card => {
        card.onclick = () => playMusicVideo(card.dataset.id, card.querySelector('.am-media-card-title')?.textContent || '', card.querySelector('.am-media-card-sub')?.textContent || artistName);
      });

      // Fallback fetch for "More by {artist}" if not already populated by compound view
      if (moreByViewAlbums.length === 0) {
        fetchArtistOtherAlbums(artistId, artistLinksList[0]?.name || artistName, albumId, 'album-more-by-section-grid');
      }

    } catch (err) {
      console.error(err);
      albumHeader.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  async function fetchArtistOtherAlbums(artistId, artistName, currentAlbumId, gridId = 'album-more-by-grid') {
    const moreGrid = document.getElementById(gridId);
    if (!moreGrid) return;

    try {
      let otherAlbums = [];
      if (artistId && /^\d+$/.test(String(artistId))) {
        try {
          const res = await fetch(`${API_BASE}/artist/albums?artist=${artistId}&limit=100&l=${getCurrentLang()}`);
          if (res.ok) {
            const data = await res.json();
            otherAlbums = data.data || [];
          }
        } catch (e) { }
      }

      if (otherAlbums.length === 0 && artistName) {
        // Fallback to search query for artist name
        try {
          const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(artistName)}&types=albums&limit=25&l=${getCurrentLang()}`);
          if (sRes.ok) {
            const sData = await sRes.json();
            otherAlbums = sData.results?.albums?.data || [];
          }
        } catch (e) { }
      }

      if (otherAlbums.length === 0 && artistId && /^\d+$/.test(String(artistId))) {
        try {
          const lRes = await fetch(`${API_BASE}/itunes/lookup?id=${artistId}&entity=album&limit=25`);
          if (lRes.ok) {
            const lData = await lRes.json();
            const results = lData.results || [];
            otherAlbums = results.filter(r => r.wrapperType === 'collection').map(c => ({
              id: String(c.collectionId),
              type: 'albums',
              attributes: {
                name: c.collectionName,
                artistName: c.artistName,
                releaseDate: c.releaseDate,
                artwork: { url: c.artworkUrl100 }
              }
            }));
          }
        } catch (e) { }
      }

      // Filter out current album and randomize
      const filtered = otherAlbums.filter(a => String(a.id) !== String(currentAlbumId));
      const randomized = filtered.sort(() => 0.5 - Math.random()).slice(0, 15);

      if (randomized.length === 0) {
        moreGrid.innerHTML = `<p class="am-empty-msg">${t('empty_other_albums')}</p>`;
        return;
      }

      moreGrid.innerHTML = randomized.map(alb => {
        const attr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(attr.artwork?.url || attr.artworkUrl100, 300, 300);
        const y = attr.releaseDate ? new Date(attr.releaseDate).getFullYear() : '';
        return `
          <div class="am-standard-media-card animate-fade" data-id="${alb.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title">${escapeHTML(attr.name || attr.collectionName || '')}</div>
            <div class="am-media-card-sub">${escapeHTML(y || t('badge_album'))}</div>
          </div>
        `;
      }).join('');

      moreGrid.querySelectorAll('.am-standard-media-card').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          showAlbumView(card.dataset.id, title);
        };
      });

    } catch (e) {
      moreGrid.innerHTML = `<p class="am-empty-msg">${t('empty_other_albums')}</p>`;
    }
  }

  // ── Artist View with Apple Music Catalog Compound Request, Dynamic Hero (Video vs Centered Avatar) & Shelves ──
  async function openArtistView(artistId, artistName) {
    if (searchBarWrapper) searchBarWrapper.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.remove('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');

    artistViewContent.innerHTML = `<div class="am-loading-msg">${t('loading_artist_profile')}</div>`;

    try {
      let attr = {};
      let albums = [];
      let songs = [];
      let resolvedArtistId = artistId;

      const isNumericId = /^\d+$/.test(String(artistId || '').trim());

      // If artistId is not numeric (or missing), search for artist to get proper artist ID & artwork
      if (!isNumericId && (artistName || artistId)) {
        const query = artistName || artistId;
        try {
          const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(query)}&types=artists&limit=5&l=${getCurrentLang()}`);
          if (sRes.ok) {
            const sData = await sRes.json();
            const foundArt = sData.results?.artists?.data?.[0] || sData.results?.top?.data?.find(x => x.type === 'artists');
            if (foundArt) {
              resolvedArtistId = foundArt.id;
              if (foundArt.attributes) attr = { ...foundArt.attributes };
            }
          }
        } catch (e) { }
      }

      let artistViews = {};
      let artistRels = {};
      let rawResources = {};
      let canvasShelvesCollections = {};

      // 1. Fetch using Apple Music Catalog API compound endpoint
      if (resolvedArtistId && /^\d+$/.test(String(resolvedArtistId))) {
        const langCode = isArabicLocaleActive() ? 'ar' : (getCurrentLang() === 'ru' ? 'ru' : 'en-GB');
        const catalogUrl = `${API_BASE}/v1/catalog/kz/artists/${resolvedArtistId}?art[url]=c,f&extend=artistBio,bornOrFormed,origin,editorialArtwork,editorialVideo,extendedAssetUrls,hasBiographyContent,hero,keyColor,plainEditorialNotes,seoDescription,seoTitle&extend[canvas-shelves-header]=badge&extend[concerts]=tickets&filter[canvas-shelves-collection.contents.type]=albums,apple-curators,artists,concerts,music-movies,music-videos,playlists,songs,stations,uploaded-videos,venues&format[resources]=map&include=canvas,default-playable-content&include[canvas-shelves-collection]=contents&include[canvas-shelves-group]=children&include[concerts]=artists,venues&include[songs]=albums&l=${langCode}&limit[canvas-shelves-collection:contents]=12&limit[canvas-shelves-collection:contents{displayStyle}]=artist-featured-track-lockup:24&omit[resource]=autos&platform=web&relate[canvas-shelves-collection]=see-all`;

        try {
          const catRes = await fetch(catalogUrl);
          if (catRes.ok) {
            const catData = await catRes.json();
            await localizeAmpResponseInPlace(catData, API_BASE);
            rawResources = catData.resources || {};
            const artObj = rawResources.artists?.[String(resolvedArtistId)] ||
              (catData.data && catData.data[0] ? rawResources.artists?.[catData.data[0].id] : null);
            if (artObj?.attributes) {
              attr = { ...attr, ...artObj.attributes };
            }
            if (artObj?.relationships) {
              artistRels = { ...artObj.relationships };
            }

            // Normalise songs and albums from resources
            if (rawResources.songs) {
              songs = Object.values(rawResources.songs);
            }
            if (rawResources.albums) {
              albums = Object.values(rawResources.albums);
            }
            if (rawResources['canvas-shelves-collection']) {
              canvasShelvesCollections = rawResources['canvas-shelves-collection'];
            }
          }
        } catch (e) {
          console.warn("[Artist Fetch] Catalog compound endpoint error:", e);
        }

        // Secondary fallback to standard artist endpoint if still needed
        if (!attr.name || (songs.length === 0 && albums.length === 0)) {
          try {
            const artistApiUrl = `${API_BASE}/artist?id=${resolvedArtistId}&storefront=us&l=${getCurrentLang()}&include=albums,music-videos,playlists,station&views=top-songs,full-albums,singles-eps,featured-playlists,latest-release,appears-on-albums,similar-artists&extend=editorialArtwork,editorialVideo,editorialNotes`;
            const res = await fetch(artistApiUrl);
            if (res.ok) {
              const data = await res.json();
              const found = Array.isArray(data.data) ? data.data[0] : (data.data || data);
              if (found?.attributes) attr = { ...attr, ...found.attributes };
              artistViews = found?.views || data.views || {};
              if (!artistRels.albums) artistRels = found?.relationships || data.relationships || {};
              if (songs.length === 0 && artistViews['top-songs']?.data?.length > 0) {
                songs = artistViews['top-songs'].data;
              }
              if (albums.length === 0) {
                if (artistViews['full-albums']?.data?.length > 0) albums = artistViews['full-albums'].data;
                else if (artistRels.albums?.data?.length > 0) albums = artistRels.albums.data;
              }
            }
          } catch (e) { }
        }
      }

      const displayName = attr.name || artistName || (isNumericId ? '' : artistId) || 'Artist';

      if (resolvedArtistId) {
        syncUrl(`/artist/${toSlug(displayName)}/${resolvedArtistId}`, '', true);
      }

      // If artwork is missing, search by artist name to retrieve artwork
      if (!attr.artwork?.url && displayName) {
        try {
          const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(displayName)}&types=artists&limit=5&l=${getCurrentLang()}`);
          if (sRes.ok) {
            const sData = await sRes.json();
            const foundArt = sData.results?.artists?.data?.[0] || sData.results?.top?.data?.find(x => x.type === 'artists');
            if (foundArt?.attributes?.artwork) {
              attr.artwork = foundArt.attributes.artwork;
              if (!resolvedArtistId) resolvedArtistId = foundArt.id;
            }
          }
        } catch (e) { }
      }

      // Supplementary Discography fetch to guarantee all albums are retrieved (up to 100)
      if (resolvedArtistId && /^\d+$/.test(String(resolvedArtistId))) {
        try {
          const dRes = await fetch(`${API_BASE}/artist/albums?artist=${resolvedArtistId}&limit=100&l=${getCurrentLang()}`);
          if (dRes.ok) {
            const dData = await dRes.json();
            const fetchedAlbs = dData?.data || dData?.results?.albums?.data || [];
            if (fetchedAlbs.length > 0) {
              albums = [...albums, ...fetchedAlbs];
            }
          }
        } catch (e) { }
      }

      // Determine hero video & motion assets
      const edVideo = attr.editorialVideo || {};
      const heroVideoObj = edVideo.motionArtistFullscreen16x9 || edVideo.motionArtistWide16x9 || edVideo.motionArtistSquare1x1 || null;
      const heroVideoUrl = heroVideoObj?.video || null;
      const heroVideoPreview = heroVideoObj?.previewFrame?.url || null;

      // Determine logo trimmed image (preserve natural aspect ratio so sr.webp never clips letters)
      const logoArtwork = attr.editorialArtwork?.musicContentColorLogoTrimmed || null;
      let logoUrl = null;
      if (logoArtwork?.url) {
        const natW = Number(logoArtwork.width) || 600;
        const natH = Number(logoArtwork.height) || 200;
        const targetW = Math.min(800, Math.max(400, natW));
        const targetH = Math.max(60, Math.round(targetW * (natH / natW)));
        logoUrl = cleanLogoUrl(logoArtwork.url, targetW, targetH);
      }

      // Determine artist photo (portrait / identity)
      let heroContentArtwork = null;
      if (Array.isArray(attr.hero)) {
        for (const h of attr.hero) {
          if (Array.isArray(h?.content)) {
            const cArt = h.content[0]?.artwork?.url;
            if (cArt) { heroContentArtwork = cArt; break; }
          }
        }
      }

      let rawArtistPhoto = heroVideoPreview ||
        attr.artwork?.url ||
        heroContentArtwork ||
        attr.editorialArtwork?.storeFlowcase?.url ||
        attr.editorialArtwork?.bannerUber?.url ||
        attr.editorialArtwork?.header?.url;

      if (!rawArtistPhoto && albums.length > 0) {
        rawArtistPhoto = albums[0]?.attributes?.artwork?.url;
      }
      if (!rawArtistPhoto && songs.length > 0) {
        rawArtistPhoto = songs[0]?.attributes?.artwork?.url;
      }
      const artistPhoto = rawArtistPhoto ? cleanArtworkUrl(rawArtistPhoto, 1200, 1200) : '';

      // Dominant / Accent Color (avoid near-white/gray Apple Music bgColor fallbacks)
      const videoBg = heroVideoObj?.previewFrame?.bgColor || '';
      const editorialBg = attr.editorialArtwork?.centeredFullScreenBackgroundImage?.bgColor || attr.editorialArtwork?.bannerUber?.bgColor || '';
      const candidateHex = (videoBg || attr.keyColor || editorialBg || attr.artwork?.bgColor || '').replace(/^#/, '');
      const isNearWhiteOrGray = !candidateHex || /^(f[0-9a-f]f[0-9a-f]f[0-9a-f]|e[0-9a-f]e[0-9a-f]e[0-9a-f])$/i.test(candidateHex);
      const rawHexColor = isNearWhiteOrGray ? '1b1917' : candidateHex;
      const tintColor = rawHexColor.startsWith('#') ? rawHexColor : `#${rawHexColor}`;

      // Resolve releases into Albums vs Singles/EPs
      const allReleasesMap = new Map();
      const addRelease = (item) => {
        if (!item || !item.id) return;
        const idStr = String(item.id);
        if (!allReleasesMap.has(idStr)) {
          allReleasesMap.set(idStr, item);
        }
      };

      // Extract from canvas-shelves-collection if available
      let shelfAlbums = [];
      let shelfSingles = [];
      let shelfEssentials = [];
      let shelfLive = [];
      let shelfTopSongs = [];
      let shelfSimilar = [];
      let shelfPlaylists = [];
      let shelfVideos = [];
      let shelfPosts = [];
      let shelfMoreToSee = [];
      let shelfConcerts = [];
      let shelfLatestRelease = null;

      Object.values(canvasShelvesCollections).forEach(shelf => {
        const kind = (shelf.attributes?.kind || '').toUpperCase();
        const shelfId = shelf.id || '';
        const title = (shelf.attributes?.title || '').toLowerCase();
        const cData = shelf.relationships?.contents?.data || [];
        const resolvedItems = cData.map(d => rawResources[d.type]?.[d.id] || d).filter(Boolean);

        if (kind === 'TOP_SONGS' || shelfId.includes('TopSongs')) {
          shelfTopSongs = resolvedItems;
        } else if (kind === 'ALBUMS' || shelfId.includes('Albums')) {
          shelfAlbums = resolvedItems;
        } else if (shelfId.includes('ArtistSingles') || title.includes('singles')) {
          shelfSingles = resolvedItems;
        } else if (kind === 'ESSENTIALS' || shelfId.includes('Essentials')) {
          shelfEssentials = resolvedItems;
        } else if (shelfId.includes('LiveAlbums')) {
          shelfLive = resolvedItems;
        } else if (kind === 'SIMILAR_ARTISTS' || shelfId.includes('SimilarArtists')) {
          shelfSimilar = resolvedItems;
        } else if (kind === 'ARTIST_PLAYLISTS' || shelfId.includes('ArtistPlaylists')) {
          shelfPlaylists = resolvedItems;
        } else if (kind === 'MUSIC_VIDEOS' || shelfId.includes('MusicVideos')) {
          shelfVideos = resolvedItems;
        } else if (kind === 'POSTS' || kind === 'SOCIAL_POSTS' || shelfId.includes('Posts') || title.includes('posts')) {
          shelfPosts = resolvedItems;
        } else if (kind === 'MORE_TO_SEE' || kind === 'MORE_TO_HEAR' || shelfId.includes('MoreToSee') || shelfId.includes('MoreToHear') || title.includes('more to see') || title.includes('more to hear')) {
          shelfMoreToSee = resolvedItems;
        } else if (kind === 'CONCERTS' || shelfId.includes('Concerts') || shelfId.includes('TourDates')) {
          shelfConcerts = resolvedItems;
        } else if (shelfId.includes('LatestReleaseFallback') || shelfId.includes('LatestRelease')) {
          shelfLatestRelease = resolvedItems[0] || null;
        }
      });


      // Upcoming dynamic concerts
      const rawConcertsList = (shelfConcerts.length > 0 ? shelfConcerts : (Object.values(rawResources.concerts || {}) || artistViews['upcoming-concerts']?.data || artistViews.concerts?.data || [])).filter(c => c && (c.attributes || c.name));
      const hasConcerts = rawConcertsList.length > 0;

      if (shelfTopSongs.length > 0) songs = shelfTopSongs;
      if (shelfAlbums.length > 0) shelfAlbums.forEach(addRelease);
      if (shelfSingles.length > 0) shelfSingles.forEach(addRelease);
      (artistViews['full-albums']?.data || []).forEach(addRelease);
      (artistViews['singles-eps']?.data || []).forEach(addRelease);
      (artistRels.albums?.data || []).forEach(addRelease);
      (albums || []).forEach(addRelease);

      const fullAlbums = [];
      const singles = [];
      const compilations = [];
      const appearedOn = [];

      allReleasesMap.forEach(alb => {
        const aAttr = alb.attributes || alb || {};
        const name = (aAttr.name || aAttr.collectionName || '').toLowerCase();
        const artist = (aAttr.artistName || '').toLowerCase();
        const dispArtist = (displayName || '').toLowerCase();
        const trackCount = aAttr.trackCount || 0;
        const isCompilation = aAttr.isCompilation === true ||
          aAttr.isComplete === false ||
          name.includes('compilation') ||
          name.includes('greatest hits') ||
          name.includes('best of') ||
          artist.includes('various artists');
        const isAppeared = artist && dispArtist && !artist.includes(dispArtist) && !dispArtist.includes(artist);

        const isSingle = aAttr.isSingle === true ||
          (trackCount > 0 && trackCount <= 3) ||
          name.includes(' - single') ||
          name.includes(' - ep') ||
          name.includes(' (single)') ||
          name.includes(' (ep)') ||
          name.endsWith(' single') ||
          name.endsWith(' ep');

        if (isAppeared) appearedOn.push(alb);
        else if (isCompilation) compilations.push(alb);
        else if (isSingle) singles.push(alb);
        else fullAlbums.push(alb);
      });

      fullAlbums.sort((a, b) => new Date(b.attributes?.releaseDate || b.releaseDate || 0) - new Date(a.attributes?.releaseDate || a.releaseDate || 0));
      singles.sort((a, b) => new Date(b.attributes?.releaseDate || b.releaseDate || 0) - new Date(a.attributes?.releaseDate || a.releaseDate || 0));
      compilations.sort((a, b) => new Date(b.attributes?.releaseDate || b.releaseDate || 0) - new Date(a.attributes?.releaseDate || a.releaseDate || 0));
      appearedOn.sort((a, b) => new Date(b.attributes?.releaseDate || b.releaseDate || 0) - new Date(a.attributes?.releaseDate || a.releaseDate || 0));

      // Extra collections
      const artistPlaylists = shelfPlaylists.length > 0 ? shelfPlaylists : (artistViews['featured-playlists']?.data || artistRels.playlists?.data || []);
      const artistMusicVideos = shelfVideos.length > 0 ? shelfVideos : (artistRels['music-videos']?.data || (rawResources['music-videos'] ? Object.values(rawResources['music-videos']) : []));
      const artistStation = artistRels.station?.data?.[0] || (rawResources.stations ? Object.values(rawResources.stations)[0] : null);
      const similarArtists = shelfSimilar.length > 0 ? shelfSimilar : (artistViews['similar-artists']?.data || []);

      const inLib = isArtistInLibrary(resolvedArtistId || displayName);

      const bioRaw = attr.artistBio || attr.editorialNotes?.standard || attr.editorialNotes?.short || '';
      const bioText = bioRaw
        ? escapeHTML(bioRaw.replace(/<[^>]*>/g, '')).replace(/&lt;br\s*\/?&gt;/gi, '<br>').replace(/&amp;nbsp;/g, ' ').replace(/\n/g, '<br>')
        : "";

      const genre = attr.genreNames?.[0] || 'Music';

      // Pinned / Latest Release Object
      const latestReleaseObj = shelfLatestRelease ||
        (artistViews?.['latest-release']?.data?.[0]) ||
        (attr.views?.['latest-release']?.data?.[0]) ||
        singles[0] ||
        fullAlbums[0] ||
        null;

      const artistExplicitTag = `<span class="am-explicit-tag am-explicit-am" aria-label="Explicit" title="Explicit"><svg width="11" height="11" viewBox="0 0 9 9" fill="currentColor" aria-hidden="true"><path d="M3.9 7h1.9c.4 0 .7-.2.7-.5s-.3-.4-.7-.4H4.1V4.9h1.5c.4 0 .7-.1.7-.4S6 4 5.6 4H4.1V2.9h1.7c.4 0 .7-.2.7-.5 0-.2-.3-.4-.7-.4H3.9c-.6 0-.9.3-.9.7v3.7c0 .3.3.6.9.6M1.6 0h5.8C8.5 0 9 .5 9 1.6v5.9C9 8.5 8.5 9 7.4 9H1.6C.5 9 0 8.5 0 7.4V1.6C0 .5.5 0 1.6 0"/></svg></span>`;
      const artistAddSvg = `<svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path fill-rule="nonzero" d="M.784 5.784h3.432v3.432c0 .43.354.784.784.784s.784-.354.784-.784V5.784h3.432a.784.784 0 1 0 0-1.568H5.784V.784A.79.79 0 0 0 5 0a.79.79 0 0 0-.784.784v3.432H.784a.784.784 0 1 0 0 1.568"/></svg>`;

      let latestReleaseHTML = '';
      if (latestReleaseObj) {
        const lrAttr = latestReleaseObj.attributes || latestReleaseObj;
        const lrArt = cleanArtworkUrl(lrAttr.artwork?.url || lrAttr.artworkUrl100, 320, 320);
        const lrDate = lrAttr.releaseDate ? formatLocalizedDate(lrAttr.releaseDate) : '';
        const lrTitle = lrAttr.name || lrAttr.collectionName || 'Latest Release';
        const lrCount = lrAttr.trackCount ? (lrAttr.trackCount === 1 ? '1 song' : `${lrAttr.trackCount} songs`) : 'Single';
        const lrExplicit = lrAttr.contentRating === 'explicit';
        const lrInLib = isAlbumInLibrary(latestReleaseObj.id);

        latestReleaseHTML = `
          <div class="am-artist-latest-card am-artist-latest-am" data-id="${latestReleaseObj.id}">
            <img src="${lrArt}" class="am-artist-latest-art" onerror="this.src='favicon.svg'" alt="">
            <div class="am-artist-latest-info">
              <div class="am-artist-latest-date">${escapeHTML(lrDate)}</div>
              <div class="am-artist-latest-title-row">
                <div class="am-artist-latest-title">${escapeHTML(lrTitle)}</div>
                ${lrExplicit ? artistExplicitTag : ''}
              </div>
              <div class="am-artist-latest-count">${escapeHTML(lrCount)}</div>
              <button class="am-artist-latest-add-btn" data-id="${latestReleaseObj.id}" title="Add to Library">
                ${lrInLib ? '✓' : artistAddSvg}
              </button>
            </div>
          </div>
        `;
      }

      // Top 24 Songs
      const top24Songs = songs.slice(0, 24);
      const topSongsCardsHTML = top24Songs.map((s, i) => {
        const sAttr = s.attributes || s || {};
        const sArt = cleanArtworkUrl(sAttr.artwork?.url || sAttr.artworkUrl100, 120, 120);
        const releaseYear = sAttr.releaseDate ? new Date(sAttr.releaseDate).getFullYear() : '';
        const albumSub = sAttr.albumName || sAttr.collectionName || '';
        const subLine = [albumSub, releaseYear].filter(Boolean).join(' · ');
        const isExp = sAttr.contentRating === 'explicit';

        return `
          <div class="am-artist-song-card am-artist-song-card-am animate-fade" data-id="${s.id}" data-idx="${i}">
            <img src="${sArt}" loading="lazy" referrerpolicy="no-referrer" class="am-artist-song-art" onerror="this.src='favicon.svg'">
            <div class="am-artist-song-info">
              <div class="am-artist-song-title-row">
                <div class="am-artist-song-title">${escapeHTML(sAttr.name || sAttr.trackName || '')}</div>
                ${isExp ? artistExplicitTag : ''}
              </div>
              <div class="am-artist-song-artist">${escapeHTML(subLine || displayName)}</div>
            </div>
            <button class="am-song-more-btn" data-id="${s.id}" data-idx="${i}" aria-label="More">
              <svg width="20" height="20" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>
            </button>
          </div>
        `;
      }).join('') || `<p class="am-empty-msg">${t('empty_artist_songs')}</p>`;

      const renderAlbumItem = (alb, typeOverride = null) => {
        const aAttr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(aAttr.artwork?.url || aAttr.artworkUrl100, 360, 360);
        const y = aAttr.releaseDate ? new Date(aAttr.releaseDate).getFullYear() : '';
        const albName = aAttr.name || aAttr.collectionName || '';
        const artist = aAttr.artistName || '';
        const isExp = aAttr.contentRating === 'explicit';
        const isApp = typeOverride === 'appearedOn';

        const subText = isApp ? (artist || displayName) : (y || t('badge_album'));

        return `
          <div class="am-standard-media-card am-am-card animate-fade" data-id="${alb.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(albName)}</span>
              ${isExp ? artistExplicitTag : ''}
            </div>
            <div class="am-media-card-sub">${escapeHTML(String(subText))}</div>
          </div>
        `;
      };

      const renderEssentialAlbumItem = (alb) => {
        const aAttr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(aAttr.artwork?.url || aAttr.artworkUrl100, 440, 440);
        const albName = aAttr.name || aAttr.collectionName || '';
        const isExp = aAttr.contentRating === 'explicit';
        const blurb = (aAttr.editorialNotes?.short || aAttr.plainEditorialNotes?.short || '').replace(/<[^>]*>/g, '').trim();
        const y = aAttr.releaseDate ? new Date(aAttr.releaseDate).getFullYear() : '';
        return `
          <div class="am-standard-media-card am-essential-card animate-fade" data-id="${alb.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(albName)}</span>
              ${isExp ? artistExplicitTag : ''}
            </div>
            <div class="am-essential-blurb">${escapeHTML(blurb || String(y))}</div>
          </div>
        `;
      };

      const renderPlaylistItem = (pl) => {
        const pAttr = pl.attributes || pl || {};
        const art = cleanArtworkUrl(pAttr.artwork?.url, 360, 360);
        return `
          <div class="am-standard-media-card am-am-card am-playlist-card animate-fade" data-id="${pl.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(pAttr.name || '')}</span>
            </div>
            <div class="am-media-card-sub">${escapeHTML(pAttr.curatorName || 'Apple Music')}</div>
          </div>
        `;
      };

      const renderVideoItem = (vid) => {
        const vAttr = vid.attributes || vid || {};
        const art = cleanArtworkUrl(vAttr.artwork?.url, 600, 338);
        return `
          <div class="am-standard-media-card am-video-card-item am-am-video-card animate-fade" data-id="${vid.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title-row">
              <span class="am-media-card-title">${escapeHTML(vAttr.name || '')}</span>
              ${vAttr.contentRating === 'explicit' ? artistExplicitTag : ''}
            </div>
            <div class="am-media-card-sub">${escapeHTML(vAttr.artistName || displayName)}</div>
          </div>
        `;
      };

      const renderArtistItem = (artItem) => {
        const artAttr = artItem.attributes || artItem || {};
        const artImg = cleanArtworkUrl(artAttr.artwork?.url, 240, 240);
        return `
          <div class="am-standard-media-card am-artist-card-item am-similar-artist-card animate-fade" data-id="${artItem.id}">
            <img src="${artImg}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art am-similar-artist-avatar" onerror="this.src='favicon.svg'">
            <div class="am-similar-artist-name">${escapeHTML(artAttr.name || '')}</div>
          </div>
        `;
      };

      const renderPostItem = (post) => {
        const pAttr = post.attributes || post || {};
        const art = cleanArtworkUrl(pAttr.artwork?.url || artistPhoto, 480, 480);
        const text = pAttr.body || pAttr.caption || pAttr.name || 'Artist Post';
        const dateStr = pAttr.date || pAttr.postedDate || '';
        return `
          <div class="am-standard-media-card am-post-card-item animate-fade" data-id="${post.id}" data-url="${pAttr.url || ''}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" style="aspect-ratio: 1/1; object-fit: cover; border-radius: 12px;" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title" style="font-size: 0.88rem; line-height: 1.3; margin-top: 8px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${escapeHTML(text)}</div>
            <div class="am-media-card-sub">${dateStr ? escapeHTML(formatLocalizedDate(dateStr)) : displayName}</div>
          </div>
        `;
      };

      const albumsCount = fullAlbums.length;
      const showAlbumsViewAllChevron = albumsCount > 7;

      const albumsShelfHTML = fullAlbums.slice(0, 14).map(a => renderAlbumItem(a)).join('');
      const allAlbumsGridHTML = fullAlbums.map(a => renderAlbumItem(a)).join('');
      const singlesHTML = singles.map(s => renderAlbumItem(s)).join('');
      const liveAlbumsHTML = shelfLive.map(l => renderAlbumItem(l)).join('') || '';
      const compilationsHTML = compilations.map(c => renderAlbumItem(c, 'compilation')).join('');
      const appearedOnHTML = appearedOn.map(a => renderAlbumItem(a, 'appearedOn')).join('');
      const essentialsHTML = shelfEssentials.map(e => renderEssentialAlbumItem(e)).join('') || '';
      const playlistsHTML = artistPlaylists.map(renderPlaylistItem).join('') || '';
      const videosHTML = artistMusicVideos.map(renderVideoItem).join('') || '';
      const postsHTML = shelfPosts.map(renderPostItem).join('') || '';
      const moreToSeeHTML = shelfMoreToSee.map(renderVideoItem).join('') || '';
      const similarArtistsHTML = similarArtists.map(renderArtistItem).join('') || '';


      const stationHTML = artistStation ? `
        <div class="am-artist-station-card animate-fade" data-id="${artistStation.id}" style="display: flex; align-items: center; gap: 16px; padding: 14px 18px; border-radius: 14px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08); cursor: pointer; transition: background 0.2s;">
          <img src="${cleanArtworkUrl(artistStation.attributes?.artwork?.url || artistPhoto, 120, 120)}" style="width: 56px; height: 56px; border-radius: 10px; object-fit: cover;" onerror="this.src='favicon.svg'">
          <div style="flex: 1; min-width: 0;">
            <div style="font-size: 0.72rem; font-weight: 700; text-transform: uppercase; color: #fa586a; letter-spacing: 0.04em;">Artist Radio</div>
            <div style="font-size: 1.05rem; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHTML(artistStation.attributes?.name || `${displayName} Radio`)}</div>
          </div>
          <div style="width: 38px; height: 38px; border-radius: 50%; background: #fa586a; display: flex; align-items: center; justify-content: center; color: #fff; flex-shrink: 0;">
            <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M8 5v14l11-7z"/></svg>
          </div>
        </div>
      ` : '';

      // Construct Hero Markup
      const hasHeroVideo = Boolean(heroVideoUrl);
      const editorialHeroRaw = attr.editorialArtwork?.centeredFullScreenBackgroundImage?.url || null;
      const editorialHeroUrl = editorialHeroRaw ? cleanArtworkUrl(editorialHeroRaw, 1800, 1000) : null;
      const hasEditorialHero = !hasHeroVideo && Boolean(editorialHeroUrl);

      // Propagate artist tint to root for full-bleed background & mirror the hero background (never the circular PFP) into sidebar
      document.documentElement.style.setProperty('--am-artist-tint', tintColor);
      document.body.classList.add('am-has-artist-tint');
      document.body.classList.remove('am-has-album-tint');
      const sidebarBackdropUrl = hasHeroVideo
        ? (heroVideoPreview ? cleanArtworkUrl(heroVideoPreview, 900, 900) : null)
        : (hasEditorialHero ? editorialHeroUrl : null);
      updateSidebarVariableBlur({ imageUrl: sidebarBackdropUrl, tintColor });
      window.dispatchEvent(new CustomEvent('am-theme-change'));

      const safeTitleEsc = escapeHTML(displayName);
      const identityHTML = logoUrl
        ? `<img src="${logoUrl}" class="am-artist-logo-img" alt="${safeTitleEsc}" onerror="this.outerHTML='<h1 class=\\'am-artist-pc-hero-title\\'>${safeTitleEsc.replace(/'/g, '&#39;')}</h1>'">`
        : `<h1 class="am-artist-pc-hero-title">${safeTitleEsc}</h1>`;

      const amInfoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 39 75" fill="currentColor" aria-hidden="true"><path d="M0 70.752c0 1.954 1.709 3.516 3.809 3.516h30.713c2.148 0 3.808-1.562 3.808-3.516 0-1.904-1.66-3.418-3.808-3.418H24.317V30.616c0-2.198-1.661-3.955-3.76-3.955H4.981c-2.198 0-3.858 1.513-3.858 3.369 0 2.002 1.66 3.564 3.858 3.564h11.181v33.74H3.809c-2.1 0-3.809 1.514-3.809 3.418m18.555-57.519a6.565 6.565 0 0 0 6.592-6.592c0-3.662-2.93-6.641-6.592-6.641a6.65 6.65 0 0 0-6.641 6.641c0 3.662 2.979 6.592 6.641 6.592"/></svg>`;
      const amPlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="m4.4 15.14 10.386-6.096c.842-.459.794-1.64 0-2.097L4.401.85c-.87-.53-2-.12-2 .82v12.625c0 .966 1.06 1.4 2 .844z"/></svg>`;
      const amStarSvg = `<svg width="20" height="20" viewBox="11 11 38 36" xmlns="http://www.w3.org/2000/svg" fill="currentColor" aria-hidden="true"><path d="M18.907 45.857c.665.518 1.508.34 2.513-.39l8.575-6.305 8.592 6.305c1.005.73 1.831.908 2.512.39.665-.503.81-1.33.405-2.513L38.116 33.26l8.657-6.225c1.005-.713 1.41-1.459 1.15-2.27-.259-.777-1.02-1.166-2.269-1.15l-10.618.065-3.225-10.132c-.39-1.2-.973-1.799-1.816-1.799-.827 0-1.41.6-1.8 1.8L24.97 23.68l-10.618-.064c-1.248-.016-2.01.373-2.27 1.15-.275.811.146 1.557 1.152 2.27l8.656 6.225-3.388 10.083c-.405 1.183-.26 2.01.405 2.513Zm2.334-3.21c-.032-.033-.016-.049 0-.146l3.226-9.272c.227-.633.098-1.135-.438-1.524l-8.137-5.867c-.081-.065-.114-.098-.098-.13.017-.032.049-.049.146-.049l9.903.097c.68.017 1.118-.308 1.329-.956l2.933-9.369c.032-.097.065-.13.097-.13s.065.033.097.13l2.934 9.37c.21.647.648.972 1.329.955l9.903-.097c.097 0 .13.017.145.049.017.032-.016.065-.097.13l-8.136 5.867c-.535.39-.665.891-.438 1.524l3.225 9.272c.017.097.033.113 0 .146-.032.032-.065.016-.146-.049l-7.958-5.916c-.518-.389-1.086-.389-1.604 0l-7.959 5.916c-.08.065-.113.081-.146.049Z"/></svg>`;
      const amTicketSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="12" viewBox="0 0 118 103" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M106.852 36.357c7.276 0 11.036 3.76 11.036 10.89v13.378a8.836 8.836 0 0 0-8.838 8.838c0 4.931 3.955 8.935 8.838 8.935v13.38c0 7.128-3.76 10.888-11.036 10.888H20.134c-7.275 0-11.084-3.76-11.084-10.889V78.398c4.883 0 8.887-4.004 8.887-8.935 0-4.834-4.004-8.838-8.887-8.838V47.246c0-7.129 3.809-10.889 11.084-10.889zm-13.04 46.974h-5.664v16.455h5.664zM69.025 45.414l-22.458 4.709c-1.67.407-2.649 1.337-2.649 2.849l.116 26.628c0 .988-.404 1.453-1.21 1.628l-3.627.755c-4.722.93-7.14 3.489-7.14 7.268 0 3.837 2.936 6.512 6.967 6.512 3.455 0 8.925-2.675 8.925-9.71V64.076c0-.988.115-1.046.98-1.22l19.002-4.012c.98-.175 1.267-.058 1.267.698l.115 14.825c0 .93-.46 1.57-1.44 1.744l-3.455.756c-4.78 1.105-7.255 3.43-7.255 7.21 0 3.72 2.994 6.453 7.083 6.453 3.455 0 8.81-2.5 8.81-9.535v-32.79c0-2.5-1.21-3.315-4.03-2.791m24.787 15.895h-5.664v16.504h5.664zm0-21.972h-5.664v16.455h5.664zM106.528 8.57l2.965 12.846c.33 1.427-.34 2.434-1.814 2.774l-1.094.253a6.77 6.77 0 0 0-5.228 5.915H14.344c-7.275 0-11.084 3.76-11.084 10.889v4.065L.433 33.065c-1.604-6.947 1.262-11.467 8.35-13.103L93.28.454c7.09-1.637 11.645 1.17 13.25 8.116"/></svg>`;
      const amChevronSvg = `<svg class="am-header-chevron" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M19.817 61.863c1.48 0 2.672-.515 3.702-1.546l24.243-23.63c1.352-1.385 1.996-2.737 2.028-4.443 0-1.674-.644-3.09-2.028-4.443L23.519 4.138c-1.03-.998-2.253-1.513-3.702-1.513-2.994 0-5.409 2.382-5.409 5.344 0 1.481.612 2.833 1.739 3.96l20.99 20.347-20.99 20.283c-1.127 1.126-1.739 2.478-1.739 3.96 0 2.93 2.415 5.344 5.409 5.344"/></svg>`;
      const amMorePillMarkup = `
        <div class="am-artist-top-right-pill">
          <button class="am-artist-top-pill-btn" id="artist-desktop-more-btn" title="More" aria-label="More">
            <svg width="24" height="24" viewBox="0 0 28 28" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>
          </button>
        </div>
      `;

      // Top navigation overlay for mobile (Back, Share, More)
      const mobileTopNavMarkup = `
        <div class="am-artist-mobile-nav-bar">
          <button class="am-artist-mob-nav-btn back-btn" id="artist-mob-back-btn" title="Back" aria-label="Back">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </button>
          <div class="am-artist-mob-nav-right">
            <button class="am-artist-mob-nav-btn share-btn" id="artist-mob-share-btn" title="Share" aria-label="Share">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg>
            </button>
            <button class="am-artist-mob-nav-btn more-btn" id="artist-mob-more-btn" title="More" aria-label="More">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="12" r="2"/></svg>
            </button>
          </div>
        </div>
      `;

      let heroMarkup = '';
      if (hasHeroVideo) {
        // Motion video banner hero
        heroMarkup = `
          <div class="am-artist-pc-hero-wrap" id="am-artist-pc-hero" style="--am-artist-tint: ${tintColor};">
            ${mobileTopNavMarkup}
            ${amMorePillMarkup}
            <div class="am-artist-pc-hero-video-banner">
              <video src="${heroVideoUrl}" crossorigin="anonymous" autoplay loop muted playsinline poster="${cleanArtworkUrl(heroVideoPreview || artistPhoto, 1800, 900)}"></video>
              <div class="am-artist-pc-hero-gradient-overlay"></div>
              <div class="am-artist-hero-identity">
                ${hasConcerts ? `<div class="am-artist-hero-badge">${amTicketSvg}<span>${t('artist_upcoming_concerts')}</span></div>` : ''}
                ${identityHTML}
                <div class="am-artist-hero-actions">
                  <button class="am-artist-icon-round-btn" id="artist-open-info-btn" title="${t('artist_about_title')}" aria-label="${t('artist_about_title')}">${amInfoSvg}</button>
                  <button class="am-artist-hero-play-btn" id="artist-play-top-btn" title="${t('artist_play_top')}" aria-label="${t('ctx_play')}">${amPlaySvg}</button>
                  <button class="am-artist-icon-round-btn ${inLib ? 'favorited' : ''}" id="artist-add-lib-btn" title="${inLib ? t('ctx_in_library') : t('ctx_favorite')}" aria-label="${t('ctx_favorite')}">${amStarSvg}</button>
                  <button class="am-artist-icon-round-btn ${isPinned(resolvedArtistId || displayName, 'artist') ? 'is-pinned' : ''}" id="artist-pin-btn" title="${isPinned(resolvedArtistId || displayName, 'artist') ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}" aria-label="${t('ctx_pin') || 'Pin'}">${PIN_ICON_SVG}</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else if (hasEditorialHero) {
        // Full-bleed editorial portrait hero (Ramy Sabry style)
        heroMarkup = `
          <div class="am-artist-pc-hero-wrap" id="am-artist-pc-hero" style="--am-artist-tint: ${tintColor};">
            ${mobileTopNavMarkup}
            ${amMorePillMarkup}
            <div class="am-artist-pc-hero-editorial">
              <img src="${editorialHeroUrl}" class="am-artist-pc-hero-editorial-img" onerror="this.src='${artistPhoto || 'favicon.svg'}'" alt="${safeTitleEsc}">
              <div class="am-artist-pc-hero-editorial-gradient"></div>
              <div class="am-artist-hero-identity">
                ${hasConcerts ? `<div class="am-artist-hero-badge">${amTicketSvg}<span>${t('artist_upcoming_concerts')}</span></div>` : ''}
                ${identityHTML}
                <div class="am-artist-hero-actions">
                  <button class="am-artist-icon-round-btn" id="artist-open-info-btn-desktop" title="${t('artist_about_title')}" aria-label="${t('artist_about_title')}">${amInfoSvg}</button>
                  <button class="am-artist-hero-play-btn" id="artist-play-top-btn-desktop" title="${t('artist_play_top')}" aria-label="${t('ctx_play')}">${amPlaySvg}</button>
                  <button class="am-artist-icon-round-btn ${inLib ? 'favorited' : ''}" id="artist-add-lib-btn-desktop" title="${inLib ? t('ctx_in_library') : t('ctx_favorite')}" aria-label="${t('ctx_favorite')}">${amStarSvg}</button>
                  <button class="am-artist-icon-round-btn ${isPinned(resolvedArtistId || displayName, 'artist') ? 'is-pinned' : ''}" id="artist-pin-btn-desktop" title="${isPinned(resolvedArtistId || displayName, 'artist') ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}" aria-label="${t('ctx_pin') || 'Pin'}">${PIN_ICON_SVG}</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        // Centered circular avatar hero (Nancy Ajram & Amr Diab style)
        heroMarkup = `
          <div class="am-artist-pc-hero-wrap" id="am-artist-pc-hero" style="--am-artist-tint: ${tintColor};">
            ${mobileTopNavMarkup}
            ${amMorePillMarkup}
            <div class="am-artist-mobile-portrait-banner">
              <img src="${cleanArtworkUrl(artistPhoto, 1200, 1400)}" class="am-artist-mobile-portrait-img" onerror="this.src='favicon.svg'" alt="${safeTitleEsc}">
              <div class="am-artist-mobile-portrait-gradient"></div>
              <div class="am-artist-mobile-portrait-identity">
                ${hasConcerts ? `<div class="am-artist-hero-badge">${amTicketSvg}<span>${t('artist_upcoming_concerts')}</span></div>` : ''}
                ${identityHTML}
                <div class="am-artist-hero-actions">
                  <button class="am-artist-icon-round-btn" id="artist-open-info-btn" title="${t('artist_about_title')}" aria-label="${t('artist_about_title')}">${amInfoSvg}</button>
                  <button class="am-artist-hero-play-btn" id="artist-play-top-btn" title="${t('artist_play_top')}" aria-label="${t('ctx_play')}">${amPlaySvg}</button>
                  <button class="am-artist-icon-round-btn ${inLib ? 'favorited' : ''}" id="artist-add-lib-btn" title="${inLib ? t('ctx_in_library') : t('ctx_favorite')}" aria-label="${t('ctx_favorite')}">${amStarSvg}</button>
                  <button class="am-artist-icon-round-btn ${isPinned(resolvedArtistId || displayName, 'artist') ? 'is-pinned' : ''}" id="artist-pin-btn" title="${isPinned(resolvedArtistId || displayName, 'artist') ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}" aria-label="${t('ctx_pin') || 'Pin'}">${PIN_ICON_SVG}</button>
                </div>
              </div>
            </div>
            <div class="am-artist-pc-hero-centered">
              ${artistPhoto ? `
                <div class="am-artist-hero-backdrop-blur" style="background-image: url('${artistPhoto}');"></div>
                <div class="am-artist-hero-backdrop-gradient"></div>
              ` : ''}
              <div class="am-artist-circle-avatar-wrap">
                <img src="${cleanArtworkUrl(artistPhoto, 500, 500)}" class="am-artist-circle-avatar-img" onerror="this.src='favicon.svg'" alt="${safeTitleEsc}">
              </div>
              ${hasConcerts ? `
                <div class="am-artist-hero-badge">
                  ${amTicketSvg}
                  <span>${t('artist_upcoming_concerts')}</span>
                </div>
              ` : ''}
              <div class="am-artist-hero-identity">
                ${identityHTML}
              </div>
              <div class="am-artist-hero-actions">
                <button class="am-artist-icon-round-btn" id="artist-open-info-btn-desktop" title="${t('artist_about_title')}" aria-label="${t('artist_about_title')}">${amInfoSvg}</button>
                <button class="am-artist-hero-play-btn" id="artist-play-top-btn-desktop" title="${t('artist_play_top')}" aria-label="${t('ctx_play')}">${amPlaySvg}</button>
                <button class="am-artist-icon-round-btn ${inLib ? 'favorited' : ''}" id="artist-add-lib-btn-desktop" title="${inLib ? t('ctx_in_library') : t('ctx_favorite')}" aria-label="${t('ctx_favorite')}">${amStarSvg}</button>
              </div>
            </div>
          </div>
        `;
      }

      // Sticky bar when scrolled
      const stickyBarMarkup = `
        <div class="am-artist-sticky-bar" id="am-artist-sticky-bar">
          <div class="am-artist-sticky-left">
            <img src="${cleanArtworkUrl(artistPhoto, 120, 120)}" class="am-artist-sticky-avatar" onerror="this.src='favicon.svg'">
            <h2 class="am-artist-sticky-title">${escapeHTML(displayName)}</h2>
          </div>
          <div class="am-artist-sticky-right">
            <button class="am-artist-icon-round-btn" id="artist-sticky-play-btn" style="width: 36px; height: 36px;" title="Play">
              <svg viewBox="0 0 24 24" style="width: 14px; height: 14px; fill: #fff; margin-left: 2px;"><path d="M8 5v14l11-7z"/></svg>
            </button>
          </div>
        </div>
      `;

      // Dynamic Concert Cards HTML (Apple Music compact calendar-tile rows + full Concert Detail View)
      const uiLocale = document.documentElement.lang || navigator.language || 'en-US';
      const concertTicketSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>`;
      const concertExternalSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 15L15 9"/><path d="M10 9h5v5"/></svg>`;
      const concertPlaySvg = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 5.25L18.5 12L7.5 18.75V5.25Z"/></svg>`;
      const concertCalAddSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M15 15h4"/><path d="M17 13v4"/></svg>`;
      const concertMapPinSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="2.5"/><path d="M12 11v6.5"/><ellipse cx="12" cy="18.5" rx="5.5" ry="2"/></svg>`;
      const concertBackSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`;

      const parseConcertData = (cnc, idx, resourcesMap = rawResources) => {
        const cAttr = cnc?.attributes || cnc || {};
        const venueRef = cnc?.relationships?.venues?.data?.[0];
        const venueObj = venueRef ? (resourcesMap?.venues?.[venueRef.id] || venueRef) : null;
        const vAttr = venueObj?.attributes || venueObj || {};

        const venueName = vAttr.name || cAttr.venueName || cAttr.venue?.name || '';
        const addrObj = (vAttr.address && typeof vAttr.address === 'object') ? vAttr.address : {};
        const cityName = vAttr.city || addrObj.city || addrObj.locality || vAttr.locality || cAttr.city || cAttr.location || '';
        const stateOrRegion = vAttr.state || addrObj.administrativeArea || addrObj.state || '';
        const countryName = vAttr.country || addrObj.country || '';
        const streetLine = typeof vAttr.address === 'string'
          ? vAttr.address
          : [addrObj.streetAddress || addrObj.street || vAttr.streetAddress || '', cityName, stateOrRegion, countryName].filter(Boolean).join(', ');
        const fullAddress = vAttr.fullAddress || streetLine || [cityName, stateOrRegion, countryName].filter(Boolean).join(', ');

        const name = cAttr.name || cAttr.title || `${displayName} Live`;
        const dateStr = cAttr.startDateTime || cAttr.localStartDateTime || cAttr.start || cAttr.startDate || cAttr.date || '';
        let hasValidDate = false;
        let dateObj = null;
        let monthStr = '';
        let dayStr = '';
        let shortDateLine = '';
        let fullDateLine = '';
        let timeLine = '';

        if (dateStr) {
          try {
            const d = new Date(dateStr);
            if (!Number.isNaN(d.getTime())) {
              hasValidDate = true;
              dateObj = d;
              monthStr = d.toLocaleDateString('en-US', { month: 'short' });
              dayStr = String(d.getDate());
              const shortWd = d.toLocaleDateString(uiLocale, { weekday: 'short' });
              const shortMo = d.toLocaleDateString(uiLocale, { month: 'short' });
              const longWd = d.toLocaleDateString(uiLocale, { weekday: 'long' });
              const longDate = d.toLocaleDateString(uiLocale, { month: 'long', day: 'numeric', year: 'numeric' });
              const hasTime = typeof dateStr === 'string' && dateStr.includes('T');
              const compactTime = hasTime ? d.toLocaleTimeString(uiLocale, { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined }) : '';
              timeLine = hasTime ? d.toLocaleTimeString(uiLocale, { hour: 'numeric', minute: '2-digit' }) : '';
              shortDateLine = [`${shortWd}, ${shortMo} ${dayStr}`, compactTime].filter(Boolean).join(' · ');
              fullDateLine = `${longDate} · ${longWd}`;
            }
          } catch (_) { }
        }

        const ticketItem = Array.isArray(cAttr.tickets) ? cAttr.tickets.find(tk => tk?.url) : null;
        const concertUrl = ticketItem?.url || cAttr.url || cAttr.ticketUrl || cAttr.eventUrl || cAttr.externalUrls?.ticketmaster || cAttr.externalUrls?.bandsintown || '';
        let attribution = cAttr.attribution || ticketItem?.provider || '';
        if (!attribution) {
          if (concertUrl.toLowerCase().includes('ticketmaster')) attribution = 'Ticketmaster';
          else if (concertUrl.toLowerCase().includes('seatgeek')) attribution = 'SeatGeek';
          else attribution = 'Bandsintown';
        }

        const headline = cityName || venueName || name;
        const subParts = [];
        if (venueName && venueName !== headline) subParts.push(venueName);
        else if (name && name !== headline) subParts.push(name);
        if (shortDateLine) subParts.push(shortDateLine);
        const subline = subParts.join(' · ') || (t('artist_tour_date') || 'Tour Date');

        return {
          idx,
          id: cnc?.id || '',
          name,
          displayName,
          artistPhoto,
          venueName: venueName || name,
          cityName,
          fullAddress,
          lat: vAttr.latitude ?? vAttr.coordinates?.latitude ?? null,
          lng: vAttr.longitude ?? vAttr.coordinates?.longitude ?? null,
          dateStr,
          dateObj,
          hasValidDate,
          monthStr,
          dayStr,
          shortDateLine,
          fullDateLine,
          timeLine,
          concertUrl,
          attribution,
          headline,
          subline
        };
      };

      const renderConcertRowHTML = (c, extraClass = '') => `
        <div class="am-standard-media-card am-concert-card animate-fade ${extraClass}" role="button" tabindex="0" data-concert-index="${c.idx}" data-url="${escapeHTML(c.concertUrl)}">
          <div class="am-concert-cal-tile ${c.hasValidDate ? '' : 'is-live'}">
            ${c.hasValidDate ? `
              <span class="am-concert-cal-month">${escapeHTML(c.monthStr)}</span>
              <span class="am-concert-cal-day">${escapeHTML(c.dayStr)}</span>
            ` : `
              <span class="am-concert-cal-icon">${concertTicketSvg}</span>
              <span class="am-concert-cal-live">LIVE</span>
            `}
          </div>
          <div class="am-concert-row-info">
            <div class="am-concert-row-title">${escapeHTML(c.headline)}</div>
            <div class="am-concert-row-sub">${escapeHTML(c.subline)}</div>
          </div>
          <span class="am-concert-row-chevron" aria-hidden="true">${amChevronSvg}</span>
        </div>
      `;

      const downloadConcertIcs = (c) => {
        const start = c.dateObj || new Date();
        const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
        const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
        const escIcs = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
        const ics = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'PRODID:-//LyricsFlow//Concerts//EN',
          'BEGIN:VEVENT',
          `UID:concert-${c.id || Date.now()}@lyricsflow`,
          `DTSTAMP:${fmt(new Date())}`,
          `DTSTART:${fmt(start)}`,
          `DTEND:${fmt(end)}`,
          `SUMMARY:${escIcs(`${c.displayName} - ${c.name}`)}`,
          `LOCATION:${escIcs([c.venueName, c.fullAddress].filter(Boolean).join(', '))}`,
          c.concertUrl ? `URL:${c.concertUrl}` : '',
          'END:VEVENT',
          'END:VCALENDAR'
        ].filter(Boolean).join('\r\n');
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(c.name || c.displayName || 'concert').replace(/[^a-z0-9-_]+/gi, '_')}.ics`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };

      const openConcertDetailView = (selectedConcert, allConcerts) => {
        const existing = document.getElementById('am-concert-detail-overlay');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'am-concert-detail-overlay';
        overlay.className = 'am-concert-detail-overlay';

        const renderDetailMarkup = (c) => {
          const otherConcerts = allConcerts.filter(item => item.idx !== c.idx);
          const showSubtitle = c.name && c.name.toLowerCase() !== c.displayName.toLowerCase();
          overlay.innerHTML = `
            ${c.artistPhoto ? `<div class="am-concert-detail-backdrop" style="background-image: url('${escapeHTML(c.artistPhoto)}');"></div>` : ''}
            <div class="am-concert-detail-scrim"></div>
            <div class="am-concert-detail-inner">
              <div class="am-concert-detail-topbar">
                <button type="button" class="am-concert-back-btn" id="am-concert-back-btn" aria-label="Back">
                  ${concertBackSvg}
                  <span>${escapeHTML(c.displayName)}</span>
                </button>
              </div>

              <div class="am-concert-detail-hero">
                <div class="am-concert-avatar-wrap">
                  ${c.artistPhoto
                    ? `<img class="am-concert-avatar-img" src="${escapeHTML(c.artistPhoto)}" alt="${escapeHTML(c.displayName)}">`
                    : `<div class="am-concert-avatar-fallback">${escapeHTML((c.displayName || '♪').slice(0, 1).toUpperCase())}</div>`
                  }
                  <div class="am-concert-cal-tile am-concert-avatar-badge ${c.hasValidDate ? '' : 'is-live'}">
                    ${c.hasValidDate ? `
                      <span class="am-concert-cal-month">${escapeHTML(c.monthStr)}</span>
                      <span class="am-concert-cal-day">${escapeHTML(c.dayStr)}</span>
                    ` : `
                      <span class="am-concert-cal-icon">${concertTicketSvg}</span>
                    `}
                  </div>
                </div>
                <h2 class="am-concert-detail-artist">${escapeHTML(c.displayName)}</h2>
                ${showSubtitle ? `<p class="am-concert-detail-subtitle">${escapeHTML(c.name)}</p>` : ''}
              </div>

              <div class="am-concert-detail-actions">
                <button type="button" class="am-concert-pill-btn am-concert-tickets-btn" id="am-concert-tickets-btn">
                  <span class="am-concert-pill-icon">${concertTicketSvg}</span>
                  <span>Get Tickets</span>
                  <span class="am-concert-pill-ext">${concertExternalSvg}</span>
                </button>
                <button type="button" class="am-concert-pill-btn am-concert-station-btn" id="am-concert-station-btn">
                  <span class="am-concert-pill-icon">${concertPlaySvg}</span>
                  <span>Artist Station</span>
                </button>
              </div>

              <div class="am-concert-info-card">
                <div class="am-concert-info-row">
                  <div class="am-concert-info-text">
                    <div class="am-concert-info-primary">${escapeHTML(c.fullDateLine || (t('artist_tour_date') || 'Upcoming Concert'))}</div>
                    <div class="am-concert-info-secondary">${escapeHTML(c.timeLine || (c.hasValidDate ? 'Time TBA' : 'Date & Time TBA'))}</div>
                  </div>
                  <button type="button" class="am-concert-circle-btn" id="am-concert-cal-btn" title="Add to Calendar" aria-label="Add to Calendar">
                    ${concertCalAddSvg}
                  </button>
                </div>
                <div class="am-concert-info-divider"></div>
                <div class="am-concert-info-row">
                  <div class="am-concert-info-text">
                    <div class="am-concert-info-primary">${escapeHTML(c.venueName || c.cityName || 'Venue TBA')}</div>
                    <div class="am-concert-info-secondary">${escapeHTML(c.fullAddress || c.cityName || c.name)}</div>
                  </div>
                  <button type="button" class="am-concert-circle-btn" id="am-concert-map-btn" title="Open in Maps" aria-label="Open in Maps">
                    ${concertMapPinSvg}
                  </button>
                </div>
              </div>

              <div class="am-concert-attribution">Powered by ${escapeHTML(c.attribution)}</div>

              ${otherConcerts.length > 0 ? `
                <div class="am-concert-more-section">
                  <h3 class="am-search-section-title am-has-chevron"><span>More Upcoming Concerts</span>${amChevronSvg}</h3>
                  <div class="am-concert-more-grid">
                    ${otherConcerts.map(oc => renderConcertRowHTML(oc, 'is-compact-list')).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          `;

          const closeOverlay = () => {
            overlay.classList.remove('is-open');
            document.removeEventListener('keydown', onKeyDown);
            setTimeout(() => overlay.remove(), 220);
          };
          const onKeyDown = (ev) => {
            if (ev.key === 'Escape') closeOverlay();
          };
          document.removeEventListener('keydown', onKeyDown);
          document.addEventListener('keydown', onKeyDown);

          overlay.querySelector('#am-concert-back-btn')?.addEventListener('click', closeOverlay);
          overlay.querySelector('#am-concert-tickets-btn')?.addEventListener('click', () => {
            if (c.concertUrl && c.concertUrl.startsWith('http')) {
              window.open(c.concertUrl, '_blank', 'noopener,noreferrer');
            } else {
              const q = encodeURIComponent(`${c.displayName} ${c.venueName} ${c.cityName} tickets`.trim());
              window.open(`https://www.google.com/search?q=${q}`, '_blank', 'noopener,noreferrer');
            }
          });
          overlay.querySelector('#am-concert-station-btn')?.addEventListener('click', () => {
            const playBtn = artistViewContent.querySelector('#am-artist-play-btn, .am-artist-play-btn, .am-artist-hero-play-btn');
            if (playBtn) {
              playBtn.click();
            } else if (typeof playTrackFromCatalog === 'function' && songs?.[0]) {
              playTrackFromCatalog(songs[0]);
            }
          });
          overlay.querySelector('#am-concert-cal-btn')?.addEventListener('click', () => downloadConcertIcs(c));
          overlay.querySelector('#am-concert-map-btn')?.addEventListener('click', () => {
            const mapQuery = (c.lat != null && c.lng != null)
              ? `${c.lat},${c.lng}`
              : encodeURIComponent([c.venueName, c.fullAddress || c.cityName].filter(Boolean).join(', '));
            window.open(`https://www.google.com/maps/search/?api=1&query=${mapQuery}`, '_blank', 'noopener,noreferrer');
          });
          overlay.querySelectorAll('.am-concert-card').forEach(row => {
            row.addEventListener('click', () => {
              const nextIdx = Number(row.dataset.concertIndex);
              const nextConcert = allConcerts.find(item => item.idx === nextIdx);
              if (nextConcert) openConcertDetailView(nextConcert, allConcerts);
            });
          });
        };

        renderDetailMarkup(selectedConcert);
        const mountTarget = document.getElementById('artist-view-container') || document.body;
        mountTarget.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('is-open'));

        // Hydrate full concert details from Apple Music catalog endpoint if concert ID is available
        if (selectedConcert.id) {
          const detailUrl = `${API_BASE}/v1/catalog/kz/concerts/${encodeURIComponent(selectedConcert.id)}?extend=tickets&include=artists,venues&format[resources]=map&l=${langCode}`;
          fetch(detailUrl)
            .then(res => (res.ok ? res.json() : null))
            .then(json => {
              if (!json || !document.body.contains(overlay)) return;
              const hydratedResources = json.resources || {};
              const hydratedConcert = hydratedResources.concerts?.[selectedConcert.id] || json.data?.[0];
              if (!hydratedConcert) return;
              const merged = parseConcertData(hydratedConcert, selectedConcert.idx, {
                venues: { ...(rawResources.venues || {}), ...(hydratedResources.venues || {}) },
                artists: { ...(rawResources.artists || {}), ...(hydratedResources.artists || {}) }
              });
              renderDetailMarkup({ ...selectedConcert, ...merged, artistPhoto: selectedConcert.artistPhoto });
            })
            .catch(() => { });
        }
      };

      const parsedConcerts = rawConcertsList.map((cnc, idx) => parseConcertData(cnc, idx, rawResources));
      const concertsCardsHTML = parsedConcerts.map(c => renderConcertRowHTML(c)).join('');

      // Full Layout Assembly
      artistViewContent.innerHTML = `
        ${artistPhoto ? `
          <div class="am-artist-ambient-canvas-blur" style="background-image: url('${artistPhoto}');"></div>
          <div class="am-artist-ambient-canvas-gradient"></div>
        ` : ''}
        ${stickyBarMarkup}
        ${heroMarkup}

        <div class="am-artist-canvas-body" style="padding: 0 4px; margin-top: 12px; position: relative; z-index: 2;">
          <!-- Dual Grid: Latest Release / Pinned Release fallback paired with Top Songs -->
          <div style="display: flex; gap: 28px; flex-wrap: wrap; align-items: flex-start; margin-top: 24px;">
            ${latestReleaseHTML ? `
              <div style="flex: 1; min-width: 280px; max-width: 360px;">
                <h3 class="am-search-section-title" style="margin-bottom: 12px;">${(t('artist_latest_release') !== 'artist_latest_release' && t('artist_latest_release')) || 'Latest Release'}</h3>
                ${latestReleaseHTML}
              </div>
            ` : ''}

            <div style="flex: 2; min-width: 320px; position: relative;">
              <div class="am-section-header-row" style="margin-bottom: 12px;">
                <h3 class="am-search-section-title am-has-chevron" style="margin-bottom: 0;"><span>${(t('artist_top_songs') !== 'artist_top_songs' && t('artist_top_songs')) || 'Top Songs'}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-top-songs-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-top-songs-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-artist-top-songs-grid" id="artist-top-songs-scroll">${topSongsCardsHTML}</div>
            </div>
          </div>

          ${essentialsHTML ? `
            <!-- Essential Albums Shelf (1:1 Apple Music order: immediately under Latest Release & Top Songs) -->
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_essentials')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-essentials-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-essentials-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-essentials-scroll">${essentialsHTML}</div>
            </div>
          ` : ''}

          <!-- Albums Shelf -->
          ${albumsShelfHTML ? `
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_albums')}</span>${amChevronSvg}</h3>
                  ${showAlbumsViewAllChevron ? `
                    <button class="am-shelf-header-chevron-btn" id="artist-toggle-all-albums-btn" title="View All Albums" style="display:none;"></button>
                  ` : ''}
                </div>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-albums-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-albums-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-albums-scroll">${albumsShelfHTML}</div>
              <div class="am-home-media-grid hidden" id="artist-all-albums-grid" style="margin-top: 14px;">${allAlbumsGridHTML}</div>
            </div>
          ` : ''}

          ${hasConcerts ? `
            <!-- Dynamic Upcoming Concerts Shelf -->
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_upcoming_concerts')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-concerts-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-concerts-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-concerts-scroll">${concertsCardsHTML}</div>
            </div>
          ` : ''}

          <!-- Singles & EPs Shelf -->
          ${singlesHTML ? `
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_singles')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-singles-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-singles-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-singles-scroll">${singlesHTML}</div>
            </div>
          ` : ''}

          ${videosHTML ? `
            <!-- Music Videos Shelf -->
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_videos')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-videos-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-videos-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-videos-scroll">${videosHTML}</div>
            </div>
          ` : ''}

          ${playlistsHTML ? `
            <!-- Curated Artist Playlists Shelf -->
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_playlists')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-playlists-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-playlists-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-playlists-scroll">${playlistsHTML}</div>
            </div>
          ` : ''}

          ${liveAlbumsHTML ? `
            <!-- Live Albums Shelf -->
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>Live Albums</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-live-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-live-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-live-scroll">${liveAlbumsHTML}</div>
            </div>
          ` : ''}

          <!-- Compilations Shelf -->
          ${compilationsHTML ? `
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_compilations')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-compilations-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-compilations-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-compilations-scroll">${compilationsHTML}</div>
            </div>
          ` : ''}

          <!-- Appears On Shelf -->
          ${appearedOnHTML ? `
            <div class="am-search-section" style="margin-top: 34px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron"><span>${t('artist_appeared_on')}</span>${amChevronSvg}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-appeared-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-appeared-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-appeared-scroll">${appearedOnHTML}</div>
            </div>
          ` : ''}

          ${postsHTML ? `
            <!-- Artist Posts Shelf -->
            <div class="am-search-section" style="margin-top: 38px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title">${(t('artist_posts') !== 'artist_posts' && t('artist_posts')) || 'Posts'}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-posts-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-posts-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-posts-scroll">${postsHTML}</div>
            </div>
          ` : ''}

          ${moreToSeeHTML ? `
            <!-- More to See / Hear Shelf -->
            <div class="am-search-section" style="margin-top: 38px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title">${(t('artist_more_to_see') !== 'artist_more_to_see' && t('artist_more_to_see')) || 'More to See'}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-more-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-more-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-more-scroll">${moreToSeeHTML}</div>
            </div>
          ` : ''}

          ${stationHTML ? `
            <!-- Artist Radio Station -->
            <div class="am-search-section" style="margin-top: 38px; max-width: 440px;">
              <h3 class="am-search-section-title" style="margin-bottom: 12px;">${t('artist_station')}</h3>
              ${stationHTML}
            </div>
          ` : ''}

          ${similarArtistsHTML ? `
            <!-- Similar Artists Shelf -->
            <div class="am-search-section" style="margin-top: 38px; margin-bottom: 50px;">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title">${t('artist_similar')}</h3>
                <div class="am-shelf-nav-arrows">
                  <button class="am-shelf-arrow-btn prev" data-target="#artist-similar-scroll" title="Scroll Left">‹</button>
                  <button class="am-shelf-arrow-btn next" data-target="#artist-similar-scroll" title="Scroll Right">›</button>
                </div>
              </div>
              <div class="am-cards-horizontal-scroll" id="artist-similar-scroll">${similarArtistsHTML}</div>
            </div>
          ` : ''}
        </div>
      `;

      // ── Progressive Scroll Blur & Fade Dynamics ──
      const heroElem = artistViewContent.querySelector('#am-artist-pc-hero');
      const stickyBar = artistViewContent.querySelector('#am-artist-sticky-bar');

      const handleArtistScroll = () => {
        const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
        if (heroElem) {
          const heroHeight = heroElem.offsetHeight || 400;
          const progress = Math.min(Math.max(scrollY / (heroHeight * 0.8), 0), 1);
          // Progressive upward blur + fade-out
          heroElem.style.opacity = String(1 - (progress * 0.85));
          heroElem.style.filter = `blur(${progress * 16}px)`;
          heroElem.style.transform = `translateY(${progress * -20}px)`;

          if (stickyBar) {
            if (scrollY > heroHeight * 0.7) {
              stickyBar.classList.add('visible');
            } else {
              stickyBar.classList.remove('visible');
            }
          }
        }
      };

      window.removeEventListener('scroll', window.__waveArtistScrollHandler);
      window.__waveArtistScrollHandler = handleArtistScroll;
      window.addEventListener('scroll', handleArtistScroll, { passive: true });

      // ── Apple Music (i) About Artist Sheet Modal ──
      const openAboutModal = () => {
        let sheet = document.getElementById('am-about-artist-sheet');
        if (!sheet) {
          sheet = document.createElement('div');
          sheet.id = 'am-about-artist-sheet';
          sheet.className = 'am-about-sheet-backdrop';
          document.body.appendChild(sheet);
        }

        const bioParagraphs = bioText
          ? bioText.split('<br><br>').map(p => `<p>${p}</p>`).join('')
          : `<p>${t('empty_artist_bio') || 'No editorial biography available for this artist.'}</p>`;

        const bornRaw = attr.bornOrFormed || attr.born || '';
        const originRaw = attr.origin || attr.hometown || '';
        const bornLabel = bornRaw ? (formatLocalizedDate(bornRaw) || bornRaw) : '';
        const photoUrl = cleanArtworkUrl(artistPhoto, 900, 900);

        sheet.innerHTML = `
          <div class="am-about-sheet-card am-about-sheet-card--am" role="dialog" aria-modal="true" aria-label="${escapeHTML(displayName)}">
            <img src="${photoUrl}" class="am-about-sheet-fallback-img" id="am-about-sheet-fallback-img" onerror="this.src='favicon.svg'" alt="">
            <canvas class="am-about-sheet-blur-canvas" id="am-about-sheet-blur-canvas" aria-hidden="true"></canvas>
            <div class="am-about-sheet-scrim" aria-hidden="true"></div>
            <button class="am-about-sheet-close-btn" id="close-about-sheet-btn" aria-label="${t('profile_close') || 'Close'}">
              <span class="am-svg-icon" style="--svg-url: url('/svg/close.svg'); width: 14px; height: 14px;" aria-hidden="true"></span>
            </button>
            <div class="am-about-sheet-scrollable">
              <div class="am-about-sheet-hero-spacer" aria-hidden="true"></div>
              <div class="am-about-sheet-body am-about-sheet-body--am">
                <h2 class="am-about-sheet-artist-name">${escapeHTML(displayName)}</h2>

                ${(bornLabel || originRaw) ? `
                  <div class="am-about-sheet-meta-grid">
                    ${bornLabel ? `
                      <div class="am-about-sheet-meta-block">
                        <div class="am-about-sheet-meta-label">${t('artist_born') || 'Born'}</div>
                        <div class="am-about-sheet-meta-value">${escapeHTML(bornLabel)}</div>
                      </div>
                    ` : ''}
                    ${originRaw ? `
                      <div class="am-about-sheet-meta-block">
                        <div class="am-about-sheet-meta-label">${t('artist_from') || 'From'}</div>
                        <div class="am-about-sheet-meta-value">${escapeHTML(originRaw)}</div>
                      </div>
                    ` : ''}
                  </div>
                ` : ''}

                <div class="am-about-sheet-meta-block">
                  <div class="am-about-sheet-meta-label">${t('artist_genre') || 'Genre'}</div>
                  <div class="am-about-sheet-genre-pill">${escapeHTML(genre)}</div>
                </div>

                <div class="am-about-sheet-bio-section">
                  <h3 class="am-about-sheet-bio-title">${t('artist_about') || 'About'}</h3>
                  <div class="am-about-sheet-bio-text" dir="auto">
                    ${bioParagraphs}
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;

        sheet.classList.remove('hidden');
        sheet.style.display = 'flex';

        // Render WebGL2 ProgressiveBlur from /vendor/yourlyrics as the single full-card background
        const blurCanvas = sheet.querySelector('#am-about-sheet-blur-canvas');
        const fallbackImg = sheet.querySelector('#am-about-sheet-fallback-img');
        if (blurCanvas && photoUrl && !photoUrl.includes('favicon.svg')) {
          renderExtendedCardBlur(blurCanvas, photoUrl, {
            width: 480,
            height: 640,
            radiusFactor: 0.42,
            archLift: 0.1
          }).then((ok) => {
            if (ok && fallbackImg) fallbackImg.classList.add('is-hidden');
          }).catch(() => {});
        }

        const closeBtn = sheet.querySelector('#close-about-sheet-btn');
        if (closeBtn) {
          closeBtn.onclick = () => {
            sheet.classList.add('hidden');
            sheet.style.display = 'none';
          };
        }
        sheet.onclick = (e) => {
          if (e.target === sheet) {
            sheet.classList.add('hidden');
            sheet.style.display = 'none';
          }
        };
      };

      // Dispose any previous artist hero progressive blur instance
      if (typeof window.__waveArtistBlurCleanup === 'function') {
        try { window.__waveArtistBlurCleanup(); } catch {}
        window.__waveArtistBlurCleanup = null;
      }

      // Wire hero video playback (HLS stream support) + WebGL2 ProgressiveBlur
      if (hasHeroVideo && heroVideoUrl) {
        const heroBannerEl = artistViewContent.querySelector('.am-artist-pc-hero-video-banner');
        const heroVideoEl = heroBannerEl?.querySelector('video');
        if (heroVideoEl) {
          playHlsStream(heroVideoEl, heroVideoUrl, { autoplay: true, isMuted: true, loop: true });
          const heroPosterUrl = cleanArtworkUrl(heroVideoPreview || artistPhoto, 1800, 900);
          window.__waveArtistBlurCleanup = mountHeroVideoProgressiveBlur(heroBannerEl, heroVideoEl, heroPosterUrl);
        }
      }

      // Wire Mobile Navigation Buttons (Back, Share, More)
      const mobBackBtn = artistViewContent.querySelector('#artist-mob-back-btn');
      if (mobBackBtn) {
        mobBackBtn.onclick = (e) => {
          e.stopPropagation();
          if (window.history.length > 1) {
            window.history.back();
          } else {
            switchPage('listen');
          }
        };
      }

      const mobShareBtn = artistViewContent.querySelector('#artist-mob-share-btn');
      if (mobShareBtn) {
        mobShareBtn.onclick = (e) => {
          e.stopPropagation();
          shareEntity({
            title: displayName,
            text: `Check out ${displayName} on LyricsFlow`,
            url: `/artist/${toSlug(displayName)}/${encodeURIComponent(resolvedArtistId || displayName)}`
          });
        };
      }

      const mobMoreBtn = artistViewContent.querySelector('#artist-mob-more-btn');
      if (mobMoreBtn) {
        mobMoreBtn.onclick = (e) => {
          e.stopPropagation();
          openAboutModal();
        };
      }

      // Wire (i) Info buttons (both mobile and desktop)
      artistViewContent.querySelectorAll('#artist-open-info-btn, #artist-open-info-btn-desktop').forEach(btn => {
        btn.onclick = openAboutModal;
      });

      // Wire Favorite / Library button (both mobile and desktop)
      const handleFavToggle = () => {
        const inNow = isArtistInLibrary(resolvedArtistId || displayName);
        if (inNow) {
          removeArtistFromLibrary(resolvedArtistId || displayName);
          artistViewContent.querySelectorAll('#artist-add-lib-btn, #artist-add-lib-btn-desktop').forEach(b => b.classList.remove('favorited'));
          showToast({ message: t('ctx_removed_from_lib') });
        } else {
          addArtistToLibrary({ id: resolvedArtistId || displayName, name: displayName, artUrl: artistPhoto, genre });
          artistViewContent.querySelectorAll('#artist-add-lib-btn, #artist-add-lib-btn-desktop').forEach(b => b.classList.add('favorited'));
          showToast({ message: t('ctx_added_to_lib') });
        }
      };

      artistViewContent.querySelectorAll('#artist-add-lib-btn, #artist-add-lib-btn-desktop').forEach(btn => {
        btn.onclick = handleFavToggle;
      });

      artistViewContent.querySelectorAll('#artist-pin-btn, #artist-pin-btn-desktop').forEach(btn => {
        btn.onclick = () => {
          const aId = resolvedArtistId || displayName;
          const nowPinned = togglePinItem({
            id: aId,
            type: 'artist',
            name: displayName,
            artist: genre || t('badge_artist') || 'Artist',
            artistId: aId,
            artUrl: artistPhoto
          });
          artistViewContent.querySelectorAll('#artist-pin-btn, #artist-pin-btn-desktop').forEach(b => {
            b.classList.toggle('is-pinned', nowPinned);
            b.title = nowPinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin');
          });
          showToast({ message: nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_unpinned') || 'Unpinned') });
        };
      });

      // Wire Albums View All Chevron (Toggle Grid vs Horizontal Scroll)
      const toggleAllAlbumsBtn = artistViewContent.querySelector('#artist-toggle-all-albums-btn');
      const albumsScrollEl = artistViewContent.querySelector('#artist-albums-scroll');
      const allAlbumsGridEl = artistViewContent.querySelector('#artist-all-albums-grid');
      if (toggleAllAlbumsBtn && albumsScrollEl && allAlbumsGridEl) {
        toggleAllAlbumsBtn.onclick = (e) => {
          e.stopPropagation();
          const isGridVisible = !allAlbumsGridEl.classList.contains('hidden');
          if (isGridVisible) {
            allAlbumsGridEl.classList.add('hidden');
            albumsScrollEl.classList.remove('hidden');
            toggleAllAlbumsBtn.style.transform = 'rotate(0deg)';
          } else {
            allAlbumsGridEl.classList.remove('hidden');
            albumsScrollEl.classList.add('hidden');
            toggleAllAlbumsBtn.style.transform = 'rotate(90deg)';
          }
        };
      }

      // Wire Shelf Horizontal Nav Arrows
      artistViewContent.querySelectorAll('.am-shelf-arrow-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const targetSelector = btn.getAttribute('data-target');
          if (!targetSelector) return;
          const container = artistViewContent.querySelector(targetSelector);
          if (!container) return;
          const isPrev = btn.classList.contains('prev');
          const scrollDistance = container.clientWidth * 0.75;
          container.scrollBy({
            left: isPrev ? -scrollDistance : scrollDistance,
            behavior: 'smooth'
          });
        };
      });

      // Helper: build artist top songs queue
      const createArtistTopSongsQueue = (startIdx) => {
        const after = top24Songs.slice(startIdx);
        const before = top24Songs.slice(0, startIdx);
        return [...after, ...before].map(s => {
          const sAttr = s.attributes || s || {};
          const albumId = s?.relationships?.albums?.data?.[0]?.id || sAttr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
          return {
            id: s.id,
            title: sAttr.name || sAttr.trackName,
            artist: sAttr.artistName || displayName,
            album: sAttr.albumName || sAttr.collectionName || 'Top Song',
            artUrl: cleanArtworkUrl(sAttr.artwork?.url || sAttr.artworkUrl100, 300, 300),
            previewUrl: `${API_BASE}/stream?song=${s.id}&l=en-US`,
            durationMs: sAttr.durationInMillis || 180000
          };
        });
      };

      // Wire Play Top Songs Buttons (mobile, desktop, and sticky)
      const handlePlayTopSongs = (e) => {
        if (e) e.stopPropagation();
        if (top24Songs.length === 0) return;
        const firstSong = top24Songs[0];
        const sAttr = firstSong.attributes || firstSong || {};
        const albumId = firstSong?.relationships?.albums?.data?.[0]?.id || sAttr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
        const topQueue = createArtistTopSongsQueue(0);
        loadRemoteTrack({
          trackId: firstSong.id,
          trackName: sAttr.name || sAttr.trackName,
          artistName: sAttr.artistName || displayName,
          collectionName: sAttr.albumName || sAttr.collectionName,
          albumId: albumId,
          artistId: resolvedArtistId || artistId,
          artworkUrl100: cleanArtworkUrl(sAttr.artwork?.url || sAttr.artworkUrl100, 100, 100)
        }, topQueue);
      };

      artistViewContent.querySelectorAll('#artist-play-top-btn, #artist-play-top-btn-desktop, #artist-sticky-play-btn').forEach(btn => {
        btn.onclick = handlePlayTopSongs;
      });

      // Latest release card click
      artistViewContent.querySelectorAll('.am-artist-latest-card').forEach(card => {
        card.onclick = (e) => {
          if (e.target.closest('.am-artist-latest-add-btn')) return;
          showAlbumView(card.dataset.id);
        };
      });

      // Latest release add button
      artistViewContent.querySelectorAll('.am-artist-latest-add-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const albId = btn.dataset.id;
          if (isAlbumInLibrary(albId)) {
            removeAlbumFromLibrary(albId);
            btn.textContent = '+';
            showToast({ message: t('ctx_removed_from_lib') });
          } else {
            addAlbumToLibrary({ id: albId, name: latestReleaseObj?.attributes?.name, artUrl: cleanArtworkUrl(latestReleaseObj?.attributes?.artwork?.url, 300, 300) });
            btn.textContent = '✓';
            showToast({ message: t('ctx_added_to_lib') });
          }
        };
      });

      // Albums, Singles, and Appears-On card clicks
      artistViewContent.querySelectorAll('.am-standard-media-card:not(.am-playlist-card):not(.am-artist-card-item):not(.am-video-card-item):not(.am-concert-card)').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          showAlbumView(card.dataset.id, title);
        };
      });

      // Upcoming Concerts card click -> Open full in-app Concert Detail View
      artistViewContent.querySelectorAll('.am-concert-card').forEach(card => {
        const triggerConcertView = (e) => {
          e.stopPropagation();
          const idx = Number(card.dataset.concertIndex);
          const selected = parsedConcerts[idx];
          if (selected) {
            openConcertDetailView(selected, parsedConcerts);
          } else {
            const url = card.dataset.url;
            if (url && url.startsWith('http')) {
              window.open(url, '_blank', 'noopener,noreferrer');
            }
          }
        };
        card.onclick = triggerConcertView;
        card.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerConcertView(e);
          }
        };
      });

      // Playlists card click
      artistViewContent.querySelectorAll('.am-playlist-card').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          showRemotePlaylistView(card.dataset.id, title);
        };
      });

      // Music Videos and More to See card click
      artistViewContent.querySelectorAll('.am-video-card-item').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          const artist = card.querySelector('.am-media-card-sub')?.textContent || displayName;
          playMusicVideo(card.dataset.id, title, artist);
        };
      });

      // Artist Posts card click (Play video or open post media)
      artistViewContent.querySelectorAll('.am-post-card-item').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || 'Artist Post';
          const postUrl = card.dataset.url || '';
          const postId = card.dataset.id || '';
          // If the post has a direct URL or video id, play via music video player modal
          playMusicVideo(postId || postUrl, title, displayName, { customUrl: postUrl });
        };
      });

      // Station card click
      artistViewContent.querySelectorAll('.am-artist-station-card').forEach(card => {
        card.onclick = () => {
          if (top24Songs.length > 0) {
            const sAttr = top24Songs[0].attributes || top24Songs[0] || {};
            const albumId = top24Songs[0]?.relationships?.albums?.data?.[0]?.id || sAttr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
            const topQueue = createArtistTopSongsQueue(0);
            loadRemoteTrack({
              trackId: top24Songs[0].id,
              trackName: sAttr.name || sAttr.trackName,
              artistName: sAttr.artistName || displayName,
              collectionName: sAttr.albumName || sAttr.collectionName,
              albumId: albumId,
              artistId: resolvedArtistId || artistId,
              artworkUrl100: cleanArtworkUrl(sAttr.artwork?.url || sAttr.artworkUrl100, 100, 100)
            }, topQueue);
          }
        };
      });

      // Similar Artists card click
      artistViewContent.querySelectorAll('.am-artist-card-item').forEach(card => {
        card.onclick = () => {
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          showArtistView(card.dataset.id, title);
        };
      });

      // Top songs card click & context menu
      artistViewContent.querySelectorAll('.am-artist-song-card').forEach(card => {
        card.onclick = (e) => {
          const idx = parseInt(card.dataset.idx, 10);
          const song = top24Songs[idx];
          const sAttr = song?.attributes || song || {};
          const albumId = song?.relationships?.albums?.data?.[0]?.id || sAttr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;

          if (e.target.classList.contains('am-song-more-btn')) {
            e.stopPropagation();
            showContextMenu(e, {
              trackId: song.id,
              trackName: sAttr.name || sAttr.trackName,
              artistName: sAttr.artistName || displayName,
              collectionName: sAttr.albumName || sAttr.collectionName,
              albumId: albumId,
              artistId: resolvedArtistId || artistId,
              artworkUrl100: cleanArtworkUrl(sAttr.artwork?.url || sAttr.artworkUrl100, 100, 100)
            });
            return;
          }

          queueContextualWithSimilar({
            trackId: song.id,
            trackName: sAttr.name || sAttr.trackName,
            artistName: sAttr.artistName || displayName,
            collectionName: sAttr.albumName || sAttr.collectionName,
            albumId: albumId,
            artistId: resolvedArtistId || artistId,
            artworkUrl100: cleanArtworkUrl(sAttr.artwork?.url || sAttr.artworkUrl100, 100, 100),
            durationMs: sAttr.durationInMillis
          }, top24Songs.map(s => {
            const a = s.attributes || s || {};
            return {
              id: s.id,
              title: a.name || a.trackName,
              artist: a.artistName || displayName,
              album: a.albumName || a.collectionName || 'Top Song',
              artUrl: cleanArtworkUrl(a.artwork?.url || a.artworkUrl100, 300, 300),
              durationMs: a.durationInMillis || 180000
            };
          }), idx);
        };
      });

    } catch (err) {
      console.error(err);
      artistViewContent.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  // ── Record Label Detail View ──
  async function showRecordLabelView(labelId, labelName, options = {}) {
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.remove('hidden');

    const displayName = labelName || 'Record Label';
    playlistViewContent.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;

    if (!options.skipUrlSync) {
      syncUrl(`/label/${toSlug(displayName)}/${labelId}`, '', options.replaceUrl);
    }

    try {
      let latestReleases = [];
      let topReleases = [];
      let labelBio = '';
      let labelArtwork = '';

      // Query official Apple Music record-labels endpoint
      let resolvedLabelName = labelName;
      if (labelId) {
        try {
          const res = await fetch(`${API_BASE}/record-labels/${labelId}?views=latest-releases,top-releases&l=${getCurrentLang()}`);
          if (res.ok) {
            const data = await res.json();
            const rlObj = data.data?.[0] || data;
            const attr = rlObj.attributes || {};
            if (attr.name) resolvedLabelName = attr.name;
            const artUrl = attr.editorialArtwork?.bannerUber?.url || attr.artwork?.url;
            labelArtwork = cleanArtworkUrl(artUrl, 2048, 1080);
            labelBio = (attr.editorialNotes?.standard || attr.editorialNotes?.short || '').replace(/<[^>]*>/g, '');

            const views = rlObj.views || {};
            const rels = rlObj.relationships || {};

            latestReleases = views['latest-releases']?.data || rels['latest-releases']?.data || [];
            topReleases = views['top-releases']?.data || rels['top-releases']?.data || [];
          }
        } catch (e) {
          console.error('[RecordLabelView] Failed to fetch label:', e);
        }
      }

      const finalDisplayName = resolvedLabelName || displayName;
      if (resolvedLabelName && resolvedLabelName !== labelName) {
        syncUrl(`/label/${toSlug(finalDisplayName)}/${labelId}`, '', true);
      }

      const renderAlbumCard = (alb) => {
        const attr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(attr.artwork?.url || attr.artworkUrl100, 300, 300);
        return `
          <div class="am-standard-media-card animate-fade" data-id="${alb.id}" style="cursor: pointer;">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title">${escapeHTML(attr.name || attr.collectionName || 'Album')}</div>
            <div class="am-media-card-sub">${escapeHTML(attr.artistName || '')}</div>
          </div>
        `;
      };

      const formatReleaseDate = (dateStr) => {
        if (!dateStr) return '';
        try {
          return (formatLocalizedDate(dateStr) || dateStr).toUpperCase();
        } catch (_) {
          return dateStr.toUpperCase();
        }
      };

      const renderLatestReleaseItem = (alb) => {
        const attr = alb.attributes || alb || {};
        const art = cleanArtworkUrl(attr.artwork?.url || attr.artworkUrl100, 160, 160);
        const formattedDate = formatReleaseDate(attr.releaseDate);
        return `
          <div class="am-label-latest-item" data-id="${alb.id}" style="display: flex; align-items: center; gap: 14px; padding: 10px; border-radius: 10px; cursor: pointer; transition: background 0.2s ease; background: rgba(255, 255, 255, 0.03);">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" style="width: 54px; height: 54px; border-radius: 8px; object-fit: cover; flex-shrink: 0;" onerror="this.src='favicon.svg'">
            <div style="flex: 1; min-width: 0;">
              ${formattedDate ? `<div style="font-size: 0.68rem; font-weight: 700; color: rgba(255, 255, 255, 0.45); letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 3px;">${formattedDate}</div>` : ''}
              <div style="font-size: 0.92rem; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 2px;">${escapeHTML(attr.name || attr.collectionName || '')}</div>
              <div style="font-size: 0.8rem; color: rgba(255, 255, 255, 0.55); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHTML(attr.artistName || '')}</div>
            </div>
            <button class="am-label-more-btn" data-id="${alb.id}" style="background: none; border: none; color: #fa586a; font-size: 1.1rem; cursor: pointer; padding: 6px 10px; border-radius: 50%;">•••</button>
          </div>
        `;
      };

      let sectionsHTML = '';

      if (topReleases.length > 0) {
        sectionsHTML += `
          <div class="am-search-section" style="margin-top: 28px; margin-bottom: 36px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px;">
              <h3 class="am-search-section-title" style="margin: 0; font-size: 1.35rem; font-weight: 800; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                <span>${t('label_top_releases') || 'Top Releases'}</span>
                <span class="am-svg-icon am-header-chevron" style="--svg-url: url('/svg/chevron-right.svg'); width: 12px; height: 12px;" aria-hidden="true"></span>
              </h3>
            </div>
            <div class="am-cards-horizontal-scroll" style="display: flex; gap: 18px; overflow-x: auto; padding-bottom: 10px;">
              ${topReleases.map(renderAlbumCard).join('')}
            </div>
          </div>
        `;
      }

      if (latestReleases.length > 0) {
        sectionsHTML += `
          <div class="am-search-section" style="margin-top: 28px; margin-bottom: 40px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px;">
              <h3 class="am-search-section-title" style="margin: 0; font-size: 1.35rem; font-weight: 800; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                <span>${t('label_latest_releases') || 'Latest Releases'}</span>
                <span class="am-svg-icon am-header-chevron" style="--svg-url: url('/svg/chevron-right.svg'); width: 12px; height: 12px;" aria-hidden="true"></span>
              </h3>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px;">
              ${latestReleases.map(renderLatestReleaseItem).join('')}
            </div>
          </div>
        `;
      }

      if (!latestReleases.length && !topReleases.length) {
        sectionsHTML = `<p class="am-empty-msg" style="margin-top: 24px;">No official releases found for this record label.</p>`;
      }

      const bannerHTML = labelArtwork
        ? `<div style="width: 100%; height: 300px; max-height: 34vw; min-height: 180px; border-radius: 12px; overflow: hidden; background: #000 url('${labelArtwork}') center center / cover no-repeat; margin-bottom: 24px;"></div>`
        : ``;

      playlistViewContent.innerHTML = `
        ${bannerHTML}

        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px;">
          <h1 style="font-size: clamp(1.8rem, 4vw, 2.6rem); font-weight: 800; margin: 0; color: #fff; letter-spacing: -0.02em;">
            ${escapeHTML(finalDisplayName)}
          </h1>
          <button id="label-more-btn" aria-label="${t('ctx_more') || 'More'}" style="width: 32px; height: 32px; border-radius: 50%; background: rgba(255, 255, 255, 0.1); border: none; color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer;">
            <span class="am-svg-icon" style="--svg-url: url('/svg/more.svg'); width: 18px; height: 18px;" aria-hidden="true"></span>
          </button>
        </div>

        ${labelBio ? `
          <div class="am-album-editorial-card" style="margin: 16px 0 28px 0; padding: 18px 20px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
            <div style="font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #ffffff; margin-bottom: 8px;">${t('artist_about') || 'About'} ${escapeHTML(finalDisplayName)}</div>
            <div style="font-size: 0.92rem; line-height: 1.6; color: #d1d1d6;" dir="auto">${escapeHTML(labelBio)}</div>
          </div>
        ` : ''}

        ${sectionsHTML}
      `;

      playlistViewContent.querySelectorAll('.am-standard-media-card, .am-label-latest-item').forEach(card => {
        card.onclick = (e) => {
          if (e.target.closest('.am-label-more-btn')) return;
          const title = card.querySelector('.am-media-card-title')?.textContent || '';
          showAlbumView(card.dataset.id, title);
        };
      });

    } catch (err) {
      console.error(err);
      playlistViewContent.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  // ── Curator Detail View ──
  async function showCuratorView(curatorId, curatorName, options = {}) {
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.remove('hidden');

    const displayName = curatorName || 'Curator';
    playlistViewContent.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;

    if (!options.skipUrlSync) {
      syncUrl(`/curator/${toSlug(displayName)}/${curatorId}`, '', options.replaceUrl);
    }

    try {
      let playlists = [];
      let curatorBio = '';
      let curatorArtwork = '';

      if (curatorId) {
        try {
          const res = await fetch(`${API_BASE}/curators/${curatorId}?include=playlists&l=${getCurrentLang()}`);
          if (res.ok) {
            const data = await res.json();
            const curObj = data.data?.[0] || data;
            const attr = curObj.attributes || {};
            curatorArtwork = cleanArtworkUrl(attr.artwork?.url, 600, 600);
            curatorBio = (attr.editorialNotes?.standard || attr.editorialNotes?.short || '').replace(/<[^>]*>/g, '');
            playlists = curObj.relationships?.playlists?.data || [];
          }
        } catch (e) { }
      }

      if (playlists.length === 0 && (curatorName || curatorId)) {
        const query = curatorName || curatorId;
        try {
          const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(query)}&types=playlists&limit=25&l=${getCurrentLang()}`);
          if (sRes.ok) {
            const sData = await sRes.json();
            playlists = sData.results?.playlists?.data || [];
          }
        } catch (e) { }
      }

      const playlistsHTML = playlists.map(pl => {
        const attr = pl.attributes || pl || {};
        const art = cleanArtworkUrl(attr.artwork?.url || attr.artworkUrl100, 300, 300);
        return `
          <div class="am-standard-media-card animate-fade" data-id="${pl.id}">
            <img src="${art}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art" onerror="this.src='favicon.svg'">
            <div class="am-media-card-title">${escapeHTML(attr.name || 'Playlist')}</div>
            <div class="am-media-card-sub">${escapeHTML(attr.curatorName || displayName)}</div>
          </div>
        `;
      }).join('') || `<p class="am-empty-msg">No playlists found for this curator.</p>`;

      const heroBackgroundStyle = curatorArtwork
        ? `background-image: linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(18,18,18,0.88) 60%, rgba(18,18,18,0.98) 100%), url('${curatorArtwork}');`
        : `background: linear-gradient(135deg, #2c3e50 0%, #0f1820 100%);`;

      playlistViewContent.innerHTML = `
        <div class="am-artist-header am-artist-hero" style="${heroBackgroundStyle}">
          <div class="am-artist-name-row">
            <h1 class="am-artist-name">${escapeHTML(displayName)}</h1>
            <div style="font-size: 0.9rem; color: #fa586a; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Curator</div>
          </div>
        </div>

        ${curatorBio ? `
          <div class="am-album-editorial-card" style="margin: 24px 0; padding: 18px 20px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
            <div style="font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #ffffff; margin-bottom: 8px;">About</div>
            <div style="font-size: 0.92rem; line-height: 1.6; color: #d1d1d6;">${escapeHTML(curatorBio)}</div>
          </div>
        ` : ''}

        <div class="am-search-section" style="margin-top: 30px; margin-bottom: 40px;">
          <h3 class="am-search-section-title">Curated Playlists</h3>
          <div class="am-cards-horizontal-scroll">${playlistsHTML}</div>
        </div>
      `;

      playlistViewContent.querySelectorAll('.am-standard-media-card').forEach(card => {
        card.onclick = () => {
          const name = card.querySelector('.am-media-card-title')?.textContent || 'Playlist';
          showRemotePlaylistView(card.dataset.id, name);
        };
      });

    } catch (err) {
      console.error(err);
      playlistViewContent.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  // ── Remote Playlist View (Apple Music 1:1 Layout, 4-Column Table, Compound AMP Parsing & Featured Artists) ──
  async function showRemotePlaylistView(playlistId, playlistName, options = {}) {
    if (searchBarWrapper) searchBarWrapper.classList.add('hidden');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.remove('hidden');

    document.body.classList.remove('am-has-artist-tint');
    document.documentElement.style.removeProperty('--am-artist-tint');

    playlistViewContent.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;

    if (!options.skipUrlSync) {
      syncUrl(`/playlist/${toSlug(playlistName || 'playlist')}/${playlistId}`, '', options.replaceUrl);
    }

    try {
      let data = null;
      let plObj = null;

      // 1. Primary: Apple Music Catalog Compound AMP Request (matches live music.apple.com playlist page)
      try {
        const langCode = getCurrentLang() === 'ru' ? 'ru' : 'en-GB';
        const catalogPlUrl = `${API_BASE}/v1/catalog/kz/playlists/${encodeURIComponent(playlistId)}?art[url]=c,f&format[resources]=map&include=tracks,curator&include[tracks]=artists,albums&views=featured-artists&extend=editorialVideo,editorialArtwork,editorialNotes,keyColor,plainEditorialNotes,trackCount&l=${langCode}&platform=web`;
        const catRes = await fetch(catalogPlUrl);
        if (catRes.ok) {
          const catRaw = await catRes.json();
          if (catRaw && !catRaw.error && (catRaw.resources?.playlists || catRaw.data?.length)) {
            await localizeAmpResponseInPlace(catRaw, API_BASE);
            const parsed = parseAmpResponse(catRaw);
            plObj = parsed.data?.[0] || parsed.resources?.playlists?.[String(playlistId)] || null;
            if (plObj) data = catRaw;
          }
        }
      } catch (_) { }

      // 2. Secondary fallback to /playlist proxy endpoint
      if (!plObj) {
        const playlistUrl = `${API_BASE}/playlist?playlist=${playlistId}&storefront=us&l=en-US&extend=editorialVideo,editorialArtwork,editorialNotes,trackCount,extendedAssetUrls&include=tracks,curator&include[tracks]=artists,albums,composers&views=animated-artwork,featured-artists`;
        const res = await fetch(playlistUrl);
        if (!res.ok) throw new Error(`Status ${res.status}`);
        data = await res.json();
        plObj = Array.isArray(data.data) ? data.data[0] : (data.data || data);
      }

      if (isArabicLocaleActive() && playlistId) {
        const arPl = await fetchLocalizedEntity('playlists', playlistId, API_BASE, { extraParams: 'extend=editorialNotes,plainEditorialNotes' });
        if (arPl && plObj) applyArabicMetadataToEntity(plObj, arPl);
      }

      const attr = plObj?.attributes || plObj || {};
      const rels = plObj?.relationships || {};

      const name = attr.name || data?.name || playlistName || 'Playlist';
      const curatorObj = Array.isArray(rels.curator)
        ? rels.curator[0]
        : (rels.curator?.data?.[0] || null);
      const curatorId = curatorObj?.id || null;
      const curator = attr.curatorName || curatorObj?.attributes?.name || curatorObj?.name || data?.curator_name || 'Apple Music';
      const rawArt = attr.artwork?.url || data?.artwork_url;
      const artUrl = cleanArtworkUrl(rawArt, 600, 600);
      const descRaw = attr.editorialNotes?.standard || attr.editorialNotes?.short || attr.plainEditorialNotes?.standard || attr.plainEditorialNotes?.short || attr.description?.standard || attr.description?.short || data?.description || '';
      const descClean = descRaw ? descRaw.replace(/<[^>]*>/g, '').trim() : '';

      // Parse tracks from dereferenced relationships.tracks or relationships.tracks.data
      const rawTracks = Array.isArray(rels.tracks)
        ? rels.tracks
        : (rels.tracks?.data || data?.parsed_tracks || []);

      const tracks = rawTracks.map(tItem => {
        const tAttr = tItem.attributes || tItem || {};
        const tArtistObj = Array.isArray(tItem.relationships?.artists)
          ? tItem.relationships.artists[0]
          : (tItem.relationships?.artists?.data?.[0] || null);
        const tAlbumObj = Array.isArray(tItem.relationships?.albums)
          ? tItem.relationships.albums[0]
          : (tItem.relationships?.albums?.data?.[0] || null);
        return {
          id: tItem.id || tAttr.playParams?.id,
          title: tAttr.name || tAttr.title || 'Unknown',
          artist: tAttr.artistName || tAttr.artist || curator,
          artist_id: tArtistObj?.id || tAttr.artistId || null,
          artist_artwork: tArtistObj?.attributes?.artwork?.url || tArtistObj?.artwork?.url || null,
          album: tAttr.albumName || tAttr.album || name,
          album_id: tAlbumObj?.id || tAttr.albumId || tAttr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null,
          duration_ms: tAttr.durationInMillis || tAttr.duration_ms || 0,
          artwork_url: cleanArtworkUrl(tAttr.artwork?.url || tAttr.artworkUrl100 || rawArt, 120, 120),
          full_artwork_url: cleanArtworkUrl(tAttr.artwork?.url || tAttr.artworkUrl100 || rawArt, 300, 300),
          is_explicit: (tAttr.contentRating === 'explicit') || Boolean(tAttr.is_explicit)
        };
      });
      await localizeEntityListInPlace('songs', tracks, API_BASE);

      const trackCount = attr.trackCount || tracks.length;
      const totalMs = tracks.reduce((acc, tr) => acc + (tr.duration_ms || 0), 0);

      if (attr.name && attr.name !== playlistName) {
        syncUrl(`/playlist/${toSlug(name)}/${playlistId}`, '', true);
      }

      // Check for motion video artwork
      const edVid = attr.editorialVideo || {};
      const motionVideoUrl = edVid.motionSquareVideo1x1?.video || edVid.motionDetailSquare?.video || edVid.motionDetailTall?.video || '';

      // Apply 1:1 Apple Music Full-Page Artwork Tinted Canvas + Matching Sidebar + Solarium redraw
      applyPageThemeColor(artUrl, attr.keyColor || attr.artwork?.bgColor || null, {
        albumCanvas: true,
        secondaryHex: attr.artwork?.textColor2 || attr.artwork?.textColor3 || null
      });

      // Exact Apple Music Web inline SVGs
      const plExplicitSvg = `<span class="am-explicit-tag am-explicit-am" aria-label="Explicit" title="Explicit"><svg width="11" height="11" viewBox="0 0 9 9" fill="currentColor" aria-hidden="true"><path d="M3.9 7h1.9c.4 0 .7-.2.7-.5s-.3-.4-.7-.4H4.1V4.9h1.5c.4 0 .7-.1.7-.4S6 4 5.6 4H4.1V2.9h1.7c.4 0 .7-.2.7-.5 0-.2-.3-.4-.7-.4H3.9c-.6 0-.9.3-.9.7v3.7c0 .3.3.6.9.6M1.6 0h5.8C8.5 0 9 .5 9 1.6v5.9C9 8.5 8.5 9 7.4 9H1.6C.5 9 0 8.5 0 7.4V1.6C0 .5.5 0 1.6 0"/></svg></span>`;
      const plShuffleSvg = `<svg width="16" height="13" viewBox="0 0 18 14" fill="currentColor" aria-hidden="true"><path d="M.012 10.903c0 .43.333.732.79.732H2.54c1.272 0 2.019-.37 2.89-1.397l1.79-2.13 1.767 2.093c.894 1.065 1.737 1.434 3.009 1.434h1.478v1.782c0 .355.214.562.57.562.162 0 .31-.06.435-.155l2.898-2.418c.281-.23.281-.584 0-.828L14.48 8.161a.67.67 0 0 0-.436-.156c-.355 0-.569.2-.569.562v1.597H12.04c-.872 0-1.442-.288-2.07-1.042L8.166 6.985l1.811-2.144c.643-.761 1.161-1.035 2.019-1.035h1.478v1.627c0 .355.214.562.57.562.162 0 .31-.06.435-.156l2.898-2.417c.281-.23.281-.584 0-.828L14.48.177a.67.67 0 0 0-.436-.156c-.355 0-.569.2-.569.562v1.745h-1.471c-1.316 0-2.122.362-3.06 1.486L7.22 5.862l-1.79-2.13c-.87-1.027-1.67-1.397-2.933-1.397H.803c-.458 0-.791.303-.791.732s.333.74.79.74h1.635c.828 0 1.404.288 2.04 1.042l1.797 2.136-1.797 2.137c-.636.754-1.168 1.042-1.988 1.042H.803c-.458 0-.791.31-.791.74Z"/></svg>`;
      const plPlaySvg = `<svg viewBox="0 0 16 16" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="m4.4 15.14 10.386-6.096c.842-.459.794-1.64 0-2.097L4.401.85c-.87-.53-2-.12-2 .82v12.625c0 .966 1.06 1.4 2 .844z"/></svg>`;
      const plAddSvg = `<svg width="11" height="11" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path fill-rule="nonzero" d="M.784 5.784h3.432v3.432c0 .43.354.784.784.784s.784-.354.784-.784V5.784h3.432a.784.784 0 1 0 0-1.568H5.784V.784A.79.79 0 0 0 5 0a.79.79 0 0 0-.784.784v3.432H.784a.784.784 0 1 0 0 1.568"/></svg>`;
      const plMoreSvg = `<svg width="22" height="22" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M10.105 14c0-.87-.687-1.55-1.564-1.55-.862 0-1.557.695-1.557 1.55 0 .848.695 1.55 1.557 1.55.855 0 1.564-.702 1.564-1.55zm5.437 0c0-.87-.68-1.55-1.542-1.55A1.55 1.55 0 0012.45 14c0 .848.695 1.55 1.55 1.55.848 0 1.542-.702 1.542-1.55zm5.474 0c0-.87-.687-1.55-1.557-1.55-.87 0-1.564.695-1.564 1.55 0 .848.694 1.55 1.564 1.55.848 0 1.557-.702 1.557-1.55z"/></svg>`;
      const plCloseSvg = `<svg width="14" height="14" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d="M1.2 18C.6 18 0 17.5 0 16.8c0-.4.1-.6.4-.8l7-7-7-7c-.3-.2-.4-.5-.4-.8C0 .5.6 0 1.2 0c.3 0 .6.1.8.3l7 7 7-7c.2-.2.5-.3.8-.3.6 0 1.2.5 1.2 1.2 0 .3-.1.6-.4.8l-7 7 7 7c.2.2.4.5.4.8 0 .7-.6 1.2-1.2 1.2-.3 0-.6-.1-.8-.3l-7-7-7 7c-.2.1-.5.3-.8.3"/></svg>`;
      const plChevronSvg = `<svg class="am-header-chevron" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M19.817 61.863c1.48 0 2.672-.515 3.702-1.546l24.243-23.63c1.352-1.385 1.996-2.737 2.028-4.443 0-1.674-.644-3.09-2.028-4.443L23.519 4.138c-1.03-.998-2.253-1.513-3.702-1.513-2.994 0-5.409 2.382-5.409 5.344 0 1.481.612 2.833 1.739 3.96l20.99 20.347-20.99 20.283c-1.127 1.126-1.739 2.478-1.739 3.96 0 2.93 2.415 5.344 5.409 5.344"/></svg>`;

      // Extract Featured Artists from views['featured-artists'] or unique track artists
      const viewFeatured = Array.isArray(plObj?.views?.['featured-artists'])
        ? plObj.views['featured-artists']
        : (plObj?.views?.['featured-artists']?.data || []);
      const featuredArtistsMap = new Map();
      viewFeatured.forEach(a => {
        if (!a) return;
        const aAttr = a.attributes || a;
        const aKey = String(a.id || aAttr.name || '');
        if (aKey && !featuredArtistsMap.has(aKey)) {
          featuredArtistsMap.set(aKey, {
            id: a.id || null,
            name: aAttr.name || '',
            art: cleanArtworkUrl(aAttr.artwork?.url, 240, 240)
          });
        }
      });
      if (featuredArtistsMap.size === 0) {
        tracks.forEach(tr => {
          const aKey = String(tr.artist_id || tr.artist || '');
          if (aKey && !featuredArtistsMap.has(aKey) && featuredArtistsMap.size < 16) {
            featuredArtistsMap.set(aKey, {
              id: tr.artist_id || null,
              name: tr.artist,
              art: cleanArtworkUrl(tr.artist_artwork || tr.full_artwork_url, 240, 240)
            });
          }
        });
      }
      const featuredArtists = Array.from(featuredArtistsMap.values()).filter(a => a.name);

      const renderPlaylistTrackRows = () => tracks.map((tItem, idx) => `
        <div class="am-track-row am-playlist-row-am animate-fade" data-id="${tItem.id}" data-idx="${idx}">
          <div class="am-pl-col-song">
            <img src="${tItem.artwork_url}" loading="lazy" referrerpolicy="no-referrer" class="am-pl-row-art" onerror="this.src='favicon.svg'" alt="">
            <div class="am-pl-song-meta">
              <div class="am-track-title-main">
                <span class="am-track-title-link" data-id="${tItem.id}" data-title="${escapeHTML(tItem.title || 'Song')}">${escapeHTML(tItem.title || 'Unknown')}</span>
                ${tItem.is_explicit ? plExplicitSvg : ''}
              </div>
              <div class="am-pl-mobile-artist">${escapeHTML(tItem.artist)}</div>
            </div>
          </div>
          <div class="am-pl-col-artist">
            <a href="javascript:void(0)" class="am-pl-cell-link am-pl-artist-link" data-artist-id="${escapeHTML(String(tItem.artist_id || ''))}" data-artist-name="${escapeHTML(tItem.artist)}">${escapeHTML(tItem.artist)}</a>
          </div>
          <div class="am-pl-col-album">
            <a href="javascript:void(0)" class="am-pl-cell-link am-pl-album-link" data-album-id="${escapeHTML(String(tItem.album_id || ''))}" data-album-name="${escapeHTML(tItem.album)}">${escapeHTML(tItem.album)}</a>
          </div>
          <div class="am-pl-col-time">
            <span class="am-track-duration-am">${formatDuration(tItem.duration_ms)}</span>
            <button type="button" class="am-song-more-btn am-song-more-btn-am" data-id="${tItem.id}" aria-label="More">${plMoreSvg}</button>
          </div>
        </div>
      `).join('');

      const featuredArtistsHTML = featuredArtists.map(a => `
        <div class="am-standard-media-card am-artist-card-item am-similar-artist-card animate-fade" data-artist-id="${escapeHTML(String(a.id || ''))}" data-artist-name="${escapeHTML(a.name)}">
          <img src="${a.art || 'favicon.svg'}" loading="lazy" referrerpolicy="no-referrer" class="am-media-card-art am-similar-artist-avatar" onerror="this.src='favicon.svg'">
          <div class="am-similar-artist-name">${escapeHTML(a.name)}</div>
        </div>
      `).join('');

      const inLib = isAlbumInLibrary(playlistId);

      playlistViewContent.innerHTML = `
        <div class="am-album-header am-album-header-am">
          <div class="am-album-art-container am-album-art-am">
            ${motionVideoUrl ? `
              <video src="${cleanMediaUrl(motionVideoUrl)}" autoplay loop muted playsinline class="am-album-cover" poster="${artUrl}"></video>
            ` : `
              <img src="${artUrl}" referrerpolicy="no-referrer" class="am-album-cover" onerror="this.src='favicon.svg'" alt="${escapeHTML(name)}">
            `}
          </div>
          <div class="am-album-details am-album-details-am">
            <div class="am-album-headings-am">
              <h1 class="am-album-title am-album-title-am">${escapeHTML(name)}</h1>
              <div class="am-album-artist am-album-artist-am">
                ${curatorId ? `<a href="javascript:void(0)" class="am-album-artist-link" id="playlist-curator-link" data-curator-id="${escapeHTML(String(curatorId))}">${escapeHTML(curator)}</a>` : `<span>${escapeHTML(curator)}</span>`}
              </div>
            </div>
            ${descClean ? `
              <div class="am-album-editorial-inline">
                <p class="am-album-editorial-text">${escapeHTML(descClean)}</p>
                <button type="button" class="am-album-editorial-more-btn" id="playlist-editorial-more-btn">MORE</button>
              </div>
            ` : ''}
            <div class="am-album-actions am-album-actions-am">
              <button type="button" class="am-album-glass-circle-btn" id="playlist-shuffle-btn" title="Shuffle" aria-label="Shuffle">
                ${plShuffleSvg}
              </button>
              <button type="button" class="am-album-play-pill-btn" id="playlist-desktop-play-btn">
                ${plPlaySvg}
                <span>Play</span>
              </button>
              <button type="button" class="am-album-glass-circle-btn ${inLib ? 'is-in-lib' : ''}" id="playlist-add-lib-btn" title="${inLib ? t('ctx_in_library') : t('ctx_add_library')}" aria-label="${t('ctx_add_library')}">
                <span id="playlist-lib-icon">${inLib ? '✓' : plAddSvg}</span>
              </button>
              <button type="button" class="am-album-glass-circle-btn ${isPinned(playlistId, 'playlist') ? 'is-pinned' : ''}" id="playlist-pin-btn" title="${isPinned(playlistId, 'playlist') ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}" aria-label="${t('ctx_pin') || 'Pin'}">
                ${PIN_ICON_SVG}
              </button>
            </div>
          </div>
        </div>

        <div class="am-playlist-table-header">
          <div class="am-pl-th am-pl-col-song">Song</div>
          <div class="am-pl-th am-pl-col-artist">Artist</div>
          <div class="am-pl-th am-pl-col-album">Album</div>
          <div class="am-pl-th am-pl-col-time">Time</div>
        </div>

        <div class="am-album-tracks am-playlist-tracks-am">
          ${renderPlaylistTrackRows()}
        </div>

        <div class="am-album-footer-info am-album-footer-am">
          <div>${trackCount} ${trackCount === 1 ? 'song' : 'songs'}${totalMs > 0 ? `, ${escapeHTML(formatAlbumTotalDuration(totalMs))}` : ''}</div>
        </div>

        ${featuredArtistsHTML ? `
          <div class="am-album-alternate-shelves">
            <div class="am-search-section am-album-shelf-sec">
              <div class="am-section-header-row">
                <h3 class="am-search-section-title am-has-chevron">
                  <span>${featuredArtists.length === 1 ? 'Featured Artist' : 'Featured Artists'}</span>${plChevronSvg}
                </h3>
              </div>
              <div class="am-cards-horizontal-scroll" id="playlist-featured-artists-grid">${featuredArtistsHTML}</div>
            </div>
          </div>
        ` : ''}
      `;

      // Wire Curator link
      const curatorLink = playlistViewContent.querySelector('#playlist-curator-link');
      if (curatorLink && curatorId && typeof showCuratorView === 'function') {
        curatorLink.onclick = (e) => {
          e.preventDefault();
          showCuratorView(curatorId, curator);
        };
      }

      // Wire Editorial Notes MORE modal
      const plMoreNotesBtn = playlistViewContent.querySelector('#playlist-editorial-more-btn');
      if (plMoreNotesBtn && descClean) {
        plMoreNotesBtn.onclick = () => {
          let sheet = document.getElementById('am-album-notes-sheet');
          if (!sheet) {
            sheet = document.createElement('div');
            sheet.id = 'am-album-notes-sheet';
            sheet.className = 'am-about-sheet-backdrop';
            document.body.appendChild(sheet);
          }
          const paragraphs = descRaw
            .replace(/<\/p>/gi, '\n\n')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]*>/g, '')
            .split(/\n{2,}/)
            .map(p => p.trim())
            .filter(Boolean)
            .map(p => `<p>${escapeHTML(p)}</p>`)
            .join('');
          sheet.innerHTML = `
            <div class="am-about-sheet-card">
              <button class="am-about-sheet-close-btn" id="close-album-notes-btn" aria-label="Close">${plCloseSvg}</button>
              <div class="am-about-sheet-scrollable">
                <div class="am-about-sheet-body" style="padding-top: 28px;">
                  <div style="font-size: 12px; font-weight: 600; color: var(--am-album-secondary, rgba(255,255,255,0.6)); margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.04em;">${t('editors_notes')}</div>
                  <h2 class="am-about-sheet-artist-name" style="margin-bottom: 4px;">${escapeHTML(name)}</h2>
                  <div style="font-size: 15px; color: rgba(255,255,255,0.68); margin-bottom: 18px;">${escapeHTML(curator)}</div>
                  <div class="am-about-sheet-bio">${paragraphs}</div>
                </div>
              </div>
            </div>
          `;
          sheet.classList.add('open');
          const closeModal = () => sheet.classList.remove('open');
          sheet.querySelector('#close-album-notes-btn').onclick = closeModal;
          sheet.onclick = (ev) => { if (ev.target === sheet) closeModal(); };
        };
      }

      // Wire Add to Library button
      const plAddBtn = playlistViewContent.querySelector('#playlist-add-lib-btn');
      if (plAddBtn) {
        plAddBtn.onclick = () => {
          const iconEl = document.getElementById('playlist-lib-icon');
          if (isAlbumInLibrary(playlistId)) {
            removeAlbumFromLibrary(playlistId);
            plAddBtn.classList.remove('is-in-lib');
            if (iconEl) iconEl.innerHTML = plAddSvg;
            showToast({ message: t('ctx_removed_from_lib') });
          } else {
            addAlbumToLibrary({ id: playlistId, name, artistName: curator, artUrl });
            plAddBtn.classList.add('is-in-lib');
            if (iconEl) iconEl.textContent = '✓';
            showToast({ message: t('ctx_added_to_lib') });
          }
        };
      }

      const plPinBtn = playlistViewContent.querySelector('#playlist-pin-btn');
      if (plPinBtn) {
        plPinBtn.onclick = () => {
          const nowPinned = togglePinItem({
            id: playlistId,
            type: 'playlist',
            name,
            artist: curator,
            artUrl
          });
          plPinBtn.classList.toggle('is-pinned', nowPinned);
          plPinBtn.title = nowPinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin');
          showToast({ message: nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_unpinned') || 'Unpinned') });
        };
      }

      // Title link click: open song view (/song/songid)
      playlistViewContent.querySelectorAll('.am-track-title-link').forEach(link => {
        link.onclick = (e) => {
          e.stopPropagation();
          showSongView(link.dataset.id, link.dataset.title);
        };
      });

      // Artist & Album cell links
      playlistViewContent.querySelectorAll('.am-pl-artist-link').forEach(link => {
        link.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const aId = link.dataset.artistId || link.dataset.artistName;
          const aName = link.dataset.artistName;
          if (aId || aName) showArtistView(aId, aName);
        };
      });

      playlistViewContent.querySelectorAll('.am-pl-album-link').forEach(link => {
        link.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const albId = link.dataset.albumId;
          const albName = link.dataset.albumName;
          if (albId) showAlbumView(albId, albName);
          else if (albName && typeof lyricsflowShowAlbumByName === 'function') lyricsflowShowAlbumByName(albName);
        };
      });

      // Featured Artists clicks
      playlistViewContent.querySelectorAll('#playlist-featured-artists-grid .am-similar-artist-card').forEach(card => {
        card.onclick = () => {
          const aId = card.dataset.artistId || card.dataset.artistName;
          const aName = card.dataset.artistName;
          if (aId || aName) showArtistView(aId, aName);
        };
      });

      // Helper: build playlist queue from ordered tracks
      const createPlaylistQueue = (ordered) => ordered.map(tr => ({
        id: tr.id,
        title: tr.title,
        artist: tr.artist,
        album: tr.album,
        artUrl: tr.full_artwork_url || tr.artwork_url,
        previewUrl: `${API_BASE}/stream?song=${tr.id}&l=en-US`,
        durationMs: tr.duration_ms || 180000
      }));

      const startPlaylistPlayback = (ordered) => {
        if (!ordered || ordered.length === 0) return;
        const first = ordered[0];
        loadRemoteTrack({
          trackId: first.id,
          trackName: first.title,
          artistName: first.artist,
          collectionName: first.album,
          albumId: first.album_id,
          artworkUrl100: first.full_artwork_url || first.artwork_url
        }, createPlaylistQueue(ordered));
      };

      const deskPlay = playlistViewContent.querySelector('#playlist-desktop-play-btn');
      if (deskPlay) deskPlay.onclick = () => startPlaylistPlayback(tracks);

      const plShuffle = playlistViewContent.querySelector('#playlist-shuffle-btn');
      if (plShuffle) {
        plShuffle.onclick = () => {
          const shuffled = [...tracks].sort(() => Math.random() - 0.5);
          startPlaylistPlayback(shuffled);
        };
      }

      playlistViewContent.querySelectorAll('.am-track-row').forEach(row => {
        row.onclick = (e) => {
          if (e.target.closest('.am-track-title-link, .am-pl-cell-link')) return;
          const idx = parseInt(row.dataset.idx, 10);
          const tItem = tracks[idx];
          if (!tItem) return;

          if (e.target.closest('.am-song-more-btn')) {
            e.stopPropagation();
            showContextMenu(e, {
              trackId: tItem.id,
              trackName: tItem.title,
              artistName: tItem.artist,
              collectionName: tItem.album,
              albumId: tItem.album_id,
              artworkUrl100: tItem.full_artwork_url || tItem.artwork_url
            });
            return;
          }

          queueContextualWithSimilar({
            trackId: tItem.id,
            trackName: tItem.title,
            artistName: tItem.artist,
            collectionName: tItem.album,
            albumId: tItem.album_id,
            artworkUrl100: tItem.full_artwork_url || tItem.artwork_url,
            durationMs: tItem.duration_ms
          }, createPlaylistQueue(tracks), idx);
        };
      });

    } catch (err) {
      console.error(err);
      playlistViewContent.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  // ── Contextual Queue with Ordered Tracks & Similar Songs Appended ──
  async function queueContextualWithSimilar(currentSong, list = [], clickedIndex = 0) {
    if (!currentSong) return;
    const songId = currentSong.trackId || currentSong.id;

    // 1. Arrange queue: Clicked song first, followed by songs after it, followed by songs before it
    const orderedList = [];
    if (list && list.length > 0) {
      const idx = (clickedIndex >= 0 && clickedIndex < list.length) ? clickedIndex : list.findIndex(x => String(x.id || x.trackId) === String(songId));
      if (idx >= 0) {
        for (let i = idx; i < list.length; i++) orderedList.push(list[i]);
        for (let i = 0; i < idx; i++) orderedList.push(list[i]);
      } else {
        orderedList.push(currentSong);
        for (const item of list) {
          if (String(item.id || item.trackId) !== String(songId)) orderedList.push(item);
        }
      }
    } else {
      orderedList.push(currentSong);
    }

    // Format queue items for PreviewPlayer
    const formattedQueue = orderedList.map(item => ({
      id: item.id || item.trackId || item.amTrackId,
      title: item.title || item.name || item.trackName || 'Track',
      artist: item.artist || item.artistName || '',
      album: item.album || item.collectionName || '',
      artUrl: cleanArtworkUrl(item.artUrl || item.artworkUrl100 || item.artwork_url, 300, 300),
      previewUrl: item.previewUrl || `${API_BASE}/stream?song=${item.id || item.trackId}&l=en-US`,
      durationMs: item.durationMs || item.durationInMillis || item.duration_ms || 180000
    }));

    // Start playing the clicked song immediately
    loadRemoteTrack(currentSong, formattedQueue);

    // 2. Fetch similar songs using search/artist recommendations and append to queue
    (async () => {
      try {
        const queryTerm = currentSong.artistName || currentSong.artist || currentSong.trackName || currentSong.title || '';
        if (!queryTerm) return;
        const recRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(queryTerm)}&types=songs&limit=25&l=en-US`);
        if (recRes.ok) {
          const recData = await recRes.json();
          const recSongs = recData?.results?.songs?.data || [];
          const existingIds = new Set(previewPlayer.queue.map(x => String(x.id)));
          const additional = [];
          for (const s of recSongs) {
            if (!existingIds.has(String(s.id))) {
              existingIds.add(String(s.id));
              const sAttr = s.attributes || {};
              additional.push({
                id: s.id,
                title: sAttr.name || 'Song',
                artist: sAttr.artistName || '',
                album: sAttr.albumName || '',
                artUrl: cleanArtworkUrl(sAttr.artwork?.url, 300, 300),
                previewUrl: `${API_BASE}/stream?song=${s.id}&l=en-US`,
                durationMs: sAttr.durationInMillis || 180000
              });
            }
          }
          if (additional.length > 0) {
            previewPlayer.queue.push(...additional);
          }
        }
      } catch (_) { }
    })();
  }
  window.queueContextualWithSimilar = queueContextualWithSimilar;

  // ── Remote Track Load & Playback (Plays in bottom mini player immediately) ──
  async function loadRemoteTrack(song, queue = []) {
    const songId = song.trackId || song.id;
    let fullSongData = null;

    // Always query the /song endpoint to obtain authoritative metadata
    if (songId && !isNaN(Number(songId))) {
      try {
        const sRes = await fetch(`${API_BASE}/song?song=${songId}&l=en-US`);
        if (sRes.ok) {
          const sJson = await sRes.json();
          fullSongData = sJson.data?.[0] || sJson.results?.songs?.data?.[0] || (sJson.resources?.songs ? Object.values(sJson.resources.songs)[0] : null);
        }
      } catch (e) {
        console.warn('[upload.js] Failed to fetch /song metadata:', e);
      }
    }

    const attr = fullSongData?.attributes || {};
    const rels = fullSongData?.relationships || {};

    const finalTitle = attr.name || attr.trackName || song.trackName || song.title || 'Track';
    const finalArtist = attr.artistName || song.artistName || song.artist || 'Artist';
    const finalAlbum = attr.albumName || attr.collectionName || song.collectionName || song.album || '';
    const finalAlbumId = rels.albums?.data?.[0]?.id || song.albumId || attr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
    const finalArtistId = rels.artists?.data?.[0]?.id || song.artistId || null;
    const rawArt = attr.artwork?.url || song.artworkUrlLarge || song.rawArtwork || song.artworkUrl100 || song.artUrl;
    const finalArt = resolveArtworkUrl(rawArt, { width: 1000, height: 1000 }) || cleanArtworkUrl(rawArt, 600, 600);
    const finalDurationMs = attr.durationInMillis || song.durationMs || 180000;
    const finalReleaseDate = attr.releaseDate || song.releaseDate || null;
    const finalAudioTraits = attr.audioTraits || song.audioTraits || [];
    const isSongExplicit = Boolean(attr.contentRating === 'explicit' || song.contentRating === 'explicit' || song.is_explicit);

    // 1. Seed into IndexedDB immediately so player.html has full rich data ready
    try {
      const { clearQueue, addTrackToQueue, setCurrentIndex } = await import('./router.js');
      await clearQueue();

      // Determine full track list to seed
      const queueToSeed = (queue && queue.length > 0) ? queue : [{
        id: songId,
        title: finalTitle,
        artist: finalArtist,
        album: finalAlbum,
        albumId: finalAlbumId,
        artistId: finalArtistId,
        artUrl: finalArt,
        type: 'audio/mp4',
        ttml: song.ttml || '__AUTO_FETCH__',
        amTrackId: songId,
        releaseDate: finalReleaseDate,
        year: finalReleaseDate ? new Date(finalReleaseDate).getFullYear() : (song.year || null),
        audioTraits: finalAudioTraits,
        is_explicit: isSongExplicit,
        songwriters: song.songwriters || [],
        credits: song.credits || null
      }];

      let activeIndexInQueue = 0;
      for (let qi = 0; qi < queueToSeed.length; qi++) {
        const item = queueToSeed[qi];
        const isCurrent = String(item.id || item.trackId || item.amTrackId) === String(songId);
        if (isCurrent) activeIndexInQueue = qi;

        await addTrackToQueue(null, {
          name: isCurrent ? finalTitle : (item.title || item.name || 'Track'),
          artist: isCurrent ? finalArtist : (item.artist || item.artistName || 'Artist'),
          album: isCurrent ? finalAlbum : (item.album || item.collectionName || ''),
          albumId: isCurrent ? finalAlbumId : (item.albumId || null),
          artistId: isCurrent ? finalArtistId : (item.artistId || null),
          artUrl: isCurrent ? finalArt : cleanArtworkUrl(item.artUrl || item.artworkUrl100 || '', 600, 600),
          type: 'audio/mp4',
          ttml: isCurrent ? (song.ttml || '__AUTO_FETCH__') : (item.ttml || '__AUTO_FETCH__'),
          amTrackId: item.id || item.trackId || item.amTrackId || songId,
          releaseDate: isCurrent ? finalReleaseDate : (item.releaseDate || null),
          year: isCurrent ? (finalReleaseDate ? new Date(finalReleaseDate).getFullYear() : (song.year || null)) : (item.year || null),
          audioTraits: isCurrent ? finalAudioTraits : (item.audioTraits || []),
          is_explicit: isCurrent ? isSongExplicit : Boolean(item.is_explicit || item.contentRating === 'explicit'),
          songwriters: isCurrent ? (song.songwriters || []) : (item.songwriters || []),
          credits: isCurrent ? (song.credits || null) : (item.credits || null)
        });
      }
      setCurrentIndex(activeIndexInQueue);
    } catch (e) {
      console.warn('[upload.js] Failed to pre-seed queue for player:', e);
    }

    if (!isUserAuthenticated()) {
      enforceAuthLock();
      return;
    }

    const trackObj = {
      id: songId,
      title: finalTitle,
      artist: finalArtist,
      album: finalAlbum,
      albumId: finalAlbumId,
      artistId: finalArtistId,
      artUrl: finalArt,
      previewUrl: song.previewUrl || `${API_BASE}/stream?song=${songId}&l=en-US`,
      durationMs: finalDurationMs,
      releaseDate: finalReleaseDate,
      year: finalReleaseDate ? new Date(finalReleaseDate).getFullYear() : (song.year || null),
      audioTraits: finalAudioTraits,
      is_explicit: isSongExplicit,
      ttml: song.ttml || null
    };

    addToRecent(trackObj);
    syncHomeNavVisibility();

    previewPlayer.playTrack(trackObj, queue);
  }

  async function loadTrackById(id, queue = []) {
    if (!prepOverlay) return;

    prepOverlay.classList.add('active');
    prepStatus.textContent = t('loading_metadata');

    try {
      let songData = null;
      let attr = null;
      let albumId = null;
      let artistId = null;
      let parsedAmp = null;
      let songTtml = null;
      let songwriters = [];

      try {
        const songAmpUrl = `${API_BASE}/v1/catalog/kz/songs/${id}?art[url]=f&extend=lyricsExcerpt,offers&fields[albums]=artistName,artistUrl,artwork,name,url&fields[artists]=name,url&format[resources]=map&include=albums,artists,credits,lyrics,music-videos&l=${getCurrentLang() || 'en-GB'}&platform=web`;
        const res = await fetch(songAmpUrl);
        if (res.ok) {
          const raw = await res.json();
          await localizeAmpResponseInPlace(raw, API_BASE);
          parsedAmp = parseAmpResponse(raw);
          songData = parsedAmp.data?.[0] || parsedAmp.resources?.songs?.[id] || null;
          if (songData) {
            attr = songData.attributes || songData;
            albumId = songData.relationships?.albums?.[0]?.id || songData.relationships?.albums?.data?.[0]?.id || attr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
            artistId = songData.relationships?.artists?.[0]?.id || songData.relationships?.artists?.data?.[0]?.id || null;

            // Direct extraction of high-fidelity TTML lyrics and credits if included in AMP response
            const lyricsObj = parsedAmp.resources?.lyrics?.[id] || songData.relationships?.lyrics?.[0];
            if (lyricsObj?.attributes?.ttml) {
              songTtml = lyricsObj.attributes.ttml;
            } else if (lyricsObj?.ttml) {
              songTtml = lyricsObj.ttml;
            }

            const creditsData = songData.relationships?.credits || [];
            if (Array.isArray(creditsData)) {
              songwriters = creditsData.map(c => c.name || c.attributes?.name).filter(Boolean);
            }
          }
        }
      } catch (e) {
        console.warn("[ID Loader] AMP API fetch failed, trying legacy route:", e);
      }

      // Legacy API_BASE fallback if AMP proxy failed
      if (!songData) {
        try {
          const legacyRes = await fetch(`${API_BASE}/song?song=${id}&l=${getCurrentLang()}`);
          if (legacyRes.ok) {
            const data = await legacyRes.json();
            songData = data.data?.[0] || data.results?.songs?.data?.[0];
            if (songData) {
              attr = songData.attributes || {};
              albumId = songData.relationships?.albums?.data?.[0]?.id || attr.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
              artistId = songData.relationships?.artists?.data?.[0]?.id || null;
            }
          }
        } catch (_) { }
      }

      // Seamless fallback to Apple iTunes lookup API if spicyamll API returned 404
      if (!songData) {
        const itunesRes = await fetch(`https://itunes.apple.com/lookup?id=${id}`);
        if (!itunesRes.ok) throw new Error(`Status ${itunesRes.status}`);
        const itunesData = await itunesRes.json();
        const itunesTrack = itunesData?.results?.[0];
        if (!itunesTrack) throw new Error("Track ID not found");

        const song = {
          trackId: itunesTrack.trackId || id,
          trackName: itunesTrack.trackName,
          artistName: itunesTrack.artistName,
          collectionName: itunesTrack.collectionName,
          albumId: itunesTrack.collectionId || null,
          artistId: itunesTrack.artistId || null,
          releaseDate: itunesTrack.releaseDate || null,
          year: itunesTrack.releaseDate ? new Date(itunesTrack.releaseDate).getFullYear().toString() : null,
          artworkUrl100: itunesTrack.artworkUrl100 ? itunesTrack.artworkUrl100.replace('100x100', '600x600') : '',
          artworkUrlLarge: itunesTrack.artworkUrl100 ? itunesTrack.artworkUrl100.replace('100x100', '1000x1000') : '',
          durationMs: itunesTrack.trackTimeMillis || 180000,
          previewUrl: itunesTrack.previewUrl || `${API_BASE}/stream?song=${id}&l=${getCurrentLang()}`
        };

        if (itunesTrack.previewUrl) {
          previewPlayer.playTrack({
            id: song.trackId,
            title: song.trackName,
            artist: song.artistName,
            album: song.collectionName,
            artUrl: song.artworkUrlLarge || song.artworkUrl100,
            previewUrl: itunesTrack.previewUrl,
            durationMs: itunesTrack.trackTimeMillis || 180000
          }, queue);
          if (prepOverlay) prepOverlay.classList.remove('active');
          return;
        }

        await loadRemoteTrack(song, queue);
        if (prepOverlay) prepOverlay.classList.remove('active');
        return;
      }

      const rawArt = attr.artwork || attr.editorialArtwork;
      const artworkUrl100 = resolveArtworkUrl(rawArt, { width: 100, height: 100 }) || cleanArtworkUrl(attr.artwork?.url, 100, 100);
      const artworkUrlLarge = resolveArtworkUrl(rawArt, { width: 1000, height: 1000 }) || cleanArtworkUrl(attr.artwork?.url, 1000, 1000);

      const song = {
        trackId: songData.id,
        trackName: attr.name,
        artistName: attr.artistName,
        collectionName: attr.albumName,
        albumId: albumId,
        artistId: artistId,
        releaseDate: attr.releaseDate || null,
        year: attr.releaseDate ? formatLocalizedYear(attr.releaseDate) : null,
        rawArtwork: rawArt,
        artworkUrl100: artworkUrl100,
        artworkUrlLarge: artworkUrlLarge,
        durationMs: attr.durationInMillis || 180000,
        audioTraits: attr.audioTraits || [],
        lyricsExcerpt: attr.lyricsExcerpt || null,
        ttml: songTtml,
        songwriters: songwriters
      };

      await loadRemoteTrack(song, queue);
      if (prepOverlay) prepOverlay.classList.remove('active');
    } catch (err) {
      console.error("[ID Loader] Failed:", err);
      if (prepOverlay) prepOverlay.classList.remove('active');
      showToast({ message: `Could not load track ${id}: ${err.message}` });
    }
  }

  // ── Unified Contextual + Similar Songs Queueing Helper ──
  async function queueContextualWithSimilar(clickedTrack, listTracks = [], currentIndex = 0) {
    let contextualQueue = [];
    if (listTracks && listTracks.length > 0) {
      const after = listTracks.slice(currentIndex);
      const before = listTracks.slice(0, currentIndex);
      contextualQueue = [...after, ...before].map(t => {
        const tId = t.id || t.trackId;
        const tTitle = t.title || t.trackName || t.name || 'Song';
        const tArtist = t.artist || t.artistName || 'Artist';
        const tAlbum = t.album || t.collectionName || '';
        const tArt = t.artUrl || t.artwork_url || t.artworkUrl100 || '';
        const tDuration = t.durationMs || t.duration_ms || t.durationInMillis || 180000;
        return {
          id: tId,
          title: tTitle,
          artist: tArtist,
          album: tAlbum,
          artUrl: cleanArtworkUrl(tArt, 300, 300),
          previewUrl: t.previewUrl || `${API_BASE}/stream?song=${tId}&l=en-US`,
          durationMs: tDuration
        };
      });
    }

    // Play clicked track with reordered contextual queue immediately
    await loadRemoteTrack(clickedTrack, contextualQueue);

    // Asynchronously fetch similar songs from Apple Music catalog endpoint
    (async () => {
      try {
        const songId = clickedTrack.trackId || clickedTrack.id;
        const artist = clickedTrack.artistName || clickedTrack.artist || '';
        let similarSongs = [];

        // 1. Try Apple Music catalog similar-songs view
        if (songId) {
          try {
            const res = await fetch(`${API_BASE}/v1/catalog/kz/songs/${songId}?views=similar-songs&l=en-US`);
            if (res.ok) {
              const data = await res.json();
              similarSongs = data.resources?.songs ? Object.values(data.resources.songs) : (data.views?.['similar-songs']?.data || []);
            }
          } catch (_) { }
        }

        // 2. Fallback search by artist if similar-songs view returned empty
        if (!similarSongs || similarSongs.length === 0) {
          if (artist) {
            const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(artist)}&types=songs&limit=15&l=en-US`);
            if (sRes.ok) {
              const sData = await sRes.json();
              similarSongs = sData.results?.songs?.data || [];
            }
          }
        }

        if (similarSongs && similarSongs.length > 0) {
          const existingIds = new Set(previewPlayer.queue.map(x => String(x.id)));
          if (clickedTrack.trackId || clickedTrack.id) existingIds.add(String(clickedTrack.trackId || clickedTrack.id));

          const appendItems = [];
          for (const s of similarSongs) {
            const sId = String(s.id);
            if (!existingIds.has(sId)) {
              existingIds.add(sId);
              const attr = s.attributes || s;
              appendItems.push({
                id: sId,
                title: attr.name || attr.trackName || 'Song',
                artist: attr.artistName || artist,
                album: attr.albumName || attr.collectionName || '',
                artUrl: cleanArtworkUrl(attr.artwork?.url || attr.artworkUrl100, 300, 300),
                previewUrl: `${API_BASE}/stream?song=${sId}&l=en-US`,
                durationMs: attr.durationInMillis || 180000
              });
            }
          }

          if (appendItems.length > 0) {
            previewPlayer.queue.push(...appendItems);
          }
        }
      } catch (err) {
        console.warn('[Queue] Failed to append similar songs:', err);
      }
    })();
  }

  // ── Community Profile View (Pure /:username, No @, Handcrafted Aesthetics) ──
  async function showCommunityProfileView(identifier, options = {}) {
    switchPage('listen', { skipUrlSync: true });
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (songViewContainer) songViewContainer.classList.add('hidden');
    if (playlistViewContainer) playlistViewContainer.classList.remove('hidden');

    const cleanUsername = identifier.replace(/^@/, '').trim();
    if (!options.skipUrlSync) {
      syncUrl(`/${cleanUsername}`, '', options.replaceUrl);
    }
    window.showCommunityProfileView = showCommunityProfileView;

    playlistViewContent.innerHTML = `
      <div style="display:-webkit-box;display:-webkit-flex;display:-ms-flexbox;display:flex;-webkit-box-orient:vertical;-webkit-box-direction:normal;-webkit-flex-direction:column;-ms-flex-direction:column;flex-direction:column;-webkit-box-align:center;-webkit-align-items:center;-ms-flex-align:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;-ms-flex-pack:center;justify-content:center;min-height:55vh;color:#8e8e93;gap:16px;">
        <div class="am-spinner"></div>
        <div style="font-size:0.95rem;font-weight:500;letter-spacing:-0.01em;">Loading ${escapeHTML(cleanUsername)}...</div>
      </div>`;

    try {
      const res = await fetch(`${API_BASE}/api/community/profile/${encodeURIComponent(cleanUsername)}`);
      if (!res.ok) {
        showNotFoundView(cleanUsername);
        return;
      }
      const data = await res.json();

      // Handle rename redirection
      if (data.redirect) {
        syncUrl(`/${data.redirect}`, '', true);
        showCommunityProfileView(data.redirect, { skipUrlSync: true });
        return;
      }

      // Decode protected in-transit payload
      let profile = data;
      const encodedPayload = data._lyricsflow_payload || data._spicy_payload;
      if (encodedPayload) {
        try {
          const raw = atob(encodedPayload);
          profile = JSON.parse(raw);
        } catch (decErr) {
          console.error('[Profile] Payload decode error:', decErr);
        }
      }

      renderCommunityProfile(profile);
    } catch (err) {
      console.error('[Profile] Failed to fetch profile:', err);
      showNotFoundView(cleanUsername);
    }
  }

  function showNotFoundView(slug) {
    if (playlistViewContainer) playlistViewContainer.classList.remove('hidden');
    playlistViewContent.innerHTML = `
      <div style="max-width:520px;margin:60px auto;padding:44px 28px;border-radius:24px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);-webkit-backdrop-filter:blur(32px);backdrop-filter:blur(32px);text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.6);">
        <div style="font-size:5rem;font-weight:800;background:-webkit-linear-gradient(315deg,#fc576b,#ff7b8b);background:linear-gradient(135deg,#fc576b,#ff7b8b);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;line-height:1;margin-bottom:8px;font-family:var(--font-main, -apple-system);">404</div>
        <h2 style="font-size:1.45rem;font-weight:700;color:#f0f0f2;margin-bottom:10px;letter-spacing:-0.02em;">Page Not Found</h2>
        <button id="profile-404-home-btn" class="am-btn-primary" style="padding:12px 26px;border-radius:12px;font-size:0.92rem;font-weight:650;background:#fc576b;color:#fff;border:none;cursor:pointer;">Return to Home</button>
      </div>
    `;
    const homeBtn = playlistViewContent.querySelector('#profile-404-home-btn');
    if (homeBtn) {
      homeBtn.addEventListener('click', () => {
        if (playlistViewContainer) playlistViewContainer.classList.add('hidden');
        if (typeof switchPage === 'function') {
          switchPage(hasListenedSongs() ? 'home' : 'listen');
        } else {
          window.location.pathname = '/';
        }
      });
    }
  }

  function renderCommunityProfile(profile) {
    const bannerUrl = profile.banner || '';
    const avatarUrl = profile.pfp || 'icons/account_avatar.png';
    const nickname = profile.nickname || profile.username || 'Creator';
    const username = profile.username || 'user';
    const makesSongs = Array.isArray(profile.makes_songs) ? profile.makes_songs : [];
    const uploadedSongs = Array.isArray(profile.uploaded_songs) ? profile.uploaded_songs : [];
    const legacySongs = Array.isArray(profile.songs) ? profile.songs : [];

    const finalMakes = makesSongs.length ? makesSongs : (uploadedSongs.length === 0 ? legacySongs : []);
    const finalUploads = uploadedSongs.length ? uploadedSongs : [];

    const makesCount = profile.makes_count || finalMakes.length;
    const uploadsCount = profile.uploads_count || finalUploads.length;

    const totalPlaysMap = (profile.total_plays && typeof profile.total_plays === 'object') ? profile.total_plays : {};
    let realPlaysTotal = 0;
    Object.values(totalPlaysMap).forEach(v => {
      const num = Number(v);
      if (!isNaN(num)) realPlaysTotal += num;
    });
    const totalViews = profile.total_views || realPlaysTotal || 0;

    const customLinks = profile.links || {};
    const bioText = profile.bio || '';
    const blurBanner = profile.blur_banner !== false;

    // Blurry banner background styling
    const bannerBg = bannerUrl
      ? `background: linear-gradient(180deg, rgba(20,20,24,0.3) 0%, rgba(20,20,24,0.7) 45%, #141416 100%), url('${cleanArtworkUrl(bannerUrl, 1800, 700)}') center top / cover no-repeat;`
      : `background: radial-gradient(ellipse at 50% 0%, rgba(252,87,107,0.14) 0%, rgba(20,20,24,0.92) 65%, #141416 100%);`;

    // Map social links to icons
    const linkKeys = Object.keys(customLinks).filter(k => customLinks[k] && customLinks[k].trim());
    const socialIconsHtml = linkKeys.map(k => {
      const u = customLinks[k];
      const safeUrl = escapeHTML(u.startsWith('http') ? u : `https://${u}`);
      let iconSvg = `<svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"/></svg>`;
      const lk = k.toLowerCase();
      if (lk.includes('twitter') || lk.includes('x')) {
        iconSvg = `<svg width="14" height="14" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`;
      } else if (lk.includes('tiktok')) {
        iconSvg = `<svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.88 2.89 2.89 0 0 1-2.89-2.88 2.89 2.89 0 0 1 2.89-2.89c.31 0 .61.05.88.13V9.41a6.33 6.33 0 0 0-.88-.06A6.34 6.34 0 0 0 3 15.69 6.34 6.34 0 0 0 9.34 22a6.34 6.34 0 0 0 6.34-6.31V8.5a8.28 8.28 0 0 0 3.91 1.07V6.69z"/></svg>`;
      } else if (lk.includes('soundcloud')) {
        iconSvg = `<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M1.17 12.22c-.05 0-.09.05-.09.11v4.75c0 .06.04.11.09.11s.09-.05.09-.11v-4.75c0-.06-.04-.11-.09-.11zm1.56-1.5c-.06 0-.11.05-.11.11v6.78c0 .06.05.11.11.11s.11-.05.11-.11v-6.78c0-.06-.05-.11-.11-.11zm1.57-1.34c-.07 0-.13.06-.13.13v8.52c0 .07.06.13.13.13s.13-.06.13-.13V9.51c0-.07-.06-.13-.13-.13zm15.7 1.5c-.53 0-1.02.16-1.44.43-.33-2.76-2.69-4.89-5.56-4.89-.64 0-1.25.11-1.82.3-.22.08-.34.31-.27.53.08.22.31.34.53.27.49-.17 1.01-.26 1.56-.26 2.45 0 4.46 1.83 4.75 4.21.03.24.23.42.47.42.03 0 .06 0 .09-.01.42-.09.85-.14 1.29-.14 2.65 0 4.8 2.15 4.8 4.8s-2.15 4.8-4.8 4.8h-7.6c-.28 0-.5-.22-.5-.5s.22-.5.5-.5h7.6c2.1 0 3.8-1.7 3.8-3.8s-1.7-3.86-3.8-3.86z"/></svg>`;
      } else if (lk.includes('youtube')) {
        iconSvg = `<svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`;
      }
      return `
        <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(k)}"
          style="width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);display:inline-flex;align-items:center;justify-content:center;color:#ffffff;text-decoration:none;transition:all 0.16s ease;"
          onmouseover="this.style.background='rgba(255,255,255,0.15)';this.style.transform='translateY(-2px)';"
          onmouseout="this.style.background='rgba(255,255,255,0.06)';this.style.transform='translateY(0)';">
          ${iconSvg}
        </a>`;
    }).join('');

    playlistViewContent.innerHTML = `
      <div class="community-profile-page" style="position:relative;overflow:hidden;min-height:88vh;padding:48px 24px 64px;margin:-24px -24px 0;border-radius:18px;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;">
        <!-- Backdrop Banner (with customizable blur) -->
        <div style="position:absolute;top:0;left:0;right:0;height:360px;${bannerBg} ${blurBanner ? 'filter:blur(36px);-webkit-filter:blur(36px);transform:scale(1.08);' : ''} pointer-events:none;z-index:0;opacity:0.85;"></div>
        <div style="position:absolute;top:0;left:0;right:0;height:360px;background:linear-gradient(180deg, rgba(20,20,24,0.1) 0%, #141416 100%);pointer-events:none;z-index:1;"></div>

        <div style="position:relative;z-index:2;">
          <!-- Top Profile Header (Clean, No DND presence, No guild tags, No static Creator tag) -->
          <div style="display:flex;flex-direction:column;align-items:center;text-align:center;margin-bottom:34px;">
            <div style="position:relative;margin-bottom:14px;">
              <img src="${cleanArtworkUrl(avatarUrl, 260, 260)}" alt="${escapeHTML(nickname)}"
                style="width:116px;height:116px;border-radius:50%;object-fit:cover;border:3px solid rgba(255,255,255,0.85);box-shadow:0 10px 32px rgba(0,0,0,0.6);background:#18181a;display:block;"
                onerror="this.src='icons/account_avatar.png';" />
            </div>
            <h1 style="font-size:2.05rem;font-weight:750;color:#ffffff;margin:0 0 4px;letter-spacing:-0.025em;line-height:1.2;">${escapeHTML(nickname)}</h1>
            <div style="font-size:0.95rem;color:#8e8e93;margin-bottom:12px;font-weight:500;">@${escapeHTML(username)}</div>

            ${bioText ? `
              <div style="max-width:460px;font-size:0.92rem;line-height:1.45;color:#d0d0d4;margin-bottom:16px;font-weight:450;">
                ${escapeHTML(bioText)}
              </div>
            ` : ''}

            <!-- Social / Platform Links -->
            ${socialIconsHtml ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:8px;">
                ${socialIconsHtml}
              </div>
            ` : ''}
          </div>

          <!-- Main Layout -->
          <div style="display:grid;grid-template-columns:270px 1fr;gap:26px;max-width:1160px;margin:0 auto;" class="profile-layout-grid">
            <!-- Left Column: Total Views Card -->
            <div>
              <div style="background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.075);backdrop-filter:blur(28px);-webkit-backdrop-filter:blur(28px);border-radius:18px;padding:22px 20px;box-shadow:0 14px 40px rgba(0,0,0,0.38);">
                <div style="font-size:0.8rem;font-weight:600;color:#8e8e93;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:16px;">Total views</div>
                <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;padding-bottom:18px;border-bottom:1px solid rgba(255,255,255,0.07);">
                  <div>
                    <div style="font-size:1.75rem;font-weight:750;color:#ffffff;line-height:1.1;letter-spacing:-0.02em;">${totalViews.toLocaleString()}</div>
                    <div style="font-size:0.76rem;color:#8e8e93;margin-top:3px;font-weight:500;">Makes</div>
                  </div>
                  <div style="text-align:right;">
                    <div style="font-size:1.55rem;font-weight:750;color:#e8e8ed;line-height:1.1;letter-spacing:-0.02em;">${uploadsCount.toLocaleString()}</div>
                    <div style="font-size:0.76rem;color:#8e8e93;margin-top:3px;font-weight:500;">Uploads</div>
                  </div>
                </div>
                <button style="width:100%;display:flex;align-items:center;justify-content:center;gap:6px;padding:11px;border-radius:11px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.09);color:#f0f0f2;font-size:0.86rem;font-weight:600;cursor:pointer;transition:all 0.18s ease;">
                  View profile stats <span style="font-size:0.88rem;opacity:0.8;">↗</span>
                </button>
              </div>
            </div>

            <!-- Right Column: Makes / Uploads Tabs, Search, Sort & Song List -->
            <div>
              <!-- Pill Tabs -->
              <div style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.045);padding:4px;border-radius:11px;margin-bottom:16px;border:1px solid rgba(255,255,255,0.08);">
                <button id="profile-tab-makes" class="profile-tab-btn active" style="padding:6px 18px;border-radius:8px;background:rgba(255,255,255,0.12);color:#ffffff;border:none;font-size:0.85rem;font-weight:600;cursor:pointer;transition:all 0.15s ease;">
                  Makes <span style="background:rgba(255,255,255,0.2);padding:1px 7px;border-radius:999px;font-size:0.75rem;margin-left:4px;font-weight:600;">${makesCount}</span>
                </button>
                <button id="profile-tab-uploads" class="profile-tab-btn" style="padding:6px 18px;border-radius:8px;background:transparent;color:#8e8e93;border:none;font-size:0.85rem;font-weight:500;cursor:pointer;transition:all 0.15s ease;">
                  Uploads <span style="background:rgba(255,255,255,0.09);padding:1px 7px;border-radius:999px;font-size:0.75rem;margin-left:4px;font-weight:600;">${uploadsCount}</span>
                </button>
              </div>

              <!-- Search Filter and Sort Controls -->
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;position:relative;">
                <div style="flex:1;position:relative;">
                  <input type="text" id="profile-track-search" placeholder="Search title, artist, album, or paste a track link"
                    style="width:100%;box-sizing:border-box;padding:10px 14px 10px 38px;border-radius:11px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.09);color:#ffffff;font-size:0.88rem;outline:none;" />
                  <svg style="position:absolute;left:13px;top:50%;transform:translateY(-50%);color:#8e8e93;" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                </div>

                <!-- Sort Dropdown Trigger -->
                <div style="position:relative;" id="profile-sort-dropdown-wrap">
                  <button id="profile-sort-btn" style="display:flex;align-items:center;gap:7px;padding:9px 14px;border-radius:11px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.11);color:#ffffff;font-size:0.84rem;font-weight:600;cursor:pointer;white-space:nowrap;">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 15l5 5 5-5M7 9l5-5 5 5"/></svg>
                    <span>Sort: <b id="profile-current-sort-label">Views</b></span>
                    <span style="font-size:0.72rem;opacity:0.7;">⌵</span>
                  </button>

                  <!-- Sort Popover Menu -->
                  <div id="profile-sort-menu" style="display:none;position:absolute;right:0;top:calc(100% + 6px);width:160px;background:#242428;border:1px solid rgba(255,255,255,0.14);border-radius:12px;padding:6px;box-shadow:0 14px 35px rgba(0,0,0,0.6);z-index:100;backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);">
                    <div class="profile-sort-option active" data-sort="views" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:0.82rem;color:#ffffff;cursor:pointer;font-weight:600;">
                      <span>Views</span>
                      <span class="sort-check">✓</span>
                    </div>
                    <div class="profile-sort-option" data-sort="title" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:0.82rem;color:#8e8e93;cursor:pointer;">
                      <span>Title</span>
                      <span class="sort-check" style="display:none;">✓</span>
                    </div>
                    <div class="profile-sort-option" data-sort="artist" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:0.82rem;color:#8e8e93;cursor:pointer;">
                      <span>Artist</span>
                      <span class="sort-check" style="display:none;">✓</span>
                    </div>
                    <div class="profile-sort-option" data-sort="date" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:0.82rem;color:#8e8e93;cursor:pointer;">
                      <span>Upload date</span>
                      <span class="sort-check" style="display:none;">✓</span>
                    </div>
                    <div class="profile-sort-option" data-sort="length" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:0.82rem;color:#8e8e93;cursor:pointer;">
                      <span>Song length</span>
                      <span class="sort-check" style="display:none;">✓</span>
                    </div>
                  </div>
                </div>

                <!-- Sort Order Toggle Arrow (Ascending / Descending) -->
                <button id="profile-sort-dir-btn" title="Toggle Ascending / Descending" style="display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:11px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.11);color:#ffffff;font-size:0.95rem;cursor:pointer;flex-shrink:0;">
                  <span id="profile-sort-dir-arrow">↓</span>
                </button>
              </div>

              <!-- Songs List: Single IDs vs Dynamic Apple Music-Style Stacks -->
              <div id="profile-songs-list" style="display:flex;flex-direction:column;gap:12px;"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Active state trackers
    let activeTab = 'makes'; // 'makes' | 'uploads'
    let currentSort = 'views';
    let currentOrder = 'desc'; // 'asc' | 'desc'
    let searchQuery = '';

    function getActiveSongList() {
      return activeTab === 'makes' ? finalMakes : finalUploads;
    }

    function renderSongList() {
      const container = playlistViewContent.querySelector('#profile-songs-list');
      if (!container) return;

      let list = [...getActiveSongList()];

      // Filter by search query
      if (searchQuery) {
        list = list.filter(item => {
          const sId = (item && typeof item === 'object') ? (item.id || (item.ids && item.ids[0]) || '') : String(item);
          const sTitle = (item && typeof item === 'object') ? (item.title || item.name || `Track ${sId}`) : `Track ${sId}`;
          const sArtist = (item && typeof item === 'object') ? (item.artist || nickname) : nickname;
          const fullText = `${sTitle} ${sArtist} ${sId}`.toLowerCase();
          return fullText.includes(searchQuery);
        });
      }

      // Sort items
      list.sort((a, b) => {
        const idA = (a && typeof a === 'object') ? (a.id || (a.ids && a.ids[0]) || '') : String(a);
        const idB = (b && typeof b === 'object') ? (b.id || (b.ids && b.ids[0]) || '') : String(b);
        const viewsA = totalPlaysMap[idA] || (typeof a === 'object' && a.views) || 0;
        const viewsB = totalPlaysMap[idB] || (typeof b === 'object' && b.views) || 0;
        const titleA = (a && typeof a === 'object') ? (a.title || a.name || idA) : idA;
        const titleB = (b && typeof b === 'object') ? (b.title || b.name || idB) : idB;
        const artistA = (a && typeof a === 'object') ? (a.artist || nickname) : nickname;
        const artistB = (b && typeof b === 'object') ? (b.artist || nickname) : nickname;
        const dateA = (a && typeof a === 'object' && a.uploaded_at) ? a.uploaded_at : 0;
        const dateB = (b && typeof b === 'object' && b.uploaded_at) ? b.uploaded_at : 0;
        const durA = (a && typeof a === 'object' && a.duration) ? a.duration : 0;
        const durB = (b && typeof b === 'object' && b.duration) ? b.duration : 0;

        let comp = 0;
        if (currentSort === 'views') comp = Number(viewsA) - Number(viewsB);
        else if (currentSort === 'title') comp = titleA.localeCompare(titleB);
        else if (currentSort === 'artist') comp = artistA.localeCompare(artistB);
        else if (currentSort === 'date') comp = Number(dateA) - Number(dateB);
        else if (currentSort === 'length') comp = Number(durA) - Number(durB);

        return currentOrder === 'desc' ? -comp : comp;
      });

      if (list.length === 0) {
        container.innerHTML = `
          <div style="padding:48px 24px;text-align:center;color:#8e8e93;background:rgba(255,255,255,0.02);border-radius:14px;border:1px dashed rgba(255,255,255,0.08);">
            No songs found in ${activeTab === 'makes' ? 'Makes' : 'Uploads'}.
          </div>
        `;
        return;
      }

      container.innerHTML = list.map((songItem, idx) => {
        const isMulti = typeof songItem === 'object' && (songItem.single_upload === false || (Array.isArray(songItem.ids) && songItem.ids.length > 1));
        const bundledIds = isMulti ? (songItem.ids || [songItem.id]) : [];
        const variantCount = bundledIds.length || 1;
        const sId = isMulti ? bundledIds[0] : (typeof songItem === 'object' ? (songItem.id || songItem.song_id) : songItem);
        const sTitle = typeof songItem === 'object' ? (songItem.title || songItem.name || `Track ${sId}`) : `Track ${sId}`;
        const sArtist = typeof songItem === 'object' ? (songItem.artist || nickname) : nickname;
        const realPlays = totalPlaysMap[sId] || (typeof songItem === 'object' && songItem.views) || (totalViews ? Math.max(0, Math.floor(totalViews / (list.length || 1))) : 0);
        const sArt = typeof songItem === 'object' ? (songItem.art || 'favicon.svg') : 'favicon.svg';

        if (isMulti) {
          // Exactly 2 variants: 2-card offset stack (matching screenshot 2)
          // 3 or more variants: 3-card offset stack (matching screenshot 1)
          const isTwoCardStack = variantCount === 2;

          return `
            <div class="profile-multi-stack-container" data-song-id="${escapeHTML(sId)}" style="position:relative;margin-bottom:12px;">
              ${!isTwoCardStack ? `
                <!-- Underlay 3 (lowest layer for 3+ stacks) -->
                <div style="position:absolute;left:18px;right:18px;bottom:-10px;height:18px;background:#18181a;border:1px solid rgba(255,255,255,0.06);border-radius:14px;z-index:0;box-shadow:0 6px 16px rgba(0,0,0,0.45);"></div>
              ` : ''}
              
              <!-- Underlay 2 (middle layer for 3+ stacks, or bottom layer for 2 stacks) -->
              <div style="position:absolute;left:10px;right:10px;bottom:-5px;height:18px;background:#202024;border:1px solid rgba(255,255,255,0.09);border-radius:14px;z-index:1;box-shadow:0 4px 12px rgba(0,0,0,0.38);"></div>

              <!-- Main Foreground Card -->
              <div class="profile-song-card profile-stack-main" data-song-id="${escapeHTML(sId)}"
                style="position:relative;z-index:2;display:flex;align-items:center;gap:14px;padding:12px 18px;border-radius:14px;background:#2b2930;border:1px solid rgba(255,255,255,0.14);transition:all 0.18s ease;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,0.3);">
                <img src="${cleanArtworkUrl(sArt, 100, 100)}" alt="" style="width:48px;height:48px;border-radius:8px;object-fit:cover;background:#18181a;flex-shrink:0;" onerror="this.src='favicon.svg';" />
                <div style="flex:1;min-width:0;">
                  <div style="font-size:0.96rem;font-weight:700;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-0.015em;">${escapeHTML(sTitle)}</div>
                  <div style="font-size:0.80rem;color:#a0a0a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHTML(sArtist)}</div>
                </div>

                <div style="display:flex;align-items:center;gap:12px;flex-shrink:0;">
                  <!-- Variant Counter Pill -->
                  <div style="padding:4px 10px;border-radius:8px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.12);font-size:0.78rem;color:#f0f0f2;font-weight:650;">
                    ${variantCount} variants
                  </div>

                  <!-- Views Count Pill -->
                  <div style="display:flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);font-size:0.78rem;color:#d0d0d4;font-weight:550;">
                    <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    <span>${Number(realPlays).toLocaleString()}</span>
                  </div>

                  <!-- Listen Button -->
                  <button class="profile-listen-btn" data-song-id="${escapeHTML(sId)}" style="display:flex;align-items:center;gap:6px;padding:6px 14px;border-radius:8px;background:transparent;border:none;color:#ffffff;font-size:0.85rem;font-weight:600;cursor:pointer;">
                    <span>▷</span> Listen
                  </button>

                  <!-- Expand Arrow -->
                  <span class="profile-stack-arrow" style="font-size:0.85rem;color:#8e8e93;transition:transform 0.2s ease;">⌵</span>
                </div>
              </div>

              <!-- Click-to-Spread Drawer -->
              <div class="profile-stack-drawer hidden" style="display:none;padding:12px 14px;margin:8px 6px 0;background:rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.08);border-radius:12px;">
                <div style="font-size:0.75rem;color:#8e8e93;text-transform:uppercase;margin-bottom:8px;font-weight:650;letter-spacing:0.04em;">All ${variantCount} Song IDs in this Stack:</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${bundledIds.map(bid => `
                    <div class="profile-stack-item-row" data-song-id="${escapeHTML(bid)}" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);cursor:pointer;transition:all 0.15s ease;" onmouseover="this.style.background='rgba(255,255,255,0.09)';" onmouseout="this.style.background='rgba(255,255,255,0.04)';">
                      <div style="font-size:0.82rem;font-weight:600;color:#ffffff;">Track ID: ${escapeHTML(bid)}</div>
                      <button class="profile-listen-btn" data-song-id="${escapeHTML(bid)}" style="padding:4px 10px;border-radius:6px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.16);color:#ffffff;font-size:0.76rem;font-weight:600;cursor:pointer;">
                        ▶ Play ID
                      </button>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          `;
        } else {
          // Standard Single ID Card (NO STACK)
          return `
            <div class="profile-song-card" data-song-id="${escapeHTML(sId)}" style="display:flex;align-items:center;gap:14px;padding:12px 18px;border-radius:14px;background:#2b2930;border:1px solid rgba(255,255,255,0.14);transition:all 0.18s ease;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.22);">
              <img src="${cleanArtworkUrl(sArt, 100, 100)}" alt="" style="width:48px;height:48px;border-radius:8px;object-fit:cover;background:#18181a;flex-shrink:0;" onerror="this.src='favicon.svg';" />
              <div style="flex:1;min-width:0;">
                <div style="font-size:0.96rem;font-weight:700;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-0.015em;">${escapeHTML(sTitle)}</div>
                <div style="font-size:0.80rem;color:#a0a0a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHTML(sArtist)} &bull; ID: ${escapeHTML(sId)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:12px;flex-shrink:0;">
                <div style="display:flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);font-size:0.78rem;color:#d0d0d4;font-weight:550;">
                  <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  <span>${Number(realPlays).toLocaleString()}</span>
                </div>
                <button class="profile-listen-btn" data-song-id="${escapeHTML(sId)}" style="display:flex;align-items:center;gap:6px;padding:6px 14px;border-radius:8px;background:transparent;border:none;color:#ffffff;font-size:0.85rem;font-weight:600;cursor:pointer;">
                  <span>▷</span> Listen
                </button>
              </div>
            </div>
          `;
        }
      }).join('');

      // Click to spread / expand stacked variants
      container.querySelectorAll('.profile-stack-main').forEach(card => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.profile-listen-btn')) return;
          const containerWrap = card.closest('.profile-multi-stack-container');
          if (containerWrap) {
            const drawer = containerWrap.querySelector('.profile-stack-drawer');
            const arrow = containerWrap.querySelector('.profile-stack-arrow');
            if (drawer) {
              const isHidden = drawer.style.display === 'none' || drawer.classList.contains('hidden');
              drawer.style.display = isHidden ? 'block' : 'none';
              drawer.classList.toggle('hidden', !isHidden);
              if (arrow) arrow.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
            }
          }
        });
      });

      // Hook listen buttons
      container.querySelectorAll('.profile-listen-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const sid = btn.dataset.songId;
          if (sid) {
            loadTrackById(sid);
          }
        });
      });

      // Hydrate song cards with real metadata (Title, Artist, Artwork, Duration) from Apple Music / iTunes
      hydrateProfileSongMetadata(container, list);
    }

    // Cache for track metadata in session to avoid duplicate lookups
    window._profileTrackMetaCache = window._profileTrackMetaCache || {};

    async function hydrateProfileSongMetadata(container, songList) {
      if (!container || !Array.isArray(songList) || songList.length === 0) return;

      const idsToFetch = [];
      songList.forEach(item => {
        const isMulti = typeof item === 'object' && (item.single_upload === false || (Array.isArray(item.ids) && item.ids.length > 1));
        const allIds = isMulti ? (item.ids || [item.id]) : [(typeof item === 'object' ? (item.id || item.song_id) : item)];
        allIds.forEach(id => {
          const sid = String(id).trim();
          if (sid && !window._profileTrackMetaCache[sid] && !idsToFetch.includes(sid)) {
            idsToFetch.push(sid);
          }
        });
      });

      // Apply any already cached metadata immediately
      applyCachedMetadataToDom(container);

      if (idsToFetch.length === 0) return;

      // Batch fetch up to 50 IDs at a time from iTunes lookup
      for (let i = 0; i < idsToFetch.length; i += 50) {
        const chunk = idsToFetch.slice(i, i + 50);
        try {
          const res = await fetch(`https://itunes.apple.com/lookup?id=${chunk.join(',')}`);
          if (res.ok) {
            const data = await res.json();
            (data.results || []).forEach(track => {
              if (track && track.trackId) {
                const art100 = track.artworkUrl100 || '';
                const art600 = art100 ? art100.replace('100x100', '600x600') : '';
                window._profileTrackMetaCache[String(track.trackId)] = {
                  title: track.trackName || '',
                  artist: track.artistName || '',
                  album: track.collectionName || '',
                  art: art600 || art100,
                  duration: track.trackTimeMillis || 0
                };
              }
            });
            applyCachedMetadataToDom(container);
          }
        } catch (err) {
          console.warn('[Profile] Metadata hydration fetch failed:', err);
        }
      }
    }

    function applyCachedMetadataToDom(container) {
      if (!container) return;
      Object.keys(window._profileTrackMetaCache).forEach(sid => {
        const meta = window._profileTrackMetaCache[sid];
        if (!meta) return;

        // Update single song cards matching this ID
        container.querySelectorAll(`.profile-song-card[data-song-id="${sid}"]`).forEach(card => {
          const titleEl = card.querySelector('div[style*="font-weight:700"]');
          if (titleEl && meta.title && titleEl.textContent.startsWith('Track ')) {
            titleEl.textContent = meta.title;
          }
          const artistEl = card.querySelector('div[style*="color:#a0a0a6"]');
          if (artistEl && meta.artist) {
            artistEl.innerHTML = `${escapeHTML(meta.artist)} &bull; ID: ${escapeHTML(sid)}`;
          }
          const imgEl = card.querySelector('img');
          if (imgEl && meta.art && (imgEl.src.includes('favicon.svg') || imgEl.src.includes('account_avatar.png'))) {
            imgEl.src = meta.art;
          }
        });

        // Update variant sub-items in stacked drawers
        container.querySelectorAll(`.profile-variant-item[data-song-id="${sid}"]`).forEach(item => {
          const titleEl = item.querySelector('div[style*="font-weight:600"]');
          if (titleEl && meta.title && titleEl.textContent.startsWith('Track ID:')) {
            titleEl.textContent = meta.title;
          }
          const subEl = item.querySelector('div[style*="font-size:0.75rem"]');
          if (subEl && meta.artist) {
            subEl.innerHTML = `${escapeHTML(meta.artist)} &bull; ID: ${escapeHTML(sid)}`;
          }
        });
      });
    }

    // Initialize list render
    renderSongList();

    // Tab switching (Makes vs Uploads)
    const tabMakes = playlistViewContent.querySelector('#profile-tab-makes');
    const tabUploads = playlistViewContent.querySelector('#profile-tab-uploads');

    if (tabMakes && tabUploads) {
      tabMakes.addEventListener('click', () => {
        if (activeTab === 'makes') return;
        activeTab = 'makes';
        tabMakes.classList.add('active');
        tabMakes.style.background = 'rgba(255,255,255,0.12)';
        tabMakes.style.color = '#ffffff';
        tabUploads.classList.remove('active');
        tabUploads.style.background = 'transparent';
        tabUploads.style.color = '#8e8e93';
        renderSongList();
      });

      tabUploads.addEventListener('click', () => {
        if (activeTab === 'uploads') return;
        activeTab = 'uploads';
        tabUploads.classList.add('active');
        tabUploads.style.background = 'rgba(255,255,255,0.12)';
        tabUploads.style.color = '#ffffff';
        tabMakes.classList.remove('active');
        tabMakes.style.background = 'transparent';
        tabMakes.style.color = '#8e8e93';
        renderSongList();
      });
    }

    // Sort Dropdown Popover
    const sortBtn = playlistViewContent.querySelector('#profile-sort-btn');
    const sortMenu = playlistViewContent.querySelector('#profile-sort-menu');
    const sortLabel = playlistViewContent.querySelector('#profile-current-sort-label');
    const sortDirBtn = playlistViewContent.querySelector('#profile-sort-dir-btn');
    const sortDirArrow = playlistViewContent.querySelector('#profile-sort-dir-arrow');

    if (sortBtn && sortMenu) {
      sortBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        sortMenu.style.display = sortMenu.style.display === 'block' ? 'none' : 'block';
      });

      document.addEventListener('click', () => {
        if (sortMenu) sortMenu.style.display = 'none';
      });

      sortMenu.querySelectorAll('.profile-sort-option').forEach(opt => {
        opt.addEventListener('click', (e) => {
          e.stopPropagation();
          currentSort = opt.dataset.sort;
          sortMenu.querySelectorAll('.profile-sort-option').forEach(o => {
            o.classList.remove('active');
            o.style.color = '#8e8e93';
            const chk = o.querySelector('.sort-check');
            if (chk) chk.style.display = 'none';
          });
          opt.classList.add('active');
          opt.style.color = '#ffffff';
          const myChk = opt.querySelector('.sort-check');
          if (myChk) myChk.style.display = 'inline';

          if (sortLabel) {
            sortLabel.textContent = opt.querySelector('span').textContent;
          }
          sortMenu.style.display = 'none';
          renderSongList();
        });
      });
    }

    // Sort Order Direction Arrow (Ascending / Descending)
    if (sortDirBtn && sortDirArrow) {
      sortDirBtn.addEventListener('click', () => {
        currentOrder = currentOrder === 'desc' ? 'asc' : 'desc';
        sortDirArrow.textContent = currentOrder === 'desc' ? '↓' : '↑';
        renderSongList();
      });
    }

    // Search filter input
    const searchInput = playlistViewContent.querySelector('#profile-track-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        renderSongList();
      });
    }
  }

  // ── URL Routing for /album, /artist, /label, /playlist, /curator, /video, /search, /home, /song ──
  function checkUrlRouting() {
    // If the hash contains an OAuth token or callback, ignore it completely here (handled by handleOAuthCallback)
    const rawHashText = window.location.hash || '';
    if (rawHashText.includes('access_token=') || rawHashText.includes('error=')) {
      return false;
    }

    const rawHash = rawHashText.replace(/^#\/?/, '');
    const [hashPath, hashQuery] = rawHash.split('?');

    // Prefer hash route if present; otherwise fall back to pathname
    let path = '';
    let search = '';
    if (hashPath) {
      path = '/' + hashPath;
      search = hashQuery ? `?${hashQuery}` : '';
    } else {
      path = window.location.pathname || '';
      search = window.location.search || '';
    }
    const urlParams = new URLSearchParams(search);

    // 0. Check GitHub Pages SPA redirection param (?p=... or sessionStorage)
    const spaParam = urlParams.get('p') || sessionStorage.getItem('spa_redirect_path');
    if (spaParam) {
      sessionStorage.removeItem('spa_redirect_path');
      const restored = decodeURIComponent(spaParam).replace(/^\/?/, '/');
      const extraQuery = urlParams.get('q') ? '?' + decodeURIComponent(urlParams.get('q')) : '';
      path = restored;
      search = extraQuery;
      try {
        window.history.replaceState(null, '', path + search);
      } catch (_) { }
    }

    // 1. Check entity routes: /label/[slug]/[id], /album/[slug]/[id], /artist/[slug]/[id], /playlist/[slug]/[id], /curator/[slug]/[id], /video/[slug]/[id]
    // Record Label: /label/[slug]/[id] or /label/[id]
    const labelMatch = path.match(/^\/label\/(?:([^/]+)\/)?([^/?#]+)/i);
    if (labelMatch) {
      const slugName = labelMatch[1] ? decodeURIComponent(labelMatch[1]).replace(/-/g, ' ') : '';
      const labelId = labelMatch[2];
      showRecordLabelView(labelId, slugName, { skipUrlSync: true });
      return true;
    }

    // Album: /album/[slug]/[id] or /album/[id] (with optional ?i=[trackId])
    const albumMatch = path.match(/^\/album\/(?:([^/]+)\/)?(\d+)/i);
    if (albumMatch) {
      const slugName = albumMatch[1] ? decodeURIComponent(albumMatch[1]).replace(/-/g, ' ') : '';
      const albumId = albumMatch[2];
      const trackId = urlParams.get('i') || null;
      showAlbumView(albumId, slugName, trackId, { skipUrlSync: true });
      return true;
    }

    // Artist: /artist/[slug]/[id] or /artist/[id]
    const artistMatch = path.match(/^\/artist\/(?:([^/]+)\/)?([^/?#]+)/i);
    if (artistMatch) {
      const slugName = artistMatch[1] ? decodeURIComponent(artistMatch[1]).replace(/-/g, ' ') : '';
      const artistId = artistMatch[2];
      showArtistView(artistId, slugName, { skipUrlSync: true });
      return true;
    }

    // Playlist: /playlist/[slug]/[id] or /playlist/[id]
    const playlistMatch = path.match(/^\/playlist\/(?:([^/]+)\/)?([^/?#]+)/i);
    if (playlistMatch) {
      const slugName = playlistMatch[1] ? decodeURIComponent(playlistMatch[1]).replace(/-/g, ' ') : '';
      const playlistId = playlistMatch[2];
      showRemotePlaylistView(playlistId, slugName, { skipUrlSync: true });
      return true;
    }

    // Curator: /curator/[slug]/[id] or /curator/[id]
    const curatorMatch = path.match(/^\/curator\/(?:([^/]+)\/)?([^/?#]+)/i);
    if (curatorMatch) {
      const slugName = curatorMatch[1] ? decodeURIComponent(curatorMatch[1]).replace(/-/g, ' ') : '';
      const curatorId = curatorMatch[2];
      showCuratorView(curatorId, slugName, { skipUrlSync: true });
      return true;
    }

    // Music Video: /video/[slug]/[id] or /video/[id]
    const videoMatch = path.match(/^\/video\/(?:([^/]+)\/)?(\d+)/i);
    if (videoMatch) {
      const slugName = videoMatch[1] ? decodeURIComponent(videoMatch[1]).replace(/-/g, ' ') : '';
      const videoId = videoMatch[2];
      playMusicVideo(videoId, slugName, '', { skipUrlSync: true });
      return true;
    }

    // Song: /song/[slug]/[id] or /song/[id]
    const songRouteMatch = path.match(/^\/song\/(?:([^/]+)\/)?(\d+)/i);
    if (songRouteMatch) {
      const slugName = songRouteMatch[1] ? decodeURIComponent(songRouteMatch[1]).replace(/-/g, ' ') : '';
      const songId = songRouteMatch[2];
      showSongView(songId, slugName, { skipUrlSync: true });
      return true;
    }

    // 2. Check top-level page routes: /home, /search, /upload, /playlists, /recently-added, /library, /recently-listened
    const cleanPath = path.replace(/\/+$/, '').toLowerCase();
    if (cleanPath === '/home') {
      switchPage('home', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/new') {
      switchPage('new', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/search') {
      const q = urlParams.get('q') || urlParams.get('query') || '';
      switchPage('listen', { skipUrlSync: true });
      if (q && catalogSearch) {
        catalogSearch.value = q;
        if (searchClearBtn) searchClearBtn.classList.remove('hidden');
        performCatalogSearch(q, { skipUrlSync: true });
      }
      return true;
    }
    if (cleanPath === '/upload') {
      switchPage('upload', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/download') {
      switchPage('download-song', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/download/ttml') {
      switchPage('download-ttml', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/playlists') {
      switchPage('playlists', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/recently-added') {
      switchPage('recently-added', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/library') {
      switchPage('library-hub', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/library/artists') {
      switchPage('library-artists', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/library/albums') {
      switchPage('library-albums', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/library/songs') {
      switchPage('songs', { skipUrlSync: true });
      return true;
    }
    if (cleanPath === '/recently-listened') {
      switchPage('recent', { skipUrlSync: true });
      return true;
    }

    // 3. Backwards-compatibility: Check query params ?song=123 or ?id=123
    const querySongId = urlParams.get('song') || urlParams.get('id');
    if (querySongId && /^\d+$/.test(querySongId)) {
      loadTrackById(querySongId);
      return true;
    }

    // 4. Check song route or bare ID: /song/12345 or #12345
    const pathMatch = path.match(/\/song\/(\d+)/i);
    if (pathMatch) {
      showSongView(pathMatch[1], '', { skipUrlSync: true });
      return true;
    }
    const rawHashClean = (window.location.hash || '').replace(/^#\/?/, '').trim();
    if (/^\d{5,}$/.test(rawHashClean)) {
      showSongView(rawHashClean, '', { skipUrlSync: true });
      return true;
    }

    // 5. Community Profile Route: /@username, /user/username, or /slug
    const profileMatch = path.match(/^\/(?:@|user\/)?([a-zA-Z0-9_\-]+)\/?$/i);
    if (profileMatch) {
      const slug = profileMatch[1];
      const reservedSlugs = [
        'home', 'search', 'upload', 'playlists', 'recently-added',
        'library', 'recently-listened', 'album', 'artist', 'playlist',
        'song', 'label', 'curator', 'video', 'player', 'index', 'proxy', 'api', 'player.html'
      ];
      if (!reservedSlugs.includes(slug.toLowerCase())) {
        showCommunityProfileView(slug, { skipUrlSync: true });
        return true;
      }
    }

    return false;
  }

  window.addEventListener('hashchange', checkUrlRouting);
  window.addEventListener('popstate', () => {
    isHandlingPopState = true;
    checkUrlRouting();
    isHandlingPopState = false;
  });

  // ── Context Menu (Solarium Liquid Glass Dropdown & Mobile 76% Centered Modal) ──
  let activeSolariumMenu = null;
  let activeSolariumTrigger = null;
  let solariumPointAnchor = null;

  function ensureSolariumPointAnchor() {
    if (!solariumPointAnchor || !solariumPointAnchor.isConnected) {
      solariumPointAnchor = document.createElement('div');
      solariumPointAnchor.setAttribute('aria-hidden', 'true');
      Object.assign(solariumPointAnchor.style, {
        position: 'fixed',
        width: '28px',
        height: '28px',
        borderRadius: '14px',
        pointerEvents: 'none',
        opacity: '0',
        zIndex: '-1',
      });
      document.body.appendChild(solariumPointAnchor);
    }
    return solariumPointAnchor;
  }

  function destroySolariumContextMenu(animate = true) {
    if (!activeSolariumMenu) return;
    const menu = activeSolariumMenu;
    activeSolariumMenu = null;
    activeSolariumTrigger = null;
    if (animate && menu.state === 'open') {
      menu.close().then(() => menu.destroy());
    } else {
      menu.destroy();
    }
  }

  function buildSolariumContextItems(normalizedSong) {
    const inLib = isSongInLibrary(normalizedSong.trackId);
    const pinned = isPinned(normalizedSong.trackId, 'song');
    return [
      { label: t('ctx_play') || 'Play Now', onSelect: () => handleCtxPlay() },
      { label: t('ctx_play_preview') || 'Play Preview', onSelect: () => handleCtxPlayPreview() },
      { label: t('ctx_play_next') || 'Play Next', onSelect: () => handleCtxPlayNext() },
      { label: t('ctx_play_last') || 'Play Last', onSelect: () => handleCtxPlayLast() },
      { separator: true },
      { label: inLib ? (t('ctx_in_library') || 'In Library') : (t('ctx_add_library') || 'Add to Library'), onSelect: () => handleCtxAddLib() },
      { label: t('ctx_add_playlist') || 'Add to Playlist...', onSelect: () => handleCtxAddPlaylist() },
      { label: pinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin'), onSelect: () => handleCtxPin() },
      { separator: true },
      { label: t('ctx_view_album') || 'View Entire Album', onSelect: () => handleCtxViewAlbum() },
      { label: t('ctx_view_artist') || 'View Artist', onSelect: () => handleCtxViewArtist() },
      { label: t('ctx_favorite') || 'Add to Favorites', onSelect: () => handleCtxFavorite() },
      { label: isSuperFavorite(normalizedSong.trackId) ? 'Remove Super-Favorite (★)' : 'Super-Favorite (★)', onSelect: () => handleCtxSuperFavorite() },
      { separator: true },
      { label: t('ctx_suggest_less') || 'Suggest Less Like This', onSelect: () => handleCtxSuggestLess() },
      { label: t('ctx_mute_track') || 'Mute Track', onSelect: () => handleCtxMuteTrack() },
      { label: t('ctx_mute_artist') || 'Mute Artist', onSelect: () => handleCtxMuteArtist() },
      { separator: true },
      { label: t('ctx_copy_link') || 'Copy Link', onBeforeSelect: () => handleCtxCopyLink(true) },
      { label: t('ctx_copy_embed') || 'Copy Embed Code', onBeforeSelect: () => handleCtxCopyEmbed(true) },
      { label: t('ctx_copy_image') || 'Copy Image', onBeforeSelect: () => handleCtxCopyImage(true) },
      { label: t('ctx_share') || 'Share...', onBeforeSelect: () => handleCtxShare(true) },
      { label: t('ctx_copy_id') || 'Copy Song ID', onBeforeSelect: () => handleCtxCopyId(true) },
    ];
  }

  function showContextMenu(e, song) {
    if (!song) return;
    const normalizedSong = {
      trackId: song.trackId || song.id || song.amTrackId,
      id: song.id || song.trackId || song.amTrackId,
      trackName: song.trackName || song.title || song.name || 'Song',
      name: song.name || song.trackName || song.title || 'Song',
      artistName: song.artistName || song.artist || '',
      artist: song.artist || song.artistName || '',
      collectionName: song.collectionName || song.album || '',
      album: song.album || song.collectionName || '',
      albumId: song.albumId || null,
      artistId: song.artistId || null,
      artworkUrl100: song.artworkUrl100 || song.artUrl || '',
      artUrl: song.artUrl || song.artworkUrl100 || '',
      previewUrl: song.previewUrl || ''
    };
    contextMenuTrack = normalizedSong;
    const isMobile = window.innerWidth <= 768;

    if (isMobile && mobileContextModal) {
      // Mobile 76% Centered Modal
      if (mobModalArt) mobModalArt.src = cleanArtworkUrl(normalizedSong.artworkUrl100 || normalizedSong.artUrl, 300, 300);
      if (mobModalTitle) mobModalTitle.textContent = normalizedSong.trackName;
      if (mobModalSub) mobModalSub.textContent = normalizedSong.artistName;

      const inLib = isSongInLibrary(normalizedSong.trackId);
      if (mobCtxLibLabel) mobCtxLibLabel.textContent = inLib ? t('ctx_in_library') : t('ctx_add_library');

      mobileContextModal.classList.remove('hidden');
      return;
    }

    // Desktop Solarium Liquid Glass Dropdown Menu
    const clickedBtn = e?.target instanceof Element
      ? e.target.closest('.am-song-more-btn, .am-card-3dots-btn, .am-preview-lcd-more-btn, button')
      : null;

    if (activeSolariumMenu && clickedBtn && activeSolariumTrigger === clickedBtn && activeSolariumMenu.state === 'open') {
      destroySolariumContextMenu(true);
      return;
    }
    destroySolariumContextMenu(false);

    let triggerEl = clickedBtn;
    if (!triggerEl) {
      const anchor = ensureSolariumPointAnchor();
      const clientX = e?.clientX ?? e?.pageX ?? 100;
      const clientY = e?.clientY ?? e?.pageY ?? 100;
      anchor.style.left = `${Math.round(clientX - 14)}px`;
      anchor.style.top = `${Math.round(clientY - 14)}px`;
      triggerEl = anchor;
    }

    try {
      if (songContextMenu) songContextMenu.classList.add('hidden');
      const items = buildSolariumContextItems(normalizedSong);
      const triggerRect = triggerEl.getBoundingClientRect();
      const placement = (triggerRect.top + triggerRect.height * 0.5) > window.innerHeight * 0.55 ? 'top-end' : 'bottom-end';
      const menu = new LiquidGlassMenuView(triggerEl, {
        items,
        theme: 'dark',
        width: 228,
        trigger: 'manual',
        placement,
        deferGlass: true,
        onCapture: (ctx, bounds) => capturePreviewBackdrop(ctx, bounds, { blurPx: 10 }),
        onOpen: () => {
          if (menu._menu) menu._menu.style.setProperty('--menuview-z', '99999');
          if (menu._shade) menu._shade.style.setProperty('--menuview-z', '99999');
        },
        onClose: () => {
          if (activeSolariumMenu === menu) {
            activeSolariumMenu = null;
            activeSolariumTrigger = null;
          }
          menu.destroy();
        },
      });
      activeSolariumMenu = menu;
      activeSolariumTrigger = clickedBtn;
      menu.open();
      return;
    } catch (err) {
      console.warn('[ContextMenu] Solarium Liquid Glass dropdown failed, falling back to legacy menu:', err);
    }

    if (songContextMenu) {
      // Fallback Desktop Floating Context Menu
      const inLib = isSongInLibrary(normalizedSong.trackId);
      if (ctxAddLib) ctxAddLib.textContent = inLib ? t('ctx_in_library') : t('ctx_add_library');

      let clientX = e.clientX || e.pageX || 100;
      let clientY = e.clientY || e.pageY || 100;

      const menuHeight = 240;
      let top = clientY;
      if (clientY + menuHeight > window.innerHeight - 20) {
        top = Math.max(12, clientY - menuHeight);
      }

      songContextMenu.style.left = `${Math.min(clientX, window.innerWidth - 220)}px`;
      songContextMenu.style.top = `${top}px`;
      songContextMenu.classList.remove('hidden');
    }
  }

  // Expose globally for mini preview-player & other components
  window.showContextMenu = showContextMenu;

  function hideContextMenu() {
    destroySolariumContextMenu(true);
    if (songContextMenu) songContextMenu.classList.add('hidden');
    if (mobileContextModal) mobileContextModal.classList.add('hidden');
  }

  document.addEventListener('click', (e) => {
    if (songContextMenu && !songContextMenu.contains(e.target) && !e.target.classList.contains('am-song-more-btn') && !e.target.classList.contains('am-card-3dots-btn') && !e.target.classList.contains('am-preview-lcd-more-btn')) {
      songContextMenu.classList.add('hidden');
    }
    if (mobileContextModal && e.target === mobileContextModal) {
      mobileContextModal.classList.add('hidden');
    }
  });

  if (mobModalCloseBtn) {
    mobModalCloseBtn.onclick = hideContextMenu;
  }

  // Context Actions Handler
  const handleCtxPlay = () => {
    if (!contextMenuTrack) return;
    hideContextMenu();
    loadRemoteTrack(contextMenuTrack);
  };

  const handleCtxAddLib = () => {
    if (!contextMenuTrack) return;
    const songId = contextMenuTrack.trackId || contextMenuTrack.id;
    if (isSongInLibrary(songId)) {
      removeSongFromLibrary(songId);
      showToast({ message: t('ctx_removed_from_lib') });
    } else {
      addSongToLibrary(contextMenuTrack);
      showToast({ message: t('ctx_added_to_lib') });
    }
    hideContextMenu();
  };

  const handleCtxAddPlaylist = async () => {
    if (!contextMenuTrack) return;
    hideContextMenu();
    openPlaylistModal(contextMenuTrack);
  };

  // Direct Show Album Handler (Never falls back to plain search)
  const handleCtxViewAlbum = async () => {
    if (!contextMenuTrack) return;
    hideContextMenu();

    let albId = contextMenuTrack.albumId;

    // Resolve authentic albumId via spicyamll song lookup API if not directly present
    if (!albId && (contextMenuTrack.trackId || contextMenuTrack.id)) {
      const sId = contextMenuTrack.trackId || contextMenuTrack.id;
      try {
        const res = await fetch(`${API_BASE}/v1/catalog/kz/songs/${sId}?art[url]=f&fields[albums]=name,url&format[resources]=map&include=albums&l=en-GB&platform=web`);
        if (res.ok) {
          const data = await res.json();
          const sObj = data.resources?.songs?.[String(sId)] || data.data?.[0];
          const albRel = sObj?.relationships?.albums?.data?.[0];
          albId = albRel?.id || sObj?.attributes?.url?.match(/\/album\/[^/]+\/(\d+)/)?.[1];
          if (albId && !contextMenuTrack.collectionName) {
            contextMenuTrack.collectionName = data.resources?.albums?.[albId]?.attributes?.name || sObj?.attributes?.albumName;
          }
        }
      } catch (e) { }
    }

    // Resolve albumId via direct album search lookup only if song API failed
    if (!albId && contextMenuTrack.collectionName) {
      try {
        const searchQuery = contextMenuTrack.artistName ? `${contextMenuTrack.artistName} ${contextMenuTrack.collectionName}` : contextMenuTrack.collectionName;
        const aRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(searchQuery)}&types=albums&limit=5&l=${getCurrentLang()}`);
        if (aRes.ok) {
          const aData = await aRes.json();
          const found = aData.results?.albums?.data?.[0];
          if (found) albId = found.id;
        }
      } catch (e) { }
    }

    if (albId) {
      showAlbumView(albId);
    } else if (contextMenuTrack.collectionName) {
      switchPage('listen');
      catalogSearch.value = contextMenuTrack.collectionName;
      performCatalogSearch(contextMenuTrack.collectionName);
    }
  };

  // Direct Show Artist Handler (Always opens Artist Profile View directly)
  const handleCtxViewArtist = async () => {
    if (!contextMenuTrack) return;
    hideContextMenu();

    let artId = contextMenuTrack.artistId;
    let artName = contextMenuTrack.artistName || contextMenuTrack.artist || '';

    if (!artId && (contextMenuTrack.trackId || contextMenuTrack.id)) {
      const sId = contextMenuTrack.trackId || contextMenuTrack.id;
      try {
        const res = await fetch(`${API_BASE}/song?song=${sId}&l=${getCurrentLang()}`);
        if (res.ok) {
          const data = await res.json();
          const sObj = data.data?.[0] || data.results?.songs?.data?.[0];
          artId = sObj?.relationships?.artists?.data?.[0]?.id;
          if (!artName) artName = sObj?.attributes?.artistName || '';
        }
      } catch (e) { }
    }

    if (!artId && artName) {
      try {
        const artRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(artName)}&limit=10&l=${getCurrentLang()}`);
        if (artRes.ok) {
          const artData = await artRes.json();
          const found = artData.results?.artists?.data?.[0] || artData.results?.top?.data?.find(x => x.type === 'artists');
          if (found) {
            artId = found.id;
            artName = found.attributes?.name || artName;
          }
        }
      } catch (e) { }
    }

    showArtistView(artId || artName, artName || t('badge_artist'));
  };

  const handleCtxFavorite = async () => {
    if (!contextMenuTrack) return;
    hideContextMenu();
    const playlists = await getPlaylists();
    let favPlaylist = playlists.find(p => p.name === 'Favorites');
    if (!favPlaylist) {
      const favId = await createPlaylist('Favorites', 'icons/favorites-playlist-am.png');
      favPlaylist = { id: favId, name: 'Favorites', coverUrl: 'icons/favorites-playlist-am.png' };
    }
    await addTrackToPlaylist(favPlaylist.id, {
      name: contextMenuTrack.trackName || contextMenuTrack.name,
      artist: contextMenuTrack.artistName || contextMenuTrack.artist,
      album: contextMenuTrack.collectionName || contextMenuTrack.album,
      albumId: contextMenuTrack.albumId || null,
      artistId: contextMenuTrack.artistId || null,
      artUrl: cleanArtworkUrl(contextMenuTrack.artworkUrl100 || contextMenuTrack.artUrl, 600, 600),
      amTrackId: contextMenuTrack.trackId || contextMenuTrack.id
    }, null);
    showToast({ message: t('favorites_added') });
  };

  const handleCtxCopyId = async (skipHide = false) => {
    if (!contextMenuTrack) return;
    const id = contextMenuTrack.trackId || contextMenuTrack.id || '';
    if (!skipHide) hideContextMenu();
    if (id) {
      const ok = await copyTextToClipboard(String(id));
      showToast({ message: ok ? (t('ctx_id_copied') || 'Song ID copied!') : String(id) });
    }
  };

  const handleCtxShare = (skipHide = false) => {
    if (!contextMenuTrack) return;
    if (!skipHide) hideContextMenu();
    const songId = contextMenuTrack.trackId || contextMenuTrack.id || '';
    const title = contextMenuTrack.trackName || contextMenuTrack.name || 'Song';
    const artist = contextMenuTrack.artistName || contextMenuTrack.artist || 'Artist';
    const album = contextMenuTrack.collectionName || contextMenuTrack.album || '';
    const albumId = contextMenuTrack.albumId;
    let url = `/song/${songId}`;
    if (albumId) {
      url = `/album/${toSlug(album)}/${albumId}?i=${songId}`;
    }
    shareEntity({
      title: `${title} - ${artist}`,
      text: `Listen to "${title}" by ${artist} on LyricsFlow`,
      url: url
    });
  };

  const handleCtxPlayPreview = async () => {
    if (!contextMenuTrack) return;
    const song = contextMenuTrack;
    hideContextMenu();
    const songId = song.trackId || song.id;
    let previewAudioUrl = song.previewAudioUrl || '';
    if (!previewAudioUrl && songId && !isNaN(Number(songId))) {
      try {
        const res = await fetch(`${API_BASE}/v1/catalog/kz/songs/${encodeURIComponent(songId)}?l=${encodeURIComponent(getCurrentLang() || 'en-US')}`);
        if (res.ok) {
          const j = await res.json();
          const sObj = j.data?.[0] || (j.resources?.songs ? Object.values(j.resources.songs)[0] : null);
          previewAudioUrl = sObj?.attributes?.previews?.[0]?.url || '';
        }
      } catch (_) { }
    }
    if (!previewAudioUrl) {
      showToast({ message: t('preview_unavailable') || 'No preview available for this track.' });
      return;
    }
    previewPlayer.playTrack({
      id: songId,
      title: song.trackName || song.name || 'Track',
      artist: song.artistName || song.artist || '',
      album: song.collectionName || song.album || '',
      albumId: song.albumId || null,
      artistId: song.artistId || null,
      artUrl: cleanArtworkUrl(song.artworkUrl100 || song.artUrl, 600, 600),
      previewUrl: previewAudioUrl,
      durationMs: 30000,
      isPreview: true,
      is_explicit: Boolean(song.is_explicit)
    });
  };

  const handleCtxPlayNext = () => {
    if (!contextMenuTrack) return;
    const s = contextMenuTrack;
    hideContextMenu();
    const id = s.trackId || s.id;
    const item = {
      id,
      title: s.trackName || s.name || 'Track',
      artist: s.artistName || s.artist || '',
      album: s.collectionName || s.album || '',
      albumId: s.albumId || null,
      artistId: s.artistId || null,
      artUrl: cleanArtworkUrl(s.artworkUrl100 || s.artUrl, 600, 600),
      previewUrl: `${API_BASE}/stream?song=${id}&l=en-US`
    };
    if (previewPlayer?.queue) {
      const insertAt = Math.min((previewPlayer.currentIndex ?? -1) + 1, previewPlayer.queue.length);
      previewPlayer.queue.splice(insertAt, 0, item);
    }
    recordQueueAdd(item, 'next');
    showToast({ message: t('ctx_added_play_next') || 'Playing next' });
  };

  const handleCtxPlayLast = () => {
    if (!contextMenuTrack) return;
    const s = contextMenuTrack;
    hideContextMenu();
    const id = s.trackId || s.id;
    const item = {
      id,
      title: s.trackName || s.name || 'Track',
      artist: s.artistName || s.artist || '',
      album: s.collectionName || s.album || '',
      albumId: s.albumId || null,
      artistId: s.artistId || null,
      artUrl: cleanArtworkUrl(s.artworkUrl100 || s.artUrl, 600, 600),
      previewUrl: `${API_BASE}/stream?song=${id}&l=en-US`
    };
    if (previewPlayer?.queue) {
      previewPlayer.queue.push(item);
    }
    recordQueueAdd(item, 'last');
    showToast({ message: t('ctx_added_play_last') || 'Playing last' });
  };

  const handleCtxSuperFavorite = () => {
    if (!contextMenuTrack) return;
    const tr = contextMenuTrack;
    hideContextMenu();
    const id = tr.trackId || tr.id;
    const active = toggleSuperFavorite(id, {
      title: tr.trackName || tr.name || '',
      artist: tr.artistName || tr.artist || '',
      artistId: tr.artistId || null
    });
    showToast({ message: active ? 'Marked as Super-Favorite (2.5x)' : 'Removed Super-Favorite' });
  };

  const handleCtxSuggestLess = () => {
    if (!contextMenuTrack) return;
    const tr = contextMenuTrack;
    hideContextMenu();
    const id = tr.trackId || tr.id;
    markSuggestLess('tracks', id, `${tr.trackName || tr.name || 'Track'} — ${tr.artistName || tr.artist || ''}`);
    showToast({ message: 'We will suggest less like this' });
  };

  const handleCtxMuteTrack = () => {
    if (!contextMenuTrack) return;
    const tr = contextMenuTrack;
    hideContextMenu();
    const id = tr.trackId || tr.id;
    muteTrack(id, `${tr.trackName || tr.name || 'Track'} — ${tr.artistName || tr.artist || ''}`);
    showToast({ message: `Muted "${tr.trackName || tr.name || 'Track'}"` });
  };

  const handleCtxMuteArtist = () => {
    if (!contextMenuTrack) return;
    const tr = contextMenuTrack;
    hideContextMenu();
    const artistKey = tr.artistId || tr.artistName || tr.artist;
    const artistLabel = tr.artistName || tr.artist || 'Artist';
    muteArtist(artistKey, artistLabel);
    showToast({ message: `Muted artist "${artistLabel}"` });
  };

  const handleCtxPin = () => {
    if (!contextMenuTrack) return;
    const nowPinned = togglePinItem({
      id: contextMenuTrack.trackId || contextMenuTrack.id,
      type: 'song',
      name: contextMenuTrack.trackName || contextMenuTrack.name,
      artist: contextMenuTrack.artistName || contextMenuTrack.artist,
      album: contextMenuTrack.collectionName || contextMenuTrack.album,
      albumId: contextMenuTrack.albumId || null,
      artistId: contextMenuTrack.artistId || null,
      artUrl: contextMenuTrack.artworkUrl100 || contextMenuTrack.artUrl
    });
    hideContextMenu();
    showToast({ message: nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_unpinned') || 'Unpinned') });
  };

  const handleCtxCopyLink = async (skipHide = false) => {
    if (!contextMenuTrack) return;
    const songId = contextMenuTrack.trackId || contextMenuTrack.id || '';
    const albumId = contextMenuTrack.albumId;
    const album = contextMenuTrack.collectionName || contextMenuTrack.album || '';
    const path = albumId ? `/album/${toSlug(album)}/${albumId}?i=${songId}` : `/song/${songId}`;
    const fullUrl = `${window.location.origin}${path}`;
    if (!skipHide) hideContextMenu();
    const ok = await copyTextToClipboard(fullUrl);
    showToast({ message: ok ? (t('ctx_link_copied') || 'Link copied') : fullUrl });
  };

  const handleCtxCopyEmbed = async (skipHide = false) => {
    if (!contextMenuTrack) return;
    const songId = contextMenuTrack.trackId || contextMenuTrack.id || '';
    const embedUrl = `${window.location.origin}/embed/song/${encodeURIComponent(songId)}`;
    const embed = `<iframe allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write" frameborder="0" height="175" style="width:100%;max-width:660px;overflow:hidden;border-radius:10px;" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation" src="${embedUrl}"></iframe>`;
    if (!skipHide) hideContextMenu();
    const ok = await copyTextToClipboard(embed);
    showToast({ message: ok ? (t('ctx_embed_copied') || 'Embed code copied') : embedUrl });
  };

  const handleCtxCopyImage = async (skipHide = false) => {
    if (!contextMenuTrack) return;
    const artUrl = cleanArtworkUrl(contextMenuTrack.artworkUrl100 || contextMenuTrack.artUrl, 1000, 1000);
    if (!skipHide) hideContextMenu();
    const ok = await copyImageToClipboard(artUrl);
    showToast({ message: ok ? (t('ctx_image_copied') || 'Image copied') : (t('error') || 'Failed to copy image') });
  };

  const ctxShare = document.getElementById('ctx-share');
  const mobCtxShare = document.getElementById('mob-ctx-share');
  const ctxPlayPreview = document.getElementById('ctx-play-preview');
  const ctxPlayNext = document.getElementById('ctx-play-next');
  const ctxPlayLast = document.getElementById('ctx-play-last');
  const ctxPin = document.getElementById('ctx-pin');
  const ctxCopyLink = document.getElementById('ctx-copy-link');
  const ctxCopyEmbed = document.getElementById('ctx-copy-embed');
  const mobCtxPlayPreview = document.getElementById('mob-ctx-play-preview');
  const mobCtxPin = document.getElementById('mob-ctx-pin');
  const mobCtxPinLabel = document.getElementById('mob-ctx-pin-label');

  // Wire desktop context menu items
  if (ctxPlay) ctxPlay.onclick = handleCtxPlay;
  if (ctxPlayPreview) ctxPlayPreview.onclick = handleCtxPlayPreview;
  if (ctxPlayNext) ctxPlayNext.onclick = handleCtxPlayNext;
  if (ctxPlayLast) ctxPlayLast.onclick = handleCtxPlayLast;
  if (ctxPin) ctxPin.onclick = handleCtxPin;
  if (ctxCopyLink) ctxCopyLink.onclick = handleCtxCopyLink;
  if (ctxCopyEmbed) ctxCopyEmbed.onclick = handleCtxCopyEmbed;
  if (ctxAddLib) ctxAddLib.onclick = handleCtxAddLib;
  if (ctxAddPlaylist) ctxAddPlaylist.onclick = handleCtxAddPlaylist;
  if (ctxViewAlbum) ctxViewAlbum.onclick = handleCtxViewAlbum;
  if (ctxViewArtist) ctxViewArtist.onclick = handleCtxViewArtist;
  if (ctxFavorite) ctxFavorite.onclick = handleCtxFavorite;
  if (ctxShare) ctxShare.onclick = handleCtxShare;
  if (ctxCopyId) ctxCopyId.onclick = handleCtxCopyId;

  // ── Sidebar Pins Tree ──
  let sidebarPinsEditMode = false;
  function renderSidebarPins() {
    const group = document.getElementById('sidebar-pins-group');
    const list = document.getElementById('sidebar-pins-list');
    const editBtn = document.getElementById('sidebar-library-edit-btn');
    if (!group || !list) return;
    const pins = getPins();
    if (!pins.length) {
      group.classList.add('hidden');
      if (editBtn) editBtn.classList.add('hidden');
      sidebarPinsEditMode = false;
      list.innerHTML = '';
      return;
    }
    group.classList.remove('hidden');
    if (editBtn) {
      editBtn.classList.remove('hidden');
      editBtn.textContent = sidebarPinsEditMode ? (t('btn_done') || 'Done') : (t('btn_edit') || 'Edit');
    }
    list.innerHTML = pins.map((p, i) => `
      <li class="am-sidebar-pin-item ${sidebarPinsEditMode ? 'is-editing' : ''}" data-pin-idx="${i}">
        <div class="am-sidebar-pin-art-wrap">
          <img src="${cleanArtworkUrl(p.artUrl, 80, 80)}" class="am-sidebar-pin-art ${p.type === 'artist' ? 'is-circle' : ''}" onerror="this.src='favicon.svg'" alt="">
          ${!sidebarPinsEditMode ? `<span class="am-sidebar-pin-play" aria-hidden="true"><span class="am-svg-icon" style="--svg-url: url('/svg/play-small.svg'); width: 10px; height: 10px;"></span></span>` : ''}
        </div>
        <span class="am-sidebar-pin-name">${escapeHTML(p.name)}</span>
        ${sidebarPinsEditMode ? `<button type="button" class="am-sidebar-pin-remove" data-pin-id="${escapeHTML(p.id)}" data-pin-type="${escapeHTML(p.type)}" aria-label="${t('ctx_unpin') || 'Unpin'}">−</button>` : ''}
      </li>
    `).join('');
    list.querySelectorAll('.am-sidebar-pin-item').forEach(li => {
      li.onclick = (e) => {
        if (e.target.closest('.am-sidebar-pin-remove')) return;
        const p = pins[Number(li.dataset.pinIdx)];
        if (!p) return;
        if (p.type === 'artist') showArtistView(p.id, p.name);
        else if (p.type === 'album') showAlbumView(p.id, p.name);
        else if (p.type === 'playlist') showRemotePlaylistView(p.id, p.name);
        else if (p.type === 'local-playlist') {
          switchPage('playlists', { skipRender: true });
          openLocalPlaylistDetail(Number(p.id));
        }
        else loadRemoteTrack({ id: p.id, trackId: p.id, trackName: p.name, artistName: p.artist, collectionName: p.album, albumId: p.albumId, artistId: p.artistId, artworkUrl100: p.artUrl, artUrl: p.artUrl });
      };
    });
    list.querySelectorAll('.am-sidebar-pin-remove').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        unpinItem(btn.dataset.pinId, btn.dataset.pinType);
      };
    });
  }
  const pinsToggle = document.getElementById('sidebar-pins-toggle');
  if (pinsToggle) {
    pinsToggle.onclick = () => {
      const group = document.getElementById('sidebar-pins-group');
      const expanded = pinsToggle.getAttribute('aria-expanded') !== 'false';
      pinsToggle.setAttribute('aria-expanded', String(!expanded));
      group?.classList.toggle('is-collapsed', expanded);
    };
  }
  const sidebarLibEditBtn = document.getElementById('sidebar-library-edit-btn');
  if (sidebarLibEditBtn) {
    sidebarLibEditBtn.onclick = () => {
      sidebarPinsEditMode = !sidebarPinsEditMode;
      renderSidebarPins();
    };
  }
  window.addEventListener('lyricsflow-library-changed', renderSidebarPins);
  renderSidebarPins();

  // Wire mobile context modal items
  if (mobCtxPlay) mobCtxPlay.onclick = handleCtxPlay;
  if (mobCtxPlayPreview) mobCtxPlayPreview.onclick = handleCtxPlayPreview;
  if (mobCtxPin) mobCtxPin.onclick = handleCtxPin;
  if (mobCtxAddLib) mobCtxAddLib.onclick = handleCtxAddLib;
  if (mobCtxAddPlaylist) mobCtxAddPlaylist.onclick = handleCtxAddPlaylist;
  if (mobCtxViewAlbum) mobCtxViewAlbum.onclick = handleCtxViewAlbum;
  if (mobCtxViewArtist) mobCtxViewArtist.onclick = handleCtxViewArtist;
  if (mobCtxFavorite) mobCtxFavorite.onclick = handleCtxFavorite;
  if (mobCtxShare) mobCtxShare.onclick = handleCtxShare;
  if (mobCtxCopyId) mobCtxCopyId.onclick = handleCtxCopyId;

  // ── Playlist Selection Modal ──
  async function openPlaylistModal(track) {
    if (!playlistModal) return;
    playlistModal.classList.remove('hidden');
    playlistOptionsList.innerHTML = `<div class="am-loading-msg">${t('loading_playlists')}</div>`;

    const playlists = await getPlaylists();
    const customPlaylists = playlists.filter(p => p.name !== 'Favorites');

    if (customPlaylists.length === 0) {
      playlistOptionsList.innerHTML = `<p class="am-empty-msg">${t('playlists_empty')}</p>`;
    } else {
      playlistOptionsList.innerHTML = customPlaylists.map(p => `
        <div class="playlist-option-item" data-id="${p.id}" style="padding:10px;border-radius:8px;cursor:pointer;display:flex;align-items:center;gap:10px;background:rgba(255,255,255,0.05);margin-bottom:8px;">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M4 10h12v2H4v-2zm0-4h12v2H4V6zm0 8h8v2H4v-2zm10 0v6l5-3-5-3z"/></svg>
          <span style="font-weight:600;">${escapeHTML(p.name)}</span>
        </div>
      `).join('');

      playlistOptionsList.querySelectorAll('.playlist-option-item').forEach(el => {
        el.onclick = async () => {
          const pId = parseInt(el.dataset.id, 10);
          await addTrackToPlaylist(pId, {
            name: track.trackName || track.name,
            artist: track.artistName || track.artist,
            album: track.collectionName || track.album,
            albumId: track.albumId || null,
            artistId: track.artistId || null,
            artUrl: cleanArtworkUrl(track.artworkUrl100 || track.artUrl, 600, 600),
            amTrackId: track.trackId || track.id
          }, null);
          playlistModal.classList.add('hidden');
          updateSidebarPlaylists();
          showToast({ message: t('playlist_added_track') });
        };
      });
    }
  }

  if (closePlaylistModal) {
    closePlaylistModal.onclick = () => playlistModal.classList.add('hidden');
  }

  if (modalCreatePlaylistBtn) {
    modalCreatePlaylistBtn.onclick = async () => {
      const name = await aeroPrompt({
        title: t('prompt_enter_playlist_name'),
        placeholder: 'Playlist Name'
      });
      if (name && name.trim()) {
        const id = await createPlaylist(name.trim());
        updateSidebarPlaylists();
        if (contextMenuTrack) {
          await addTrackToPlaylist(id, {
            name: contextMenuTrack.trackName || contextMenuTrack.name,
            artist: contextMenuTrack.artistName || contextMenuTrack.artist,
            album: contextMenuTrack.collectionName || contextMenuTrack.album,
            albumId: contextMenuTrack.albumId || null,
            artistId: contextMenuTrack.artistId || null,
            artUrl: cleanArtworkUrl(contextMenuTrack.artworkUrl100 || contextMenuTrack.artUrl, 600, 600),
            amTrackId: contextMenuTrack.trackId || contextMenuTrack.id
          }, null);
          showToast({ message: t('playlist_added_track') });
        }
        playlistModal.classList.add('hidden');
      }
    };
  }

  // ── Playlists View (User Playlists - All Playlists Grid Screenshot 2) ──
  let playlistsViewToken = 0;
  async function renderPlaylistsPage() {
    if (!playlistsGrid) return;
    const myToken = ++playlistsViewToken;
    const hero = document.querySelector('#page-playlists .am-hero');
    const pageHeader = document.querySelector('#page-playlists .am-page-header-row');
    if (hero) hero.classList.remove('is-detail');
    if (pageHeader) pageHeader.classList.remove('hidden');
    playlistDetail.classList.add('hidden');
    playlistsGrid.classList.remove('hidden');
    playlistsGrid.innerHTML = `<div class="am-loading-msg">${t('loading_playlists')}</div>`;

    const playlists = await getPlaylists();
    if (myToken !== playlistsViewToken) return;
    const displayList = playlists;

    if (displayList.length === 0) {
      playlistsGrid.innerHTML = buildEmptyStateHTML({
        icon: 'playlist',
        title: t('playlists_empty') || 'No Playlists Yet',
        desc: 'Create your first playlist to organize your favorite tracks and synced lyrics.',
        actions: [
          { label: t('lib_create_playlist') || 'Create Playlist', primary: true, action: 'create-playlist' },
          { label: 'Explore New', primary: false, action: 'new' }
        ]
      });
      wireEmptyStateActions(playlistsGrid);
      return;
    }

    const cardsHTML = await Promise.all(displayList.map(async p => {
      const tracks = await getPlaylistTracks(p.id);
      const firstArt = (p.name === 'Favorites' ? 'icons/favorites-playlist.png' : null) || p.coverUrl || tracks[0]?.artUrl || (p.name === 'Favorites' ? 'icons/favorites-playlist.png' : 'favicon.svg');
      return `
        <div class="am-playlist-card animate-fade" data-id="${p.id}">
          <div class="am-playlist-card-art-wrap">
            <img src="${cleanArtworkUrl(firstArt, 500, 500)}" loading="lazy" referrerpolicy="no-referrer" class="am-playlist-card-art" alt="${escapeHTML(p.name)}">
            <button class="am-playlist-card-play-hover" data-id="${p.id}" title="Play">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </button>
          </div>
          <div class="am-playlist-card-title">${escapeHTML(p.name)}</div>
          <div class="am-playlist-card-curator">Apple Music</div>
          ${p.name !== 'Favorites' ? `<button class="playlist-delete-btn" data-id="${p.id}" title="Delete Playlist">✕</button>` : ''}
        </div>
      `;
    }));
    if (myToken !== playlistsViewToken) return;

    playlistsGrid.className = 'am-playlists-grid';
    playlistsGrid.innerHTML = cardsHTML.join('');

    playlistsGrid.querySelectorAll('.am-playlist-card').forEach(card => {
      card.onclick = (e) => {
        const pId = parseInt(card.dataset.id, 10);
        if (e.target.closest('.playlist-delete-btn')) {
          e.stopPropagation();
          aeroConfirm({
            title: 'Delete Playlist',
            message: t('prompt_confirm_delete_playlist'),
            confirmText: 'Delete',
            isDestructive: true
          }).then(confirmed => {
            if (confirmed) {
              deletePlaylist(pId).then(() => {
                renderPlaylistsPage();
                updateSidebarPlaylists();
              });
            }
          });
          return;
        }
        if (e.target.closest('.am-playlist-card-play-hover')) {
          e.stopPropagation();
          getPlaylistTracks(pId).then(tracks => {
            if (tracks.length > 0) {
              queueContextualWithSimilar({
                trackId: tracks[0].amTrackId || tracks[0].id,
                trackName: tracks[0].name || tracks[0].title,
                artistName: tracks[0].artist,
                collectionName: tracks[0].album || 'Playlist',
                artworkUrl100: cleanArtworkUrl(tracks[0].artUrl, 100, 100)
              }, tracks.map(t => ({
                id: t.amTrackId || t.id,
                title: t.name || t.title,
                artist: t.artist,
                album: t.album,
                artUrl: t.artUrl,
                durationMs: 180000
              })), 0);
            }
          });
          return;
        }
        openLocalPlaylistDetail(pId);
      };
    });
  }

  async function openLocalPlaylistDetail(playlistId) {
    const myToken = ++playlistsViewToken;
    const hero = document.querySelector('#page-playlists .am-hero');
    const pageHeader = document.querySelector('#page-playlists .am-page-header-row');
    if (hero) hero.classList.add('is-detail');
    if (pageHeader) pageHeader.classList.add('hidden');
    playlistsGrid.classList.add('hidden');
    playlistDetail.classList.remove('hidden');

    const playlists = await getPlaylists();
    if (myToken !== playlistsViewToken) return;
    const playlist = playlists.find(p => p.id === playlistId);
    const plName = playlist?.name || 'Playlist';

    const tracks = await getPlaylistTracks(playlistId);
    if (myToken !== playlistsViewToken) return;
    const isFav = plName === 'Favorites' || playlist?.name === 'Favorites';
    const firstArt = (isFav ? 'icons/favorites-playlist.png' : null) || playlist?.coverUrl || tracks[0]?.artUrl || (isFav ? 'icons/favorites-playlist.png' : 'favicon.svg');
    const plPinned = isPinned(playlistId, 'local-playlist');
    applyPageThemeColor(firstArt);

    playlistDetail.innerHTML = `
      <div class="am-playlist-detail-header">
        <button class="am-back-btn" id="local-playlist-back-btn" style="position:absolute;top:10px;left:10px;z-index:10;background:rgba(255,255,255,0.08);color:#fff;border:none;border-radius:20px;padding:6px 14px;cursor:pointer;">← Back</button>
        <div class="am-playlist-detail-art-wrap">
          <img src="${cleanArtworkUrl(firstArt, 600, 600)}" class="am-playlist-detail-art" alt="">
        </div>
        <div class="am-playlist-detail-info">
          <h1 class="am-playlist-detail-title">${escapeHTML(plName)}</h1>
          <a class="am-playlist-detail-curator" href="javascript:void(0)">Apple Music</a>
          <div class="am-playlist-detail-meta">Updated Monday • ${tracks.length} songs</div>
          <p class="am-playlist-detail-desc">All your favorite tracks in one playlist.</p>
          <div class="am-playlist-detail-actions">
            <button class="am-playlist-action-pill" id="local-pl-shuffle-btn">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>
              <span>Shuffle</span>
            </button>
            <button class="am-playlist-action-pill primary" id="local-pl-play-btn">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
              <span>Play</span>
            </button>
            <button class="am-playlist-action-pill" id="local-pl-added-btn">
              <span>✓ Added</span>
            </button>
            <button type="button" class="am-playlist-action-pill ${plPinned ? 'is-pinned' : ''}" id="local-pl-pin-btn" title="${plPinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin')}">
              ${PIN_ICON_SVG}
              <span>${plPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_pin') || 'Pin')}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="am-tracklist-table-header">
        <div style="flex: 2;">Song</div>
        <div style="flex: 1.5;">Artist</div>
        <div style="flex: 1.5;">Album</div>
        <div style="width: 70px; text-align: right;">Time</div>
        <div style="width: 40px; text-align: center;"></div>
      </div>

      <div class="am-tracklist" id="local-pl-tracks-list">
        ${tracks.length === 0 ? `<p class="am-empty-msg">${t('playlists_empty_tracks')}</p>` : tracks.map((t, idx) => `
          <div class="am-track-row am-playlist-table-row" data-id="${t.id}" data-idx="${idx}">
            <div class="am-track-num">${idx + 1}</div>
            <div class="am-track-song-cell" style="flex: 2; display: flex; align-items: center; gap: 12px; min-width: 0;">
              <img src="${cleanArtworkUrl(t.artUrl || t.artworkUrl100, 60, 60)}" class="am-song-row-art" loading="lazy" alt="">
              <div class="am-track-title" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHTML(t.name || t.title || 'Track')}</div>
            </div>
            <div class="am-track-artist-cell" style="flex: 1.5; color: rgba(255,255,255,0.7); font-size: 0.88rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 12px;">${escapeHTML(t.artist || '')}</div>
            <div class="am-track-album-cell" style="flex: 1.5; color: rgba(255,255,255,0.55); font-size: 0.88rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 12px;">${escapeHTML(t.album || '')}</div>
            <div class="am-track-duration" style="width: 70px; text-align: right; color: rgba(255,255,255,0.45); font-size: 0.82rem; font-variant-numeric: tabular-nums;">${t.duration_ms ? formatDuration(t.duration_ms) : '3:30'}</div>
            <div style="width: 40px; text-align: center;">
              <button class="am-song-more-btn" data-id="${t.id}">•••</button>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Suggested Songs Box -->
      <div class="am-suggested-songs-box">
        <div class="am-suggested-header">
          <div>
            <h3 class="am-suggested-title">Suggested Songs</h3>
            <p class="am-suggested-sub">Based on the music in this playlist</p>
          </div>
          <button class="am-suggested-refresh-btn" id="local-suggested-refresh-btn">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
            <span>Refresh</span>
          </button>
        </div>
        <div class="am-suggested-list" id="local-suggested-songs-list">
          <div class="am-loading-msg">${t('loading')}</div>
        </div>
      </div>
    `;

    const backBtn = playlistDetail.querySelector('#local-playlist-back-btn');
    if (backBtn) backBtn.onclick = () => {
      clearPageThemeColor();
      renderPlaylistsPage();
    };

    const localPinBtn = playlistDetail.querySelector('#local-pl-pin-btn');
    if (localPinBtn) {
      localPinBtn.onclick = () => {
        const nowPinned = togglePinItem({
          id: playlistId,
          type: 'local-playlist',
          name: plName,
          artist: 'Playlist',
          artUrl: firstArt
        });
        localPinBtn.classList.toggle('is-pinned', nowPinned);
        localPinBtn.title = nowPinned ? (t('ctx_unpin') || 'Unpin') : (t('ctx_pin') || 'Pin');
        const lbl = localPinBtn.querySelector('span');
        if (lbl) lbl.textContent = nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_pin') || 'Pin');
        showToast({ message: nowPinned ? (t('ctx_pinned') || 'Pinned') : (t('ctx_unpinned') || 'Unpinned') });
      };
    }

    const playBtn = playlistDetail.querySelector('#local-pl-play-btn');
    if (playBtn && tracks.length > 0) {
      playBtn.onclick = () => {
        queueContextualWithSimilar({
          trackId: tracks[0].amTrackId || tracks[0].id,
          trackName: tracks[0].name || tracks[0].title,
          artistName: tracks[0].artist,
          collectionName: tracks[0].album || plName,
          artworkUrl100: cleanArtworkUrl(tracks[0].artUrl, 100, 100)
        }, tracks.map(t => ({
          id: t.amTrackId || t.id,
          title: t.name || t.title,
          artist: t.artist,
          album: t.album,
          artUrl: t.artUrl,
          durationMs: 180000
        })), 0);
      };
    }

    const shuffleBtn = playlistDetail.querySelector('#local-pl-shuffle-btn');
    if (shuffleBtn && tracks.length > 0) {
      shuffleBtn.onclick = () => {
        const randIdx = Math.floor(Math.random() * tracks.length);
        const tr = tracks[randIdx];
        queueContextualWithSimilar({
          trackId: tr.amTrackId || tr.id,
          trackName: tr.name || tr.title,
          artistName: tr.artist,
          collectionName: tr.album || plName,
          artworkUrl100: cleanArtworkUrl(tr.artUrl, 100, 100)
        }, tracks.map(t => ({
          id: t.amTrackId || t.id,
          title: t.name || t.title,
          artist: t.artist,
          album: t.album,
          artUrl: t.artUrl,
          durationMs: 180000
        })), randIdx);
      };
    }

    playlistDetail.querySelectorAll('#local-pl-tracks-list .am-track-row').forEach(row => {
      row.onclick = (e) => {
        const idx = parseInt(row.dataset.idx, 10);
        const tr = tracks[idx];
        if (!tr) return;

        if (e.target.closest('.am-song-more-btn')) {
          e.stopPropagation();
          showContextMenu(e, {
            trackId: tr.amTrackId || tr.id,
            trackName: tr.name || tr.title,
            artistName: tr.artist,
            collectionName: tr.album || plName,
            albumId: tr.albumId || null,
            artistId: tr.artistId || null,
            artworkUrl100: cleanArtworkUrl(tr.artUrl, 100, 100)
          });
          return;
        }

        queueContextualWithSimilar({
          trackId: tr.amTrackId || tr.id,
          trackName: tr.name || tr.title,
          artistName: tr.artist,
          collectionName: tr.album || plName,
          artworkUrl100: cleanArtworkUrl(tr.artUrl, 100, 100)
        }, tracks.map(t => ({
          id: t.amTrackId || t.id,
          title: t.name || t.title,
          artist: t.artist,
          album: t.album,
          artUrl: t.artUrl,
          durationMs: 180000
        })), idx);
      };
    });

    // Local suggested songs loader
    const loadLocalSuggestions = async () => {
      const box = playlistDetail.querySelector('#local-suggested-songs-list');
      if (!box) return;
      box.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;
      try {
        const sampleArtist = tracks[0]?.artist || 'Taylor Swift';
        const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(sampleArtist)}&types=songs&limit=10&l=en-US`);
        if (sRes.ok) {
          const sData = await sRes.json();
          const sSongs = sData.results?.songs?.data || [];
          const existingIds = new Set(tracks.map(t => String(t.amTrackId || t.id)));
          const filtered = sSongs.filter(s => !existingIds.has(String(s.id))).slice(0, 6);
          if (filtered.length === 0) {
            box.innerHTML = `<p class="am-empty-msg">No suggestions found.</p>`;
            return;
          }
          box.innerHTML = filtered.map(s => {
            const a = s.attributes || {};
            const art = cleanArtworkUrl(a.artwork?.url, 100, 100);
            return `
              <div class="am-suggested-song-row" data-id="${s.id}">
                <img src="${art}" class="am-suggested-art" loading="lazy" alt="">
                <div class="am-suggested-info">
                  <div class="am-suggested-title">${escapeHTML(a.name || 'Song')}</div>
                  <div class="am-suggested-artist">${escapeHTML(a.artistName || '')}</div>
                </div>
                <button class="am-suggested-add-btn" data-id="${s.id}" title="Add to Playlist">+</button>
              </div>
            `;
          }).join('');

          box.querySelectorAll('.am-suggested-song-row').forEach(sRow => {
            sRow.onclick = async (e) => {
              const sId = sRow.dataset.id;
              if (e.target.closest('.am-suggested-add-btn')) {
                e.stopPropagation();
                const songObj = filtered.find(x => String(x.id) === String(sId));
                if (songObj) {
                  const sAttr = songObj.attributes || {};
                  await addTrackToPlaylist(playlistId, {
                    name: sAttr.name,
                    artist: sAttr.artistName,
                    album: sAttr.albumName,
                    artUrl: cleanArtworkUrl(sAttr.artwork?.url, 500, 500),
                    amTrackId: sId
                  }, null);
                  showToast({ message: 'Added to playlist!' });
                  openLocalPlaylistDetail(playlistId);
                }
                return;
              }
              if (sId) loadTrackById(sId);
            };
          });
        }
      } catch (_) {
        box.innerHTML = '';
      }
    };

    loadLocalSuggestions();

    const refBtn = playlistDetail.querySelector('#local-suggested-refresh-btn');
    if (refBtn) refBtn.onclick = () => loadLocalSuggestions();
  }

  if (playlistBackBtn) {
    playlistBackBtn.onclick = () => renderPlaylistsPage();
  }

  if (createPlaylistBtn) {
    createPlaylistBtn.onclick = async () => {
      const name = await aeroPrompt({
        title: t('prompt_enter_playlist_name'),
        placeholder: 'Playlist Name'
      });
      if (name && name.trim()) {
        await createPlaylist(name.trim());
        renderPlaylistsPage();
        updateSidebarPlaylists();
      }
    };
  }

  // ── Favorites Page (Apple Music Favourite Songs Playlist Layout) ──
  async function renderFavoritesPage() {
    const favoriteGrid = document.getElementById('favorite-tracks-grid');
    if (!favoriteGrid) return;
    favoriteGrid.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;

    const playlists = await getPlaylists();
    const favPlaylist = playlists.find(p => p.name === 'Favorites');
    const tracks = favPlaylist ? await getPlaylistTracks(favPlaylist.id) : [];
    const profile = getUserProfile?.() || {};
    const ownerName = profile.name || t('setup_name_placeholder') || 'Listener';
    const countLabel = `${tracks.length} ${tracks.length === 1 ? (t('word_song') || 'song') : (t('word_songs') || 'songs')}`;

    const formatMs = (ms) => {
      if (!ms || isNaN(ms)) return '';
      const totalSec = Math.floor(ms / 1000);
      const m = Math.floor(totalSec / 60);
      const s = String(totalSec % 60).padStart(2, '0');
      return `${m}:${s}`;
    };

    const rowsHTML = tracks.length ? `
      <div class="am-fav-table">
        <div class="am-fav-table-head">
          <div class="am-fav-col-song">${t('col_song') || 'Song'}</div>
          <div class="am-fav-col-artist">${t('col_artist') || 'Artist'}</div>
          <div class="am-fav-col-album">${t('col_album') || 'Album'}</div>
          <div class="am-fav-col-time">${t('col_time') || 'Time'}</div>
        </div>
        <div class="am-fav-table-body">
          ${tracks.map((tr, i) => {
            const safeName = escapeHTML(tr.name || tr.trackName || tr.title || 'Unknown');
            const safeArtist = escapeHTML(tr.artist || tr.artistName || 'Unknown');
            const safeAlbum = escapeHTML(tr.album || tr.collectionName || '');
            const artUrl = cleanArtworkUrl(tr.artUrl || tr.artworkUrl100, 120, 120);
            const dur = formatMs(tr.durationMs || tr.durationInMillis);
            return `
              <div class="am-fav-row" data-index="${i}" role="button" tabindex="0">
                <div class="am-fav-col-song">
                  <span class="am-svg-icon am-fav-row-star" style="--svg-url: url('/svg/star-filled.svg')" aria-hidden="true"></span>
                  <img src="${artUrl}" class="am-fav-row-art" loading="lazy" referrerpolicy="no-referrer" onerror="this.src='favicon.svg'" alt="">
                  <span class="am-fav-row-title">${safeName}</span>
                </div>
                <div class="am-fav-col-artist">${safeArtist}</div>
                <div class="am-fav-col-album">${safeAlbum}</div>
                <div class="am-fav-col-time">
                  <span>${dur}</span>
                  <button type="button" class="am-fav-row-more am-song-more-btn" data-index="${i}" aria-label="${t('ctx_more') || 'More'}">
                    <span class="am-svg-icon" style="--svg-url: url('/svg/more.svg'); width: 18px; height: 18px;" aria-hidden="true"></span>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : buildEmptyStateHTML({
        icon: 'star',
        title: t('favorites_empty') || 'No Favourite Songs Yet',
        desc: 'Star any song to build your personal favourites collection.',
        actions: [
          { label: 'Search Songs', primary: true, action: 'listen' },
          { label: 'Explore New', primary: false, action: 'new' }
        ]
      });

    favoriteGrid.innerHTML = `
      <div class="am-fav-header">
        <div class="am-fav-artwork-wrap">
          <img src="icons/favorites-playlist-am.png" onerror="this.onerror=null;this.src='svg/favourite-songs-cover.svg'" alt="" class="am-fav-artwork">
        </div>
        <div class="am-fav-meta">
          <h1 class="am-fav-title">
            <span>${t('nav_favorites') || 'Favourite Songs'}</span>
            <span class="am-svg-icon am-fav-title-star" style="--svg-url: url('/svg/star-filled.svg')" aria-hidden="true"></span>
          </h1>
          <div class="am-fav-owner">${escapeHTML(ownerName)}</div>
          <div class="am-fav-sub">${escapeHTML(countLabel)}</div>
          <div class="am-fav-actions">
            <button type="button" class="am-album-glass-circle-btn" id="fav-shuffle-btn" aria-label="${t('btn_shuffle') || 'Shuffle'}" title="${t('btn_shuffle') || 'Shuffle'}" ${tracks.length ? '' : 'disabled'}>
              <span class="am-svg-icon" style="--svg-url: url('/svg/shuffle-pill.svg'); width: 16px; height: 13px;" aria-hidden="true"></span>
            </button>
            <button type="button" class="am-album-play-pill-btn" id="fav-play-btn" ${tracks.length ? '' : 'disabled'}>
              <span class="am-svg-icon" style="--svg-url: url('/svg/play-small.svg'); width: 13px; height: 13px;" aria-hidden="true"></span>
              <span>${t('btn_play') || 'Play'}</span>
            </button>
          </div>
        </div>
      </div>
      ${rowsHTML}
    `;
    wireEmptyStateActions(favoriteGrid);

    const playAt = (startIdx, shuffle = false) => {
      if (!tracks.length) return;
      const list = shuffle ? [...tracks].sort(() => Math.random() - 0.5) : tracks;
      const chosen = list[shuffle ? 0 : startIdx] || list[0];
      const mappedQueue = list.map(tr => ({
        id: tr.amTrackId || tr.id || tr.trackId,
        trackId: tr.amTrackId || tr.id || tr.trackId,
        trackName: tr.name || tr.trackName || tr.title,
        artistName: tr.artist || tr.artistName,
        collectionName: tr.album || tr.collectionName,
        albumId: tr.albumId || null,
        artistId: tr.artistId || null,
        artUrl: tr.artUrl || tr.artworkUrl100
      }));
      loadRemoteTrack(mappedQueue[shuffle ? 0 : startIdx], mappedQueue);
    };

    const playBtn = favoriteGrid.querySelector('#fav-play-btn');
    const shufBtn = favoriteGrid.querySelector('#fav-shuffle-btn');
    if (playBtn) playBtn.onclick = () => playAt(0, false);
    if (shufBtn) shufBtn.onclick = () => playAt(0, true);

    favoriteGrid.querySelectorAll('.am-fav-row').forEach(row => {
      row.onclick = (e) => {
        if (e.target.closest('.am-fav-row-more')) return;
        playAt(Number(row.dataset.index), false);
      };
    });
    favoriteGrid.querySelectorAll('.am-fav-row-more').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tr = tracks[Number(btn.dataset.index)];
        if (tr) showContextMenu(e, tr);
      };
    });
  }

  // ── Recent Page ──
  async function renderRecentPage() {
    const recentGrid = document.getElementById('recent-tracks-grid');
    if (!recentGrid) return;
    let recentTracks = [];
    try {
      const res = await fetch(`${API_BASE}/v1/me/recently-played?limit=50`, { credentials: 'include' });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          recentTracks = rows.map(r => ({
            id: r.song_id,
            trackId: r.song_id,
            amTrackId: r.song_id,
            title: r.title,
            name: r.title,
            artist: r.artist,
            artistName: r.artist,
            artUrl: r.artwork_url,
            artworkUrl100: r.artwork_url
          }));
        }
      }
    } catch (_) { }

    if (!recentTracks.length) {
      recentTracks = JSON.parse(localStorage.getItem('lyricsflow_recent_tracks') || '[]');
    }

    if (!recentTracks.length) {
      recentGrid.innerHTML = `<div class="am-error-msg">${t('recent_empty')}</div>`;
    } else {
      renderTrackGrid(recentGrid, recentTracks, true);
    }
  }

  // ── Helper to render grids of tracks ──
  async function renderTrackGrid(container, tracks, isRemote = false) {
    if (!container) return;
    container.innerHTML = tracks.map((t, i) => {
      const safeName = escapeHTML(t.name || t.trackName || t.title || 'Unknown');
      const safeArtist = escapeHTML(t.artist || t.artistName || 'Unknown');
      const artUrl = cleanArtworkUrl(t.artUrl || t.artworkUrl100, 300, 300);
      return `
        <div class="trending-card animate-fade" data-index="${i}" data-id="${t.id || t.trackId || ''}">
          <div class="trending-art">
            <img src="${cleanArtworkUrl(artUrl)}" loading="lazy" referrerpolicy="no-referrer" alt="${safeName}">
          </div>
          <div class="trending-info">
            <h4>${safeName}</h4>
            <p>${safeArtist}</p>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.trending-card').forEach(card => {
      card.onclick = async () => {
        const idx = parseInt(card.dataset.index, 10);
        const track = tracks[idx];
        if (!track) return;

        if (prepOverlay) {
          prepOverlay.classList.add('active');
          prepStatus.textContent = t('loading_tracks');
        }

        try {
          await clearQueue();

          for (let i = 0; i < tracks.length; i++) {
            const t = tracks[i];
            let buffer = t.buffer;

            if (!buffer && (t.amTrackId || t.trackId)) {
              prepStatus.textContent = `Fetching ${i + 1}/${tracks.length}: ${t.name || t.trackName || ''}...`;
              const trackId = t.amTrackId || t.trackId;
              const audioUrl = `${API_BASE}/download?song=${trackId}`;
              const resp = await robustFetch(audioUrl, { skipProxy: true });
              buffer = await resp.arrayBuffer();

              if (t.id && (t.amTrackId || t.trackId)) {
                await updatePlaylistTrack(t.id, {
                  buffer,
                  type: isMP4Buffer(buffer) ? 'audio/mp4' : 'audio/mpeg'
                });
              }
            }

            const metadata = {
              name: t.name || t.trackName || t.title || 'Unknown',
              artist: t.artist || t.artistName || 'Unknown Artist',
              album: t.album || t.collectionName || '',
              albumId: t.albumId || null,
              artistId: t.artistId || null,
              artUrl: cleanArtworkUrl(t.artUrl || t.artworkUrl100, 600, 600),
              type: t.type || (buffer ? (isMP4Buffer(buffer) ? 'audio/mp4' : 'audio/mpeg') : 'audio/mpeg'),
              ttml: t.ttml || '__AUTO_FETCH__',
              amTrackId: t.amTrackId || t.trackId || null
            };
            await addTrackToQueue(buffer || null, metadata);
          }

          setCurrentIndex(idx);
          const drawer = document.getElementById('player-drawer');
          const drawerIframe = document.getElementById('player-drawer-iframe');
          if (drawer && drawerIframe) {
            drawerIframe.src = 'player.html';
            drawer.classList.add('open');
            if (prepOverlay) prepOverlay.classList.remove('active');
          } else {
            window.location.href = 'player.html';
          }
        } catch (err) {
          console.error("Failed to load track grid:", err);
          if (prepOverlay) prepOverlay.classList.remove('active');
          showToast({ message: 'Error loading tracks: ' + err.message });
        }
      };
    });
  }

  // ── Remote Playlist View (Lady Gaga / Amr Diab design with Animated Artwork) ──
  async function openRemotePlaylistView(playlistId, playlistName) {
    if (!playlistViewContainer) return;

    if (artistViewContainer) artistViewContainer.classList.add('hidden');
    if (albumViewContainer) albumViewContainer.classList.add('hidden');
    if (listenInitialContent) listenInitialContent.classList.add('hidden');
    if (searchResultsContainer) searchResultsContainer.classList.add('hidden');
    playlistViewContainer.classList.remove('hidden');

    playlistViewContent.innerHTML = `<div class="am-loading-msg">${t('loading_playlist')}</div>`;

    try {
      const playlistApiUrl = `${API_BASE}/playlist?playlist=${playlistId}&storefront=us&l=en-US&extend=editorialVideo,editorialArtwork,editorialNotes,trackCount,extendedAssetUrls&include=tracks,curator&include[tracks]=artists,albums,composers&views=animated-artwork`;
      const res = await fetch(playlistApiUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const tracks = data.parsed_tracks || [];
      let name = data.name || playlistName;
      let curator = data.curator_name || 'Apple Music';
      let description = data.description || '';
      if (isArabicLocaleActive()) {
        const [arPl] = await Promise.all([
          playlistId ? fetchLocalizedEntity('playlists', playlistId, API_BASE, { extraParams: 'extend=editorialNotes,plainEditorialNotes' }) : Promise.resolve(null),
          localizeEntityListInPlace('songs', tracks, API_BASE),
        ]);
        if (arPl) {
          if (arPl.name) name = arPl.name;
          if (arPl.curatorName) curator = arPl.curatorName;
          const arDesc = arPl.editorialNotes?.standard || arPl.editorialNotes?.short || (typeof arPl.description === 'string' ? arPl.description : arPl.description?.standard || arPl.description?.short);
          if (arDesc) description = arDesc;
        }
      }
      const art = cleanArtworkUrl(data.artwork_url, 600, 600);
      const isMobile = window.innerWidth <= 768;

      // Extract Animated Artwork videos
      const rawData = data.raw_data?.data?.[0] || data.data?.[0] || data;
      const editorialVideo = rawData?.attributes?.editorialVideo || rawData?.editorialVideo || {};
      const animatedArtworkViews = rawData?.views?.['animated-artwork']?.data?.[0]?.attributes || {};

      const motionDetailTallVideo = editorialVideo.motionDetailTall?.video || animatedArtworkViews.motionDetailTall?.video || null;
      const motionSquareVideo = editorialVideo.motionSquareVideo1x1?.video || animatedArtworkViews.motionSquareVideo1x1?.video || null;

      const tracksHTML = tracks.map((t, i) => `
        <div class="am-track-row" data-id="${t.id}" data-idx="${i}">
          <div class="am-track-num">${i + 1}</div>
          ${t.artwork_url ? `<img src="${cleanArtworkUrl(t.artwork_url, 60, 60)}" class="am-song-row-art" loading="lazy" referrerpolicy="no-referrer" alt="">` : ''}
          <div class="am-track-info">
            <div class="am-track-title">${escapeHTML(t.title || '')}</div>
            <div class="am-track-sub">${escapeHTML(t.artist || '')}${t.album ? ' • ' + escapeHTML(t.album) : ''}</div>
          </div>
          ${t.is_explicit ? '<span class="am-explicit-tag">E</span>' : ''}
          <div class="am-track-duration">${formatDuration(t.duration_ms)}</div>
          <button class="am-song-more-btn" data-id="${t.id}" data-idx="${i}">•••</button>
        </div>
      `).join('') || `<p class="am-empty-msg">${t('playlists_empty_tracks')}</p>`;

      if (isMobile) {
        // Mobile Layout matching screenshot
        const hasTallVideo = !!motionDetailTallVideo;
        playlistViewContent.innerHTML = `
          <div class="am-playlist-mob-hero">
            ${hasTallVideo ? `
              <video class="am-playlist-mob-video-bg" autoplay loop muted playsinline poster="${art}">
                <source src="${motionDetailTallVideo}" type="video/mp4">
              </video>
            ` : `
              <div class="am-playlist-mob-img-bg" style="background-image: url('${art}');"></div>
            `}
            <div class="am-playlist-mob-overlay"></div>

            <!-- Top Nav Bar -->
            <div class="am-playlist-mob-top-bar">
              <button class="am-artist-mob-nav-btn" id="playlist-mob-back-btn" aria-label="Back">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>
              </button>
              <div class="am-artist-mob-top-right">
                <button class="am-artist-mob-nav-btn" id="playlist-mob-share-btn" aria-label="Share">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                </button>
                <button class="am-artist-mob-nav-btn" id="playlist-mob-more-btn" aria-label="More">•••</button>
              </div>
            </div>

            <!-- Centered Header Content -->
            <div class="am-playlist-mob-center">
              <h1 class="am-playlist-mob-title">${escapeHTML(name)}</h1>
              <div class="am-playlist-mob-curator">${escapeHTML(curator)}</div>
              <div class="am-playlist-mob-meta">${tracks.length} songs</div>

              <!-- Controls: Shuffle, Large Pill Play, Add -->
              <div class="am-playlist-mob-actions-row">
                <button class="am-playlist-circle-icon-btn" id="playlist-shuffle-btn" title="Shuffle">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>
                </button>

                <button class="am-playlist-pill-play-btn" id="playlist-play-all-btn">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  <span>Play</span>
                </button>

                <button class="am-playlist-circle-icon-btn" id="playlist-add-btn" title="Add to Library">
                  <span>+</span>
                </button>
              </div>

              ${description ? `
                <div class="am-playlist-mob-desc">
                  "${escapeHTML(description.replace(/<[^>]*>/g, ''))}"
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Tracklist -->
          <div class="am-tracklist am-playlist-mob-tracklist">${tracksHTML}</div>
          <div class="am-album-footer-info" style="padding: 20px;">
            <p class="am-footer-date">${escapeHTML(curator)} • ${t('lib_songs_count', { count: tracks.length })}</p>
          </div>
        `;
      } else {
        // Desktop / Tablet Layout matching screenshot
        const hasSquareVideo = !!motionSquareVideo;
        playlistViewContent.innerHTML = `
          <div class="am-playlist-desktop-header">
            <div class="am-playlist-art-wrap">
              ${hasSquareVideo ? `
                <video class="am-playlist-square-video" autoplay loop muted playsinline poster="${art}">
                  <source src="${motionSquareVideo}" type="video/mp4">
                </video>
              ` : `
                <img src="${art}" class="am-playlist-cover-art" onerror="this.src='favicon.svg'" alt="">
              `}
            </div>
            <div class="am-playlist-desktop-info">
              <h1 class="am-playlist-desktop-title">${escapeHTML(name)}</h1>
              <h2 class="am-playlist-desktop-curator">${escapeHTML(curator)}</h2>
              <div class="am-playlist-desktop-meta">Updated Monday • ${tracks.length} songs</div>
              ${description ? `<p class="am-playlist-desktop-desc">${escapeHTML(description.replace(/<[^>]*>/g, ''))}</p>` : ''}
              <div class="am-playlist-desktop-actions">
                <button class="am-playlist-action-pill" id="playlist-shuffle-btn">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>
                  <span>Shuffle</span>
                </button>
                <button class="am-playlist-action-pill primary" id="playlist-play-all-btn">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  <span>Play</span>
                </button>
                <button class="am-playlist-action-pill" id="playlist-added-btn">
                  <span>✓ Added</span>
                </button>
                <button class="am-artist-mob-nav-btn" id="playlist-desktop-share-btn" title="Share" style="background: rgba(255,255,255,0.08); border-radius: 50%; width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; color: #fa586a;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                </button>
              </div>
            </div>
          </div>

          <div class="am-tracklist-table-header">
            <div style="flex: 2;">Song</div>
            <div style="flex: 1.5;">Artist</div>
            <div style="flex: 1.5;">Album</div>
            <div style="width: 70px; text-align: right;">Time</div>
            <div style="width: 40px; text-align: center;"></div>
          </div>

          <div class="am-tracklist">${tracksHTML}</div>
          <div class="am-album-footer-info">
            <p class="am-footer-date">${escapeHTML(curator)} • ${t('lib_songs_count', { count: tracks.length })}</p>
          </div>

          <!-- Suggested Songs Section (Screenshots 3 & 4) -->
          <div class="am-suggested-songs-box">
            <div class="am-suggested-header">
              <div>
                <h3 class="am-suggested-title">Suggested Songs</h3>
                <p class="am-suggested-sub">Based on the music in this playlist</p>
              </div>
              <button class="am-suggested-refresh-btn" id="suggested-refresh-btn">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
                <span>Refresh</span>
              </button>
            </div>
            <div class="am-suggested-list" id="suggested-songs-list">
              <div class="am-loading-msg">${t('loading')}</div>
            </div>
          </div>
        `;
      }

      // Share button handler
      const pShareBtn = playlistViewContent.querySelector('#playlist-mob-share-btn') || playlistViewContent.querySelector('#playlist-desktop-share-btn');
      if (pShareBtn) {
        pShareBtn.onclick = () => {
          shareEntity({
            title: name,
            text: `Listen to "${name}" playlist on LyricsFlow`,
            url: `/playlist/${toSlug(name)}/${playlistId}`
          });
        };
      }

      // Mobile Back button handler
      const pBackBtn = playlistViewContent.querySelector('#playlist-mob-back-btn');
      if (pBackBtn) {
        pBackBtn.onclick = () => {
          window.history.back();
        };
      }

      // Play All / Play Playlist Button Handler — Starts stream directly through audio pipeline
      const playAllBtn = playlistViewContent.querySelector('#playlist-play-all-btn');
      if (playAllBtn && tracks.length > 0) {
        playAllBtn.onclick = () => {
          queueContextualWithSimilar({
            trackId: tracks[0].id,
            trackName: tracks[0].title,
            artistName: tracks[0].artist,
            collectionName: tracks[0].album || name,
            albumId: tracks[0].relationships?.albums?.data?.[0]?.id || null,
            artworkUrl100: cleanArtworkUrl(tracks[0].artwork_url, 100, 100),
            durationMs: tracks[0].duration_ms
          }, tracks.map(t => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            album: t.album || name,
            artUrl: t.artwork_url,
            durationMs: t.duration_ms || 180000
          })), 0);
        };
      }

      // Shuffle Playlist Button
      const shuffleBtn = playlistViewContent.querySelector('#playlist-shuffle-btn');
      if (shuffleBtn && tracks.length > 0) {
        shuffleBtn.onclick = () => {
          const randIdx = Math.floor(Math.random() * tracks.length);
          const tr = tracks[randIdx];
          queueContextualWithSimilar({
            trackId: tr.id,
            trackName: tr.title,
            artistName: tr.artist,
            collectionName: tr.album || name,
            albumId: tr.relationships?.albums?.data?.[0]?.id || null,
            artworkUrl100: cleanArtworkUrl(tr.artwork_url, 100, 100),
            durationMs: tr.duration_ms
          }, tracks.map(t => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            album: t.album || name,
            artUrl: t.artwork_url,
            durationMs: t.duration_ms || 180000
          })), randIdx);
        };
      }

      // Row clicks
      playlistViewContent.querySelectorAll('.am-track-row').forEach((row, idx) => {
        row.onclick = (e) => {
          const track = tracks[idx];
          if (!track) return;
          const albumId = track.relationships?.albums?.data?.[0]?.id || track.artwork_url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;
          const artistId = track.relationships?.artists?.data?.[0]?.id || null;

          if (e.target.classList.contains('am-song-more-btn')) {
            e.stopPropagation();
            showContextMenu(e, {
              trackId: track.id,
              trackName: track.title,
              artistName: track.artist,
              collectionName: track.album || name,
              albumId: albumId,
              artistId: artistId,
              artworkUrl100: track.artwork_url
            });
            return;
          }
          queueContextualWithSimilar({
            trackId: track.id,
            trackName: track.title,
            artistName: track.artist,
            collectionName: track.album || name,
            albumId: albumId,
            artistId: artistId,
            artworkUrl100: cleanArtworkUrl(track.artwork_url, 100, 100),
            durationMs: track.duration_ms
          }, tracks.map(t => ({
            id: t.id,
            title: t.title,
            artist: t.artist,
            album: t.album || name,
            artUrl: t.artwork_url,
            durationMs: t.duration_ms || 180000
          })), idx);
        };
      });

      // Fetch and render Suggested Songs
      const loadSuggestedSongs = async () => {
        const suggestedContainer = playlistViewContent.querySelector('#suggested-songs-list');
        if (!suggestedContainer) return;
        suggestedContainer.innerHTML = `<div class="am-loading-msg">${t('loading')}</div>`;
        try {
          const sampleArtist = tracks[0]?.artist || name;
          const sRes = await fetch(`${API_BASE}/search?term=${encodeURIComponent(sampleArtist)}&types=songs&limit=10&l=en-US`);
          if (sRes.ok) {
            const sData = await sRes.json();
            const sSongs = sData.results?.songs?.data || [];
            const existingIds = new Set(tracks.map(t => String(t.id)));
            const filtered = sSongs.filter(s => !existingIds.has(String(s.id))).slice(0, 6);
            if (filtered.length === 0) {
              suggestedContainer.innerHTML = `<p class="am-empty-msg">No suggestions found.</p>`;
              return;
            }
            suggestedContainer.innerHTML = filtered.map(s => {
              const a = s.attributes || {};
              const art = cleanArtworkUrl(a.artwork?.url, 100, 100);
              return `
                <div class="am-suggested-song-row" data-id="${s.id}">
                  <img src="${art}" class="am-suggested-art" loading="lazy" alt="">
                  <div class="am-suggested-info">
                    <div class="am-suggested-title">${escapeHTML(a.name || 'Song')}</div>
                    <div class="am-suggested-artist">${escapeHTML(a.artistName || '')}</div>
                  </div>
                  <button class="am-suggested-add-btn" data-id="${s.id}" title="Add to Playlist">+</button>
                </div>
              `;
            }).join('');

            suggestedContainer.querySelectorAll('.am-suggested-song-row').forEach(sRow => {
              sRow.onclick = (e) => {
                if (e.target.closest('.am-suggested-add-btn')) {
                  e.stopPropagation();
                  showToast({ message: 'Added to playlist!' });
                  const addBtn = e.target.closest('.am-suggested-add-btn');
                  if (addBtn) addBtn.textContent = '✓';
                  return;
                }
                const sId = sRow.dataset.id;
                if (sId) loadTrackById(sId);
              };
            });
          }
        } catch (_) {
          suggestedContainer.innerHTML = '';
        }
      };

      loadSuggestedSongs();

      const refreshBtn = playlistViewContent.querySelector('#suggested-refresh-btn');
      if (refreshBtn) {
        refreshBtn.onclick = () => loadSuggestedSongs();
      }

    } catch (err) {
      console.error("Failed to load playlist:", err);
      playlistViewContent.innerHTML = `<div class="am-error-msg">${t('error')}: ${err.message}</div>`;
    }
  }

  // ── TTML Downloader Logic ──
  if (fetchTtmlBtn) {
    fetchTtmlBtn.onclick = async () => {
      const songId = ttmlSongIdInput.value.trim();
      if (!songId) return;

      fetchTtmlBtn.disabled = true;
      ttmlStatus.textContent = t('ttml_status_extracting');

      try {
        const metadata = await TTMLDownloader.fetchMetadata(songId);
        currentFetchedSong = metadata;

        ttmlPreviewName.textContent = metadata.name;
        ttmlPreviewArtist.textContent = metadata.artist;
        ttmlPreviewArt.src = metadata.artUrl;

        const ttml = await TTMLDownloader.fetchTTML(songId);
        if (!ttml) throw new Error(t('ttml_status_no_lyrics'));

        currentFetchedTTML = ttml;
        ttmlCodeBlock.textContent = ttml;
        ttmlResultContainer.classList.remove('hidden');
        downloadTtmlBtn.disabled = false;
        ttmlStatus.textContent = t('ttml_status_success');
      } catch (err) {
        ttmlStatus.textContent = err.message;
      } finally {
        fetchTtmlBtn.disabled = false;
      }
    };
  }

  if (downloadTtmlBtn) {
    downloadTtmlBtn.onclick = () => {
      if (!currentFetchedTTML || !currentFetchedSong) return;
      const filename = `${currentFetchedSong.name} - ${currentFetchedSong.artist}.ttml`;
      TTMLDownloader.download(filename, currentFetchedTTML);
    };
  }

  // ── Helper Utilities ──
  function formatDuration(ms) {
    if (!ms) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  }

  function showError(msg) {
    if (errorEl) {
      errorEl.textContent = msg;
      setTimeout(() => clearError(), 5000);
    }
  }

  function clearError() {
    if (errorEl) errorEl.textContent = '';
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(e.target.error);
      reader.readAsText(file);
    });
  }

  function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(e.target.error);
      reader.readAsArrayBuffer(file);
    });
  }

  function isMP4Buffer(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 12) return false;
    return view.getUint8(4) === 0x66 && view.getUint8(5) === 0x74 && view.getUint8(6) === 0x79 && view.getUint8(7) === 0x70;
  }

  function addToRecent(track) {
    if (!track) return;
    const trackId = track.id || track.trackId || track.amTrackId;
    if (!trackId) return;

    let recent = JSON.parse(localStorage.getItem('lyricsflow_recent_tracks') || '[]');
    recent = recent.filter(t => String(t.trackId || t.id || t.amTrackId) !== String(trackId));

    // Normalize properties so Recently Played, Algorithm, and History render completely with artwork and names
    const normalized = {
      id: trackId,
      trackId: trackId,
      amTrackId: trackId,
      title: track.title || track.name || track.trackName || 'Song',
      name: track.title || track.name || track.trackName || 'Song',
      trackName: track.title || track.name || track.trackName || 'Song',
      artist: track.artist || track.artistName || 'Unknown Artist',
      artistName: track.artist || track.artistName || 'Unknown Artist',
      album: track.album || track.collectionName || '',
      collectionName: track.album || track.collectionName || '',
      albumId: track.albumId || null,
      artistId: track.artistId || null,
      artUrl: cleanArtworkUrl(track.artUrl || track.artworkUrl100 || track.rawArtwork, 600, 600),
      artworkUrl100: cleanArtworkUrl(track.artUrl || track.artworkUrl100 || track.rawArtwork, 600, 600),
      durationMs: track.durationMs || track.durationInMillis || 180000,
      timestamp: Date.now()
    };

    recent.unshift(normalized);
    if (recent.length > 50) recent.pop();
    localStorage.setItem('lyricsflow_recent_tracks', JSON.stringify(recent));
    syncHomeNavVisibility();

    // Sync to backend /v1/me/recently-played with cookie session
    try {
      fetch(`${API_BASE}/v1/me/recently-played`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          song_id: normalized.id,
          title: normalized.title,
          artist: normalized.artist,
          artwork_url: normalized.artUrl
        })
      }).catch(() => { });
    } catch (_) { }
  }

  // ── System Health & Terminal Status Dialog ──
  async function checkSystemHealthStatus() {
    // Only query if not dismissed in the current session
    if (sessionStorage.getItem('lyricsflow_status_dismissed')) return;

    try {
      const res = await fetch(`${API_BASE}/status`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();

      // Only display the dialog if an issue or degradation is reported
      if (data && (data.hasIssues || data.status !== 'operational')) {
        renderTerminalStatusModal(data);
      }
    } catch (_) {
      // Quiet fail if API server itself is completely offline or unreachable
    }
  }

  function renderTerminalStatusModal(statusData) {
    if (document.getElementById('lyricsflow-terminal-status-modal')) return;

    const endpoints = statusData.endpoints || {};
    const issues = statusData.issues || [];
    const serverName = statusData.server || 'api.trylyricsflow.com';
    const timestamp = statusData.timestamp ? new Date(statusData.timestamp * 1000).toUTCString() : new Date().toUTCString();

    const lines = Object.entries(endpoints).map(([path, ep]) => {
      const isUp = ep.status === 'up';
      const statusTag = isUp
        ? '<span style="color: #30d158; font-weight: 700;">[UP]</span>'
        : '<span style="color: #ff453a; font-weight: 700; text-shadow: 0 0 6px rgba(255,69,58,0.5);">[DOWN]</span>';
      const providerNote = ep.provider ? ` <span style="color: #8e8e93;">(${escapeHTML(ep.provider)})</span>` : '';
      const detailNote = ep.details ? `<br>&nbsp;&nbsp;&nbsp;&nbsp;↳ <span style="color: #ffd60a;">${escapeHTML(ep.details)}</span>` : '';
      return `<div style="margin-bottom: 8px;">
        <span style="color: #64d2ff;">${escapeHTML(path.padEnd(14, ' '))}</span> 
        ${statusTag} 
        <span style="color: #e5e5ea;">${escapeHTML(ep.name || '')}</span>${providerNote}
        ${detailNote}
      </div>`;
    }).join('');

    const modal = document.createElement('div');
    modal.id = 'lyricsflow-terminal-status-modal';
    modal.style.cssText = `
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 0, 0, 0.72);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      z-index: 999999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      animation: lyricsflowFadeIn 0.25s ease forwards;
    `;

    modal.innerHTML = `
      <div style="
        background: rgba(18, 18, 20, 0.94);
        border: 1px solid rgba(255, 69, 58, 0.35);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8), 0 0 25px rgba(255, 69, 58, 0.18);
        border-radius: 14px;
        width: 100%;
        max-width: 620px;
        overflow: hidden;
        color: #f2f2f7;
        font-size: 13px;
        line-height: 1.55;
      ">
        <!-- Terminal Header / Titlebar -->
        <div style="
          background: rgba(28, 28, 30, 0.95);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          padding: 10px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          user-select: none;
        ">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="width: 11px; height: 11px; border-radius: 50%; background: #ff5f56; display: inline-block;"></span>
            <span style="width: 11px; height: 11px; border-radius: 50%; background: #ffbd2e; display: inline-block;"></span>
            <span style="width: 11px; height: 11px; border-radius: 50%; background: #27c93f; display: inline-block;"></span>
            <span style="margin-left: 8px; color: #98989d; font-size: 11.5px; font-weight: 600; letter-spacing: 0.02em;">
              spicyamll-daemon ~ endpoint-telemetry
            </span>
          </div>
          <span style="background: rgba(255, 69, 58, 0.16); color: #ff453a; border: 1px solid rgba(255, 69, 58, 0.3); font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 6px; text-transform: uppercase;">
            ${escapeHTML(statusData.status || 'DEGRADED')}
          </span>
        </div>

        <!-- Terminal Console Body -->
        <div style="padding: 18px 20px; max-height: 60vh; overflow-y: auto;">
          <div style="color: #98989d; margin-bottom: 12px; font-size: 11.5px;">
            <div>$ check-system-status --host <span style="color: #fff;">${escapeHTML(serverName)}</span></div>
            <div>Timestamp: ${escapeHTML(timestamp)}</div>
          </div>

          <div style="background: rgba(255, 69, 58, 0.08); border-left: 3px solid #ff453a; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px; color: #ffd60a;">
            ⚠ <strong>System Degradation Detected:</strong> One or more upstream services are temporarily offline or undergoing maintenance. Affected features may fail gracefully.
          </div>

          <!-- Endpoints Table -->
          <div style="background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 8px; padding: 12px 14px; margin-bottom: 16px;">
            <div style="color: #636366; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 8px; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              ENDPOINT&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;STATUS&nbsp;&nbsp;SERVICE NAME
            </div>
            ${lines}
          </div>

          <div style="color: #8e8e93; font-size: 11.5px;">
            Type <span style="color: #64d2ff;">acknowledge</span> to continue using available endpoints, or re-run diagnostic check.
          </div>
        </div>

        <!-- Terminal Action Footer -->
        <div style="
          background: rgba(28, 28, 30, 0.95);
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          padding: 12px 18px;
          display: flex;
          justify-content: flex-end;
          gap: 10px;
        ">
          <button id="status-terminal-retry-btn" style="
            background: rgba(255, 255, 255, 0.08);
            color: #fff;
            border: 1px solid rgba(255, 255, 255, 0.15);
            padding: 7px 15px;
            border-radius: 8px;
            font-size: 12px;
            font-family: inherit;
            cursor: pointer;
            transition: all 0.2s;
          ">Re-check Status</button>
          <button id="status-terminal-dismiss-btn" style="
            background: #ff453a;
            color: #fff;
            border: none;
            padding: 7px 18px;
            border-radius: 8px;
            font-size: 12px;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            box-shadow: 0 2px 10px rgba(255, 69, 58, 0.35);
            transition: all 0.2s;
          ">Acknowledge & Dismiss</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const dismissBtn = modal.querySelector('#status-terminal-dismiss-btn');
    if (dismissBtn) {
      dismissBtn.onclick = () => {
        sessionStorage.setItem('lyricsflow_status_dismissed', '1');
        modal.remove();
      };
    }

    const retryBtn = modal.querySelector('#status-terminal-retry-btn');
    if (retryBtn) {
      retryBtn.onclick = async () => {
        retryBtn.textContent = 'Checking...';
        try {
          const r = await fetch(`${API_BASE}/status`, { cache: 'no-store' });
          if (r.ok) {
            const fresh = await r.json();
            modal.remove();
            if (fresh && (fresh.hasIssues || fresh.status !== 'operational')) {
              renderTerminalStatusModal(fresh);
            }
          } else {
            retryBtn.textContent = 'Re-check Status';
          }
        } catch (_) {
          retryBtn.textContent = 'Re-check Status';
        }
      };
    }
  }

  // ── Empty-State Helper (#22) ──
  const EMPTY_STATE_ICONS = {
    music: '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>',
    playlist: '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>'
  };

  function buildEmptyStateHTML({ icon = 'music', title = '', desc = '', actions = [] }) {
    const btns = actions.map(a =>
      `<button type="button" class="am-empty-state-btn ${a.primary ? 'primary' : 'secondary'}" data-empty-action="${escapeHTML(a.action)}">${escapeHTML(a.label)}</button>`
    ).join('');
    return `
      <div class="am-empty-state">
        <div class="am-empty-state-icon">${EMPTY_STATE_ICONS[icon] || EMPTY_STATE_ICONS.music}</div>
        <h3 class="am-empty-state-title">${escapeHTML(title)}</h3>
        <p class="am-empty-state-desc">${escapeHTML(desc)}</p>
        ${btns ? `<div class="am-empty-state-actions">${btns}</div>` : ''}
      </div>
    `;
  }

  function wireEmptyStateActions(container) {
    if (!container) return;
    container.querySelectorAll('[data-empty-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.emptyAction;
        if (act === 'new') switchPage('new');
        else if (act === 'listen') {
          switchPage('listen');
          setTimeout(() => catalogSearch?.focus(), 100);
        } else if (act === 'create-playlist') {
          const createBtn = document.getElementById('sidebar-new-playlist-btn') || document.getElementById('create-playlist-btn');
          if (createBtn) createBtn.click();
          else switchPage('playlists');
        }
      });
    });
  }

  // ── ARIA Live Region Announcements (#29) ──
  function announceAria(message) {
    const el = document.getElementById('lf-aria-live');
    if (!el || !message) return;
    el.textContent = '';
    requestAnimationFrame(() => {
      el.textContent = message;
    });
  }
  window.announceLyricsFlowAria = announceAria;

  function initAriaLiveAnnouncements() {
    let lastAnnouncedTrack = '';
    const checkTrackAndAnnounce = (prefix = 'Now playing') => {
      const titleEl = document.getElementById('mini-player-title') || document.getElementById('bar-title') || document.querySelector('.am-player-title');
      const artistEl = document.getElementById('mini-player-artist') || document.getElementById('bar-artist') || document.querySelector('.am-player-artist');
      const title = titleEl?.textContent?.trim();
      const artist = artistEl?.textContent?.trim();
      if (!title || title === 'Not Playing') return;
      const key = `${title}::${artist || ''}`;
      if (prefix === 'Now playing' && key === lastAnnouncedTrack) return;
      lastAnnouncedTrack = key;
      announceAria(artist ? `${prefix}: ${title} by ${artist}` : `${prefix}: ${title}`);
    };

    const audio = window.previewPlayer?.audio || document.querySelector('audio');
    if (audio) {
      audio.addEventListener('play', () => checkTrackAndAnnounce('Playing'));
      audio.addEventListener('pause', () => {
        if (!audio.ended) announceAria('Playback paused');
      });
    }

    const titleNode = document.getElementById('mini-player-title') || document.getElementById('bar-title');
    if (titleNode) {
      new MutationObserver(() => checkTrackAndAnnounce('Now playing')).observe(titleNode, {
        childList: true, characterData: true, subtree: true
      });
    }
  }

  // ── First-Time Onboarding Tour (#200) ──
  function startOnboardingTour(force = false) {
    try {
      if (!force && localStorage.getItem('lf_onboarding_done') === '1') return;
    } catch (_) {
      if (!force) return;
    }
    if (document.getElementById('lf-tour-backdrop')) return;

    const steps = [
      {
        selector: '[data-page="listen"]',
        title: 'Search Anything',
        body: 'Search millions of songs, albums, and artists with instant previews and synced lyrics.'
      },
      {
        selector: '[data-page="new"]',
        title: 'Explore What’s New',
        body: 'Browse curated editorial releases, top songs, and fresh albums in the Apple Music-style New tab.'
      },
      {
        selector: '#apple-mini-player, #mini-player, .am-mini-player, .am-main-content',
        title: 'Synced Lyrics (yourLyrics)',
        body: 'Play any song and click the mini-player to open the fullscreen yourLyrics experience with word-by-word lyrics.'
      },
      {
        selector: '[data-page="upload"]',
        title: 'Local Upload',
        body: 'Drop your own audio files and TTML/LRC lyrics to play them offline in LyricsFlow.'
      }
    ];

    let currentStep = 0;
    let highlightedEl = null;

    const backdrop = document.createElement('div');
    backdrop.id = 'lf-tour-backdrop';
    backdrop.className = 'lf-tour-backdrop';

    const popover = document.createElement('div');
    popover.id = 'lf-tour-popover';
    popover.className = 'lf-tour-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-modal', 'true');

    const cleanup = () => {
      if (highlightedEl) highlightedEl.classList.remove('lf-tour-highlight');
      backdrop.remove();
      popover.remove();
      try { localStorage.setItem('lf_onboarding_done', '1'); } catch (_) { }
    };

    const renderStep = () => {
      if (highlightedEl) highlightedEl.classList.remove('lf-tour-highlight');
      const step = steps[currentStep];
      const target = document.querySelector(step.selector);
      highlightedEl = target || null;

      popover.innerHTML = `
        <div class="lf-tour-step-badge">Step ${currentStep + 1} of ${steps.length}</div>
        <h3 class="lf-tour-title">${escapeHTML(step.title)}</h3>
        <p class="lf-tour-body">${escapeHTML(step.body)}</p>
        <div class="lf-tour-footer">
          <button type="button" class="lf-tour-skip" id="lf-tour-skip-btn">Skip</button>
          <button type="button" class="lf-tour-next" id="lf-tour-next-btn">${currentStep === steps.length - 1 ? 'Done' : 'Next'}</button>
        </div>
      `;

      if (highlightedEl) {
        highlightedEl.classList.add('lf-tour-highlight');
        highlightedEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const rect = highlightedEl.getBoundingClientRect();
        const top = Math.min(Math.max(16, rect.bottom + 14), window.innerHeight - 220);
        const left = Math.min(Math.max(16, rect.left), window.innerWidth - 356);
        popover.style.top = `${top}px`;
        popover.style.left = `${left}px`;
      } else {
        popover.style.top = '50%';
        popover.style.left = '50%';
        popover.style.transform = 'translate(-50%, -50%)';
      }

      popover.querySelector('#lf-tour-skip-btn')?.addEventListener('click', cleanup);
      popover.querySelector('#lf-tour-next-btn')?.addEventListener('click', () => {
        if (currentStep < steps.length - 1) {
          currentStep += 1;
          renderStep();
        } else {
          cleanup();
        }
      });
    };

    backdrop.addEventListener('click', cleanup);
    document.body.appendChild(backdrop);
    document.body.appendChild(popover);
    renderStep();
  }
  window.startLyricsFlowTour = () => startOnboardingTour(true);

  // ── Initial Start Sequence ──
  updateSidebarPlaylists();
  syncHomeNavVisibility();
  checkSystemHealthStatus();
  initAriaLiveAnnouncements();
  setTimeout(() => startOnboardingTour(false), 900);

  // Check URL routing first (e.g. /song id or /#songid)
  const routed = checkUrlRouting();
  if (!routed) {
    if (hasListenedSongs()) {
      switchPage('home');
    } else {
      switchPage('listen');
    }
  }
});