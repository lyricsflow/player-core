/**
 * LyricsFlow Bridge for yourLyrics Renderer
 * Connects yourLyrics directly to LyricsFlow's AudioPlayer, IndexedDB queue,
 * streaming API, Apple Music TTML / BetterLyrics / LRCLIB lyrics fetching,
 * in-place Queue view (swapping the lyrics pane), and Paste/Upload TTML modal.
 */
import {
  getQueue,
  getTrackData,
  getCurrentIndex,
  setCurrentIndex,
  bulkReplaceQueue,
  getPlaylists,
  createPlaylist,
  addTrackToPlaylist,
  findTrackInPlaylist,
  removeTrackFromPlaylist,
} from '../../../../js/router.js';
import AudioPlayer from '../../../../js/audio-player.js';
import { QueueView } from './ui/queue-view.js';
import { isArabicLocaleActive, fetchLocalizedEntity, fetchLocalizedMetadataBatch } from '../../../../js/arabic-metadata.js';

const params = new URLSearchParams(window.location.search);
const isLyricsFlowMode =
  params.get('mode') === 'lyricsflow' ||
  (window.parent !== window && !(window.app && window.app.nowPlaying));

if (isLyricsFlowMode) {
  try {
    localStorage.setItem('yourlyrics:hello-seen', '1');
  } catch { /* ignore */ }
  document.body.hidden = false;

  const API_BASE =
    (window.parent && window.parent.API_BASE) ||
    window.API_BASE ||
    'https://api.trylyricsflow.com';

  const player = new AudioPlayer();
  let queue = [];
  let currentIndex = 0;
  let currentTrack = null;
  let isBuffering = false;
  let isLoadingSource = false;
  let activeBlobUrl = null;
  let codecChain = ['alac', 'aac'];
  let codecIdx = 0;
  let loadGen = 0;
  let currentVolume = 1;
  let resolvedArtworkUrl = '';
  let catalogArtworkFallbackEnabled = true;
  let loudnessRafId = 0;
  let currentAudioQuality = 'Lossless (ALAC)';
  let currentDolbyAtmos = false;
  const verifiedArtworkCache = new Map();
  const explicitCatalogCache = new Map();
  const localizedTrackMeta = new Map();
  const ARTWORK_QUALITY_TIERS = [1200, 1000, 800, 600];

  function getDisplayTrackMeta(track) {
    if (!track) return { title: 'Unknown Track', artist: '', album: '' };
    const baseTitle = track.name || track.title || 'Unknown Track';
    const baseArtist = (track.artist || '').trim();
    const baseAlbum = (track.album || '').trim();
    if (!isArabicLocaleActive()) {
      return { title: baseTitle, artist: baseArtist, album: baseAlbum };
    }
    const id = track.amTrackId || track.id;
    const ar = id ? localizedTrackMeta.get(String(id)) : null;
    if (!ar) return { title: baseTitle, artist: baseArtist, album: baseAlbum };
    return {
      title: ar.name || baseTitle,
      artist: ar.artistName || baseArtist,
      album: ar.albumName || baseAlbum,
    };
  }

  function readLyricsFlowSettings() {
    try {
      const raw = localStorage.getItem('lyricsflow_settings');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function buildCodecChainFromSettings(settings = readLyricsFlowSettings()) {
    const quality = String(settings.audioQuality || 'Lossless (ALAC)');
    const atmos = Boolean(settings.dolbyAtmos) || /atmos|spatial/i.test(quality);
    if (atmos) return ['atmos', 'alac', 'aac'];
    if (/aac|256/i.test(quality)) return ['aac'];
    return ['alac', 'aac'];
  }

  function applyEqFromSettings(settings = readLyricsFlowSettings()) {
    const gains = Array.isArray(settings.eqGains) ? settings.eqGains : null;
    if (!gains) return;
    for (let i = 0; i < gains.length; i += 1) {
      const val = Number(gains[i]);
      if (Number.isFinite(val)) player.setEQGain(i, val);
    }
  }

  function applyLiveAudioSettings(reloadStreamIfChanged = true) {
    const settings = readLyricsFlowSettings();
    applyEqFromSettings(settings);
    player.crossfadeDuration = Number(settings.crossfadeDuration) || 0;
    player.gaplessPlayback = settings.gaplessPlayback !== false;
    player.setLoudnessNormalization(Boolean(settings.loudnessNormalization), -14);
    if (typeof settings.deviceViewMode === 'string') {
      window.postMessage({ action: 'setDeviceViewMode', mode: settings.deviceViewMode }, '*');
    }
    try { window.lyricsflowPlayer = player; } catch { /* ignore */ }
    const nextQuality = String(settings.audioQuality || 'Lossless (ALAC)');
    const nextAtmos = Boolean(settings.dolbyAtmos);
    const changed = nextQuality !== currentAudioQuality || nextAtmos !== currentDolbyAtmos;
    currentAudioQuality = nextQuality;
    currentDolbyAtmos = nextAtmos;
    if (changed && reloadStreamIfChanged && currentTrack?.amTrackId && !activeBlobUrl) {
      const resumeAt = Number.isFinite(player.audio?.currentTime) ? player.audio.currentTime * 1000 : 0;
      const wasPlaying = isAudioActuallyPlaying();
      codecChain = buildCodecChainFromSettings(settings);
      codecIdx = 0;
      updateQualityBadge();
      player.setSource(buildStreamUrl(currentTrack.amTrackId, codecChain[codecIdx]));
      if (resumeAt > 0) player.seek(resumeAt);
      if (wasPlaying) player.play();
      notifyNowPlaying();
    }
  }

  applyLiveAudioSettings(false);
  window.addEventListener('storage', (e) => {
    if (e.key === 'lyricsflow_settings') {
      applyLiveAudioSettings(true);
    } else if (e.key === 'lyricsflow_app_lang') {
      if (isArabicLocaleActive() && currentTrack?.amTrackId) {
        const trackId = String(currentTrack.amTrackId);
        void fetchLocalizedEntity('songs', trackId, API_BASE).then((ar) => {
          if (ar) localizedTrackMeta.set(trackId, ar);
          notifyNowPlaying();
          syncQueueUI();
        });
      } else {
        notifyNowPlaying();
        syncQueueUI();
      }
    }
  });

  function artworkUrlAtSize(url, size) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
    const s = String(size);
    if (/\{w\}|\{h\}/i.test(trimmed)) {
      return trimmed
        .replace(/\{w\}/gi, s)
        .replace(/\{h\}/gi, s)
        .replace(/\{c\}/gi, '')
        .replace(/\{f\}/gi, 'jpg');
    }
    if (/\/\d+x\d+(?:bb|sr|bf|cc)?\.[a-zA-Z0-9]+/i.test(trimmed)) {
      return trimmed.replace(/\/\d+x\d+((?:bb|sr|bf|cc)?\.[a-zA-Z0-9]+)/i, `/${s}x${s}$1`);
    }
    return trimmed;
  }

  function isResizableArtworkUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /\{w\}|\{h\}|\/\d+x\d+(?:bb|sr|bf|cc)?\.[a-zA-Z0-9]+/i.test(url);
  }

  function probeImageUrl(url) {
    return new Promise((resolve) => {
      if (!url) { resolve(false); return; }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img.naturalWidth > 0);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  async function resolveBestArtworkUrl(rawUrl, gen) {
    const raw = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!raw) return '';
    if (verifiedArtworkCache.has(raw)) return verifiedArtworkCache.get(raw);
    if (!isResizableArtworkUrl(raw)) {
      verifiedArtworkCache.set(raw, raw);
      return raw;
    }
    const candidates = [];
    for (const size of ARTWORK_QUALITY_TIERS) {
      const sized = artworkUrlAtSize(raw, size);
      if (sized && !candidates.includes(sized)) candidates.push(sized);
    }
    if (!candidates.includes(raw)) candidates.push(raw);
    for (const candidate of candidates) {
      if (gen !== loadGen) return '';
      if (await probeImageUrl(candidate)) {
        verifiedArtworkCache.set(raw, candidate);
        return candidate;
      }
    }
    verifiedArtworkCache.set(raw, raw);
    return raw;
  }

  async function resolveTrackExplicitStatus(amTrackId, gen) {
    const id = String(amTrackId || '').trim();
    if (!id) return false;
    if (explicitCatalogCache.has(id)) return explicitCatalogCache.get(id);
    try {
      const data = await tryFetchJson(`${API_BASE}/v1/catalog/kz/songs/${encodeURIComponent(id)}`);
      if (gen !== loadGen) return false;
      const song = data?.data?.[0] || data?.resources?.songs?.[id] || null;
      const rating = song?.attributes?.contentRating || song?.contentRating || '';
      const isExplicit = String(rating).toLowerCase() === 'explicit';
      explicitCatalogCache.set(id, isExplicit);
      return isExplicit;
    } catch {
      return false;
    }
  }

  const nowPlayingListeners = new Set();
  const volumeListeners = new Set();
  const loudnessListeners = new Set();
  const discordStatusListeners = new Set();

  let queueView = null;
  let queueStage = null;
  let queueBtn = null;
  let queueVisible = false;
  let favoriteBtn = null;
  let favoriteBusy = false;

  // ── Music Video Support & 150ms amlbg Backdrop Frame Sync ──
  let musicVideoEl = null;
  let musicVideoActive = false;
  let lyricsHiddenBeforeVideo = null;
  let videoFrameTimer = 0;
  let videoFrameCanvas = null;
  let videoFrameCtx = null;

  function isMusicVideoTrack(track) {
    if (!track) return false;
    return Boolean(
      track.isVideo ||
      track.videoUrl ||
      (typeof track.type === 'string' && track.type.toLowerCase().startsWith('video/'))
    );
  }

  function buildMusicVideoStreamUrl(videoId) {
    return `${API_BASE}/musicvideo/stream?song=${encodeURIComponent(String(videoId || '').trim())}`;
  }

  function getActiveMediaElement() {
    if (musicVideoActive && musicVideoEl) return musicVideoEl;
    return player.audio;
  }

  function injectMusicVideoStyles() {
    if (document.getElementById('lf-music-video-styles')) return;
    const style = document.createElement('style');
    style.id = 'lf-music-video-styles';
    style.textContent = `
      .lf-music-video-wrap {
        position: absolute;
        top: var(--art-top);
        left: var(--art-left);
        width: var(--art-size);
        height: var(--art-size);
        border-radius: var(--art-radius);
        overflow: hidden;
        background: #000;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
        z-index: 6;
        display: none;
        --artwork-progress: var(--artwork-playback-progress, var(--artwork-rest-progress, 1));
        --artwork-scale: calc(var(--artwork-paused-scale, 0.73) + (1 - var(--artwork-paused-scale, 0.73)) * var(--artwork-progress));
        transform: scale(var(--artwork-scale));
        transform-origin: center;
      }
      .lf-music-video-wrap:fullscreen,
      .lf-music-video-wrap:-webkit-full-screen {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        border-radius: 0;
        transform: none;
      }
      .lf-music-video {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
        cursor: pointer;
        background: #000;
      }
      .lf-music-video-fs-btn {
        position: absolute;
        right: 12px;
        bottom: 12px;
        width: 34px;
        height: 34px;
        border: 0;
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #fff;
        display: grid;
        place-items: center;
        cursor: pointer;
        opacity: 0.85;
        transition: opacity 160ms ease, transform 160ms ease, background 160ms ease;
        z-index: 7;
      }
      .lf-music-video-fs-btn:hover {
        opacity: 1;
        transform: scale(1.06);
        background: rgba(0, 0, 0, 0.75);
      }
      .lf-music-video-fs-btn svg {
        width: 16px;
        height: 16px;
      }
      body.lf-is-music-video .lf-music-video-wrap {
        display: block;
      }
      body.lf-is-music-video .artwork,
      body.lf-is-music-video .artwork-video {
        opacity: 0 !important;
        pointer-events: none !important;
      }
      body.lf-is-music-video .lyrics,
      body.lf-is-music-video .ios-translate-toggle {
        display: none !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
      body.lf-is-music-video .lyrics-toggle {
        opacity: 0.35 !important;
        pointer-events: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function captureVideoFrameToBackdrop() {
    if (!musicVideoActive || !musicVideoEl || document.hidden) return;
    if (musicVideoEl.readyState < 2 || !musicVideoEl.videoWidth || !musicVideoEl.videoHeight) return;
    if (typeof window.__ylUpdateBackdropFromDrawable !== 'function') return;
    try {
      if (!videoFrameCanvas) {
        videoFrameCanvas = document.createElement('canvas');
        videoFrameCanvas.width = 160;
        videoFrameCanvas.height = 90;
        videoFrameCtx = videoFrameCanvas.getContext('2d', { willReadFrequently: false });
      }
      if (!videoFrameCtx) return;
      videoFrameCtx.drawImage(musicVideoEl, 0, 0, videoFrameCanvas.width, videoFrameCanvas.height);
      window.__ylUpdateBackdropFromDrawable(videoFrameCanvas);
    } catch {
      /* ignore cross-origin or transient draw errors */
    }
  }

  function startVideoBackdropSync() {
    stopVideoBackdropSync();
    captureVideoFrameToBackdrop();
    videoFrameTimer = window.setInterval(() => {
      if (!musicVideoActive || !musicVideoEl) {
        stopVideoBackdropSync();
        return;
      }
      if (!musicVideoEl.paused && !musicVideoEl.ended) {
        captureVideoFrameToBackdrop();
      }
    }, 150);
  }

  function stopVideoBackdropSync() {
    if (videoFrameTimer) {
      clearInterval(videoFrameTimer);
      videoFrameTimer = 0;
    }
  }

  function ensureMusicVideoElement() {
    if (musicVideoEl && musicVideoEl.isConnected) return musicVideoEl;
    injectMusicVideoStyles();
    const el = document.createElement('video');
    el.className = 'lf-music-video';
    el.crossOrigin = 'anonymous';
    el.playsInline = true;
    el.preload = 'auto';
    el.volume = currentVolume;

    el.addEventListener('click', () => {
      if (!musicVideoActive) return;
      if (el.paused) el.play().catch(() => {});
      else el.pause();
    });
    el.addEventListener('loadedmetadata', () => {
      if (!musicVideoActive) return;
      notifyNowPlaying();
    });
    el.addEventListener('loadeddata', () => {
      if (!musicVideoActive) return;
      captureVideoFrameToBackdrop();
      notifyNowPlaying();
    });
    el.addEventListener('canplay', () => {
      if (!musicVideoActive) return;
      isBuffering = false;
      notifyNowPlaying();
    });
    el.addEventListener('play', () => {
      if (!musicVideoActive) return;
      if (el.readyState < 3) isBuffering = true;
      startVideoBackdropSync();
      notifyNowPlaying();
    });
    el.addEventListener('playing', () => {
      if (!musicVideoActive) return;
      isBuffering = false;
      startVideoBackdropSync();
      notifyNowPlaying();
    });
    el.addEventListener('pause', () => {
      if (!musicVideoActive) return;
      if (hasAudioInEngine()) isBuffering = false;
      notifyNowPlaying();
    });
    el.addEventListener('waiting', () => {
      if (!musicVideoActive) return;
      isBuffering = true;
      notifyNowPlaying();
    });
    el.addEventListener('stalled', () => {
      if (!musicVideoActive) return;
      isBuffering = true;
      notifyNowPlaying();
    });
    el.addEventListener('seeking', () => {
      if (!musicVideoActive) return;
      isBuffering = true;
      notifyNowPlaying();
    });
    el.addEventListener('seeked', () => {
      if (!musicVideoActive) return;
      isBuffering = false;
      captureVideoFrameToBackdrop();
      notifyNowPlaying();
    });
    el.addEventListener('ended', () => {
      if (!musicVideoActive) return;
      stopVideoBackdropSync();
      const nextIdx = pickNextTrackIndex(false);
      if (nextIdx >= 0) {
        loadTrack(nextIdx, true);
      } else {
        notifyNowPlaying();
      }
    });
    el.addEventListener('error', () => {
      if (!musicVideoActive) return;
      isBuffering = false;
      stopVideoBackdropSync();
      notifyNowPlaying();
    });

    const wrap = document.createElement('div');
    wrap.className = 'lf-music-video-wrap';
    wrap.appendChild(el);

    const fsBtn = document.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'lf-music-video-fs-btn';
    fsBtn.setAttribute('aria-label', 'Fullscreen video');
    fsBtn.title = 'Fullscreen';
    fsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
    fsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      } else {
        (wrap.requestFullscreen || wrap.webkitRequestFullscreen || el.requestFullscreen || el.webkitEnterFullscreen)?.call(wrap.requestFullscreen || wrap.webkitRequestFullscreen ? wrap : el);
      }
    });
    wrap.appendChild(fsBtn);

    const albumGroup = document.querySelector('.album-group');
    if (albumGroup) {
      albumGroup.appendChild(wrap);
    } else {
      document.body.appendChild(wrap);
    }
    musicVideoEl = el;
    return el;
  }

  function teardownMusicVideo() {
    const wasActive = musicVideoActive;
    musicVideoActive = false;
    stopVideoBackdropSync();
    document.body.classList.remove('lf-is-music-video');
    const lyricsToggle = document.querySelector('.lyrics-toggle');
    if (lyricsToggle) {
      lyricsToggle.disabled = false;
      lyricsToggle.removeAttribute('aria-disabled');
    }
    if (wasActive && lyricsHiddenBeforeVideo !== null) {
      document.body.classList.toggle('is-lyrics-hidden', lyricsHiddenBeforeVideo);
      lyricsHiddenBeforeVideo = null;
    }
    if (musicVideoEl) {
      try {
        musicVideoEl.pause();
        musicVideoEl.removeAttribute('src');
        musicVideoEl.load();
      } catch { /* ignore */ }
    }
  }

  function isAudioActuallyPlaying() {
    const el = getActiveMediaElement();
    return Boolean(
      el &&
      !el.paused &&
      !el.ended &&
      !isBuffering &&
      el.readyState >= 3
    );
  }

  function hasAudioInEngine() {
    if (isLoadingSource) return false;
    const el = getActiveMediaElement();
    if (!el || (!el.src && !el.currentSrc)) return false;
    if (el.readyState < 2) return false;
    return Boolean(el.buffered && el.buffered.length > 0);
  }

  function isAudioLoading() {
    if (!currentTrack) return false;
    if (isAudioActuallyPlaying()) return false;
    if (hasAudioInEngine()) return false;
    if (isLoadingSource || isBuffering) return true;
    const el = getActiveMediaElement();
    return Boolean(el && el.networkState === HTMLMediaElement.NETWORK_LOADING);
  }

  function buildNowPlayingSnapshot() {
    if (!currentTrack) {
      return {
        title: 'No song playing',
        artist: '',
        album: '',
        explicit: false,
        source: 'LyricsFlow',
        artworkUrl: '',
        positionSeconds: 0,
        durationSeconds: 0,
        playbackRate: 0,
        playing: false,
        loading: false,
        controlsAvailable: true,
      };
    }

    const mediaEl = getActiveMediaElement();
    const posSec = Number.isFinite(mediaEl?.currentTime)
      ? Math.max(0, mediaEl.currentTime)
      : 0;
    const durSec =
      Number.isFinite(mediaEl?.duration) && mediaEl.duration > 0
        ? mediaEl.duration
        : !musicVideoActive && player.duration > 0
          ? player.duration / 1000
          : 0;
    const activePlay = isAudioActuallyPlaying();

    const meta = getDisplayTrackMeta(currentTrack);
    const rawArtist = meta.artist;
    const rawAlbum = meta.album;
    const displayArtist =
      rawArtist && rawAlbum && rawAlbum.toLowerCase() !== rawArtist.toLowerCase()
        ? `${rawArtist} — ${rawAlbum}`
        : rawArtist;

    const rawArt = currentTrack.artUrl || currentTrack.artworkUrl || '';
    const effectiveArt = resolvedArtworkUrl || (isResizableArtworkUrl(rawArt) ? artworkUrlAtSize(rawArt, 1200) : rawArt);

    return {
      title: meta.title,
      artist: displayArtist,
      album: rawAlbum,
      explicit: Boolean(currentTrack.is_explicit || currentTrack.explicit || currentTrack.contentRating === 'explicit'),
      source: 'LyricsFlow',
      artworkUrl: effectiveArt,
      positionSeconds: posSec,
      durationSeconds: durSec,
      playbackRate: activePlay ? (musicVideoActive ? (mediaEl?.playbackRate ?? 1) : (player.getPlaybackRate?.() ?? 1)) : 0,
      playing: activePlay,
      loading: isAudioLoading(),
      controlsAvailable: true,
    };
  }

  function notifyNowPlaying() {
    const snap = buildNowPlayingSnapshot();
    for (const cb of nowPlayingListeners) {
      try { cb(snap); } catch { /* ignore */ }
    }
    postStateToParent();
  }

  function postStateToParent() {
    if (window.parent === window) return;
    const mediaEl = getActiveMediaElement();
    const posMs = Number.isFinite(mediaEl?.currentTime)
      ? mediaEl.currentTime * 1000
      : 0;
    const durMs =
      Number.isFinite(mediaEl?.duration) && mediaEl.duration > 0
        ? mediaEl.duration * 1000
        : !musicVideoActive ? (player.duration || 0) : 0;

    window.parent.postMessage(
      {
        type: 'player-state',
        isPlaying: isAudioActuallyPlaying(),
        isBuffering,
        position: posMs,
        duration: durMs,
        songMetadata: currentTrack
          ? (() => {
              const meta = getDisplayTrackMeta(currentTrack);
              return {
                title: meta.title || '',
                artist: meta.artist || '',
                album: meta.album || '',
                artUrl: resolvedArtworkUrl || currentTrack.artUrl || currentTrack.artworkUrl || '',
                amTrackId: currentTrack.amTrackId || currentTrack.id || null,
                audioTraits: currentTrack.audioTraits || [],
                is_explicit: Boolean(currentTrack.is_explicit || currentTrack.explicit || currentTrack.contentRating === 'explicit'),
              };
            })()
          : null,
      },
      '*'
    );
  }

  function syncQueueUI(skipArabicFetch = false) {
    if (!queueView) return;
    queueView.setQueue(
      queue.map((t) => {
        const meta = getDisplayTrackMeta(t);
        return {
          title: meta.title,
          artist: meta.artist,
          artwork: t.artUrl || t.artworkUrl || '',
        };
      }),
      currentIndex
    );

    if (!skipArabicFetch && isArabicLocaleActive() && queue.length > 0) {
      const missingIds = queue
        .map((t) => t?.amTrackId)
        .filter((id) => id && !localizedTrackMeta.has(String(id)))
        .map(String);
      if (missingIds.length > 0) {
        void fetchLocalizedMetadataBatch('songs', missingIds, API_BASE).then((arMap) => {
          let updated = false;
          for (const [id, fields] of arMap.entries()) {
            localizedTrackMeta.set(id, fields);
            updated = true;
          }
          if (updated) syncQueueUI(true);
        });
      }
    }
  }

  function setQueueVisible(visible) {
    queueVisible = Boolean(visible);
    document.body.classList.toggle('is-queue-visible', queueVisible);
    const lyricsSection = document.querySelector('section.lyrics');
    if (lyricsSection) {
      lyricsSection.style.display = queueVisible ? 'none' : '';
    }
    if (queueStage) {
      queueStage.hidden = !queueVisible;
    }
    if (queueBtn) {
      queueBtn.setAttribute('aria-pressed', String(queueVisible));
    }
  }

  function setFavoriteButtonState(isFav) {
    if (!favoriteBtn) return;
    favoriteBtn.classList.toggle('is-favorited', Boolean(isFav));
    favoriteBtn.setAttribute('aria-pressed', String(Boolean(isFav)));
    const label = isFav ? 'Remove from Favorites' : 'Favorite';
    favoriteBtn.title = label;
    favoriteBtn.setAttribute('aria-label', label);
  }

  async function syncFavoriteState() {
    if (!favoriteBtn) return;
    if (!currentTrack) {
      setFavoriteButtonState(false);
      return;
    }
    try {
      const playlists = await getPlaylists();
      const favPlaylist = playlists.find((p) => p.name === 'Favorites');
      if (!favPlaylist) {
        setFavoriteButtonState(false);
        return;
      }
      const name = currentTrack.name || currentTrack.title || '';
      const artist = currentTrack.artist || '';
      const existing = await findTrackInPlaylist(favPlaylist.id, currentTrack.amTrackId || null, name, artist);
      setFavoriteButtonState(Boolean(existing));
    } catch {
      setFavoriteButtonState(false);
    }
  }

  async function toggleCurrentFavorite() {
    if (!currentTrack || favoriteBusy) return;
    favoriteBusy = true;
    try {
      const playlists = await getPlaylists();
      let favPlaylist = playlists.find((p) => p.name === 'Favorites');
      if (!favPlaylist) {
        const favId = await createPlaylist('Favorites', 'icons/favorites-playlist.png');
        favPlaylist = { id: favId, name: 'Favorites', coverUrl: 'icons/favorites-playlist.png' };
      }
      const name = currentTrack.name || currentTrack.title || 'Unknown Track';
      const artist = currentTrack.artist || 'Unknown Artist';
      const existing = await findTrackInPlaylist(favPlaylist.id, currentTrack.amTrackId || null, name, artist);
      if (existing) {
        await removeTrackFromPlaylist(existing.id);
        setFavoriteButtonState(false);
      } else {
        await addTrackToPlaylist(
          favPlaylist.id,
          {
            name,
            artist,
            album: currentTrack.album || null,
            artUrl: currentTrack.artUrl || currentTrack.artworkUrl || null,
            type: currentTrack.type || 'audio/mp4',
            ttml: currentTrack.ttml || null,
            amTrackId: currentTrack.amTrackId || null,
          },
          null
        );
        setFavoriteButtonState(true);
      }
    } catch (err) {
      console.warn('[LyricsFlowBridge] Favorite toggle failed:', err);
    } finally {
      favoriteBusy = false;
    }
  }

  const LOSSLESS_SVG =
    '<svg class="lf-quality-badge-icon" viewBox="0 0 14 9" fill="currentColor" aria-hidden="true">' +
    '<path d="M4.5522,0C4.8969,0 5.205,0.1229 5.4844,0.3361C5.5808,0.4095 5.6939,0.5149 5.7751,0.6012C7.2178,2.136 7.8307,6.1801 8.804,7.8187C8.8851,7.9552 8.9397,8.0258 8.9618,8.0559C9.1839,8.3565 9.4261,8.535 9.7017,8.535C9.7951,8.535 9.8926,8.513 9.9941,8.4706C10.091,8.5776 10.1918,8.6744 10.2966,8.7588C10.0427,8.9239 9.7355,9 9.4478,9C9.1031,9 8.795,8.8771 8.5156,8.664C8.4374,8.6043 8.3179,8.4978 8.2249,8.3989C6.7822,6.864 6.1693,2.8199 5.1959,1.1813C4.9026,0.6879 4.5245,0.3133 4.0059,0.5294C3.9089,0.4222 3.8082,0.3258 3.7033,0.2411C3.9572,0.0761 4.2643,0 4.5522,0ZM2.3869,0.0214C5.5605,-0.4229 5.8126,8.535 7.7911,8.535C7.884,8.535 7.981,8.5132 8.0818,8.4714C8.1792,8.5788 8.2807,8.6743 8.386,8.7589C8.132,8.9238 7.8249,9 7.537,9C5.8045,9 4.9435,5.8448 4.2734,3.724C4.229,3.5835 4.1847,3.4448 4.1405,3.3079C3.8674,2.4631 3.5948,1.7027 3.2851,1.1814C3.2223,1.0754 3.1578,0.9796 3.0916,0.8947C2.7131,0.4102 2.305,0.329 1.8286,0.6833C0.8287,1.4214 0.3651,3.8953 0.2183,5.1524C0.2107,5.2178 0.1637,5.2595 0.1092,5.2595C0.1048,5.2595 0.1005,5.2593 0.0961,5.2587C0.0362,5.2514 -0.0064,5.1959 0.0008,5.1346C0.2175,3.7154 0.5767,1.2827 1.6123,0.3783C1.8147,0.1972 2.0896,0.0629 2.3869,0.0214ZM6.4629,0C8.1955,0 9.0565,3.1564 9.7265,5.276C9.771,5.4165 9.8153,5.5553 9.8595,5.692C10.1326,6.537 10.4052,7.2972 10.7148,7.8186C10.7777,7.9245 10.8422,8.0205 10.9085,8.1053C11.1207,8.3769 11.3516,8.535 11.6124,8.535C11.7848,8.535 11.9702,8.4663 12.1713,8.3167C13.1712,7.5786 13.6348,5.1048 13.7816,3.8477C13.7893,3.7822 13.8364,3.7406 13.8908,3.7406C13.8952,3.7406 13.8996,3.7408 13.9039,3.7414C13.9637,3.7486 14.0063,3.8042 13.9992,3.8653C13.7825,5.2845 13.4234,7.7172 12.3876,8.6217C12.1016,8.8779 11.7247,9 11.3584,9C8.4607,9 8.1211,0.465 6.2089,0.465C6.116,0.465 6.0191,0.4868 5.9182,0.5286C5.8209,0.4213 5.7194,0.3257 5.614,0.2412C5.868,0.0761 6.1751,0 6.4629,0Z"/></svg>';

  const ATMOS_SVG =
    '<svg class="lf-quality-badge-icon" viewBox="0 0 78 60" fill="currentColor" aria-hidden="true">' +
    '<path d="M0 0 C19.72 0 19.72 0 27.43 7.19 C32.86 13.45 35.44 20.4 35.27 28.7 C34.33 36.76 31.05 42.74 25.29 48.34 C16.58 54.64 11.47 53 0 53 Z" transform="translate(1,3)"/>' +
    '<path d="M0 0 C0 17.49 0 34.98 0 53 C-19.84 53 -19.84 53 -27.81 45.69 C-32.95 40.23 -34.68 34.13 -35.25 26.75 C-34.7 18.5 -31.62 12.04 -26 6 C-17.63 -0.77 -10.98 0 0 0 Z" transform="translate(76,3)"/></svg>';

  function updateQualityBadge() {
    const badge = document.getElementById('lf-quality-badge');
    if (!badge) return;
    if (!currentTrack) {
      badge.hidden = true;
      badge.innerHTML = '';
      return;
    }

    const traits = Array.isArray(currentTrack.audioTraits)
      ? currentTrack.audioTraits.map((t) => String(t).toLowerCase())
      : [];
    const activeCodec = codecChain[codecIdx] || '';

    let label = '';
    let iconMarkup = '';

    if (traits.includes('atmos') || traits.includes('spatial') || activeCodec === 'atmos') {
      label = 'Dolby Atmos';
      iconMarkup = ATMOS_SVG;
    } else if (traits.includes('hi-res-lossless')) {
      label = 'Hi-Res Lossless';
      iconMarkup = LOSSLESS_SVG;
    } else if (traits.includes('lossless') || activeCodec === 'alac') {
      label = 'Lossless';
      iconMarkup = LOSSLESS_SVG;
    } else if (traits.includes('apple-digital-master')) {
      label = 'Apple Digital Master';
    } else if (activeCodec === 'aac') {
      label = 'High Quality AAC';
    }

    if (!label) {
      badge.hidden = true;
      badge.innerHTML = '';
      return;
    }

    badge.innerHTML = `${iconMarkup}<span>${label}</span>`;
    badge.title = label;
    badge.hidden = false;
  }

  function buildStreamUrl(amTrackId, codec) {
    const webParam = codec === 'alac' || codec === 'atmos' ? '&websupport=true' : '';
    return `${API_BASE}/stream?song=${encodeURIComponent(amTrackId)}&codec=${codec}&fallback=false&l=en-US${webParam}`;
  }

  async function loadTrack(index, autoPlay = true) {
    const gen = ++loadGen;
    try {
      const freshQueue = await getQueue();
      if (Array.isArray(freshQueue) && freshQueue.length > 0) {
        queue = freshQueue;
      }
    } catch (err) {
      console.warn('[LyricsFlowBridge] getQueue failed:', err);
    }

    if (!queue.length) {
      currentTrack = null;
      syncQueueUI();
      syncFavoriteState();
      notifyNowPlaying();
      return;
    }

    const safeIdx = Math.max(0, Math.min(index, queue.length - 1));
    currentIndex = safeIdx;
    setCurrentIndex(safeIdx);
    currentTrack = queue[safeIdx];
    const rawArt = currentTrack.artUrl || currentTrack.artworkUrl || '';
    const isMissingArt = !rawArt || /(?:^|\/)favicon\.svg$/i.test(rawArt);
    resolvedArtworkUrl = isMissingArt
      ? ''
      : (verifiedArtworkCache.get(rawArt) || (isResizableArtworkUrl(rawArt) ? artworkUrlAtSize(rawArt, 1200) : rawArt));
    codecChain = buildCodecChainFromSettings();
    codecIdx = 0;
    isBuffering = true;
    isLoadingSource = true;

    syncQueueUI();
    updateQualityBadge();
    syncFavoriteState();
    notifyNowPlaying();

    if (isArabicLocaleActive() && currentTrack.amTrackId) {
      const trackId = String(currentTrack.amTrackId);
      if (!localizedTrackMeta.has(trackId)) {
        void fetchLocalizedEntity('songs', trackId, API_BASE).then((ar) => {
          if (ar) localizedTrackMeta.set(trackId, ar);
          if (gen !== loadGen || !currentTrack || String(currentTrack.amTrackId) !== trackId) return;
          if (ar) {
            notifyNowPlaying();
            syncQueueUI(true);
          }
        });
      }
    }

    if (currentTrack.amTrackId && !currentTrack.is_explicit && currentTrack.contentRating !== 'explicit') {
      void resolveTrackExplicitStatus(currentTrack.amTrackId, gen).then((isExplicit) => {
        if (gen !== loadGen || !currentTrack || !isExplicit) return;
        currentTrack.is_explicit = true;
        notifyNowPlaying();
      });
    }

    if (!isMissingArt && isResizableArtworkUrl(rawArt) && !verifiedArtworkCache.has(rawArt)) {
      void resolveBestArtworkUrl(rawArt, gen).then((bestUrl) => {
        if (gen !== loadGen || !bestUrl || bestUrl === resolvedArtworkUrl) return;
        resolvedArtworkUrl = bestUrl;
        notifyNowPlaying();
      });
    } else if (isMissingArt && catalogArtworkFallbackEnabled) {
      const trackInfo = {
        title: currentTrack.name || currentTrack.title || '',
        artist: currentTrack.artist || '',
        album: currentTrack.album || '',
        durationSeconds: 0,
      };
      void resolveFlowCatalogTrack(trackInfo).then(async (resolved) => {
        const catalogArt = resolved?.candidate?.artworkUrl;
        if (gen !== loadGen || !catalogArt) return;
        const bestUrl = await resolveBestArtworkUrl(catalogArt, gen);
        if (gen !== loadGen || !bestUrl) return;
        resolvedArtworkUrl = bestUrl;
        notifyNowPlaying();
      });
    }

    if (activeBlobUrl) {
      try { URL.revokeObjectURL(activeBlobUrl); } catch { /* ignore */ }
      activeBlobUrl = null;
    }

    if (isMusicVideoTrack(currentTrack)) {
      try { player.pause(); } catch { /* ignore */ }
      stopLoudnessPump();
      const videoSrc =
        currentTrack.videoUrl ||
        (currentTrack.amTrackId ? buildMusicVideoStreamUrl(currentTrack.amTrackId) : '');
      if (!videoSrc) {
        teardownMusicVideo();
        isBuffering = false;
        isLoadingSource = false;
        notifyNowPlaying();
        return;
      }
      const vidEl = ensureMusicVideoElement();
      if (!musicVideoActive) {
        lyricsHiddenBeforeVideo = document.body.classList.contains('is-lyrics-hidden');
      }
      musicVideoActive = true;
      document.body.classList.add('lf-is-music-video', 'is-lyrics-hidden');
      const lyricsToggle = document.querySelector('.lyrics-toggle');
      if (lyricsToggle) {
        lyricsToggle.disabled = true;
        lyricsToggle.setAttribute('aria-disabled', 'true');
      }
      vidEl.volume = currentVolume;
      vidEl.src = videoSrc;
      vidEl.load();
      isLoadingSource = false;
      if (autoPlay) {
        vidEl.play().catch(() => {});
      }
      startVideoBackdropSync();
      notifyNowPlaying();
      return;
    }

    teardownMusicVideo();

    let audioSrc = null;
    try {
      const fullData = currentTrack.id != null ? await getTrackData(currentTrack.id) : null;
      if (gen !== loadGen) return;
      if (fullData?.buffer) {
        const blob = new Blob([fullData.buffer], { type: currentTrack.type || 'audio/mp4' });
        activeBlobUrl = URL.createObjectURL(blob);
        audioSrc = activeBlobUrl;
      }
    } catch { /* fallback to stream */ }

    if (!audioSrc && currentTrack.amTrackId) {
      audioSrc = buildStreamUrl(currentTrack.amTrackId, codecChain[codecIdx]);
    } else if (!audioSrc && (currentTrack.audioUrl || currentTrack.previewUrl || currentTrack.url)) {
      audioSrc = currentTrack.audioUrl || currentTrack.previewUrl || currentTrack.url;
    }

    if (!audioSrc) {
      isBuffering = false;
      isLoadingSource = false;
      notifyNowPlaying();
      return;
    }

    player.setSource(audioSrc);
    isLoadingSource = false;
    if (autoPlay) {
      try { await player.audioContext.resume(); } catch { /* ignore */ }
      player.play();
    }
    notifyNowPlaying();
  }

  player.onLoadedMetadata = () => {
    notifyNowPlaying();
  };
  player.onPlay = () => {
    // Wait for actual audio frames ('playing') before advancing the progress bar
    if (player.audio && player.audio.readyState < 3) {
      isBuffering = true;
    }
    startLoudnessPump();
    notifyNowPlaying();
  };
  player.onPause = () => {
    if (hasAudioInEngine()) {
      isBuffering = false;
    }
    stopLoudnessPump();
    notifyNowPlaying();
  };
  player.onWaiting = () => {
    isBuffering = true;
    notifyNowPlaying();
  };
  player.onCanPlay = () => {
    isBuffering = false;
    notifyNowPlaying();
  };

  for (const el of [player.audioA, player.audioB]) {
    if (!el) continue;
    el.addEventListener('loadeddata', () => {
      if (player.audio !== el) return;
      notifyNowPlaying();
    });
    el.addEventListener('playing', () => {
      if (player.audio !== el) return;
      isBuffering = false;
      notifyNowPlaying();
    });
    el.addEventListener('stalled', () => {
      if (player.audio !== el) return;
      isBuffering = true;
      notifyNowPlaying();
    });
    el.addEventListener('loadstart', () => {
      if (player.audio !== el) return;
      isBuffering = true;
      notifyNowPlaying();
    });
    el.addEventListener('seeking', () => {
      if (player.audio !== el) return;
      isBuffering = true;
      notifyNowPlaying();
    });
    el.addEventListener('seeked', () => {
      if (player.audio !== el) return;
      isBuffering = false;
      notifyNowPlaying();
    });
  }
  function pickNextTrackIndex(wrap = false) {
    if (queue.length === 0) return -1;
    if (player.shuffleActive && queue.length > 1) {
      let nextIdx = currentIndex;
      for (let i = 0; i < 6 && nextIdx === currentIndex; i += 1) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      return nextIdx;
    }
    if (currentIndex < queue.length - 1) return currentIndex + 1;
    if (wrap || player.repeatMode === 1) return 0;
    return -1;
  }

  player.onEnded = () => {
    stopLoudnessPump();
    const nextIdx = pickNextTrackIndex(false);
    if (nextIdx >= 0) {
      loadTrack(nextIdx, true);
    } else {
      notifyNowPlaying();
    }
  };
  player.onError = () => {
    if (currentTrack?.amTrackId && codecIdx + 1 < codecChain.length) {
      codecIdx += 1;
      updateQualityBadge();
      const fallbackUrl = buildStreamUrl(currentTrack.amTrackId, codecChain[codecIdx]);
      player.setSource(fallbackUrl);
      player.play();
    } else {
      isBuffering = false;
      stopLoudnessPump();
      notifyNowPlaying();
    }
  };

  setInterval(() => {
    if (isAudioActuallyPlaying()) {
      notifyNowPlaying();
    }
  }, 500);

  function pumpLoudness() {
    loudnessRafId = 0;
    if (!player.isPlaying || document.hidden) return;
    if (loudnessListeners.size > 0 && player.analyser && player._freqData) {
      try {
        player.analyser.getFloatFrequencyData(player._freqData);
        const bins = player._freqData;
        let low = 0;
        let mid = 0;
        let high = 0;
        const norm = (db) => Math.max(0, Math.min(1, (db + 100) / 80));
        for (let i = 1; i < 16; i++) low += norm(bins[i]);
        for (let i = 16; i < 96; i++) mid += norm(bins[i]);
        for (let i = 96; i < 256; i++) high += norm(bins[i]);
        low /= 15;
        mid /= 80;
        high /= 160;
        const overall = low * 0.5 + mid * 0.35 + high * 0.15;
        const payload = { low, mid, high, overall, gain: 1 };
        for (const cb of loudnessListeners) {
          try { cb(payload); } catch { /* ignore */ }
        }
      } catch { /* ignore */ }
    }
    loudnessRafId = requestAnimationFrame(pumpLoudness);
  }
  function startLoudnessPump() {
    if (!loudnessRafId && player.isPlaying && !document.hidden) {
      loudnessRafId = requestAnimationFrame(pumpLoudness);
    }
  }
  function stopLoudnessPump() {
    if (loudnessRafId) {
      cancelAnimationFrame(loudnessRafId);
      loudnessRafId = 0;
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoudnessPump();
    else startLoudnessPump();
  });
  window.addEventListener('beforeunload', stopLoudnessPump);

  const PAXSENIX_ROOT = 'https://lyrics.paxsenix.org';
  const BETTER_LYRICS_ROOT = 'https://api.betterlyrics.org';
  const LIRIQO_ROOT = 'https://api.liriqo-alfarrizi.my.id/v1';
  const AMLL_ROOT = 'https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main';
  const AMLL_RAW_INDEX_URL = `${AMLL_ROOT}/metadata/raw-lyrics-index.jsonl`;
  const LRCLIB_ROOT = 'https://lrclib.net/api/';
  const REQUEST_TIMEOUT_MS = 7000;
  const MAX_DURATION_DELTA_SECONDS = 5;
  const MAX_FLOW_DURATION_DELTA_SECONDS = 8;
  const MIN_FLOW_SCORE = 7;
  const MAX_LYRICS_BYTES = 4 * 1024 * 1024;
  const ANIMATED_ART_TTL_MS = 60 * 60 * 1000;

  const lyricsCache = new Map();
  const lyricsInflight = new Map();
  const flowTrackCache = new Map();
  const animatedArtTrackCache = new Map();
  const animatedArtUrlCache = new Map();
  const animatedArtNegativeCache = new Set();
  const animatedArtInflight = new Map();
  let animatedArtLatestRequest = 0;
  let amllRawLyricsIndexRequest = null;

  function cleanText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function normalizeName(value) {
    return cleanText(value)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  function coreTitle(value) {
    return normalizeName(value)
      .replace(/\b(feat|ft|featuring)\b.*$/, '')
      .trim();
  }

  function matchTitle(candidate, query) {
    const left = coreTitle(candidate);
    const right = coreTitle(query);
    if (!left || !right) return 0;
    if (left === right) return 5;
    if (left.startsWith(`${right} `) || right.startsWith(`${left} `)) return 3;
    if (left.includes(right) || right.includes(left)) return 2;
    return 0;
  }

  const alternateRecordingPhrases = [
    'instrumental', 'karaoke', 'backing track', 'off vocal', 'cover', 'tribute',
    'made famous by', 'in the style of', 'originally performed by', 'remix',
    'bootleg', 'mashup', 'medley', 'sped up', 'slowed', 'nightcore', 'reverb', '8d'
  ];

  function alternateRecordingPhrase(value) {
    const text = ` ${normalizeName(value)} `;
    return alternateRecordingPhrases.find((phrase) => text.includes(` ${phrase} `)) ?? '';
  }

  function artistParts(value) {
    return new Set(
      cleanText(value)
        .split(/\s*[,&+/]\s*|\s+(?:and|with|feat\.?|ft\.?|x)\s+/i)
        .map(normalizeName)
        .filter(Boolean)
    );
  }

  function matchArtist(candidate, query) {
    const left = normalizeName(candidate);
    const right = normalizeName(query);
    if (!left || !right) return 0;
    if (left === right) return 3;
    if (left.includes(right) || right.includes(left)) return 1.5;
    const leftParts = artistParts(candidate);
    const rightParts = artistParts(query);
    let shared = 0;
    for (const part of rightParts) {
      if (leftParts.has(part)) shared += 1;
    }
    if (shared === 0) return 0;
    return shared === leftParts.size && shared === rightParts.size ? 2.5 : 1.5;
  }

  function isTimedTtml(text) {
    return /<[^>]+\bbegin\s*=/i.test(text);
  }

  function escapeLyricXml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function albumIdFromUrl(value) {
    const match = /\/(?:album|playlist)\/[^/]+\/(\d+)(?:[?#]|$)/.exec(cleanText(value));
    return match ? match[1] : '';
  }

  async function requestJsonWithStatus(url, timeoutMs = REQUEST_TIMEOUT_MS) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return { status: res.status, body: null };
      return { status: res.status, body: await res.json() };
    } catch {
      return { status: 0, body: null };
    }
  }

  async function tryFetchJson(url, timeoutMs = REQUEST_TIMEOUT_MS) {
    const res = await requestJsonWithStatus(url, timeoutMs);
    return res.status === 200 ? res.body : null;
  }

  function extractLyricsText(data) {
    if (!data || typeof data !== 'object') return '';
    const candidate = data.syncedLyrics || data.ttml || data.lyrics || data.plainLyrics || '';
    return typeof candidate === 'string' ? candidate.trim() : '';
  }

  function flowCandidateFrom(value) {
    if (!value || typeof value !== 'object') return null;
    const attributes = value.attributes && typeof value.attributes === 'object' ? value.attributes : {};
    const duration = Number(attributes.durationInMillis);
    const artwork = attributes.artwork && typeof attributes.artwork === 'object' ? attributes.artwork : {};
    return {
      id: cleanText(String(value.id ?? '')),
      albumId: albumIdFromUrl(attributes.url),
      title: cleanText(attributes.name),
      artist: cleanText(attributes.artistName),
      album: cleanText(attributes.albumName),
      rating: cleanText(attributes.contentRating),
      duration: Number.isFinite(duration) ? duration / 1000 : 0,
      synced: attributes.hasTimeSyncedLyrics === true,
      artworkUrl: cleanText(artwork.url),
    };
  }

  function scoreFlowCandidate(candidate, track) {
    if (!candidate || !candidate.id) return null;
    const titleScore = matchTitle(candidate.title, track.title);
    if (titleScore < 2) return null;
    const artistScore = matchArtist(candidate.artist, track.artist);
    if (track.artist && artistScore === 0) return null;
    if (alternateRecordingPhrase(candidate.title) && !alternateRecordingPhrase(track.title)) return null;
    let durationDelta = null;
    if (track.durationSeconds > 0 && candidate.duration > 0) {
      durationDelta = Math.abs(candidate.duration - track.durationSeconds);
      if (durationDelta > MAX_FLOW_DURATION_DELTA_SECONDS) return null;
    }
    let score = titleScore + artistScore;
    if (durationDelta !== null) score += Math.max(0, 3 - durationDelta / 3);
    if (matchTitle(candidate.album, track.album) > 0) score += 1;
    if (candidate.synced) score += 2;
    if (candidate.rating === 'explicit') score += 0.5;
    if (score < MIN_FLOW_SCORE) return null;
    return { candidate, score, durationDelta };
  }

  async function resolveFlowCatalogTrack(track) {
    const key = [track.title, track.artist, track.album, Math.round(track.durationSeconds || 0)].join('\u001f');
    if (flowTrackCache.has(key)) return flowTrackCache.get(key);
    const request = (async () => {
      const term = [track.title, track.artist].filter(Boolean).join(' ');
      if (!term) return null;
      const searchSongs = async (q) => {
        const params = new URLSearchParams({ term: q, types: 'songs', storefront: 'us', limit: '25' });
        const data = await tryFetchJson(`${API_BASE}/search?${params.toString()}`);
        return Array.isArray(data?.results?.songs?.data) ? data.results.songs.data : [];
      };
      let rows = await searchSongs(term);
      if (rows.length === 0 && track.title && track.title.toLowerCase() !== term.toLowerCase()) {
        rows = await searchSongs(track.title);
      }
      let best = null;
      for (const value of rows) {
        const scored = scoreFlowCandidate(flowCandidateFrom(value), track);
        if (!scored) continue;
        if (!best || scored.score > best.score ||
            (scored.score === best.score && (scored.durationDelta ?? Infinity) < (best.durationDelta ?? Infinity))) {
          best = { ...scored, storefront: 'us' };
        }
      }
      if (!best && rows.length > 0) {
        const fallback = flowCandidateFrom(rows[0]);
        if (fallback?.id) best = { candidate: fallback, score: 0, durationDelta: null, storefront: 'us' };
      }
      return best;
    })().catch(() => {
      flowTrackCache.delete(key);
      return null;
    });
    flowTrackCache.set(key, request);
    return request;
  }

  async function fetchFlowCommunityLyrics(songId) {
    if (!songId) return null;
    try {
      const data = await tryFetchJson(`${API_BASE}/api/community/lyrics/${encodeURIComponent(songId)}`);
      const available = data?.available;
      if (!Array.isArray(available) || available.length === 0) return null;
      for (const entry of available.slice(0, 3)) {
        const stream = cleanText(entry?.stream_url);
        if (!stream) continue;
        try {
          const url = new URL(stream, API_BASE);
          if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
          const res = await fetch(url.href, {
            headers: { Accept: 'application/ttml+xml, application/xml, text/xml;q=0.9' },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });
          if (!res.ok) continue;
          const text = (await res.text()).trim();
          if (text && text.length <= MAX_LYRICS_BYTES && /<tt(?:\s|>)/i.test(text)) {
            return {
              text,
              format: 'ttml',
              source: 'lyricsflow-community',
              timed: isTimedTtml(text),
              communityAuthor: cleanText(entry.nickname) || cleanText(entry.author),
            };
          }
        } catch { /* try next */ }
      }
    } catch { /* ignore */ }
    return null;
  }

  async function resolvePaxsenixLyrics(songId) {
    const id = cleanText(String(songId ?? ''));
    if (!/^\d+$/.test(id)) return null;
    const params = new URLSearchParams({ id, v: '2' });
    const data = await tryFetchJson(`${PAXSENIX_ROOT}/apple-music/lyrics?${params.toString()}`);
    const text = cleanText(data?.ttmlContent);
    if (!text || text.length > MAX_LYRICS_BYTES || !/<tt(?:\s|>)/i.test(text)) return null;
    return { text, format: 'ttml', source: 'paxsenix', timed: isTimedTtml(text) };
  }

  function betterLyricsQueryParams(track) {
    const params = new URLSearchParams({ s: track.title, a: track.artist });
    if (track.album) params.set('al', track.album);
    if (track.durationSeconds > 0) params.set('d', String(Math.round(track.durationSeconds)));
    return params.toString();
  }

  async function resolveBetterLyrics(track) {
    if (!track.title) return null;
    const qs = betterLyricsQueryParams(track);
    const urls = [
      `${BETTER_LYRICS_ROOT}/getLyrics?${qs}`,
      `https://lyrics-api.boidu.dev/getLyrics?${qs}`,
    ];
    for (const u of urls) {
      const data = await tryFetchJson(u);
      const text = cleanText(data?.ttml);
      if (text && text.length <= MAX_LYRICS_BYTES && /<tt(?:\s|>)/i.test(text)) {
        return { text, format: 'ttml', source: 'betterlyrics', timed: isTimedTtml(text) };
      }
    }
    return null;
  }

  async function resolveBetterLyricsQq(track) {
    if (!track.title) return null;
    const qs = betterLyricsQueryParams(track);
    const data = await tryFetchJson(`${BETTER_LYRICS_ROOT}/qq/getLyrics?${qs}`);
    const text = cleanText(data?.lyrics);
    if (!text || text.length > MAX_LYRICS_BYTES || !/\[\d+,\d+\]/.test(text)) return null;
    return { text, format: 'qrc', source: 'betterlyrics-qq', timed: true };
  }

  function liriqoLyrics(candidate) {
    if (!candidate || typeof candidate !== 'object') return null;
    const ttml = cleanText(candidate.ttml);
    if (/<tt(?:\s|>)/i.test(ttml)) return { text: ttml, format: 'ttml' };
    const paragraphs = (Array.isArray(candidate.timed) ? candidate.timed : []).flatMap((line) => {
      if (!line || line.isInstrumental || !cleanText(line.text) ||
          !Number.isFinite(line.start) || line.start < 0) {
        return [];
      }
      const end = Number.isFinite(line.end) && line.end > line.start ? ` end="${line.end}ms"` : '';
      const agent = cleanText(line.agent) ? ` ttm:agent="${escapeLyricXml(line.agent)}"` : '';
      const words = line.words ?? candidate.words?.[line.id];
      const usableWords = Array.isArray(words) && words.length > 0 && words.every((word) =>
        word && typeof word.text === 'string' && Number.isFinite(word.start) &&
        word.start >= 0 && Number.isFinite(word.end) && word.end > word.start
      ) && words.map((word) => word.text).join('').trim() === line.text.trim();
      const text = usableWords
        ? words.map((word) => `<span begin="${word.start}ms" end="${word.end}ms">${escapeLyricXml(word.text)}</span>`).join('')
        : escapeLyricXml(line.text);
      return [`<p begin="${line.start}ms"${end}${agent}>${text}</p>`];
    });
    if (paragraphs.length) {
      return {
        text: `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata"><body><div>${paragraphs.join('')}</div></body></tt>`,
        format: 'ttml',
      };
    }
    for (const format of ['ttml', 'qrc', 'lrc']) {
      const text = cleanText(candidate[format]);
      const valid = format === 'ttml' ? /<tt(?:\s|>)/i.test(text)
        : format === 'qrc' ? /\[\d+,\d+\]/.test(text) : /\[\d+:\d+/.test(text);
      if (text && valid) return { text, format };
    }
    return null;
  }

  async function resolveLiriqoLyrics(track) {
    if (!track.title) return null;
    const params = new URLSearchParams({ title: track.title, artist: track.artist, fast: '1' });
    if (track.album) params.set('album', track.album);
    if (track.durationSeconds > 0) params.set('duration', String(track.durationSeconds));
    const body = await tryFetchJson(`${LIRIQO_ROOT}/lyrics?${params.toString()}`);
    if (!body || body.error) return null;
    const metadata = body.metadata;
    if (metadata && (
      (metadata.title && (matchTitle(metadata.title, track.title) < 3 ||
        (alternateRecordingPhrase(metadata.title) &&
          alternateRecordingPhrase(metadata.title) !== alternateRecordingPhrase(track.title)))) ||
      (metadata.artist && track.artist && !matchArtist(metadata.artist, track.artist)) ||
      (Number.isFinite(metadata.duration) && track.durationSeconds > 0 &&
        Math.abs(metadata.duration - track.durationSeconds) > MAX_DURATION_DELTA_SECONDS)
    )) {
      return null;
    }
    const candidates = [body.primary, ...(Array.isArray(body.tracks) ? body.tracks : [])];
    for (const candidate of candidates) {
      const lyrics = liriqoLyrics(candidate);
      if (lyrics && lyrics.text.length <= MAX_LYRICS_BYTES) {
        const provider = cleanText(candidate.upstreamProvider || candidate.lyricsSource || candidate.provider);
        return {
          ...lyrics,
          timed: lyrics.format === 'ttml' ? isTimedTtml(lyrics.text) : true,
          source: provider ? `LiriQo · ${provider}` : 'LiriQo',
        };
      }
    }
    return null;
  }

  async function fetchAmllRawLyricsIndex() {
    if (!amllRawLyricsIndexRequest) {
      amllRawLyricsIndexRequest = (async () => {
        const res = await fetch(AMLL_RAW_INDEX_URL, {
          headers: { Accept: 'text/plain' },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const indexText = await res.text();
        if (indexText.length > MAX_LYRICS_BYTES) throw new Error('Index too large');
        return indexText.split(/\r?\n/).flatMap((line) => {
          if (!line) return [];
          try {
            const entry = JSON.parse(line);
            return entry && typeof entry.rawLyricFile === 'string' ? [entry] : [];
          } catch {
            return [];
          }
        });
      })().catch((err) => {
        amllRawLyricsIndexRequest = null;
        throw err;
      });
    }
    return amllRawLyricsIndexRequest;
  }

  function rawLyricsMetadataValues(entry, key) {
    const metadata = Array.isArray(entry.metadata) ? entry.metadata : [];
    const pair = metadata.find((item) => Array.isArray(item) && item[0] === key);
    return Array.isArray(pair?.[1]) ? pair[1].filter((value) => typeof value === 'string') : [];
  }

  function scoreAmllRawEntry(entry, track) {
    const titles = rawLyricsMetadataValues(entry, 'musicName');
    const artists = rawLyricsMetadataValues(entry, 'artists');
    const albums = rawLyricsMetadataValues(entry, 'album');
    const titleScore = Math.max(0, ...titles.map((title) => matchTitle(title, track.title)));
    if (titleScore < 3) return null;
    const artistScore = track.artist
      ? Math.max(0, ...artists.map((artist) => matchArtist(artist, track.artist)))
      : 0;
    if (track.artist && artistScore === 0) return null;
    const albumScore = track.album
      ? Math.max(0, ...albums.map((album) => matchTitle(album, track.album)))
      : 0;
    return titleScore * 2 + artistScore * 2 + albumScore;
  }

  async function resolveAmllLyrics(track, songId) {
    const id = cleanText(String(songId ?? ''));
    if (/^\d+$/.test(id)) {
      try {
        const res = await fetch(`${AMLL_ROOT}/am-lyrics/${id}.ttml`, {
          headers: { Accept: 'application/ttml+xml, application/xml, text/xml;q=0.9' },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.ok) {
          const text = (await res.text()).trim();
          if (text && text.length <= MAX_LYRICS_BYTES && /<tt(?:\s|>)/i.test(text)) {
            return { text, format: 'ttml', source: 'amll-ttml-db', timed: isTimedTtml(text) };
          }
        }
      } catch { /* fall through to index */ }
    }
    try {
      const entries = await fetchAmllRawLyricsIndex();
      let best = null;
      let bestScore = 0;
      for (const entry of entries) {
        const score = scoreAmllRawEntry(entry, track);
        if (score !== null && score >= bestScore) {
          best = entry;
          bestScore = score;
        }
      }
      if (!best) return null;
      const res = await fetch(`${AMLL_ROOT}/raw-lyrics/${encodeURIComponent(best.rawLyricFile)}`, {
        headers: { Accept: 'application/ttml+xml, application/xml, text/xml;q=0.9' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const text = (await res.text()).trim();
      if (!text || text.length > MAX_LYRICS_BYTES || !/<tt(?:\s|>)/i.test(text)) return null;
      return { text, format: 'ttml', source: 'amll-ttml-db', timed: isTimedTtml(text) };
    } catch {
      return null;
    }
  }

  async function resolveLrcLibLyrics(track) {
    const buildUrl = (endpoint, includeAlbum) => {
      const params = new URLSearchParams({ artist_name: track.artist, track_name: track.title });
      if (track.album && includeAlbum) params.set('album_name', track.album);
      if (track.durationSeconds > 0) params.set('duration', track.durationSeconds.toFixed(2));
      return `${LRCLIB_ROOT}${endpoint}?${params.toString()}`;
    };
    const exact = await requestJsonWithStatus(buildUrl('get', true));
    if (exact.status === 200 && exact.body && !exact.body.instrumental) {
      const synced = cleanText(exact.body.syncedLyrics);
      if (synced) return { text: synced, format: 'lrc', source: 'lrclib', timed: true };
      const plain = cleanText(exact.body.plainLyrics);
      if (plain) return { text: plain, format: 'lrc', source: 'lrclib', timed: false };
    }
    const search = await requestJsonWithStatus(buildUrl('search', false));
    if (search.status !== 200 || !Array.isArray(search.body)) return null;
    let best = null;
    for (const row of search.body) {
      if (!row || row.instrumental) continue;
      const dur = Number(row.duration);
      const durationDelta = track.durationSeconds > 0 && Number.isFinite(dur) && dur > 0
        ? Math.abs(dur - track.durationSeconds)
        : 0;
      if (durationDelta > MAX_DURATION_DELTA_SECONDS) continue;
      const synced = cleanText(row.syncedLyrics);
      if (!synced) continue;
      let score = 0;
      const artistLow = cleanText(row.artistName).toLocaleLowerCase();
      const trackLow = cleanText(row.trackName).toLocaleLowerCase();
      const qArtist = track.artist.toLocaleLowerCase();
      const qTitle = track.title.toLocaleLowerCase();
      if (artistLow && qArtist && (artistLow.includes(qArtist) || qArtist.includes(artistLow))) score += 2;
      if (trackLow && qTitle && (trackLow.includes(qTitle) || qTitle.includes(trackLow))) score += 3;
      if (score < 2) continue;
      if (!best || score > best.score || (score === best.score && durationDelta < best.durationDelta)) {
        best = { text: synced, score, durationDelta };
      }
    }
    return best ? { text: best.text, format: 'lrc', source: 'lrclib', timed: true } : null;
  }

  const DEFAULT_BRIDGE_PROVIDER_ORDER = [
    'lyricsflow-community',
    'lyricsflow',
    'paxsenix',
    'unison',
    'betterlyrics',
    'betterlyrics-qq',
    'liriqo',
    'amll-ttml-db',
    'lrclib',
  ];

  function getActiveLyricsProviderOrder() {
    const settings = readLyricsFlowSettings();
    const savedOrder = Array.isArray(settings.lyricsSourceOrder) ? settings.lyricsSourceOrder : [];
    const disabled = new Set(
      Array.isArray(settings.disabledLyricsSources)
        ? settings.disabledLyricsSources.map((s) => String(s).toLowerCase())
        : []
    );
    const aliasMap = {
      lfcommunity: 'lyricsflow-community',
      custom: 'lyricsflow-community',
      apple: 'lyricsflow',
      aml: 'lyricsflow',
    };
    const merged = [];
    const pushUnique = (id) => {
      const canonical = aliasMap[id] || id;
      if (!DEFAULT_BRIDGE_PROVIDER_ORDER.includes(canonical)) return;
      if (disabled.has(id) || disabled.has(canonical)) return;
      if (!merged.includes(canonical)) merged.push(canonical);
    };
    for (const item of savedOrder) {
      pushUnique(String(item).toLowerCase());
    }
    for (const item of DEFAULT_BRIDGE_PROVIDER_ORDER) {
      pushUnique(item);
    }
    return merged;
  }

  async function resolveFlowPrimaryLyrics(track, trackId, duration) {
    if (trackId) {
      const urls = [
        `${API_BASE}/lyrics?song=${encodeURIComponent(trackId)}`,
        `${API_BASE}/lyrics?song=${encodeURIComponent(trackId)}&storefront=us`,
      ];
      for (const u of urls) {
        const data = await tryFetchJson(u);
        const text = extractLyricsText(data);
        if (text) {
          const isTtml = /<tt(?:\s|>)/i.test(text);
          return {
            text,
            format: isTtml ? 'ttml' : 'lrc',
            source: 'lyricsflow',
            timed: isTtml ? isTimedTtml(text) : true,
          };
        }
      }
    }
    if (!track.title) return null;
    const getParams = new URLSearchParams({
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: String(duration),
    });
    const byMeta = await tryFetchJson(`${API_BASE}/lyrics/get?${getParams.toString()}`);
    const byMetaText = extractLyricsText(byMeta);
    if (byMetaText) {
      const isTtml = /<tt(?:\s|>)/i.test(byMetaText);
      return {
        text: byMetaText,
        format: isTtml ? 'ttml' : 'lrc',
        source: 'lyricsflow',
        timed: isTtml ? isTimedTtml(byMetaText) : true,
      };
    }
    return null;
  }

  async function resolveUnisonLyrics(track) {
    if (!track.title || !track.artist) return null;
    const cleanArtist = track.artist.replace(/\s*-\s*Topic$/i, '').trim();
    const unisonParams = new URLSearchParams({ song: track.title, artist: cleanArtist });
    const unisonRes = await tryFetchJson(
      `https://unison.betterlyrics.org/lyrics?${unisonParams.toString()}`
    );
    const unisonData = unisonRes?.success ? unisonRes.data : null;
    const unisonText = typeof unisonData?.lyrics === 'string' ? unisonData.lyrics.trim() : '';
    if (!unisonText) return null;
    const displayName = typeof unisonData?.submitter?.displayName === 'string'
      ? unisonData.submitter.displayName.trim()
      : '';
    const keyId = typeof unisonData?.submitter?.keyId === 'string'
      ? unisonData.submitter.keyId.trim()
      : '';
    const timed = /<tt(?:\s|>)/i.test(unisonText) ? isTimedTtml(unisonText) : true;
    return {
      text: unisonText,
      source: 'unison',
      timed,
      ...(displayName ? { communityAuthor: displayName } : {}),
      ...(keyId ? { communityAuthorUrl: `https://unison.betterlyrics.org/curator/${encodeURIComponent(keyId)}` } : {}),
    };
  }

  async function searchLyricsForTrack(track, queryInput) {
    const title = (track?.title || currentTrack?.name || currentTrack?.title || '').trim();
    const artist = (currentTrack?.artist || track?.artist || '').trim();
    const query = cleanText(queryInput).slice(0, 200) || [title, artist].filter(Boolean).join(' ');
    if (!query) return { results: [] };
    try {
      const params = new URLSearchParams({ q: query });
      const res = await requestJsonWithStatus(`${LRCLIB_ROOT}search?${params.toString()}`);
      if (res.status !== 200 || !Array.isArray(res.body)) {
        return { results: [], error: 'search_failed' };
      }
      const results = res.body.slice(0, 40).flatMap((row) => {
        if (!row || typeof row !== 'object') return [];
        const text = cleanText(row.syncedLyrics || row.plainLyrics);
        if (!text || text.length > MAX_LYRICS_BYTES) return [];
        const dur = Number(row.duration);
        return [{
          title: cleanText(row.trackName).slice(0, 160),
          artist: cleanText(row.artistName).slice(0, 160),
          album: cleanText(row.albumName).slice(0, 160),
          durationSeconds: Number.isFinite(dur) ? dur : 0,
          text,
          source: 'lrclib',
        }];
      });
      return { results };
    } catch {
      return { results: [], error: 'search_failed' };
    }
  }

  async function fetchLyricsForTrack(track) {
    // 0. Custom pasted/uploaded TTML on current track
    if (currentTrack?.ttml && currentTrack.ttml !== '__AUTO_FETCH__') {
      return { text: currentTrack.ttml, source: 'lyricsflow' };
    }

    const title = (currentTrack?.name || currentTrack?.title || track?.title || '').trim();
    const artist = (currentTrack?.artist || track?.artist || '').trim();
    const album = (currentTrack?.album || track?.album || '').trim();
    const durationSeconds = Number.isFinite(track?.durationSeconds) ? Math.max(0, track.durationSeconds) : 0;
    const duration = Math.round(durationSeconds);
    let trackId = currentTrack?.amTrackId ? String(currentTrack.amTrackId) : null;

    if (!title && !trackId) return null;

    const activeOrder = getActiveLyricsProviderOrder();
    const cacheKey = `${trackId || ''}\u001f${title}\u001f${artist}\u001f${album}\u001f${duration}\u001f${activeOrder.join(',')}`;
    if (lyricsCache.has(cacheKey)) return lyricsCache.get(cacheKey);
    if (lyricsInflight.has(cacheKey)) return lyricsInflight.get(cacheKey);

    const normalizedTrack = { title, artist, album, durationSeconds };

    const run = (async () => {
      // Resolve catalog ID once if we don't have one yet (shared by Flow, Community, Paxsenix, AMLL)
      const catalogIdPromise = (!trackId && title)
        ? resolveFlowCatalogTrack(normalizedTrack).then((r) => r?.candidate?.id || null).catch(() => null)
        : Promise.resolve(trackId);

      const runProvider = async (providerId) => {
        try {
          if (providerId === 'lyricsflow-community') {
            const id = await catalogIdPromise;
            return id ? await fetchFlowCommunityLyrics(id) : null;
          }
          if (providerId === 'lyricsflow') {
            const id = await catalogIdPromise;
            return await resolveFlowPrimaryLyrics(normalizedTrack, id, duration);
          }
          if (providerId === 'paxsenix') {
            const id = await catalogIdPromise;
            return id ? await resolvePaxsenixLyrics(id) : null;
          }
          if (providerId === 'unison') return await resolveUnisonLyrics(normalizedTrack);
          if (providerId === 'betterlyrics') return await resolveBetterLyrics(normalizedTrack);
          if (providerId === 'betterlyrics-qq') return await resolveBetterLyricsQq(normalizedTrack);
          if (providerId === 'liriqo') return await resolveLiriqoLyrics(normalizedTrack);
          if (providerId === 'amll-ttml-db') {
            const id = await catalogIdPromise;
            return await resolveAmllLyrics(normalizedTrack, id);
          }
          if (providerId === 'lrclib') return await resolveLrcLibLyrics(normalizedTrack);
        } catch {
          return null;
        }
        return null;
      };

      const primaryProviders = activeOrder.slice(0, 2);
      const fallbackProviders = activeOrder.slice(2);

      let unsyncedFallback = null;

      // Tier 1: run primary providers in parallel; stop immediately on a synced hit
      if (primaryProviders.length > 0) {
        const primaryTasks = new Map(primaryProviders.map((id) => [id, runProvider(id)]));
        for (const providerId of primaryProviders) {
          const result = await primaryTasks.get(providerId);
          if (!result || !result.text) continue;
          if (result.timed === false) {
            if (!unsyncedFallback) unsyncedFallback = result;
            continue;
          }
          console.log(`[LyricsFlowBridge] Lyrics loaded from ${result.source || providerId}`);
          return result;
        }
      }

      // Tier 2: only fire fallback providers in parallel if Tier 1 had no synced lyrics
      if (fallbackProviders.length > 0) {
        const fallbackTasks = new Map(fallbackProviders.map((id) => [id, runProvider(id)]));
        for (const providerId of fallbackProviders) {
          const result = await fallbackTasks.get(providerId);
          if (!result || !result.text) continue;
          if (result.timed === false) {
            if (!unsyncedFallback) unsyncedFallback = result;
            continue;
          }
          console.log(`[LyricsFlowBridge] Lyrics loaded from ${result.source || providerId}`);
          return result;
        }
      }

      return unsyncedFallback;
    })().then((res) => {
      if (res && res.text && res.timed !== false) {
        lyricsCache.set(cacheKey, res);
      }
      return res;
    }).finally(() => {
      lyricsInflight.delete(cacheKey);
    });

    lyricsInflight.set(cacheKey, run);
    return run;
  }

  function rememberAnimatedArt(cache, key, url, expiresAt = Date.now() + ANIMATED_ART_TTL_MS) {
    cache.set(key, { url, expiresAt });
  }

  function rememberedAnimatedArt(cache, key) {
    const entry = cache.get(key);
    if (entry && entry.expiresAt > Date.now()) return entry.url;
    cache.delete(key);
    return undefined;
  }

  async function resolveIdsForAnimatedArt(track) {
    let songId = currentTrack?.amTrackId && /^\d+$/.test(String(currentTrack.amTrackId))
      ? String(currentTrack.amTrackId)
      : '';
    let albumId = currentTrack?.albumId && /^\d+$/.test(String(currentTrack.albumId))
      ? String(currentTrack.albumId)
      : '';

    if (!albumId && songId) {
      const songData = await tryFetchJson(`${API_BASE}/v1/catalog/us/songs/${encodeURIComponent(songId)}`);
      const songObj = songData?.data?.[0] || songData?.resources?.songs?.[songId];
      const relAlbumId = songObj?.relationships?.albums?.data?.[0]?.id || albumIdFromUrl(songObj?.attributes?.url);
      if (relAlbumId && /^\d+$/.test(String(relAlbumId))) albumId = String(relAlbumId);
    }

    if (!albumId && songId) {
      const lookup = await tryFetchJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(songId)}&entity=song`);
      const collId = lookup?.results?.[0]?.collectionId;
      if (collId && /^\d+$/.test(String(collId))) albumId = String(collId);
    }

    if (!albumId || !songId) {
      const resolved = await resolveFlowCatalogTrack(track);
      if (!songId && resolved?.candidate?.id && /^\d+$/.test(String(resolved.candidate.id))) {
        songId = String(resolved.candidate.id);
      }
      if (!albumId && resolved?.candidate?.albumId) {
        albumId = resolved.candidate.albumId;
      }
    }

    if (!albumId) {
      const albumTerm = [track.artist, track.album || track.title].filter(Boolean).join(' ');
      if (albumTerm) {
        const params = new URLSearchParams({ term: albumTerm, types: 'albums', storefront: 'us', limit: '5' });
        const data = await tryFetchJson(`${API_BASE}/search?${params.toString()}`);
        const foundAlbumId = data?.results?.albums?.data?.[0]?.id;
        if (foundAlbumId && /^\d+$/.test(String(foundAlbumId))) albumId = String(foundAlbumId);
      }
    }

    return { songId, albumId };
  }

  async function fetchAnimatedArtworkUrl({ songId, albumId, aspect }) {
    // 1. Check LyricsFlow community animated cover first (try songId, then albumId)
    const communityIds = [songId, albumId].filter((id, idx, arr) => id && arr.indexOf(id) === idx);
    for (const cid of communityIds) {
      try {
        const communityUrl = `${API_BASE}/v1/covers/animated/${encodeURIComponent(cid)}.m3u8?aspect=${encodeURIComponent(aspect)}`;
        const res = await fetch(communityUrl, {
          method: 'HEAD',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.ok || res.status === 206) {
          return { url: communityUrl, missing: false };
        }
      } catch { /* fall through */ }
    }

    // 2. Fetch Apple Music animated artwork
    const appleQueries = [];
    if (albumId) appleQueries.push(new URLSearchParams({ album: albumId, quality: 'high', aspect }));
    if (songId) appleQueries.push(new URLSearchParams({ song: songId, quality: 'high', aspect }));

    let sawNotFound = false;
    for (const params of appleQueries) {
      try {
        const res = await fetch(`${API_BASE}/animatedart?${params.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(30000),
        });
        if (res.status === 404) {
          sawNotFound = true;
          continue;
        }
        if (res.status !== 200) continue;
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('json')) {
          const payload = await res.json();
          if (payload?.hasMotion === false) {
            sawNotFound = true;
            continue;
          }
          const rawVideo =
            payload?.video_url ||
            payload?.video ||
            (aspect === 'tall' ? payload?.motion_tall : payload?.motion_square) ||
            payload?.motion_square ||
            payload?.motion_tall;
          if (typeof rawVideo !== 'string' || !rawVideo) continue;
          const parsed = new URL(rawVideo);
          if (parsed.protocol !== 'https:' || parsed.username || parsed.password) continue;
          return { url: parsed.href, missing: false };
        }
        if (res.url) return { url: res.url, missing: false };
      } catch (err) {
        console.warn('[LyricsFlowBridge] Animated artwork fetch failed:', err?.message || err);
      }
    }
    return { url: '', missing: sawNotFound };
  }

  async function getAnimatedArtForTrack(input) {
    const title = (currentTrack?.name || currentTrack?.title || input?.title || '').trim();
    const artist = (currentTrack?.artist || input?.artist || '').trim();
    const album = (currentTrack?.album || input?.album || '').trim();
    const durationSeconds = Number.isFinite(input?.durationSeconds) ? Math.max(0, input.durationSeconds) : 0;
    if (!title && !currentTrack?.albumId && !currentTrack?.amTrackId) {
      return { url: '' };
    }

    const aspect = input?.aspect === 'tall' ? 'tall' : 'square';
    const requestToken = ++animatedArtLatestRequest;
    const key = [aspect, title, artist, album, Math.round(durationSeconds)].join('\u001f');
    const cached = rememberedAnimatedArt(animatedArtTrackCache, key);
    if (cached !== undefined) return { url: cached };

    const { songId, albumId } = await resolveIdsForAnimatedArt({ title, artist, album, durationSeconds });
    if (requestToken !== animatedArtLatestRequest) return { url: '' };
    if (!songId && !albumId) {
      rememberAnimatedArt(animatedArtTrackCache, key, '');
      return { url: '' };
    }

    const cacheId = `${songId}|${albumId}|${aspect}`;
    if (animatedArtNegativeCache.has(cacheId)) {
      rememberAnimatedArt(animatedArtTrackCache, key, '');
      return { url: '' };
    }

    const existing = rememberedAnimatedArt(animatedArtUrlCache, cacheId);
    if (existing) {
      rememberAnimatedArt(animatedArtTrackCache, key, existing, animatedArtUrlCache.get(cacheId).expiresAt);
      return { url: existing };
    }

    let req = animatedArtInflight.get(cacheId);
    if (!req) {
      req = fetchAnimatedArtworkUrl({ songId, albumId, aspect }).then((result) => {
        if (result.missing) animatedArtNegativeCache.add(cacheId);
        if (result.url) rememberAnimatedArt(animatedArtUrlCache, cacheId, result.url);
        return result;
      }).finally(() => {
        animatedArtInflight.delete(cacheId);
      });
      animatedArtInflight.set(cacheId, req);
    }

    const result = await req;
    if (result.url || result.missing) {
      rememberAnimatedArt(
        animatedArtTrackCache,
        key,
        result.url,
        result.url ? animatedArtUrlCache.get(cacheId).expiresAt : undefined
      );
    }
    return { url: result.url || '' };
  }

  function openLyricsFilePicker() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.ttml,.xml,.lrc,.elrc,.qrc,.txt';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          resolve({ canceled: true });
          return;
        }
        try {
          const text = await file.text();
          resolve({ canceled: false, text, name: file.name });
        } catch {
          resolve({ canceled: false, error: 'Could not read lyrics file.' });
        }
      };
      input.oncancel = () => resolve({ canceled: true });
      input.click();
    });
  }

  function applyCustomTtml(text, label = 'Custom TTML') {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) return;
    if (currentTrack) {
      currentTrack.ttml = trimmed;
    }
    setQueueVisible(false);
    if (typeof window.__yourLyricsApplyLocalLyrics === 'function') {
      window.__yourLyricsApplyLocalLyrics(trimmed, label);
    }
  }

  const parentElectronApi = (() => {
    try {
      const api = window.parent?.lyricsflow || window.parent?.wave;
      return api && !api.isWeb ? api : null;
    } catch {
      return null;
    }
  })();

  window.app = {
    platform: parentElectronApi?.platform || (navigator.platform?.toLowerCase().includes('mac') ? 'darwin' : 'win32'),
    isDev: false,
    isPackaged: false,
    getHostname: async () => 'LyricsFlow',
    getBluetoothDevice: async () => null,
    requestVolume: () => {
      for (const cb of volumeListeners) {
        try { cb(currentVolume); } catch { /* ignore */ }
      }
    },
    onVolumeChanged: (cb) => {
      if (typeof cb === 'function') volumeListeners.add(cb);
    },
    setVolume: (fraction) => {
      if (Number.isFinite(fraction)) {
        currentVolume = Math.max(0, Math.min(1, fraction));
        player.setVolume(currentVolume);
        if (musicVideoEl) musicVideoEl.volume = currentVolume;
        for (const cb of volumeListeners) {
          try { cb(currentVolume); } catch { /* ignore */ }
        }
      }
    },
    relaunch: async () => window.location.reload(),
    openExternal: async (url) => {
      if (window.parent?.lyricsflow?.openExternal) {
        window.parent.lyricsflow.openExternal(url);
      } else {
        window.open(url, '_blank', 'noopener');
      }
    },
    versions: { electron: '', chrome: '', node: '' },
    nowPlaying: {
      get: async () => buildNowPlayingSnapshot(),
      refresh: async () => buildNowPlayingSnapshot(),
      control: async (action) => {
        if (musicVideoActive && musicVideoEl) {
          if (action === 'play') { musicVideoEl.play().catch(() => {}); notifyNowPlaying(); return { ok: true }; }
          if (action === 'pause') { musicVideoEl.pause(); notifyNowPlaying(); return { ok: true }; }
          if (action === 'next') { const nextIdx = pickNextTrackIndex(true); if (nextIdx >= 0) await loadTrack(nextIdx, true); return { ok: true }; }
          if (action === 'previous') {
            if (musicVideoEl.currentTime > 3) { musicVideoEl.currentTime = 0; notifyNowPlaying(); }
            else if (queue.length > 0) { await loadTrack((currentIndex - 1 + queue.length) % queue.length, true); }
            return { ok: true };
          }
          return { ok: false, error: 'invalid_action' };
        }
        try { await player.audioContext.resume(); } catch { /* ignore */ }
        if (action === 'play') {
          player.play();
          notifyNowPlaying();
          return { ok: true };
        }
        if (action === 'pause') {
          player.pause();
          notifyNowPlaying();
          return { ok: true };
        }
        if (action === 'next') {
          const nextIdx = pickNextTrackIndex(true);
          if (nextIdx >= 0) {
            await loadTrack(nextIdx, true);
          }
          return { ok: true };
        }
        if (action === 'previous') {
          if (player.audio?.currentTime > 3) {
            player.seek(0);
            notifyNowPlaying();
          } else if (queue.length > 0) {
            await loadTrack((currentIndex - 1 + queue.length) % queue.length, true);
          }
          return { ok: true };
        }
        return { ok: false, error: 'invalid_action' };
      },
      onChanged: (cb) => {
        if (typeof cb === 'function') nowPlayingListeners.add(cb);
      },
      setArtworkFallback: async (enabled) => {
        catalogArtworkFallbackEnabled = enabled !== false;
        if (catalogArtworkFallbackEnabled && currentTrack && !resolvedArtworkUrl) {
          const gen = loadGen;
          const trackInfo = {
            title: currentTrack.name || currentTrack.title || '',
            artist: currentTrack.artist || '',
            album: currentTrack.album || '',
            durationSeconds: 0,
          };
          const resolved = await resolveFlowCatalogTrack(trackInfo);
          const catalogArt = resolved?.candidate?.artworkUrl;
          if (gen === loadGen && catalogArt) {
            const bestUrl = await resolveBestArtworkUrl(catalogArt, gen);
            if (gen === loadGen && bestUrl) {
              resolvedArtworkUrl = bestUrl;
              notifyNowPlaying();
            }
          }
        }
      },
      seek: (seconds) => {
        if (Number.isFinite(seconds)) {
          if (musicVideoActive && musicVideoEl) musicVideoEl.currentTime = Math.max(0, seconds);
          else player.seek(Math.max(0, seconds) * 1000);
          notifyNowPlaying();
        }
      },
      setPlaybackSpeed: (percent) => {
        if (musicVideoActive && musicVideoEl) {
          const pct = Number(percent) || 0;
          musicVideoEl.playbackRate = Math.max(0.25, Math.min(2, 1 + pct / 100));
          notifyNowPlaying();
          return;
        }
        if (typeof player.setPlaybackSpeed === 'function') {
          player.setPlaybackSpeed(percent);
          notifyNowPlaying();
        }
      },
    },
    lyrics: {
      get: (track) => (isMusicVideoTrack(currentTrack) ? Promise.resolve(null) : fetchLyricsForTrack(track)),
      search: (track, query) => searchLyricsForTrack(track, query),
      openFile: () => openLyricsFilePicker(),
      getAnnotations: async () => null,
    },
    animatedArt: {
      get: (track) => getAnimatedArtForTrack(track),
    },
    cache: {
      openFolder: async () => {},
      clear: async () => {
        lyricsCache.clear();
        flowTrackCache.clear();
        animatedArtTrackCache.clear();
        animatedArtUrlCache.clear();
        animatedArtNegativeCache.clear();
        verifiedArtworkCache.clear();
        amllRawLyricsIndexRequest = null;
      },
    },
    theme: {
      set: async () => {},
    },
    discord: {
      setSettings: async (cfg) => {
        if (cfg && cfg.enabled === false && window.parent?.lyricsflow?.clearDiscordPresence) {
          window.parent.lyricsflow.clearDiscordPresence();
        }
      },
      getStatus: async () => ({
        state: window.parent?.lyricsflow?.updateDiscordPresence ? 'connected' : 'disabled',
        connected: Boolean(window.parent?.lyricsflow?.updateDiscordPresence),
      }),
      onStatus: (cb) => {
        if (typeof cb === 'function') discordStatusListeners.add(cb);
      },
    },
    window: {
      setUiStyle: async (style, options) => {
        if (parentElectronApi?.setUiStyle) {
          return parentElectronApi.setUiStyle(style, options);
        }
        return { ok: false };
      },
      setUiScale: async (s) => s ?? 1,
      getUiScale: async () => 1,
      minimize: async () => {
        window.parent?.lyricsflow?.windowControls?.('minimize');
      },
      toggleMaximize: async () => {
        window.parent?.lyricsflow?.windowControls?.('maximize');
      },
      close: async () => {
        if (window.parent !== window) {
          window.parent.postMessage({ action: 'closePlayerDrawer' }, '*');
        }
      },
      isMaximized: async () => {
        if (parentElectronApi?.getWindowState) {
          const state = await parentElectronApi.getWindowState();
          return state?.maximized === true;
        }
        return true;
      },
      isAlwaysOnTop: async () => {
        if (parentElectronApi?.getWindowState) {
          const state = await parentElectronApi.getWindowState();
          return state?.alwaysOnTop === true;
        }
        return false;
      },
      setAlwaysOnTop: async () => false,
      togglePin: async () => false,
      onAlwaysOnTopChange: (cb) => {
        if (typeof cb === 'function' && parentElectronApi?.onWindowStateChange) {
          parentElectronApi.onWindowStateChange((state) => cb(state?.alwaysOnTop === true));
        }
      },
      onMaximizedChange: (cb) => {
        if (typeof cb !== 'function') return;
        if (parentElectronApi?.onMaximizeChange) {
          parentElectronApi.onMaximizeChange(cb);
        } else if (parentElectronApi?.onWindowStateChange) {
          parentElectronApi.onWindowStateChange((state) => cb(state?.maximized === true));
        }
      },
      getState: async () => {
        if (parentElectronApi?.getWindowState) {
          return parentElectronApi.getWindowState();
        }
        return { maximized: true, fullscreen: true, alwaysOnTop: false };
      },
      onStateChange: (cb) => {
        if (typeof cb === 'function' && parentElectronApi?.onWindowStateChange) {
          parentElectronApi.onWindowStateChange(cb);
        }
      },
    },
    loudness: {
      onVolume: (cb) => {
        if (typeof cb === 'function') loudnessListeners.add(cb);
      },
    },
    updates: {
      check: async () => {
        window.parent?.lyricsflow?.checkForUpdates?.();
        return null;
      },
      version: async () => 'LyricsFlow v27.3',
      install: async () => {
        window.parent?.lyricsflow?.quitAndInstallUpdate?.();
      },
      openRelease: async () => {},
      restart: async () => {
        window.parent?.lyricsflow?.quitAndInstallUpdate?.();
      },
      onProgress: () => {},
      onDownloaded: () => {},
      onFailed: () => {},
    },
    share: {
      copyImage: async (dataUrl) => {
        try {
          if (!dataUrl || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
            return { ok: false };
          }
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
          return { ok: true };
        } catch (err) {
          console.warn('[LyricsFlowBridge] Share copyImage failed:', err);
          return { ok: false };
        }
      },
      saveImage: async (dataUrl, filename = 'lyrics.png') => {
        try {
          if (!dataUrl) return { ok: false };
          const link = document.createElement('a');
          link.href = dataUrl;
          link.download = filename || 'lyrics.png';
          document.body.appendChild(link);
          link.click();
          link.remove();
          return { ok: true };
        } catch (err) {
          console.warn('[LyricsFlowBridge] Share saveImage failed:', err);
          return { ok: false };
        }
      },
    },
  };

  function setupTtmlModal() {
    const backdrop = document.getElementById('lf-ttml-backdrop');
    const textarea = document.getElementById('lf-ttml-textarea');
    if (!backdrop || !textarea) return { open: () => {} };

    const closeModal = () => { backdrop.hidden = true; };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', closeModal);
    backdrop.querySelector('[data-action="upload"]')?.addEventListener('click', async () => {
      const result = await openLyricsFilePicker();
      if (result && !result.canceled && result.text) {
        textarea.value = result.text;
        applyCustomTtml(result.text, result.name || 'Uploaded TTML');
        closeModal();
      }
    });
    backdrop.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      if (currentTrack) currentTrack.ttml = '__AUTO_FETCH__';
      textarea.value = '';
      if (typeof window.__yourLyricsResetLyrics === 'function') {
        window.__yourLyricsResetLyrics();
      }
      closeModal();
    });
    backdrop.querySelector('[data-action="apply"]')?.addEventListener('click', () => {
      if (textarea.value.trim()) {
        applyCustomTtml(textarea.value, 'Pasted TTML');
        closeModal();
      }
    });

    return {
      open: () => {
        if (currentTrack?.ttml && currentTrack.ttml !== '__AUTO_FETCH__') {
          textarea.value = currentTrack.ttml;
        }
        backdrop.hidden = false;
        textarea.focus();
      },
    };
  }

  function setupLyricsFlowControls() {
    const ttmlModal = setupTtmlModal();
    window.__lyricsFlowOpenTtmlModal = () => ttmlModal.open();

    queueBtn = document.getElementById('lf-queue-toggle');
    if (queueBtn) {
      queueBtn.addEventListener('click', () => setQueueVisible(!queueVisible));
    }

    favoriteBtn = document.getElementById('lf-favorite-btn');
    if (favoriteBtn) {
      favoriteBtn.addEventListener('click', toggleCurrentFavorite);
      syncFavoriteState();
    }

    const isElectronEnv = Boolean(
      (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) ||
      window.electronAPI ||
      window.parent?.electronAPI
    );
    document.body.classList.toggle('is-electron', isElectronEnv);

    const urlPanel = new URLSearchParams(window.location.search).get('panel');
    if (urlPanel === 'lyrics' || urlPanel === 'queue') {
      document.body.dataset.lfPanel = urlPanel;
    }

    const dismissBtn = document.getElementById('lf-dismiss-btn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        if (window.parent !== window) {
          window.parent.postMessage({ action: 'closePlayerDrawer' }, '*');
        }
      });
    }

    const miniWinBtn = document.getElementById('lf-mini-window-btn');
    if (miniWinBtn) {
      miniWinBtn.addEventListener('click', () => {
        if (typeof window.app?.window?.minimize === 'function') {
          window.app.window.minimize().catch(() => {});
        } else if (window.parent !== window) {
          window.parent.postMessage({ action: 'closePlayerDrawer' }, '*');
        }
      });
    }

    queueStage = document.getElementById('lf-queue-stage');
    if (queueStage) {
      queueView = new QueueView({
        container: queueStage,
        onSelectTrack: (idx) => {
          loadTrack(idx, true);
        },
        onRemoveTrack: async (idx) => {
          queue.splice(idx, 1);
          if (idx < currentIndex) currentIndex--;
          await bulkReplaceQueue(queue);
          setCurrentIndex(currentIndex);
          syncQueueUI();
        },
        onClearQueue: async () => {
          queue = [];
          currentIndex = 0;
          await bulkReplaceQueue([]);
          syncQueueUI();
        },
      });
    }

    const iosQueueBtn = document.querySelector('.ios-bottom-action--queue');
    if (iosQueueBtn) {
      iosQueueBtn.addEventListener('click', () => setQueueVisible(!queueVisible));
    }
    const lyricsToggleBtn = document.querySelector('.lyrics-toggle');
    if (lyricsToggleBtn) {
      lyricsToggleBtn.addEventListener('click', () => {
        if (queueVisible) setQueueVisible(false);
      });
    }

    const shuffleBtn = document.querySelector('.macos-transport-aux--shuffle');
    if (shuffleBtn) {
      shuffleBtn.addEventListener('click', () => {
        player.shuffleActive = !player.shuffleActive;
        shuffleBtn.classList.toggle('is-active', player.shuffleActive);
        shuffleBtn.setAttribute('aria-pressed', String(player.shuffleActive));
        shuffleBtn.title = player.shuffleActive ? 'Shuffle: On' : 'Shuffle: Off';
      });
    }

    const repeatBtn = document.querySelector('.macos-transport-aux--repeat');
    if (repeatBtn) {
      repeatBtn.addEventListener('click', () => {
        player.repeatMode = (player.repeatMode + 1) % 3; // 0: Off, 1: Repeat All, 2: Repeat One
        const active = player.repeatMode > 0;
        repeatBtn.classList.toggle('is-active', active);
        repeatBtn.dataset.repeatMode = String(player.repeatMode);
        repeatBtn.setAttribute('aria-pressed', String(active));
        const label = player.repeatMode === 2 ? 'Repeat One' : player.repeatMode === 1 ? 'Repeat All' : 'Repeat Off';
        repeatBtn.title = label;
        repeatBtn.setAttribute('aria-label', label);
      });
    }
  }

  window.addEventListener('message', async (ev) => {
    const data = ev.data;
    if (!data || typeof data !== 'object') return;
    if (data.action === 'langChanged') {
      if (isArabicLocaleActive() && currentTrack?.amTrackId) {
        const trackId = String(currentTrack.amTrackId);
        void fetchLocalizedEntity('songs', trackId, API_BASE).then((ar) => {
          if (ar) localizedTrackMeta.set(trackId, ar);
          notifyNowPlaying();
          syncQueueUI();
        });
      } else {
        notifyNowPlaying();
        syncQueueUI();
      }
    } else if (data.action === 'loadTrack') {
      await loadTrack(
        typeof data.index === 'number' ? data.index : getCurrentIndex(),
        data.autoPlay !== false
      );
    } else if (data.action === 'play') {
      if (musicVideoActive && musicVideoEl) musicVideoEl.play().catch(() => {});
      else { try { await player.audioContext.resume(); } catch { /* ignore */ } player.play(); }
      notifyNowPlaying();
    } else if (data.action === 'pause') {
      if (musicVideoActive && musicVideoEl) musicVideoEl.pause();
      else player.pause();
      notifyNowPlaying();
    } else if (data.action === 'togglePlay') {
      if (musicVideoActive && musicVideoEl) { if (musicVideoEl.paused) musicVideoEl.play().catch(() => {}); else musicVideoEl.pause(); }
      else if (player.isPlaying) player.pause();
      else { try { await player.audioContext.resume(); } catch { /* ignore */ } player.play(); }
      notifyNowPlaying();
    } else if (data.action === 'seek' && Number.isFinite(data.time)) {
      if (musicVideoActive && musicVideoEl) musicVideoEl.currentTime = Math.max(0, data.time / 1000);
      else player.seek(data.time);
      notifyNowPlaying();
    } else if (data.action === 'next') {
      const nextIdx = pickNextTrackIndex(true);
      if (nextIdx >= 0) await loadTrack(nextIdx, true);
    } else if (data.action === 'previous') {
      if (queue.length > 0) await loadTrack((currentIndex - 1 + queue.length) % queue.length, true);
    } else if (data.action === 'setVolume' && Number.isFinite(data.volume)) {
      window.app.setVolume(data.volume);
    } else if (data.action === 'switchView') {
      if (document.body.dataset.lfPanel) {
        document.body.dataset.lfPanel = data.view === 'queue' ? 'queue' : 'lyrics';
      }
      setQueueVisible(data.view === 'queue');
    } else if (data.action === 'settingsUpdated' || data.action === 'setAudioQuality') {
      applyLiveAudioSettings(true);
    } else if (data.action === 'setEQ' && Array.isArray(data.gains)) {
      for (let i = 0; i < data.gains.length; i += 1) {
        const val = Number(data.gains[i]);
        if (Number.isFinite(val)) player.setEQGain(i, val);
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setupLyricsFlowControls();
      loadTrack(getCurrentIndex() || 0, false);
    });
  } else {
    setupLyricsFlowControls();
    loadTrack(getCurrentIndex() || 0, false);
  }
}
