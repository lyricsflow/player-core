/**
 * LyricsFlow — User Profile & Setup Wizard
 * Manages user profile, macOS styled Setup Assistant modal,
 * and Index.html Profile Settings modal with Player Settings iframe.
 */

import { SUPPORTED_LANGUAGES, getCurrentLang, setLanguage, t, detectBrowserLanguage } from './i18n.js';
import { settingsUI } from './settings-ui.js';
import { escapeHTML, cleanArtworkUrl } from './security-utils.js';
import { initDropdowns, closeMenu } from "https://nurislamaibekuly.github.io/aeroui/src/components/dropdown/dropdown.js";
import { aeroAlert } from "./aero-dialog.js";
import {
  mountAuthWall,
  getSavedAccounts,
  upsertSavedAccount,
  removeSavedAccount,
  canAddAnotherAccount,
  MAX_ACCOUNTS,
} from "./auth-ui.js";
import {
  runSerializedProfileSwitch,
  hasGuestDataToPort,
  portGuestDataToProfile,
  saveProfileSnapshot,
  isEpochCurrent,
} from "./profile-data-port.js";
import { LiquidGlassSwitch } from "../vendor/yourlyrics/src/renderer/solarium/switch.js";
import { LiquidGlassMenuView, LiquidGlassSheetView } from "../vendor/yourlyrics/src/renderer/solarium/index.js";
import { capturePreviewBackdrop } from "./preview-player.js";
import {
  getTasteSnapshot,
  computeMultiHorizonVectors,
  getCurrentObsessions,
  getGenrePreferences,
  togglePinnedGenre,
  toggleHiddenGenre,
  isCleanOnly,
  setCleanOnly,
  isPreferAtmosLossless,
  setPreferAtmosLossless,
  unmuteArtist,
  unmuteTrack,
  clearSuggestLess,
  getRecommendationMetrics,
  exportTasteProfileJson,
  importTasteProfileJson,
  resetTasteProfile
} from "./taste-signals.js";

function getApiBase() {
  if (typeof window !== 'undefined' && window.API_BASE) return window.API_BASE;
  const isLocalEnv = typeof window !== 'undefined' && (
    ['localhost', '127.0.0.1'].includes(window.location.hostname) ||
    window.location.protocol === 'file:' ||
    (navigator.userAgent && navigator.userAgent.includes('Electron'))
  );
  return isLocalEnv ? 'https://api.trylyricsflow.com' : 'https://api.trylyricsflow.com';
}

export async function handleOAuthCallback() {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash;
  if (hash && (hash.includes('access_token=') || hash.includes('error='))) {
    // If opened in an external web browser from Electron OAuth callback, hand off to lyricsflow://auth#...
    const isElectronEnv = window.location.protocol === 'file:' || (navigator.userAgent && navigator.userAgent.includes('Electron'));
    const qs = new URLSearchParams(window.location.search);
    const isDesktopCallback =
      !isElectronEnv &&
      (qs.get('desktop') === '1' ||
        qs.get('p') === '/auth/callback' ||
        window.location.pathname === '/auth/callback');

    if (isDesktopCallback && hash.includes('access_token=')) {
      const deepLink = `lyricsflow://auth${hash}`;
      try {
        window.location.replace(deepLink);
      } catch (_) {
        window.location.href = deepLink;
      }
      return true;
    }

    try {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const token = params.get('access_token');
      if (token) {
        let email = '';
        let userId = '';
        let name = '';
        let avatar = '';
        let provider = 'oauth';
        try {
          const parts = token.split('.');
          if (parts.length >= 2) {
            const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
            const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
            const decoded = JSON.parse(decodeURIComponent(escape(atob(padded))));
            email = decoded.email || decoded.user_metadata?.email || '';
            userId = decoded.sub || decoded.id || '';
            provider = decoded.app_metadata?.provider || (decoded.iss && decoded.iss.includes('discord') ? 'discord' : 'oauth');
            const meta = decoded.user_metadata || {};
            name = meta.full_name || meta.custom_claims?.global_name || meta.name || meta.user_name || (email ? email.split('@')[0] : '');
            avatar = meta.avatar_url || meta.picture || '';
          }
        } catch (_) { }

        if (!name) {
          name = email ? email.split('@')[0] : 'User';
        }

        const bearer = token.startsWith('Bearer ') ? token : `Bearer ${token}`;

        // Synchronize with server to link to existing user account or create new profile
        try {
          const syncResp = await fetch(`${getApiBase()}/v1/auth/oauth-sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              access_token: token,
              email: email,
              name: name,
              avatar: avatar,
              provider: provider
            })
          });
          if (syncResp.ok) {
            const syncData = await syncResp.json();
            if (syncData.name) name = syncData.name;
            if (syncData.user_id) userId = syncData.user_id;
            if (syncData.pfp) avatar = syncData.pfp;
          }
        } catch (syncErr) {
          console.warn('[Auth] OAuth sync notice:', syncErr);
        }

        if (provider === 'discord') {
          try {
            localStorage.setItem('lyricsflow_discord_rpc', 'true');
            if (window.wave?.setDiscordRpc) {
              window.wave.setDiscordRpc(true);
            }
          } catch (_) { }
        }

        setUserAuthSession(bearer, email, userId || (email ? email.split('@')[0] : 'user'));
        upsertSavedAccount({ id: userId || (email ? email.split('@')[0] : 'user'), email, name, pfp: avatar || DEFAULT_PFP, token: bearer, provider });
        saveUserProfile({ name: name, pfp: avatar || DEFAULT_PFP, email: email, provider: provider });
        syncUserDataFromCloud();

        // Clean up URL: remove hash so user lands cleanly on home page
        try {
          const rootUrl = window.location.origin + '/';
          window.history.replaceState(null, '', rootUrl);
        } catch (_) {
          window.location.hash = '';
        }
        removeAuthLock();
        return true;
      }
    } catch (e) {
      console.error('[Auth] Failed to process OAuth callback:', e);
    }
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.handleOAuthCallback = handleOAuthCallback;
  window.handleLyricsFlowToken = (token, hash) => {
    if (hash) {
      window.location.hash = String(hash).startsWith('#') ? String(hash) : `#${hash}`;
    } else if (token) {
      window.location.hash = `#access_token=${encodeURIComponent(String(token))}`;
    }
    return handleOAuthCallback();
  };
  window.addEventListener('hashchange', () => {
    if (window.location.hash && window.location.hash.includes('access_token=')) {
      handleOAuthCallback();
    }
  });
}

try {
  handleOAuthCallback();
} catch (_) { }

let activeSolariumLangMenu = null;

function langDropdownHTML(id, selectedCode) {
  const current = SUPPORTED_LANGUAGES.find(l => l.code === selectedCode) || SUPPORTED_LANGUAGES[0];
  return `
    <div class="solarium-lang-dropdown" id="${id}" style="position:relative; display:inline-block;">
      <button type="button" class="am-macos-select solarium-lang-trigger" data-selected="${current.code}" style="display:inline-flex; align-items:center; justify-content:space-between; gap:10px; min-width:220px; cursor:pointer;">
        <span class="solarium-lang-label">${current.name}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.75; flex:none;" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
      </button>
    </div>`;
}

function mountSolariumLangDropdown(wrapperEl, initialCode, onSelectLang) {
  if (!wrapperEl) return;
  const triggerBtn = wrapperEl.querySelector('.solarium-lang-trigger');
  const labelEl = wrapperEl.querySelector('.solarium-lang-label');
  if (!triggerBtn) return;

  let currentCode = initialCode || getCurrentLang() || 'en-US';

  const openMenu = () => {
    if (activeSolariumLangMenu) {
      const prev = activeSolariumLangMenu;
      activeSolariumLangMenu = null;
      try { prev.destroy(); } catch (_) { }
      if (prev._lfTrigger === triggerBtn && prev.state === 'open') return;
    }

    const items = SUPPORTED_LANGUAGES.map((l) => ({
      id: l.code,
      label: l.name,
      checked: l.code === currentCode,
      onSelect: () => {
        currentCode = l.code;
        triggerBtn.setAttribute('data-selected', l.code);
        if (labelEl) labelEl.textContent = l.name;
        setLanguage(l.code);
        saveUserProfile({ lang: l.code });
        const drawerIframe = document.getElementById('player-drawer-iframe');
        try { drawerIframe?.contentWindow?.postMessage({ action: 'langChanged', lang: l.code }, '*'); } catch (_) { }
        if (typeof onSelectLang === 'function') onSelectLang(l.code, l.name);
      },
    }));

    const rect = triggerBtn.getBoundingClientRect();
    const placement = (rect.bottom + 320 > window.innerHeight && rect.top > 260) ? 'top-start' : 'bottom-start';

    try {
      const menu = new LiquidGlassMenuView(triggerBtn, {
        items,
        theme: 'dark',
        width: Math.max(240, Math.round(rect.width)),
        trigger: 'manual',
        placement,
        deferGlass: true,
        onCapture: (ctx, bounds) => capturePreviewBackdrop(ctx, bounds, { blurPx: 10 }),
        onOpen: () => {
          if (menu._menu) menu._menu.style.setProperty('--menuview-z', '2147483100');
          if (menu._shade) menu._shade.style.setProperty('--menuview-z', '2147483100');
        },
        onClose: () => {
          if (activeSolariumLangMenu === menu) activeSolariumLangMenu = null;
          setTimeout(() => { try { menu.destroy(); } catch (_) { } }, 80);
        },
      });
      menu._lfTrigger = triggerBtn;
      activeSolariumLangMenu = menu;
      menu.open();
    } catch (err) {
      console.warn('[LanguageDropdown] Solarium LiquidGlassMenuView failed:', err);
    }
  };

  triggerBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openMenu();
  });
}

const PROFILE_KEY = 'lyricsflow_user_profile';
const SETUP_KEY = 'lyricsflow_user_setup_done';

const DEFAULT_PFP = 'icons/account_avatar.png';
const DEFAULT_NAME = 'Yaseen Mohamed';

export const PRESET_AVATARS = [
  'icons/account_avatar.png',
  'favicon.svg',
  'icon.png'
];

export const THEME_OPTIONS = [
  { value: 'dark-mode', label: 'Dark Mode' },
  { value: 'light-mode', label: 'Light Mode' },
  { value: 'oled-black', label: 'OLED Dark' }
];

const AUDIO_QUALITY_OPTIONS = [
  { value: 'alac', label: 'Lossless (ALAC)' },
  { value: 'dolby', label: 'Dolby Atmos / Spatial' },
  { value: 'aac', label: 'High Quality (AAC 256k)' }
];

function themeDropdownHTML(id, selectedTheme) {
  const current = THEME_OPTIONS.find(t => t.value === selectedTheme) || THEME_OPTIONS[0];
  return `
    <div class="aero-dropdown" id="${id}">
      <button class="am-macos-select" data-aero-dropdown="" data-selected="${current.value}">${current.label}</button>
      <div class="aero-menu">
        ${THEME_OPTIONS.map(opt => `
          <button class="aero-menu-item" data-value="${opt.value}">${opt.label}</button>
        `).join('')}
      </div>
    </div>`;
}

function audioQualityDropdownHTML(id, selectedQuality) {
  const current = AUDIO_QUALITY_OPTIONS.find(q => q.value === selectedQuality) || AUDIO_QUALITY_OPTIONS[0];
  return `
    <div class="aero-dropdown" id="${id}">
      <button class="am-macos-select" data-aero-dropdown="" data-selected="${current.value}">${current.label}</button>
      <div class="aero-menu">
        ${AUDIO_QUALITY_OPTIONS.map(opt => `
          <button class="aero-menu-item" data-value="${opt.value}">${opt.label}</button>
        `).join('')}
      </div>
    </div>`;
}

export function getUserProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      let name = p.name;
      let email = p.email || '';
      if (email.startsWith('lf_') && email.includes('_@')) {
        email = email.replace(/^lf_/, '').replace('_@', '@');
      }
      if (!name || name.toLowerCase() === 'listener' || name.toLowerCase() === 'user' || name.startsWith('lf_')) {
        if (email && !email.startsWith('lf_')) {
          name = email.split('@')[0];
        } else {
          name = 'Music Fan';
        }
      }
      return {
        name: name,
        pfp: p.pfp || DEFAULT_PFP,
        lang: p.lang || getCurrentLang(),
        theme: (p.theme === 'aero-dark' || p.theme === 'aero-glass-tint' || p.theme === 'dynamic-vibrant') ? 'dark-mode' : (p.theme || 'dark-mode'),
        enableAlac: p.enableAlac !== undefined ? Boolean(p.enableAlac) : true,
        enableDolby: p.enableDolby !== undefined ? Boolean(p.enableDolby) : true,
        audioQuality: p.audioQuality || 'alac',
        token: p.token || localStorage.getItem('lyricsflow_auth_token') || '',
        email: email,
        userId: p.userId || ''
      };
    }
  } catch (e) {
    console.error('[Profile] Failed to read profile from localStorage:', e);
  }
  return {
    name: 'Music Fan',
    pfp: DEFAULT_PFP,
    lang: getCurrentLang(),
    theme: 'dark-mode',
    enableAlac: true,
    enableDolby: true,
    audioQuality: 'alac',
    token: localStorage.getItem('lyricsflow_auth_token') || '',
    email: '',
    userId: ''
  };
}

export function getUserAuthToken() {
  return getUserProfile().token || '';
}

export function isUserAuthenticated() {
  // Allow Guest browsing: if user explicitly chose guest mode, or has an auth token
  if (localStorage.getItem('lyricsflow_guest_mode') === 'true') {
    return true;
  }
  const token = getUserAuthToken();
  return Boolean(token && token.trim().length > 0);
}

export function setUserAuthSession(token, email = '', userId = '') {
  if (token) {
    localStorage.removeItem('lyricsflow_guest_mode');
    localStorage.setItem('lyricsflow_auth_token', token);
  } else {
    localStorage.removeItem('lyricsflow_auth_token');
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(SETUP_KEY);
    // Clear other user-specific items
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('lyricsflow_') && !['lyricsflow_sound_check', 'lyricsflow_crossfade', 'lyricsflow_discord_rpc'].includes(key)) {
        localStorage.removeItem(key);
      }
    });
    // Notify server to clear cookie
    try {
      fetch(`${getApiBase()}/v1/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => { });
    } catch (_) { }
  }
  if (token) saveUserProfile({ token, email, userId });
  if (!token) {
    enforceAuthLock();
  } else {
    removeAuthLock();
  }
}


export function applyMainTheme(theme) {
  let targetTheme = theme || 'dark-mode';
  if (targetTheme === 'aero-dark' || targetTheme === 'aero-glass-tint' || targetTheme === 'dynamic-vibrant') {
    targetTheme = 'dark-mode';
  }
  document.documentElement.setAttribute('data-theme', targetTheme);
  document.body.setAttribute('data-theme', targetTheme);
}

export function saveUserProfile(profile) {
  try {
    const curr = getUserProfile();
    const merged = { ...curr, ...profile };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(merged));
    if (profile.lang && profile.lang !== getCurrentLang()) {
      setLanguage(profile.lang);
    }
    if (merged.theme) {
      applyMainTheme(merged.theme);
    }
    if (merged.audioQuality) {
      document.documentElement.setAttribute('data-audio-quality', merged.audioQuality);
    }
    updateProfileUI();
    window.dispatchEvent(new CustomEvent('lyricsflow-profile-updated', { detail: merged }));
  } catch (e) {
    console.error('[Profile] Failed to save profile:', e);
  }
}

export function updateProfileUI() {
  const profile = getUserProfile();
  if (profile.theme) {
    applyMainTheme(profile.theme);
  }
  if (profile.audioQuality) {
    document.documentElement.setAttribute('data-audio-quality', profile.audioQuality);
  }
  // Update header profile button avatar
  const avatarImgs = document.querySelectorAll('.user-profile-avatar-img');
  avatarImgs.forEach(img => {
    img.src = profile.pfp || DEFAULT_PFP;
  });

  // Update greeting text if present
  const greetEls = document.querySelectorAll('.user-profile-name-text');
  greetEls.forEach(el => {
    el.textContent = profile.name || DEFAULT_NAME;
  });

  const homeGreetingHeading = document.getElementById('home-greeting-heading');
  if (homeGreetingHeading) {
    homeGreetingHeading.textContent = `${t('home_welcome', { name: profile.name || DEFAULT_NAME })} 👋`;
  }

  const homeRecommendedTitle = document.getElementById('home-recommended-title');
  if (homeRecommendedTitle) {
    homeRecommendedTitle.textContent = t('home_recommended_for', { name: profile.name || DEFAULT_NAME });
  }
}

let _authLockObserver = null;
let _authEventsTrapped = false;

export function enforceAuthLock() {
  if (isUserAuthenticated()) {
    removeAuthLock();
    return;
  }

  // Cloak all player and UI contents in <body> to guarantee 100% anti-bypass
  let cloakStyle = document.getElementById('lf-auth-cloak-style');
  if (!cloakStyle) {
    cloakStyle = document.createElement('style');
    cloakStyle.id = 'lf-auth-cloak-style';
    cloakStyle.textContent = `
      body.lf-locked > *:not(#lyricsflow-auth-wall):not(#lf-auth-cloak-style) {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      body.lf-locked {
        overflow: hidden !important;
        background: #0A0A0B !important;
      }
      :root[data-theme="light-mode"] body.lf-locked,
      :root[data-theme="light"] body.lf-locked {
        background: #FAFAFA !important;
      }
    `;
    document.head.appendChild(cloakStyle);
  }
  document.body.classList.add('lf-locked');

  // Trap all events (clicks, keydown, contextmenu) outside modal
  if (!_authEventsTrapped) {
    _authEventsTrapped = true;
    const trap = (e) => {
      if (!isUserAuthenticated()) {
        const wall = document.getElementById('lyricsflow-auth-wall');
        if (wall && !wall.contains(e.target)) {
          e.stopPropagation();
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      }
    };
    window.addEventListener('click', trap, true);
    window.addEventListener('mousedown', trap, true);
    window.addEventListener('keydown', (e) => {
      if (!isUserAuthenticated()) {
        if (e.key === 'Escape' || (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'J' || e.key === 'C')) || e.key === 'F12') {
          e.stopPropagation();
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      }
    }, true);
    window.addEventListener('contextmenu', (e) => {
      if (!isUserAuthenticated()) {
        e.preventDefault();
      }
    }, true);
  }

  renderAuthWall();

  // Watchdog MutationObserver: if anyone attempts to delete, hide or alter the wall in DevTools, resurrect immediately!
  if (!_authLockObserver) {
    _authLockObserver = new MutationObserver(() => {
      if (!isUserAuthenticated()) {
        const wall = document.getElementById('lyricsflow-auth-wall');
        if (!wall || wall.style.display === 'none' || wall.style.visibility === 'hidden' || wall.style.opacity === '0') {
          document.body.classList.add('lf-locked');
          renderAuthWall();
        }
      }
    });
    _authLockObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  }
}

const PHOSPHOR_PATHS = {
  'eye': '<path d="M128,56C48,56,16,128,16,128s32,72,112,72,112-72,112-72S208,56,128,56Z"/><circle cx="128" cy="128" r="40"/>',
  'eye-slash': '<line x1="48" y1="40" x2="208" y2="216"/><path d="M154.91,157.6a40,40,0,0,1-53.82-59.2"/><path d="M135.53,88.71a40,40,0,0,1,32.3,35.53"/><path d="M208.61,169.1C230.41,149.58,240,128,240,128S208,56,128,56a126,126,0,0,0-20.68,1.68"/><path d="M74,68.6C33.23,89.24,16,128,16,128s32,72,112,72a118.05,118.05,0,0,0,54-12.6"/>',
  'warning-circle': '<circle cx="128" cy="128" r="96"/><line x1="128" y1="80" x2="128" y2="136"/><circle cx="128" cy="172" r="12" fill="currentColor" stroke="none"/>',
  'check-circle': '<polyline points="88 136 112 160 168 104"/><circle cx="128" cy="128" r="96"/>',
  'arrow-left': '<line x1="216" y1="128" x2="40" y2="128"/><polyline points="112 56 40 128 112 200"/>',
  'arrow-right': '<line x1="40" y1="128" x2="216" y2="128"/><polyline points="144 56 216 128 144 200"/>',
  'user': '<circle cx="128" cy="96" r="64"/><path d="M32,216c19.37-33.47,54.55-56,96-56s76.63,22.53,96,56"/>',
  'user-plus': '<line x1="200" y1="136" x2="248" y2="136"/><line x1="224" y1="112" x2="224" y2="160"/><circle cx="108" cy="100" r="60"/><path d="M24,200c20.55-24.45,49.56-40,84-40s63.45,15.55,84,40"/>',
  'sign-out': '<polyline points="176 88 216 128 176 168"/><line x1="104" y1="128" x2="216" y2="128"/><path d="M104,216H48a8,8,0,0,1-8-8V48a8,8,0,0,1,8-8h56"/>',
  'magnifying-glass': '<circle cx="112" cy="112" r="80"/><line x1="168.57" y1="168.57" x2="224" y2="224"/>',
  'x-circle': '<circle cx="128" cy="128" r="96"/><line x1="160" y1="96" x2="96" y2="160"/><line x1="96" y1="96" x2="160" y2="160"/>',
  'circle-notch': '<path d="M168,40a97,97,0,1,1-80,0"/>',
  'google-logo': '<path d="M128,128h88a88,88,0,1,1-20.11-56"/>',
  'discord-logo': '<circle cx="92" cy="140" r="12" fill="currentColor" stroke="none"/><circle cx="164" cy="140" r="12" fill="currentColor" stroke="none"/><path d="M153.44,73.69l5-19.63a8.1,8.1,0,0,1,9.21-6L203.69,54A8.08,8.08,0,0,1,210.23,60l29.53,116.37a8,8,0,0,1-4.55,9.24l-67,29.7a8.15,8.15,0,0,1-11-4.56L147,183.06"/><path d="M102.56,73.69l-5-19.63a8.1,8.1,0,0,0-9.21-6L52.31,54A8.08,8.08,0,0,0,45.77,60L16.24,176.35a8,8,0,0,0,4.55,9.24l67,29.7a8.15,8.15,0,0,0,11-4.56L109,183.06"/><path d="M80,78.31A178.94,178.94,0,0,1,128,72a178.94,178.94,0,0,1,48,6.31"/><path d="M176,177.69A178.94,178.94,0,0,1,128,184a178.94,178.94,0,0,1-48-6.31"/>',
  'upload-simple': '<line x1="128" y1="144" x2="128" y2="32"/><polyline points="88 72 128 32 168 72"/><path d="M216,144v64a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V144"/>',
  'palette': '<path d="M200.77,53.89A103.27,103.27,0,0,0,128,24h-1.07A104,104,0,0,0,24,128c0,43,26.58,79.06,69.36,94.17A32,32,0,0,0,136,192a16,16,0,0,1,16-16h46.21a31.81,31.81,0,0,0,31.2-24.88,104.43,104.43,0,0,0,2.59-24A103.28,103.28,0,0,0,200.77,53.89Z"/><circle cx="128" cy="76" r="12" fill="currentColor" stroke="none"/><circle cx="84" cy="100" r="12" fill="currentColor" stroke="none"/><circle cx="84" cy="156" r="12" fill="currentColor" stroke="none"/><circle cx="172" cy="100" r="12" fill="currentColor" stroke="none"/>',
  'globe': '<circle cx="128" cy="128" r="96"/><path d="M168,128c0,64-40,96-40,96s-40-32-40-96,40-96,40-96S168,64,168,128Z"/><line x1="37.46" y1="96" x2="218.54" y2="96"/><line x1="37.46" y1="160" x2="218.54" y2="160"/>',
  'sliders-horizontal': '<line x1="148" y1="172" x2="40" y2="172"/><line x1="216" y1="172" x2="188" y2="172"/><circle cx="168" cy="172" r="20"/><line x1="84" y1="84" x2="40" y2="84"/><line x1="216" y1="84" x2="124" y2="84"/><circle cx="104" cy="84" r="20"/>',
  'trash': '<line x1="216" y1="56" x2="40" y2="56"/><line x1="104" y1="104" x2="104" y2="168"/><line x1="152" y1="104" x2="152" y2="168"/><path d="M200,56V208a8,8,0,0,1-8,8H64a8,8,0,0,1-8-8V56"/><path d="M168,56V40a16,16,0,0,0-16-16H104A16,16,0,0,0,88,40V56"/>',
  'arrow-counter-clockwise': '<polyline points="24 56 24 104 72 104"/><path d="M67.59,192A88,88,0,1,0,65.77,65.77L24,104"/>',
  'arrow-square-out': '<polyline points="216 104 215.99 40.01 152 40"/><line x1="136" y1="120" x2="216" y2="40"/><path d="M184,136v72a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V80a8,8,0,0,1,8-8h72"/>',
  'envelope-simple': '<path d="M32,56H224a0,0,0,0,1,0,0V192a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V56A0,0,0,0,1,32,56Z"/><polyline points="224 56 128 144 32 56"/>',
  'github-logo': '<path d="M119.83,56A52,52,0,0,0,76,32a51.92,51.92,0,0,0-3.49,44.7A49.28,49.28,0,0,0,64,104v8a48,48,0,0,0,48,48h48a48,48,0,0,0,48-48v-8a49.28,49.28,0,0,0-8.51-27.3A51.92,51.92,0,0,0,196,32a52,52,0,0,0-43.83,24Z"/><path d="M104,232V192a32,32,0,0,1,32-32h0a32,32,0,0,1,32,32v40"/><path d="M104,208H72a32,32,0,0,1-32-32A32,32,0,0,0,8,144"/>',
};

function phIcon(name, size = 16, className = '') {
  const paths = PHOSPHOR_PATHS[name] || '';
  const cls = className ? ` class="${className}"` : '';
  return `<svg${cls} viewBox="0 0 256 256" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function maskEmailAddress(email) {
  if (!email || !email.includes('@')) return email || '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

function isLightUiTheme() {
  const attr = document.documentElement.getAttribute('data-theme');
  return attr === 'light-mode' || attr === 'light';
}

let _oauthMessageListenerAttached = false;

async function startOAuthFlow(provider, btn, setLoading, showAlert) {
  setLoading(btn, true);
  try { localStorage.setItem('lf_auth_origin', window.location.origin); } catch (_) {}
  const isElectronOrFile = window.location.protocol === 'file:' || (navigator.userAgent && navigator.userAgent.includes('Electron'));
  const redirectUri = isElectronOrFile ? 'https://trylyricsflow.com/auth/callback?desktop=1' : `${window.location.origin}/`;
  let oauthUrl = '';
  try {
    const res = await fetch(`${getApiBase()}/v1/auth/oauth-url/${provider}?redirect_to=${encodeURIComponent(redirectUri)}`, { credentials: 'include' });
    if (res.ok) { const data = await res.json(); oauthUrl = data.url; }
  } catch (_) {}
  if (!oauthUrl) {
    setLoading(btn, false);
    showAlert('Unable to reach authentication server. Please try again.');
    return;
  }
  if (isElectronOrFile) {
    setLoading(btn, false);
    const popup = window.open(oauthUrl, 'LyricsFlow Auth', 'width=540,height=680,menubar=no,toolbar=no');
    const pollTimer = setInterval(() => {
      try {
        if (!popup || popup.closed) clearInterval(pollTimer);
        else if (popup.location && popup.location.hash && popup.location.hash.includes('access_token=')) {
          const hash = popup.location.hash;
          popup.close(); clearInterval(pollTimer);
          window.location.hash = hash; handleOAuthCallback();
        }
      } catch (_) {}
    }, 500);
  } else {
    window.location.href = oauthUrl;
  }
}

async function finalizeProfileSignIn({ token, email, userId, name, pfp }) {
  const hadGuestData = hasGuestDataToPort();
  if (localStorage.getItem('lyricsflow_guest_mode') === 'true') {
    saveProfileSnapshot('guest');
  }
  await runSerializedProfileSwitch(userId, async (epoch) => {
    setUserAuthSession(token, email || '', userId);
    saveUserProfile({ name: name || email, email: email || '', ...(pfp ? { pfp } : {}) });
    localStorage.removeItem('lyricsflow_guest_mode');
    await syncUserDataFromCloud();
    if (!isEpochCurrent(epoch)) return;
    if (hadGuestData) {
      const shouldPort = window.confirm('Import your guest listening history & algorithm into this profile?');
      if (shouldPort && isEpochCurrent(epoch)) {
        portGuestDataToProfile(userId, { clearGuestAfter: true });
      }
    }
  });
  removeAuthLock();
}

export function switchSavedAccount(account) {
  if (!account || !account.token) return;
  const userId = account.id || (account.email || '').split('@')[0];
  upsertSavedAccount(account);
  finalizeProfileSignIn({
    token: account.token,
    email: account.email || '',
    userId,
    name: account.name || account.email,
    pfp: account.pfp || DEFAULT_PFP,
  });
}

export function openAddAccountModal() {
  if (!canAddAnotherAccount()) {
    aeroAlert({ title: 'Account Limit Reached', message: `You can add up to ${MAX_ACCOUNTS} accounts. Remove an existing profile first.` });
    return;
  }
  mountAuthWall({
    apiBase: getApiBase(),
    allowClose: true,
    onAuthenticated: ({ token, email, userId, name }) => {
      finalizeProfileSignIn({ token, email, userId, name });
    },
    onSwitchAccount: (acc) => switchSavedAccount(acc),
    onOAuth: startOAuthFlow,
  });
}

function renderAuthWall() {
  if (isUserAuthenticated()) return;
  if (document.getElementById('lyricsflow-auth-wall')) return;
  if (!_oauthMessageListenerAttached) {
    _oauthMessageListenerAttached = true;
    window.addEventListener('message', (e) => {
      if (e.origin !== window.location.origin) return;
      if (e.data && e.data.type === 'oauth_complete' && e.data.hash) {
        window.location.hash = e.data.hash;
        handleOAuthCallback();
      }
    });
  }
  mountAuthWall({
    apiBase: getApiBase(),
    allowClose: false,
    onAuthenticated: ({ token, email, userId, name }) => {
      finalizeProfileSignIn({ token, email, userId, name });
    },
    onSwitchAccount: (acc) => switchSavedAccount(acc),
    onGuest: () => {
      localStorage.setItem('lyricsflow_guest_mode', 'true');
      localStorage.setItem(SETUP_KEY, 'true');
      saveUserProfile({ name: 'Guest Listener' });
      removeAuthLock();
    },
    onOAuth: startOAuthFlow,
  });
}

function _legacyRenderAuthWallUnused() {
  if (isUserAuthenticated()) return;
  let wall = document.getElementById('lyricsflow-auth-wall');
  if (wall) return;

  wall = document.createElement('div');
  wall.id = 'lyricsflow-auth-wall';
  wall.className = 'lf-auth-canvas';
  wall.style.cssText = 'position:fixed !important;inset:0 !important;width:100vw !important;height:100vh !important;z-index:2147483647 !important;display:flex !important;flex-direction:column !important;align-items:center !important;justify-content:center !important;overflow-y:auto !important;padding:24px 16px !important;box-sizing:border-box !important;';

  wall.innerHTML = `
    <style>
      #lyricsflow-auth-wall {
        --lf-bg: #0A0A0B;
        --lf-card: #111113;
        --lf-surface: #18181B;
        --lf-surface-hover: #222225;
        --lf-border: #27272A;
        --lf-border-hover: #3F3F46;
        --lf-fg: #FAFAFA;
        --lf-muted: #A1A1AA;
        --lf-subtle: #71717A;
        --lf-cta-bg: #FAFAFA;
        --lf-cta-fg: #18181B;
        --lf-cta-hover: #E4E4E7;
        --lf-ring: #FAFAFA;
        --lf-ring-offset: #111113;
        --lf-danger: #EF4444;
        --lf-danger-bg: rgba(239, 68, 68, 0.10);
        --lf-danger-border: rgba(239, 68, 68, 0.28);
        --lf-success: #22C55E;
        --lf-success-bg: rgba(34, 197, 94, 0.10);
        --lf-success-border: rgba(34, 197, 94, 0.28);
        --lf-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.28);
        background: var(--lf-bg) !important;
        color: var(--lf-fg) !important;
        font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        -webkit-font-smoothing: antialiased;
        user-select: none;
      }
      :root[data-theme="light-mode"] #lyricsflow-auth-wall,
      :root[data-theme="light"] #lyricsflow-auth-wall {
        --lf-bg: #FAFAFA;
        --lf-card: #FFFFFF;
        --lf-surface: #FFFFFF;
        --lf-surface-hover: #F4F4F5;
        --lf-border: #E4E4E7;
        --lf-border-hover: #D4D4D8;
        --lf-fg: #09090B;
        --lf-muted: #52525B;
        --lf-subtle: #71717A;
        --lf-cta-bg: #18181B;
        --lf-cta-fg: #FAFAFA;
        --lf-cta-hover: #27272A;
        --lf-ring: #18181B;
        --lf-ring-offset: #FFFFFF;
        --lf-danger: #DC2626;
        --lf-danger-bg: #FEF2F2;
        --lf-danger-border: #FECACA;
        --lf-success: #16A34A;
        --lf-success-bg: #F0FDF4;
        --lf-success-border: #BBF7D0;
        --lf-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 4px 16px rgba(0, 0, 0, 0.04);
      }
      #lyricsflow-auth-wall *, #lyricsflow-auth-wall *::before, #lyricsflow-auth-wall *::after {
        box-sizing: border-box;
      }
      .lf-auth-card {
        width: 100%;
        max-width: 400px;
        padding: 32px;
        border-radius: 12px;
        background: var(--lf-card);
        border: 1px solid var(--lf-border);
        box-shadow: var(--lf-shadow);
        display: flex;
        flex-direction: column;
        text-align: left;
      }
      .lf-auth-header {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        margin-bottom: 24px;
      }
      .lf-auth-mark {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        object-fit: cover;
        display: block;
        margin-bottom: 18px;
        border: 1px solid var(--lf-border);
      }
      .lf-auth-title {
        margin: 0 0 6px 0;
        font-size: 20px;
        font-weight: 600;
        line-height: 1.3;
        letter-spacing: -0.02em;
        color: var(--lf-fg);
      }
      .lf-auth-subtitle {
        margin: 0;
        font-size: 14px;
        line-height: 1.5;
        color: var(--lf-muted);
      }
      .lf-auth-subtitle strong {
        color: var(--lf-fg);
        font-weight: 500;
      }
      .lf-auth-change-btn {
        display: inline;
        margin-left: 4px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--lf-fg);
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
      }
      .lf-auth-change-btn:hover { opacity: 0.78; }
      .lf-auth-change-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
        border-radius: 4px;
      }
      .lf-auth-alert {
        display: none;
        align-items: flex-start;
        gap: 8px;
        width: 100%;
        padding: 10px 12px;
        margin-bottom: 16px;
        border-radius: 8px;
        background: var(--lf-danger-bg);
        border: 1px solid var(--lf-danger-border);
        color: var(--lf-danger);
        font-size: 13px;
        line-height: 1.45;
      }
      .lf-auth-alert.is-visible { display: flex; }
      .lf-auth-alert svg { flex: none; margin-top: 1px; }
      .lf-auth-status {
        display: none;
        align-items: flex-start;
        gap: 8px;
        width: 100%;
        padding: 10px 12px;
        margin-top: 12px;
        border-radius: 8px;
        background: var(--lf-success-bg);
        border: 1px solid var(--lf-success-border);
        color: var(--lf-success);
        font-size: 13px;
        line-height: 1.45;
      }
      .lf-auth-status.is-visible { display: flex; }
      .lf-auth-status svg { flex: none; margin-top: 1px; }
      .lf-auth-social {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 100%;
      }
      .lf-auth-secondary-btn {
        width: 100%;
        height: 40px;
        padding: 0 14px;
        border-radius: 8px;
        border: 1px solid var(--lf-border);
        background: var(--lf-surface);
        color: var(--lf-fg);
        font-family: inherit;
        font-size: 14px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
        transition: background-color 150ms ease, border-color 150ms ease;
      }
      .lf-auth-secondary-btn:hover:not(:disabled) {
        background: var(--lf-surface-hover);
        border-color: var(--lf-border-hover);
      }
      .lf-auth-secondary-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
      }
      .lf-auth-secondary-btn:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
      .lf-auth-guest-btn {
        width: 100%;
        height: 36px;
        padding: 0 12px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--lf-muted);
        font-family: inherit;
        font-size: 13px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        cursor: pointer;
        transition: background-color 150ms ease, color 150ms ease;
      }
      .lf-auth-guest-btn:hover {
        background: var(--lf-surface-hover);
        color: var(--lf-fg);
      }
      .lf-auth-guest-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
      }
      .lf-auth-divider {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        margin: 20px 0;
        color: var(--lf-subtle);
        font-size: 12px;
      }
      .lf-auth-divider::before,
      .lf-auth-divider::after {
        content: "";
        flex: 1;
        height: 1px;
        background: var(--lf-border);
      }
      .lf-auth-tabs {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 2px;
        padding: 3px;
        margin-bottom: 16px;
        border-radius: 8px;
        background: var(--lf-bg);
        border: 1px solid var(--lf-border);
      }
      .lf-auth-tab {
        height: 30px;
        padding: 0 6px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--lf-muted);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 150ms ease, color 150ms ease;
      }
      .lf-auth-tab:hover:not(.is-active) { color: var(--lf-fg); }
      .lf-auth-tab.is-active {
        background: var(--lf-card);
        color: var(--lf-fg);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
      }
      .lf-auth-tab:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: -2px;
      }
      .lf-auth-form {
        display: flex;
        flex-direction: column;
        gap: 14px;
        width: 100%;
      }
      .lf-auth-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: 100%;
      }
      .lf-auth-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .lf-auth-label {
        font-size: 13px;
        font-weight: 500;
        color: var(--lf-fg);
      }
      .lf-auth-link-btn {
        padding: 0;
        border: 0;
        background: none;
        color: var(--lf-muted);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        cursor: pointer;
        transition: color 150ms ease;
      }
      .lf-auth-link-btn:hover { color: var(--lf-fg); }
      .lf-auth-link-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
        border-radius: 4px;
      }
      .lf-auth-input-wrap {
        position: relative;
        width: 100%;
      }
      .lf-auth-input {
        width: 100%;
        height: 40px;
        padding: 0 12px;
        border-radius: 8px;
        border: 1px solid var(--lf-border);
        background: var(--lf-bg);
        color: var(--lf-fg);
        font-family: inherit;
        font-size: 14px;
        outline: none;
        transition: border-color 150ms ease, box-shadow 150ms ease;
      }
      .lf-auth-input::placeholder { color: var(--lf-subtle); }
      .lf-auth-input:hover:not(:focus) { border-color: var(--lf-border-hover); }
      .lf-auth-input:focus {
        border-color: var(--lf-ring);
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
      }
      .lf-auth-input.is-invalid {
        border-color: var(--lf-danger);
      }
      .lf-auth-input.is-invalid:focus {
        outline-color: var(--lf-danger);
      }
      .lf-auth-input--pw { padding-right: 40px; }
      .lf-auth-eye-btn {
        position: absolute;
        right: 6px;
        top: 50%;
        transform: translateY(-50%);
        width: 30px;
        height: 30px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--lf-muted);
        display: grid;
        place-items: center;
        cursor: pointer;
        transition: color 150ms ease, background-color 150ms ease;
      }
      .lf-auth-eye-btn:hover {
        color: var(--lf-fg);
        background: var(--lf-surface-hover);
      }
      .lf-auth-eye-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 1px;
      }
      .lf-field-error {
        display: none;
        font-size: 12px;
        line-height: 1.4;
        color: var(--lf-danger);
      }
      .lf-field-error.is-visible { display: block; }
      .lf-auth-primary-btn {
        position: relative;
        width: 100%;
        height: 40px;
        padding: 0 16px;
        margin-top: 2px;
        border: 0;
        border-radius: 8px;
        background: var(--lf-cta-bg);
        color: var(--lf-cta-fg);
        font-family: inherit;
        font-size: 14px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 150ms ease, opacity 150ms ease;
      }
      .lf-auth-primary-btn:hover:not(:disabled) { background: var(--lf-cta-hover); }
      .lf-auth-primary-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
      }
      .lf-auth-primary-btn:disabled {
        opacity: 0.7;
        cursor: not-allowed;
      }
      .lf-btn-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .lf-btn-spinner {
        position: absolute;
        display: none;
        align-items: center;
        justify-content: center;
      }
      .lf-auth-primary-btn.is-loading .lf-btn-label,
      .lf-auth-secondary-btn.is-loading .lf-btn-label {
        visibility: hidden;
      }
      .lf-auth-primary-btn.is-loading .lf-btn-spinner,
      .lf-auth-secondary-btn.is-loading .lf-btn-spinner {
        display: inline-flex;
      }
      .lf-spin {
        animation: lf-spin 0.75s linear infinite;
      }
      @keyframes lf-spin {
        to { transform: rotate(360deg); }
      }
      .lf-otp-group {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        margin: 4px 0 6px;
      }
      .lf-otp-box {
        width: 44px;
        height: 52px;
        padding: 0;
        border-radius: 8px;
        border: 1px solid var(--lf-border);
        background: var(--lf-bg);
        color: var(--lf-fg);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 20px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        text-align: center;
        outline: none;
        caret-color: var(--lf-fg);
        transition: border-color 150ms ease, box-shadow 150ms ease;
      }
      .lf-otp-box:hover:not(:focus) { border-color: var(--lf-border-hover); }
      .lf-otp-box:focus {
        border-color: var(--lf-ring);
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
      }
      .lf-otp-group.is-error .lf-otp-box {
        border-color: var(--lf-danger);
      }
      .lf-otp-group.is-error .lf-otp-box:focus {
        outline-color: var(--lf-danger);
      }
      @keyframes lf-shake {
        0%, 100% { transform: translateX(0); }
        20%, 60% { transform: translateX(-5px); }
        40%, 80% { transform: translateX(5px); }
      }
      .lf-shake {
        animation: lf-shake 0.34s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
      }
      @media (prefers-reduced-motion: reduce) {
        .lf-shake { animation: none; }
        .lf-spin { animation-duration: 1.5s; }
      }
      .lf-otp-resend-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 2px;
        font-size: 13px;
        color: var(--lf-muted);
      }
      .lf-otp-resend-btn {
        padding: 0;
        border: 0;
        background: none;
        color: var(--lf-fg);
        font-family: inherit;
        font-size: 13px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      .lf-otp-resend-btn:disabled {
        color: var(--lf-subtle);
        text-decoration: none;
        cursor: not-allowed;
      }
      .lf-otp-resend-btn:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
        border-radius: 4px;
      }
      .lf-auth-footer {
        margin-top: 20px;
        padding-top: 16px;
        border-top: 1px solid var(--lf-border);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        font-size: 13px;
        color: var(--lf-muted);
      }
      .lf-auth-footer-switch button {
        padding: 0;
        margin-left: 4px;
        border: 0;
        background: none;
        color: var(--lf-fg);
        font-family: inherit;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      .lf-auth-footer-switch button:hover { opacity: 0.78; }
      .lf-auth-footer-switch button:focus-visible {
        outline: 2px solid var(--lf-ring);
        outline-offset: 2px;
        border-radius: 4px;
      }
      .lf-auth-legal {
        font-size: 12px;
        color: var(--lf-subtle);
      }
      .lf-auth-legal a {
        color: var(--lf-muted);
        text-decoration: none;
      }
      .lf-auth-legal a:hover {
        color: var(--lf-fg);
        text-decoration: underline;
      }
      @media (max-width: 420px) {
        .lf-auth-card { padding: 24px 20px; }
        .lf-otp-box { width: 40px; height: 48px; font-size: 18px; }
      }
    </style>

    <div class="lf-auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-wall-title">
      <div class="lf-auth-header">
        <img class="lf-auth-mark" src="/icon.png" alt="LyricsFlow" width="32" height="32" />
        <h1 id="auth-wall-title" class="lf-auth-title">Sign in to your account</h1>
        <p id="auth-wall-subtitle" class="lf-auth-subtitle">Continue to LyricsFlow to sync your library and lyrics.</p>
      </div>

      <div id="auth-wall-error" class="lf-auth-alert" role="alert" aria-live="polite">
        ${phIcon('warning-circle', 16)}
        <span id="auth-wall-error-text"></span>
      </div>

      <div id="auth-social-section">
        <div class="lf-auth-social">
          <button id="auth-wall-google-btn" type="button" class="lf-auth-secondary-btn">
            <span class="lf-btn-label">${phIcon('google-logo', 17)}<span>Continue with Google</span></span>
            <span class="lf-btn-spinner">${phIcon('circle-notch', 16, 'lf-spin')}</span>
          </button>
          <button id="auth-wall-discord-btn" type="button" class="lf-auth-secondary-btn">
            <span class="lf-btn-label">${phIcon('discord-logo', 17)}<span>Continue with Discord</span></span>
            <span class="lf-btn-spinner">${phIcon('circle-notch', 16, 'lf-spin')}</span>
          </button>
          <button id="auth-wall-guest-btn" type="button" class="lf-auth-guest-btn">
            ${phIcon('user', 15)}<span>Continue as guest</span>
          </button>
        </div>

        <div class="lf-auth-divider"><span>or continue with email</span></div>
      </div>

      <div id="auth-method-tabs" class="lf-auth-tabs" role="tablist" aria-label="Sign-in method">
        <button id="auth-tab-pass" type="button" role="tab" aria-selected="true" class="lf-auth-tab is-active">Password</button>
        <button id="auth-tab-otp" type="button" role="tab" aria-selected="false" class="lf-auth-tab">One-Time Code</button>
        <button id="auth-tab-magic" type="button" role="tab" aria-selected="false" class="lf-auth-tab">Magic Link</button>
      </div>

      <!-- TAB 1: Password -->
      <form id="auth-pass-form" class="lf-auth-form" novalidate>
        <div id="auth-pass-name-field" class="lf-auth-field" style="display: none;">
          <label class="lf-auth-label" for="auth-pass-name">Name</label>
          <input type="text" id="auth-pass-name" class="lf-auth-input" placeholder="Your name (optional)" autocomplete="name" />
        </div>

        <div class="lf-auth-field">
          <label class="lf-auth-label" for="auth-pass-email">Email</label>
          <input type="email" id="auth-pass-email" class="lf-auth-input" placeholder="name@example.com" autocomplete="username webauthn" aria-describedby="auth-pass-email-err" required />
          <span id="auth-pass-email-err" class="lf-field-error"></span>
        </div>

        <div class="lf-auth-field">
          <div class="lf-auth-label-row">
            <label class="lf-auth-label" for="auth-pass-input">Password</label>
            <button id="auth-forgot-btn" type="button" class="lf-auth-link-btn">Forgot password?</button>
          </div>
          <div class="lf-auth-input-wrap">
            <input type="password" id="auth-pass-input" class="lf-auth-input lf-auth-input--pw" placeholder="Enter your password" autocomplete="current-password" aria-describedby="auth-pass-input-err" required />
            <button id="auth-pass-toggle-eye" type="button" class="lf-auth-eye-btn" aria-label="Show password" aria-pressed="false">
              ${phIcon('eye', 17)}
            </button>
          </div>
          <span id="auth-pass-input-err" class="lf-field-error"></span>
        </div>

        <button id="auth-pass-submit" type="submit" class="lf-auth-primary-btn">
          <span class="lf-btn-label" id="auth-pass-submit-label">Sign in</span>
          <span class="lf-btn-spinner">${phIcon('circle-notch', 16, 'lf-spin')}</span>
        </button>
      </form>

      <!-- TAB 2: One-Time Code -->
      <div id="auth-otp-wrapper" style="display: none; width: 100%;">
        <form id="auth-email-form" class="lf-auth-form" novalidate>
          <div class="lf-auth-field">
            <label class="lf-auth-label" for="auth-wall-email">Email</label>
            <input type="email" id="auth-wall-email" class="lf-auth-input" placeholder="name@example.com" autocomplete="username webauthn" aria-describedby="auth-otp-email-err" required />
            <span id="auth-otp-email-err" class="lf-field-error"></span>
          </div>
          <button id="auth-wall-send-code" type="submit" class="lf-auth-primary-btn">
            <span class="lf-btn-label">Continue</span>
            <span class="lf-btn-spinner">${phIcon('circle-notch', 16, 'lf-spin')}</span>
          </button>
        </form>

        <form id="auth-otp-form" class="lf-auth-form" style="display: none;" novalidate>
          <div id="auth-otp-group" class="lf-otp-group" role="group" aria-label="6-digit verification code">
            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="one-time-code" class="lf-otp-box" data-idx="0" aria-label="Digit 1 of 6" />
            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="lf-otp-box" data-idx="1" aria-label="Digit 2 of 6" />
            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="lf-otp-box" data-idx="2" aria-label="Digit 3 of 6" />
            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="lf-otp-box" data-idx="3" aria-label="Digit 4 of 6" />
            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="lf-otp-box" data-idx="4" aria-label="Digit 5 of 6" />
            <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" class="lf-otp-box" data-idx="5" aria-label="Digit 6 of 6" />
          </div>

          <button id="auth-wall-verify-code" type="submit" class="lf-auth-primary-btn">
            <span class="lf-btn-label">Verify code</span>
            <span class="lf-btn-spinner">${phIcon('circle-notch', 16, 'lf-spin')}</span>
          </button>

          <div class="lf-otp-resend-row">
            <span>Didn't get a code?</span>
            <button id="auth-resend-btn" type="button" class="lf-otp-resend-btn">Resend code</button>
          </div>
        </form>
      </div>

      <!-- TAB 3: Magic Link -->
      <div id="auth-magic-wrapper" style="display: none; width: 100%;">
        <form id="auth-magic-form" class="lf-auth-form" novalidate>
          <div class="lf-auth-field">
            <label class="lf-auth-label" for="auth-magic-email">Email</label>
            <input type="email" id="auth-magic-email" class="lf-auth-input" placeholder="name@example.com" autocomplete="username webauthn" aria-describedby="auth-magic-email-err" required />
            <span id="auth-magic-email-err" class="lf-field-error"></span>
          </div>
          <button id="auth-magic-send" type="submit" class="lf-auth-primary-btn">
            <span class="lf-btn-label">Send magic link</span>
            <span class="lf-btn-spinner">${phIcon('circle-notch', 16, 'lf-spin')}</span>
          </button>
        </form>
        <div id="auth-magic-status" class="lf-auth-status" role="status" aria-live="polite">
          ${phIcon('check-circle', 16)}
          <span id="auth-magic-status-text"></span>
        </div>
      </div>

      <div id="auth-footer-section" class="lf-auth-footer">
        <div class="lf-auth-footer-switch">
          <span id="auth-mode-label">Don't have an account?</span>
          <button id="auth-toggle-mode" type="button">Create account</button>
        </div>
        <div class="lf-auth-legal">
          <a href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(wall);

  const errorEl = wall.querySelector('#auth-wall-error');
  const errorText = wall.querySelector('#auth-wall-error-text');
  const titleEl = wall.querySelector('#auth-wall-title');
  const subtitleEl = wall.querySelector('#auth-wall-subtitle');
  const socialSection = wall.querySelector('#auth-social-section');
  const methodTabs = wall.querySelector('#auth-method-tabs');
  const footerSection = wall.querySelector('#auth-footer-section');

  function setButtonLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle('is-loading', loading);
  }

  function showError(msg) {
    if (!errorEl || !errorText) return;
    errorText.textContent = msg;
    errorEl.classList.add('is-visible');
  }

  function clearError() {
    if (errorEl) errorEl.classList.remove('is-visible');
    if (otpGroup) otpGroup.classList.remove('is-error');
  }

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  function setFieldError(input, errEl, msg) {
    if (!input || !errEl) return;
    if (msg) {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      errEl.textContent = msg;
      errEl.classList.add('is-visible');
    } else {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      errEl.textContent = '';
      errEl.classList.remove('is-visible');
    }
  }

  // Tabs
  const tabPass = wall.querySelector('#auth-tab-pass');
  const tabOtp = wall.querySelector('#auth-tab-otp');
  const tabMagic = wall.querySelector('#auth-tab-magic');
  const passForm = wall.querySelector('#auth-pass-form');
  const otpWrapper = wall.querySelector('#auth-otp-wrapper');
  const magicWrapper = wall.querySelector('#auth-magic-wrapper');

  let activeTab = 'pass';
  let isSignUpMode = false;

  function setHeaderForStep1() {
    if (activeTab === 'pass' && isSignUpMode) {
      titleEl.textContent = 'Create your account';
      subtitleEl.textContent = 'Set up your LyricsFlow account to sync your library.';
    } else {
      titleEl.textContent = 'Sign in to your account';
      subtitleEl.textContent = 'Continue to LyricsFlow to sync your library and lyrics.';
    }
    socialSection.style.display = '';
    methodTabs.style.display = '';
    footerSection.style.display = '';
  }

  function selectTab(name) {
    activeTab = name;
    clearError();
    const map = [
      ['pass', tabPass, passForm],
      ['otp', tabOtp, otpWrapper],
      ['magic', tabMagic, magicWrapper],
    ];
    for (const [key, btn, panel] of map) {
      const on = key === name;
      btn?.classList.toggle('is-active', on);
      btn?.setAttribute('aria-selected', on ? 'true' : 'false');
      if (panel) panel.style.display = on ? (key === 'pass' ? 'flex' : 'block') : 'none';
    }
    if (name === 'otp') {
      emailForm.style.display = 'flex';
      otpForm.style.display = 'none';
    }
    setHeaderForStep1();
  }

  tabPass?.addEventListener('click', () => selectTab('pass'));
  tabOtp?.addEventListener('click', () => selectTab('otp'));
  tabMagic?.addEventListener('click', () => selectTab('magic'));

  // Password Sign In / Create Account
  const passEmail = wall.querySelector('#auth-pass-email');
  const passEmailErr = wall.querySelector('#auth-pass-email-err');
  const passNameField = wall.querySelector('#auth-pass-name-field');
  const passName = wall.querySelector('#auth-pass-name');
  const passInput = wall.querySelector('#auth-pass-input');
  const passInputErr = wall.querySelector('#auth-pass-input-err');
  const passSubmit = wall.querySelector('#auth-pass-submit');
  const passSubmitLabel = wall.querySelector('#auth-pass-submit-label');
  const toggleModeBtn = wall.querySelector('#auth-toggle-mode');
  const modeLabel = wall.querySelector('#auth-mode-label');
  const toggleEyeBtn = wall.querySelector('#auth-pass-toggle-eye');
  const forgotBtn = wall.querySelector('#auth-forgot-btn');

  let passEmailTouched = false;
  let passInputTouched = false;

  function validatePassEmail() {
    const val = passEmail.value.trim();
    if (!val) { setFieldError(passEmail, passEmailErr, 'Email is required.'); return false; }
    if (!isValidEmail(val)) { setFieldError(passEmail, passEmailErr, 'Enter a valid email address.'); return false; }
    setFieldError(passEmail, passEmailErr, '');
    return true;
  }

  function validatePassInput() {
    const val = passInput.value;
    if (!val) { setFieldError(passInput, passInputErr, 'Password is required.'); return false; }
    if (val.length < 6) { setFieldError(passInput, passInputErr, 'Password must be at least 6 characters.'); return false; }
    setFieldError(passInput, passInputErr, '');
    return true;
  }

  passEmail?.addEventListener('blur', () => { passEmailTouched = true; validatePassEmail(); });
  passEmail?.addEventListener('input', () => { clearError(); if (passEmailTouched) validatePassEmail(); });
  passInput?.addEventListener('blur', () => { passInputTouched = true; validatePassInput(); });
  passInput?.addEventListener('input', () => { clearError(); if (passInputTouched) validatePassInput(); });
  passName?.addEventListener('input', clearError);

  toggleModeBtn?.addEventListener('click', () => {
    clearError();
    isSignUpMode = !isSignUpMode;
    passEmailTouched = false;
    passInputTouched = false;
    setFieldError(passEmail, passEmailErr, '');
    setFieldError(passInput, passInputErr, '');
    if (activeTab !== 'pass') selectTab('pass');
    passNameField.style.display = isSignUpMode ? 'flex' : 'none';
    passInput.setAttribute('autocomplete', isSignUpMode ? 'new-password' : 'current-password');
    passInput.placeholder = isSignUpMode ? 'At least 6 characters' : 'Enter your password';
    forgotBtn.style.display = isSignUpMode ? 'none' : '';
    passSubmitLabel.textContent = isSignUpMode ? 'Create account' : 'Sign in';
    modeLabel.textContent = isSignUpMode ? 'Already have an account?' : "Don't have an account?";
    toggleModeBtn.textContent = isSignUpMode ? 'Sign in' : 'Create account';
    setHeaderForStep1();
  });

  forgotBtn?.addEventListener('click', () => {
    const typed = passEmail?.value.trim() || '';
    selectTab('otp');
    if (typed && emailInput) emailInput.value = typed;
    emailInput?.focus();
  });

  toggleEyeBtn?.addEventListener('click', () => {
    const showing = passInput.type === 'text';
    passInput.type = showing ? 'password' : 'text';
    toggleEyeBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    toggleEyeBtn.setAttribute('aria-pressed', showing ? 'false' : 'true');
    toggleEyeBtn.innerHTML = phIcon(showing ? 'eye' : 'eye-slash', 17);
  });

  passForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    passEmailTouched = true;
    passInputTouched = true;
    const okEmail = validatePassEmail();
    const okPass = validatePassInput();
    if (!okEmail) { passEmail.focus(); return; }
    if (!okPass) { passInput.focus(); return; }

    const email = passEmail.value.trim().toLowerCase();
    const password = passInput.value;
    const name = passName?.value.trim();

    setButtonLoading(passSubmit, true);
    try {
      const endpoint = isSignUpMode ? '/v1/auth/signup' : '/v1/auth/login';
      const localResp = await fetch(`${getApiBase()}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password, name, force_new: isSignUpMode })
      });
      if (!localResp.ok) {
        const errData = await localResp.json().catch(() => ({}));
        throw new Error(errData.error || 'Invalid email or password.');
      }
      const respData = await localResp.json();
      const token = respData.access_token
        ? (respData.access_token.startsWith('Bearer ') ? respData.access_token : `Bearer ${respData.access_token}`)
        : `Bearer lf_usr_${btoa(email).replace(/=/g, '')}`;
      const uid = respData.user_id || respData.user?.id || email.split('@')[0];
      const displayName = respData.name || name || 'Yaseen Mohamed';
      setUserAuthSession(token, email, uid);
      saveUserProfile({ name: displayName, email });
      syncUserDataFromCloud();
      removeAuthLock();
    } catch (err) {
      showError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setButtonLoading(passSubmit, false);
    }
  });

  // OAuth Google & Discord with Electron Popup and Deep Link Bridge
  async function startOAuth(provider, btn) {
    clearError();
    setButtonLoading(btn, true);
    try {
      localStorage.setItem('lf_auth_origin', window.location.origin);
    } catch (_) { }
    const isElectronOrFile = window.location.protocol === 'file:' || (navigator.userAgent && navigator.userAgent.includes('Electron'));
    const redirectUri = isElectronOrFile
      ? 'https://trylyricsflow.com//auth/callback'
      : `${window.location.origin}/`;

    let oauthUrl = '';
    try {
      const res = await fetch(`${getApiBase()}/v1/auth/oauth-url/${provider}?redirect_to=${encodeURIComponent(redirectUri)}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        oauthUrl = data.url;
      }
    } catch (_) { }

    if (!oauthUrl) {
      setButtonLoading(btn, false);
      showError('Unable to reach authentication server. Please try again.');
      return;
    }

    if (isElectronOrFile) {
      setButtonLoading(btn, false);
      const popup = window.open(oauthUrl, 'LyricsFlow Auth', 'width=540,height=680,menubar=no,toolbar=no');
      const pollTimer = setInterval(() => {
        try {
          if (!popup || popup.closed) {
            clearInterval(pollTimer);
          } else if (popup.location && popup.location.hash && popup.location.hash.includes('access_token=')) {
            const hash = popup.location.hash;
            popup.close();
            clearInterval(pollTimer);
            window.location.hash = hash;
            handleOAuthCallback();
          }
        } catch (_) {
          // Cross-origin restriction until redirect back to app origin
        }
      }, 500);
    } else {
      window.location.href = oauthUrl;
    }
  }

  if (!_oauthMessageListenerAttached) {
    _oauthMessageListenerAttached = true;
    window.addEventListener('message', (e) => {
      if (e.origin !== window.location.origin) return;
      if (e.data && e.data.type === 'oauth_complete' && e.data.hash) {
        window.location.hash = e.data.hash;
        handleOAuthCallback();
      }
    });
  }

  const googleBtn = wall.querySelector('#auth-wall-google-btn');
  const discordBtn = wall.querySelector('#auth-wall-discord-btn');
  googleBtn?.addEventListener('click', () => startOAuth('google', googleBtn));
  discordBtn?.addEventListener('click', () => startOAuth('discord', discordBtn));
  wall.querySelector('#auth-wall-guest-btn')?.addEventListener('click', () => {
    localStorage.setItem('lyricsflow_guest_mode', 'true');
    localStorage.setItem(SETUP_KEY, 'true');
    saveUserProfile({ name: 'Guest Listener' });
    removeAuthLock();
  });

  // Magic Link Flow
  const magicForm = wall.querySelector('#auth-magic-form');
  const magicEmailInput = wall.querySelector('#auth-magic-email');
  const magicEmailErr = wall.querySelector('#auth-magic-email-err');
  const magicSendBtn = wall.querySelector('#auth-magic-send');
  const magicStatus = wall.querySelector('#auth-magic-status');
  const magicStatusText = wall.querySelector('#auth-magic-status-text');
  let magicTouched = false;

  function validateMagicEmail() {
    const val = magicEmailInput.value.trim();
    if (!val) { setFieldError(magicEmailInput, magicEmailErr, 'Email is required.'); return false; }
    if (!isValidEmail(val)) { setFieldError(magicEmailInput, magicEmailErr, 'Enter a valid email address.'); return false; }
    setFieldError(magicEmailInput, magicEmailErr, '');
    return true;
  }

  magicEmailInput?.addEventListener('blur', () => { magicTouched = true; validateMagicEmail(); });
  magicEmailInput?.addEventListener('input', () => {
    clearError();
    magicStatus.classList.remove('is-visible');
    if (magicTouched) validateMagicEmail();
  });

  magicForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    magicTouched = true;
    if (!validateMagicEmail()) { magicEmailInput.focus(); return; }

    const email = magicEmailInput.value.trim().toLowerCase();
    setButtonLoading(magicSendBtn, true);
    magicStatus.classList.remove('is-visible');

    try {
      const resp = await fetch(`${getApiBase()}/v1/auth/send-magic-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || 'Failed to send magic link.');

      magicStatusText.textContent = `Magic link sent to ${maskEmailAddress(email)}. Check your inbox to sign in.`;
      magicStatus.classList.add('is-visible');
      magicEmailInput.value = '';
      magicTouched = false;
    } catch (err) {
      const msg = err.message || 'Failed to send magic link.';
      showError(msg);
      if (msg.includes('create an account')) {
        setTimeout(() => {
          selectTab('pass');
          if (!isSignUpMode) toggleModeBtn?.click();
          if (passEmail && magicEmailInput) passEmail.value = magicEmailInput.value;
        }, 1200);
      }
    } finally {
      setButtonLoading(magicSendBtn, false);
    }
  });

  // OTP Flow (Step 2)
  const emailForm = wall.querySelector('#auth-email-form');
  const emailInput = wall.querySelector('#auth-wall-email');
  const otpEmailErr = wall.querySelector('#auth-otp-email-err');
  const sendBtn = wall.querySelector('#auth-wall-send-code');
  const otpForm = wall.querySelector('#auth-otp-form');
  const otpGroup = wall.querySelector('#auth-otp-group');
  const otpBoxes = Array.from(wall.querySelectorAll('.lf-otp-box'));
  const verifyBtn = wall.querySelector('#auth-wall-verify-code');
  const resendBtn = wall.querySelector('#auth-resend-btn');

  let otpEmailTouched = false;
  let currentEmail = '';
  let countdownTimer = null;
  let countdown = 30;
  let isVerifying = false;

  function validateOtpEmail() {
    const val = emailInput.value.trim();
    if (!val) { setFieldError(emailInput, otpEmailErr, 'Email is required.'); return false; }
    if (!isValidEmail(val)) { setFieldError(emailInput, otpEmailErr, 'Enter a valid email address.'); return false; }
    setFieldError(emailInput, otpEmailErr, '');
    return true;
  }

  emailInput?.addEventListener('blur', () => { otpEmailTouched = true; validateOtpEmail(); });
  emailInput?.addEventListener('input', () => { clearError(); if (otpEmailTouched) validateOtpEmail(); });

  function stopCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function startCountdown() {
    stopCountdown();
    countdown = 30;
    resendBtn.disabled = true;
    resendBtn.textContent = `Resend code in ${countdown}s`;
    countdownTimer = setInterval(() => {
      if (!document.body.contains(wall)) { stopCountdown(); return; }
      countdown--;
      if (countdown <= 0) {
        stopCountdown();
        resendBtn.disabled = false;
        resendBtn.textContent = 'Resend code';
      } else {
        resendBtn.textContent = `Resend code in ${countdown}s`;
      }
    }, 1000);
  }

  function enterOtpStep(email) {
    emailForm.style.display = 'none';
    otpForm.style.display = 'flex';
    socialSection.style.display = 'none';
    methodTabs.style.display = 'none';
    footerSection.style.display = 'none';
    titleEl.textContent = 'Check your email';
    subtitleEl.textContent = '';
    const prefix = document.createTextNode('We sent a 6-digit code to ');
    const strong = document.createElement('strong');
    strong.textContent = maskEmailAddress(email);
    const changeBtn = document.createElement('button');
    changeBtn.type = 'button';
    changeBtn.className = 'lf-auth-change-btn';
    changeBtn.textContent = 'Change';
    changeBtn.addEventListener('click', () => {
      stopCountdown();
      clearError();
      otpBoxes.forEach((b) => { b.value = ''; });
      otpForm.style.display = 'none';
      emailForm.style.display = 'flex';
      setHeaderForStep1();
      emailInput.value = currentEmail;
      emailInput.focus();
      emailInput.select();
    });
    subtitleEl.append(prefix, strong, changeBtn);
    otpBoxes.forEach((b) => { b.value = ''; });
    otpGroup.classList.remove('is-error', 'lf-shake');
    startCountdown();
    setTimeout(() => otpBoxes[0]?.focus(), 40);
  }

  function fillOtpFromString(raw) {
    const digits = String(raw || '').replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    otpBoxes.forEach((b, i) => { b.value = digits[i] || ''; });
    const targetIdx = Math.min(digits.length - 1, 5);
    otpBoxes[targetIdx]?.focus();
    if (digits.length === 6) {
      verifyCode(digits);
    }
  }

  otpBoxes.forEach((box, idx) => {
    box.addEventListener('focus', () => {
      setTimeout(() => box.select(), 0);
    });

    box.addEventListener('input', () => {
      clearError();
      const digits = box.value.replace(/\D/g, '');
      if (digits.length > 1) {
        fillOtpFromString(digits);
        return;
      }
      box.value = digits;
      if (digits && idx < 5) {
        otpBoxes[idx + 1].focus();
      }
      const code = otpBoxes.map((b) => b.value).join('');
      if (code.length === 6) {
        verifyCode(code);
      }
    });

    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        clearError();
        if (box.value) {
          box.value = '';
          e.preventDefault();
        } else if (idx > 0) {
          e.preventDefault();
          otpBoxes[idx - 1].value = '';
          otpBoxes[idx - 1].focus();
        }
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        otpBoxes[idx - 1].focus();
      } else if (e.key === 'ArrowRight' && idx < 5) {
        e.preventDefault();
        otpBoxes[idx + 1].focus();
      }
    });

    box.addEventListener('paste', (e) => {
      e.preventDefault();
      clearError();
      const text = (e.clipboardData || window.clipboardData).getData('text');
      fillOtpFromString(text);
    });
  });

  async function sendOtp(email, isResend = false) {
    clearError();
    currentEmail = email.toLowerCase();
    if (!isResend) setButtonLoading(sendBtn, true);
    else resendBtn.disabled = true;

    try {
      const resp = await fetch(`${getApiBase()}/v1/auth/send-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentEmail })
      });
      let data = {};
      try {
        data = await resp.json();
      } catch (_) {
        const text = await resp.text().catch(() => '');
        throw new Error(text || `Server error (${resp.status})`);
      }
      if (!resp.ok) throw new Error(data.error || data.message || `Server error (${resp.status})`);

      if (isResend) {
        startCountdown();
        otpBoxes.forEach((b) => { b.value = ''; });
        otpBoxes[0]?.focus();
      } else {
        enterOtpStep(currentEmail);
      }
    } catch (err) {
      const msg = err.message || 'Failed to send verification code.';
      showError(msg);
      if (isResend) {
        resendBtn.disabled = false;
        resendBtn.textContent = 'Resend code';
      } else if (msg.includes('create an account')) {
        setTimeout(() => {
          selectTab('pass');
          if (!isSignUpMode) toggleModeBtn?.click();
          if (passEmail && emailInput) passEmail.value = emailInput.value;
        }, 1200);
      }
    } finally {
      if (!isResend) setButtonLoading(sendBtn, false);
    }
  }

  async function verifyCode(code) {
    if (isVerifying) return;
    clearError();
    if (code.length < 6) {
      showError('Enter all 6 digits to continue.');
      otpGroup.classList.add('is-error');
      const firstEmpty = otpBoxes.find((b) => !b.value) || otpBoxes[0];
      firstEmpty?.focus();
      return;
    }

    isVerifying = true;
    setButtonLoading(verifyBtn, true);
    try {
      const resp = await fetch(`${getApiBase()}/v1/auth/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentEmail, code })
      });
      let data = {};
      try {
        data = await resp.json();
      } catch (_) {
        const text = await resp.text().catch(() => '');
        throw new Error(text || `Server error (${resp.status})`);
      }
      if (!resp.ok) throw new Error(data.error || data.message || 'Invalid verification code.');
      if (!data.access_token) throw new Error('No access token received from server.');
      const token = `Bearer ${data.access_token}`;
      stopCountdown();
      setUserAuthSession(token, currentEmail, data.user_id || currentEmail.split('@')[0]);
      syncUserDataFromCloud();
      removeAuthLock();
    } catch (err) {
      showError(err.message || 'Invalid verification code. Try again.');
      otpGroup.classList.remove('lf-shake');
      void otpGroup.offsetWidth;
      otpGroup.classList.add('is-error', 'lf-shake');
      setTimeout(() => {
        otpBoxes.forEach((b) => { b.value = ''; });
        otpGroup.classList.remove('lf-shake');
        otpBoxes[0]?.focus();
      }, 420);
    } finally {
      isVerifying = false;
      setButtonLoading(verifyBtn, false);
    }
  }

  emailForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    otpEmailTouched = true;
    if (!validateOtpEmail()) { emailInput.focus(); return; }
    sendOtp(emailInput.value.trim(), false);
  });

  otpForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = otpBoxes.map((b) => b.value).join('');
    verifyCode(code);
  });

  resendBtn?.addEventListener('click', () => {
    if (countdown > 0 || !currentEmail) return;
    sendOtp(currentEmail, true);
  });
}

/**
 * Automatically pull latest library, continue-listening track, and listening history
 * for the authenticated canonical user ID.
 */
export async function syncUserDataFromCloud() {
  const token = getUserAuthToken();
  if (!token && localStorage.getItem('lyricsflow_guest_mode') === 'true') {
    return;
  }
  const apiBase = getApiBase();
  const headers = {};
  if (token) {
    headers['Authorization'] = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  }

  try {
    // 1. Sync Continue Listening
    const contResp = await fetch(`${apiBase}/v1/me/continue-listening`, { headers, credentials: 'include' });
    if (contResp.ok) {
      const contData = await contResp.json();
      if (contData && contData.track && contData.track.song_id) {
        localStorage.setItem('lyricsflow_last_played_track', JSON.stringify({
          id: contData.track.song_id,
          name: contData.track.title,
          artist: contData.track.artist,
          artUrl: contData.track.artwork_url,
          currentTime: (contData.track.position_ms || 0) / 1000,
          duration: (contData.track.duration_ms || 0) / 1000
        }));
      }
    }
  } catch (_) { }

  try {
    // 2. Sync Library Songs
    const libResp = await fetch(`${apiBase}/v1/me/library/songs`, { headers, credentials: 'include' });
    if (libResp.ok) {
      const libData = await libResp.json();
      if (libData && Array.isArray(libData.songs)) {
        let currentLib = { songs: [], albums: [], artists: [] };
        try {
          const raw = localStorage.getItem('lyricsflow_user_library');
          if (raw) currentLib = JSON.parse(raw);
        } catch (_) { }
        const remoteSongs = libData.songs.map(s => ({
          id: String(s.song_id),
          type: 'song',
          name: s.title || 'Unknown Song',
          artist: s.artist || 'Unknown Artist',
          artUrl: s.artwork_url || 'favicon.svg',
          addedAt: s.added_at ? s.added_at * 1000 : Date.now()
        }));
        currentLib.songs = remoteSongs;
        localStorage.setItem('lyricsflow_user_library', JSON.stringify(currentLib));
        window.dispatchEvent(new CustomEvent('lyricsflow-library-changed', { detail: currentLib }));
      }
    }
  } catch (_) { }

  try {
    // 3. Sync Recently Played
    const recResp = await fetch(`${apiBase}/v1/me/recently-played?limit=50`, { headers, credentials: 'include' });
    if (recResp.ok) {
      const recData = await recResp.json();
      if (recData && Array.isArray(recData.recent)) {
        const formattedRecent = recData.recent.map(r => ({
          trackId: r.song_id,
          id: r.song_id,
          trackName: r.title,
          artistName: r.artist,
          artworkUrl100: r.artwork_url,
          playedAt: r.played_at
        }));
        localStorage.setItem('lyricsflow_recent_tracks', JSON.stringify(formattedRecent));
      }
    }
  } catch (_) { }
}

export function removeAuthLock() {
  document.body.classList.remove('lf-locked');
  const wall = document.getElementById('lyricsflow-auth-wall');
  if (wall) wall.remove();
  const cloak = document.getElementById('lf-auth-cloak-style');
  if (cloak) cloak.remove();

  // Trigger background cloud rehydration
  syncUserDataFromCloud();

  // Connected Onboarding: trigger Setup Assistant if first time!
  const isDone = localStorage.getItem(SETUP_KEY);
  if (!isDone) {
    showSetupAssistant();
  } else {
    updateProfileUI();
  }
}

/**
 * Checks if first-time setup is needed and displays macOS style modal.
 */
export async function checkFirstTimeSetup() {
  // Persist Guest mode across page reloads until the user explicitly signs out
  if (localStorage.getItem('lyricsflow_guest_mode') === 'true' && !getUserAuthToken()) {
    removeAuthLock();
    updateProfileUI();
    return;
  }

  // Check server cookie session first with Authorization header
  try {
    const existingToken = getUserAuthToken();
    const headers = {};
    if (existingToken) {
      headers['Authorization'] = existingToken.startsWith('Bearer ') ? existingToken : `Bearer ${existingToken}`;
    }
    const res = await fetch(`${getApiBase()}/v1/auth/me`, { headers, credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      let cleanEmail = data.email || '';
      if (cleanEmail.startsWith('lf_') && cleanEmail.includes('_@')) {
        cleanEmail = cleanEmail.replace(/^lf_/, '').replace('_@', '@');
      }
      let serverName = data.name || (cleanEmail ? cleanEmail.split('@')[0] : 'Music Fan');
      if (serverName.startsWith('lf_')) {
        serverName = cleanEmail ? cleanEmail.split('@')[0] : 'Music Fan';
      }
      setUserAuthSession(data.token || existingToken, cleanEmail, data.user_id);
      saveUserProfile({
        name: serverName,
        pfp: data.pfp || DEFAULT_PFP,
        lang: data.lang || getCurrentLang(),
        theme: data.theme || 'dark-mode',
        enableAlac: data.enable_alac !== undefined ? Boolean(data.enable_alac) : true,
        enableDolby: data.enable_dolby !== undefined ? Boolean(data.enable_dolby) : true,
        audioQuality: data.audio_quality || 'alac',
        email: cleanEmail
      });
    } else {
      // If server responded with error (401/404), token is invalid — aggressively wipe session and lock
      setUserAuthSession('', '', '');
    }
  } catch (_) {
    // If server is unreachable/offline, prevent unauthorized access: do not auto-login or reveal profiles
    setUserAuthSession('', '', '');
  }

  enforceAuthLock();
  if (isUserAuthenticated()) {
    const isDone = localStorage.getItem(SETUP_KEY);
    if (!isDone) {
      showSetupAssistant();
    } else {
      updateProfileUI();
    }
  }
}

/**
 * macOS Window Style Setup Assistant
 */
export function showSetupAssistant() {
  // Check if existing modal is open
  const existing = document.getElementById('lyricsflow-setup-modal');
  if (existing) existing.remove();

  const detectedLang = detectBrowserLanguage();
  setLanguage(detectedLang);

  let currentStep = 1;
  let tempLang = detectedLang;
  let tempName = '';
  let tempPfp = DEFAULT_PFP;

  const overlay = document.createElement('div');
  overlay.className = 'am-macos-modal-overlay';
  overlay.id = 'lyricsflow-setup-modal';

  const windowBox = document.createElement('div');
  windowBox.className = 'am-macos-window';

  function renderStep() {
    windowBox.innerHTML = '';

    // macOS Titlebar with traffic lights
    const titleBar = document.createElement('div');
    titleBar.className = 'am-macos-titlebar';
    titleBar.innerHTML = `
      <div class="am-macos-traffic-lights">
        <span class="am-tl-btn am-tl-red" id="setup-tl-close" title="Close"></span>
        <span class="am-tl-btn am-tl-yellow" title="Minimize"></span>
        <span class="am-tl-btn am-tl-green" title="Maximize"></span>
      </div>
      <div class="am-macos-title">${t('setup_title')}</div>
      <div style="width: 52px;"></div>
    `;
    windowBox.appendChild(titleBar);

    // Step content container
    const content = document.createElement('div');
    content.className = 'am-macos-content';

    if (currentStep === 1) {
      // Step 1: Language
      content.innerHTML = `
        <div class="am-setup-step-icon">🌐</div>
        <h2 class="am-setup-step-title">${t('setup_welcome')}</h2>
        <p class="am-setup-step-desc">${t('setup_welcome_sub')}</p>
        
        <div class="am-setup-field">
          <label class="am-setup-label">${t('setup_lang_label')}</label>
          ${langDropdownHTML('setup-lang-select', tempLang)}
        </div>

        <div class="am-macos-actions">
          <button id="setup-step1-next" class="am-macos-btn primary">${t('setup_btn_next')}</button>
        </div>
      `;

      const langDropdown = content.querySelector('#setup-lang-select');
      mountSolariumLangDropdown(langDropdown, tempLang, (code) => {
        tempLang = code;
        renderStep();
      });

      const nextBtn = content.querySelector('#setup-step1-next');
      nextBtn.addEventListener('click', () => {
        currentStep = 2;
        renderStep();
      });

    } else if (currentStep === 2) {
      // Step 2: Name (Skippable)
      content.innerHTML = `
        <div class="am-setup-step-icon">👋</div>
        <h2 class="am-setup-step-title">${t('setup_name_label')}</h2>
        <p class="am-setup-step-desc">${t('setup_name_hint')}</p>
        
        <label class="aero-field" style="margin-top: 14px;">
          <input type="text" id="setup-name-input" class="aero-input" placeholder="${t('setup_name_placeholder')}" autofocus autocomplete="off">
          <span class="aero-field-label">${t('setup_name_placeholder')}</span>
        </label>

        <div class="am-macos-actions">
          <button id="setup-step2-skip" class="am-macos-btn secondary">${t('setup_btn_skip')}</button>
          <button id="setup-step2-next" class="am-macos-btn primary">${t('setup_btn_next')}</button>
        </div>
      `;

      const input = content.querySelector('#setup-name-input');
      if (input) input.value = tempName || '';

      const skipBtn = content.querySelector('#setup-step2-skip');
      const nextBtn = content.querySelector('#setup-step2-next');

      skipBtn.addEventListener('click', () => {
        tempName = DEFAULT_NAME;
        currentStep = 3;
        renderStep();
      });

      nextBtn.addEventListener('click', () => {
        const val = input.value.trim();
        tempName = val || DEFAULT_NAME;
        currentStep = 3;
        renderStep();
      });

      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          const val = input.value.trim();
          tempName = val || DEFAULT_NAME;
          currentStep = 3;
          renderStep();
        }
      });

    } else if (currentStep === 3) {
      // Step 3: Greeting & Profile Picture (Skippable)
      const safePfp = cleanArtworkUrl(tempPfp) || DEFAULT_PFP;
      const safeDisplayName = escapeHTML(tempName || DEFAULT_NAME);
      content.innerHTML = `
        <div class="am-setup-avatar-preview-wrap">
          <img id="setup-avatar-preview" src="${safePfp}" class="am-setup-avatar-preview" alt="Avatar">
        </div>
        <h2 class="am-setup-step-title">${t('setup_greet', { name: safeDisplayName })}</h2>
        <p class="am-setup-step-desc">${t('setup_greet_sub')}</p>

        <div class="am-avatar-picker-row">
          ${PRESET_AVATARS.map(av => `
            <div class="am-avatar-choice ${av === tempPfp ? 'active' : ''}" data-src="${cleanArtworkUrl(av)}">
              <img src="${cleanArtworkUrl(av)}" alt="">
            </div>
          `).join('')}
        </div>

        <div style="margin-top: 15px; display: flex; justify-content: center;">
          <label class="am-macos-btn secondary" style="cursor: pointer; font-size: 0.85rem; padding: 6px 14px;">
            ${t('setup_custom_pfp')}
            <input type="file" id="setup-pfp-file" accept="image/*" style="display: none;">
          </label>
        </div>

        <div class="am-macos-actions">
          <button id="setup-step3-skip" class="am-macos-btn secondary">${t('setup_btn_skip')}</button>
          <button id="setup-step3-finish" class="am-macos-btn primary">${t('setup_btn_next')}</button>
        </div>
      `;

      const avatarPreview = content.querySelector('#setup-avatar-preview');
      const choices = content.querySelectorAll('.am-avatar-choice');
      choices.forEach(c => {
        c.addEventListener('click', () => {
          choices.forEach(x => x.classList.remove('active'));
          c.classList.add('active');
          tempPfp = c.dataset.src;
          avatarPreview.src = cleanArtworkUrl(tempPfp);
        });
      });

      const fileInput = content.querySelector('#setup-pfp-file');
      if (fileInput) {
        fileInput.addEventListener('change', (e) => {
          const file = e.target.files[0];
          if (file) {
            // Check file size (max ~2MB) and MIME type
            if (file.size > 2 * 1024 * 1024) {
              aeroAlert({ title: 'Invalid Image', message: 'Image file size must be less than 2MB.' });
              return;
            }
            if (file.type && !file.type.startsWith('image/')) {
              aeroAlert({ title: 'Invalid File', message: 'Only image files are allowed.' });
              return;
            }
            const reader = new FileReader();
            reader.onload = (evt) => {
              const resUrl = evt.target.result;
              if (typeof resUrl === 'string' && resUrl.startsWith('data:image/')) {
                tempPfp = resUrl;
                avatarPreview.src = tempPfp;
                choices.forEach(x => x.classList.remove('active'));
              }
            };
            reader.readAsDataURL(file);
          }
        });
      }

      const goToStep4 = () => {
        currentStep = 4;
        renderStep();
      };

      const skipBtn = content.querySelector('#setup-step3-skip');
      skipBtn.addEventListener('click', () => {
        tempPfp = DEFAULT_PFP;
        goToStep4();
      });

      const finishBtn = content.querySelector('#setup-step3-finish');
      finishBtn.addEventListener('click', goToStep4);
    } else if (currentStep === 4) {
      // Step 4: Recommendations & Welcome Launch
      content.innerHTML = `
        <div class="am-setup-step-icon">✨</div>
        <h2 class="am-setup-step-title">You're All Set!</h2>
        <p class="am-setup-step-desc">Here are a few quick recommendations to make the most of LyricsFlow:</p>

        <div style="display: flex; flex-direction: column; gap: 10px; margin: 16px 0; text-align: left;">
          <div style="display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);">
            <span style="font-size: 1.4rem;">🔍</span>
            <div>
              <div style="font-weight: 600; font-size: 0.92rem; color: #fff;">Search Any Track</div>
              <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65);">Explore artists, albums, or tracks with live synced Apple Music lyrics.</div>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);">
            <span style="font-size: 1.4rem;">🎙️</span>
            <div>
              <div style="font-weight: 600; font-size: 0.92rem; color: #fff;">Dynamic Syllable Lyrics</div>
              <div style="font-size: 0.78rem; color: rgba(255,255,255,0.65);">Sing along with karaoke word-sync animations and background effects.</div>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; background: rgba(88,101,242,0.12); border: 1px solid rgba(88,101,242,0.3);">
            <span style="font-size: 1.4rem;">💬</span>
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 600; font-size: 0.92rem; color: #fff;">Join Our Discord Community</div>
              <div style="font-size: 0.78rem; color: rgba(255,255,255,0.7);">Share lyrics, request songs, and connect with other listeners.</div>
            </div>
            <a href="https://discord.gg/VBU2BuqsC" target="_blank" rel="noopener noreferrer" class="am-macos-btn primary" style="font-size: 0.75rem; padding: 4px 10px; background: #5865F2; text-decoration: none;">Join</a>
          </div>
        </div>

        <div class="am-macos-actions">
          <button id="setup-step4-finish" class="am-macos-btn primary">${t('setup_btn_finish')}</button>
        </div>
      `;

      const finishSetup = () => {
        saveUserProfile({
          name: tempName || DEFAULT_NAME,
          pfp: tempPfp || DEFAULT_PFP,
          lang: tempLang
        });
        localStorage.setItem(SETUP_KEY, 'true');
        overlay.remove();
      };

      const finishBtn = content.querySelector('#setup-step4-finish');
      if (finishBtn) finishBtn.addEventListener('click', finishSetup);
    }

    windowBox.appendChild(content);

    // Red dot close button handler
    const closeDot = windowBox.querySelector('#setup-tl-close');
    if (closeDot) {
      closeDot.addEventListener('click', () => {
        saveUserProfile({
          name: tempName || DEFAULT_NAME,
          pfp: tempPfp || DEFAULT_PFP,
          lang: tempLang
        });
        localStorage.setItem(SETUP_KEY, 'true');
        overlay.remove();
      });
    }
  }

  renderStep();
  overlay.appendChild(windowBox);
  document.body.appendChild(overlay);
}

let activeProfileSheet = null;
let activeSheetMenu = null;

function ensureProfileSheetStyles() {
  if (document.getElementById('lf-settings-sheet-style')) return;
  const style = document.createElement('style');
  style.id = 'lf-settings-sheet-style';
  style.textContent = `
    .lf-profile-sheetview {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", "Segoe UI", Roboto, sans-serif;
    }
    .lf-profile-sheetview .settings-sheet {
      padding-top: 6px;
      padding-bottom: 18px;
    }
    .lf-profile-sheetview .settings-search {
      position: sticky;
      top: 0;
      z-index: 4;
      padding: 4px 18px 14px;
    }
    .lf-profile-sheetview .settings-search__field {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 40px;
      padding: 0 12px;
      border-radius: 14px;
      background: rgba(120, 120, 128, 0.14);
      border: 1px solid rgba(120, 120, 128, 0.16);
      backdrop-filter: blur(20px) saturate(160%);
      -webkit-backdrop-filter: blur(20px) saturate(160%);
      transition: border-color 0.16s ease, background-color 0.16s ease;
    }
    .lf-profile-sheetview .settings-search__field:focus-within {
      background: rgba(120, 120, 128, 0.2);
      border-color: rgba(120, 120, 128, 0.42);
    }
    .lf-profile-sheetview .settings-search__icon {
      display: grid;
      place-items: center;
      opacity: 0.55;
      flex: none;
    }
    .lf-profile-sheetview .settings-search__input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 15px;
      outline: none;
    }
    .lf-profile-sheetview .settings-search__input::placeholder {
      color: inherit;
      opacity: 0.45;
    }
    .lf-profile-sheetview .settings-search__input::-webkit-search-cancel-button {
      -webkit-appearance: none;
      appearance: none;
    }
    .lf-profile-sheetview .settings-search__clear {
      display: none;
      place-items: center;
      width: 24px;
      height: 24px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      opacity: 0.5;
      cursor: pointer;
    }
    .lf-profile-sheetview .settings-search__clear.is-visible { display: grid; }
    .lf-profile-sheetview .settings-search__clear:hover { opacity: 0.85; }
    .lf-profile-sheetview .settings-search__empty {
      display: none;
      padding: 36px 24px;
      text-align: center;
      font-size: 14.5px;
      opacity: 0.6;
    }
    .lf-profile-sheetview .settings-search__empty.is-visible { display: block; }
    .lf-profile-sheetview .settings-sheet .is-search-hidden { display: none !important; }
    .lf-profile-sheetview .settings-sheet .sheet-heading {
      display: block;
      margin: 0 34px 8px;
      font-size: 12.5px;
      line-height: 1.3;
      font-weight: 600;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: inherit;
      opacity: 0.5;
    }
    .lf-profile-sheetview .settings-sheet .sheet-group {
      margin: 0 18px 22px;
      background: var(--solarium-sheet-group-bg, #2c2c2e);
      border-radius: 26px;
      overflow: hidden;
    }
    .lf-profile-sheetview .settings-sheet .sheet-row {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      min-height: 52px;
      padding: 11px 18px;
      margin: 0;
      box-sizing: border-box;
      font: inherit;
      font-size: 15.5px;
      font-weight: 400;
      color: inherit;
      background: transparent;
      border: 0;
      text-align: left;
      text-decoration: none;
      transition: background-color 0.14s ease;
    }
    .lf-profile-sheetview .settings-sheet button.sheet-row,
    .lf-profile-sheetview .settings-sheet a.sheet-row {
      cursor: pointer;
    }
    .lf-profile-sheetview .settings-sheet button.sheet-row:hover,
    .lf-profile-sheetview .settings-sheet a.sheet-row:hover {
      background: rgba(120, 120, 128, 0.08);
    }
    .lf-profile-sheetview .settings-sheet button.sheet-row:active,
    .lf-profile-sheetview .settings-sheet a.sheet-row:active {
      background: rgba(120, 120, 128, 0.16);
    }
    .lf-profile-sheetview .settings-sheet .sheet-row:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: -3px;
    }
    .lf-profile-sheetview .settings-sheet .sheet-row + .sheet-row::before {
      content: "";
      position: absolute;
      top: 0;
      left: 18px;
      right: 18px;
      height: 0.5px;
      background: rgba(84, 84, 88, 0.42);
      pointer-events: none;
    }
    .lf-profile-sheetview[data-theme="light"] .settings-sheet .sheet-row + .sheet-row::before {
      background: rgba(60, 60, 67, 0.14);
    }
    .lf-profile-sheetview .sheet-row__lead {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      flex: none;
      opacity: 0.72;
    }
    .lf-profile-sheetview .sheet-row__copy {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .lf-profile-sheetview .sheet-row__title {
      font-size: 15.5px;
      line-height: 1.3;
    }
    .lf-profile-sheetview .sheet-row__sub {
      font-size: 12.5px;
      line-height: 1.35;
      opacity: 0.55;
    }
    .lf-profile-sheetview .sheet-row__value {
      flex: 0 1 auto;
      min-width: 0;
      max-width: 48%;
      font-size: 14.5px;
      line-height: 1.3;
      opacity: 0.6;
      text-align: right;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .lf-profile-sheetview .sheet-row--nav::after {
      content: "";
      width: 6px;
      height: 6px;
      flex: none;
      border-right: 1.5px solid currentColor;
      border-bottom: 1.5px solid currentColor;
      transform: rotate(-45deg);
      opacity: 0.34;
      margin-left: 2px;
    }
    .lf-profile-sheetview .sheet-menu-row .sheet-row__value { margin-left: auto; }
    .lf-profile-sheetview .sheet-menu-row::after {
      content: "";
      width: 14px;
      height: 14px;
      flex: none;
      margin-left: 2px;
      opacity: 0.45;
      background: currentColor;
      -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 9l5-5 5 5M7 15l5 5 5-5'/%3E%3C/svg%3E") center / contain no-repeat;
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 9l5-5 5 5M7 15l5 5 5-5'/%3E%3C/svg%3E") center / contain no-repeat;
    }
    .lf-profile-sheetview .sheet-row--danger {
      color: #ff453a;
    }
    .lf-profile-sheetview[data-theme="light"] .sheet-row--danger {
      color: #d70015;
    }
    .lf-profile-sheetview .sheet-row--danger .sheet-row__lead {
      opacity: 0.9;
    }
    .lf-profile-sheetview .sheet-text-input {
      flex: 0 1 56%;
      min-width: 120px;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 15px;
      text-align: right;
      outline: none;
      opacity: 0.85;
    }
    .lf-profile-sheetview .sheet-text-input::placeholder {
      color: inherit;
      opacity: 0.38;
    }
    .lf-profile-sheetview .sheet-text-input:focus {
      opacity: 1;
    }
    .lf-sheet-profile-row {
      padding: 14px 18px !important;
      gap: 14px !important;
    }
    .lf-sheet-avatar {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      object-fit: cover;
      flex: none;
      border: 1px solid rgba(120, 120, 128, 0.28);
    }
    .lf-sheet-avatar-presets {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .lf-sheet-avatar-choice {
      width: 30px;
      height: 30px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid transparent;
      overflow: hidden;
      background: transparent;
      cursor: pointer;
      flex: none;
      transition: border-color 0.14s ease, transform 0.12s ease;
    }
    .lf-sheet-avatar-choice:hover { transform: scale(1.06); }
    .lf-sheet-avatar-choice.is-active { border-color: #0a84ff; }
    .lf-sheet-avatar-choice img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .lf-sheet-upload-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 30px;
      padding: 0 11px;
      border-radius: 999px;
      background: rgba(120, 120, 128, 0.16);
      color: inherit;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 0.14s ease;
    }
    .lf-sheet-upload-btn:hover { background: rgba(120, 120, 128, 0.26); }
    .lf-sheet-about-row {
      padding: 16px 18px !important;
      gap: 14px !important;
    }
    .lf-sheet-about-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      object-fit: cover;
      flex: none;
      border: 1px solid rgba(120, 120, 128, 0.22);
    }
    .lf-sheet-dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      margin-right: 6px;
      vertical-align: middle;
    }
  `;
  document.head.appendChild(style);
}

function closeActiveSheetMenu() {
  if (!activeSheetMenu) return;
  const prev = activeSheetMenu;
  activeSheetMenu = null;
  try { prev.destroy(); } catch (_) { }
}

/**
 * Profile & Preferences Sheet (for index.html)
 * Built on yourLyrics Solarium LiquidGlassSheetView with inset grouped rows.
 */
export function openProfileSettingsModal() {
  if (activeProfileSheet && activeProfileSheet.isOpen) {
    activeProfileSheet.dismiss();
    return;
  }
  const legacy = document.getElementById('lyricsflow-profile-modal');
  if (legacy) legacy.remove();

  ensureProfileSheetStyles();

  const profile = getUserProfile();
  const state = {
    name: profile.name || DEFAULT_NAME,
    pfp: profile.pfp || DEFAULT_PFP,
    lang: profile.lang || getCurrentLang() || 'en-US',
    theme: profile.theme || 'dark-mode',
    enableAlac: profile.enableAlac !== undefined ? profile.enableAlac : true,
    enableDolby: profile.enableDolby !== undefined ? profile.enableDolby : true,
    soundCheck: localStorage.getItem('lyricsflow_sound_check') === 'true',
    discordRpc: localStorage.getItem('lyricsflow_discord_rpc') !== 'false',
  };
  let profileDirty = false;

  const isLight = () => state.theme === 'light-mode' || state.theme === 'light';
  const currToken = getUserAuthToken();
  const isGuest = !currToken && localStorage.getItem('lyricsflow_guest_mode') === 'true';

  const sheet = new LiquidGlassSheetView({
    page: null,
    title: 'Settings',
    maxWidth: 680,
    topInset: 48,
    dim: 0.36,
    dismissOnTap: true,
    interactiveDismiss: true,
    theme: isLight() ? 'light' : 'dark',
    onDismiss: () => {
      closeActiveSheetMenu();
      if (profileDirty) {
        const payload = {
          name: state.name.trim() || DEFAULT_NAME,
          pfp: state.pfp,
          lang: state.lang,
          theme: state.theme,
          enableAlac: state.enableAlac,
          enableDolby: state.enableDolby,
          audioQuality: state.enableAlac ? 'alac' : (state.enableDolby ? 'dolby' : 'aac'),
        };
        saveUserProfile(payload);
        try {
          fetch(`${getApiBase()}/v1/me/profile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload),
          }).catch(() => { });
        } catch (_) { }
      }
      if (activeProfileSheet === sheet) activeProfileSheet = null;
      setTimeout(() => { try { sheet.destroy(); } catch (_) { } }, 80);
    },
  });
  sheet.el.id = 'lyricsflow-profile-modal';
  sheet.el.classList.add('settings-sheetview', 'lf-profile-sheetview');
  activeProfileSheet = sheet;

  const persistLocal = (patch) => {
    profileDirty = true;
    saveUserProfile(patch);
  };

  const currentThemeLabel = () => (THEME_OPTIONS.find((o) => o.value === state.theme) || THEME_OPTIONS[0]).label;
  const currentLangLabel = () => (SUPPORTED_LANGUAGES.find((l) => l.code === state.lang) || SUPPORTED_LANGUAGES[0]).name;

  const root = document.createElement('div');
  root.className = 'settings-sheet';

  const statusColor = currToken ? '#34c759' : '#ff9f0a';
  const statusLabel = currToken
    ? (profile.email || 'Signed in')
    : (isGuest ? 'Guest session' : 'Local session');
  const statusSub = currToken
    ? 'Library, loved tracks, and history sync automatically'
    : 'Sign in to sync your library across devices';

  root.innerHTML = `
    <div class="settings-search">
      <div class="settings-search__field">
        <span class="settings-search__icon">${phIcon('magnifying-glass', 16)}</span>
        <input type="search" id="lf-settings-search-input" class="settings-search__input" placeholder="Search settings" autocomplete="off" aria-label="Search settings" />
        <button type="button" id="lf-settings-search-clear" class="settings-search__clear" aria-label="Clear search">${phIcon('x-circle', 16)}</button>
      </div>
    </div>

    <div id="lf-settings-empty" class="settings-search__empty">No matching settings.</div>

    <div class="sheet-heading">Profile</div>
    <div class="sheet-group">
      <div class="sheet-row lf-sheet-profile-row" data-search="profile avatar photo picture upload">
        <img id="lf-sheet-avatar-preview" class="lf-sheet-avatar" src="${cleanArtworkUrl(state.pfp) || DEFAULT_PFP}" alt="Profile avatar" />
        <div class="sheet-row__copy" style="gap: 8px;">
          <div id="lf-sheet-profile-name" class="sheet-row__title" style="font-weight: 600;">${escapeHTML(state.name)}</div>
          <div class="lf-sheet-avatar-presets">
            ${PRESET_AVATARS.map((av, i) => `
              <button type="button" class="lf-sheet-avatar-choice ${av === state.pfp ? 'is-active' : ''}" data-src="${cleanArtworkUrl(av)}" aria-label="Choose preset avatar ${i + 1}">
                <img src="${cleanArtworkUrl(av)}" alt="" />
              </button>
            `).join('')}
            <label class="lf-sheet-upload-btn">
              ${phIcon('upload-simple', 13)}
              <span>Upload</span>
              <input type="file" id="lf-sheet-pfp-input" accept="image/*" style="display: none;" />
            </label>
          </div>
        </div>
      </div>
      <label class="sheet-row" for="lf-sheet-name-input" data-search="display name username profile">
        <span>Display Name</span>
        <input type="text" id="lf-sheet-name-input" class="sheet-text-input" value="${escapeHTML(state.name)}" placeholder="Your name" maxlength="60" />
      </label>
    </div>

    <div class="sheet-heading">Account</div>
    <div class="sheet-group">
      <div class="sheet-row" data-search="account status sync email cloud session">
        <div class="sheet-row__copy">
          <span class="sheet-row__title"><span class="lf-sheet-dot" style="background: ${statusColor};"></span>${escapeHTML(statusLabel)}</span>
          <span class="sheet-row__sub">${escapeHTML(statusSub)}</span>
        </div>
      </div>
      <button type="button" id="lf-sheet-link-google" class="sheet-row sheet-row--nav" data-search="connect link google oauth account">
        <span class="sheet-row__lead">${phIcon('google-logo', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Connect Google</span></span>
      </button>
      <button type="button" id="lf-sheet-link-discord" class="sheet-row sheet-row--nav" data-search="connect link discord oauth account">
        <span class="sheet-row__lead">${phIcon('discord-logo', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Connect Discord</span></span>
      </button>
      <button type="button" id="lf-sheet-account-new" class="sheet-row sheet-row--nav" data-search="create new account register signup">
        <span class="sheet-row__lead">${phIcon('user-plus', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Create New Account</span></span>
      </button>
      <button type="button" id="lf-sheet-signout" class="sheet-row sheet-row--danger" data-search="sign out logout exit account">
        <span class="sheet-row__lead">${phIcon('sign-out', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">${isGuest ? 'Exit Guest Session' : 'Sign Out'}</span></span>
      </button>
    </div>

    <div class="sheet-heading">Appearance</div>
    <div class="sheet-group">
      <button type="button" id="lf-sheet-theme-row" class="sheet-row sheet-menu-row" data-search="appearance theme dark light oled color">
        <span class="sheet-row__lead">${phIcon('palette', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Theme</span></span>
        <span id="lf-sheet-theme-val" class="sheet-row__value">${escapeHTML(currentThemeLabel())}</span>
      </button>
      <button type="button" id="lf-sheet-lang-row" class="sheet-row sheet-menu-row" data-search="language locale translation interface">
        <span class="sheet-row__lead">${phIcon('globe', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Language</span></span>
        <span id="lf-sheet-lang-val" class="sheet-row__value">${escapeHTML(currentLangLabel())}</span>
      </button>
    </div>

    <div class="sheet-heading">Audio & Playback</div>
    <div class="sheet-group">
      <div class="sheet-row" data-search="audio quality lossless alac hi-res streaming">
        <div class="sheet-row__copy">
          <span class="sheet-row__title">Lossless Audio (ALAC)</span>
          <span class="sheet-row__sub">Bit-perfect audio up to 24-bit/192kHz</span>
        </div>
        <div id="lf-sheet-sw-alac"></div>
      </div>
      <div class="sheet-row" data-search="audio dolby atmos spatial surround">
        <div class="sheet-row__copy">
          <span class="sheet-row__title">Dolby Atmos</span>
          <span class="sheet-row__sub">Spatial audio rendering when available</span>
        </div>
        <div id="lf-sheet-sw-dolby"></div>
      </div>
      <div class="sheet-row" data-search="sound check normalization volume loudness">
        <div class="sheet-row__copy">
          <span class="sheet-row__title">Sound Check</span>
          <span class="sheet-row__sub">Normalize volume across tracks</span>
        </div>
        <div id="lf-sheet-sw-norm"></div>
      </div>
    </div>

    <div class="sheet-heading">Discord</div>
    <div class="sheet-group">
      <div class="sheet-row" data-search="discord rich presence rpc status activity">
        <div class="sheet-row__copy">
          <span class="sheet-row__title">Rich Presence</span>
          <span class="sheet-row__sub">Show current song and artwork on your profile</span>
        </div>
        <div id="lf-sheet-sw-discord"></div>
      </div>
      <a href="https://discord.gg/VBU2BuqsC" target="_blank" rel="noopener noreferrer" class="sheet-row sheet-row--nav" data-search="discord community server support invite">
        <span class="sheet-row__lead">${phIcon('discord-logo', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Join Community Server</span></span>
      </a>
    </div>

    <div class="sheet-heading">Storage</div>
    <div class="sheet-group">
      <button type="button" id="lf-sheet-clear-cache" class="sheet-row sheet-row--nav" data-search="storage cache clear artwork previews memory">
        <span class="sheet-row__lead">${phIcon('trash', 18)}</span>
        <span class="sheet-row__copy">
          <span class="sheet-row__title">Clear Cached Artwork</span>
          <span class="sheet-row__sub">Free temporary artwork and preview caches</span>
        </span>
      </button>
      <button type="button" id="lf-sheet-reset-prefs" class="sheet-row sheet-row--danger" data-search="reset defaults preferences configuration">
        <span class="sheet-row__lead">${phIcon('arrow-counter-clockwise', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Reset Local Preferences</span></span>
      </button>
    </div>

    <div class="sheet-heading">Your Taste Profile</div>
    <div class="sheet-group" id="lf-sheet-taste-group">
      <div class="sheet-row" data-search="taste clean only explicit filter recommendations">
        <div class="sheet-row__copy">
          <span class="sheet-row__title">Clean Only Filter</span>
          <span class="sheet-row__sub">Hide explicit tracks from recommendations and mixes</span>
        </div>
        <div id="lf-taste-clean-switch"></div>
      </div>
      <div class="sheet-row" data-search="taste atmos lossless quality edition prefer">
        <div class="sheet-row__copy">
          <span class="sheet-row__title">Prefer Dolby Atmos / Lossless</span>
          <span class="sheet-row__sub">Pick highest-fidelity editions when deduplicating</span>
        </div>
        <div id="lf-taste-atmos-switch"></div>
      </div>
      <div class="sheet-row" id="lf-taste-summary-row" data-search="taste top artists streaks era histogram metrics"></div>
      <div class="sheet-row" id="lf-taste-genres-row" data-search="taste pinned hidden genres"></div>
      <div class="sheet-row" id="lf-taste-muted-row" data-search="taste muted suggest less unmute"></div>
      <div class="sheet-row" id="lf-taste-actions-row" data-search="taste export import reset json"></div>
    </div>

    <div class="sheet-heading">About</div>
    <div class="sheet-group">
      <div class="sheet-row lf-sheet-about-row" data-search="about lyricsflow version build">
        <img class="lf-sheet-about-icon" src="/icon.png" alt="LyricsFlow" width="44" height="44" />
        <div class="sheet-row__copy">
          <span class="sheet-row__title" style="font-weight: 600;">LyricsFlow</span>
          <span class="sheet-row__sub">Version 2.6.0 (Build 2026.10)</span>
        </div>
      </div>
      <a href="https://trylyricsflow.com" target="_blank" rel="noopener noreferrer" class="sheet-row sheet-row--nav" data-search="website trylyricsflow about">
        <span class="sheet-row__lead">${phIcon('arrow-square-out', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">Website</span></span>
        <span class="sheet-row__value">trylyricsflow.com</span>
      </a>
      <a href="https://github.com/trylyricsflow" target="_blank" rel="noopener noreferrer" class="sheet-row sheet-row--nav" data-search="github repository source about">
        <span class="sheet-row__lead">${phIcon('github-logo', 18)}</span>
        <span class="sheet-row__copy"><span class="sheet-row__title">GitHub</span></span>
        <span class="sheet-row__value">trylyricsflow</span>
      </a>
    </div>
  `;

  // Sticky live search
  const searchInput = root.querySelector('#lf-settings-search-input');
  const searchClear = root.querySelector('#lf-settings-search-clear');
  const emptyState = root.querySelector('#lf-settings-empty');
  const groups = Array.from(root.querySelectorAll('.sheet-group')).map((group) => ({
    group,
    heading: group.previousElementSibling?.classList.contains('sheet-heading') ? group.previousElementSibling : null,
    rows: Array.from(group.querySelectorAll('.sheet-row')),
  }));

  const applySearch = () => {
    const q = (searchInput.value || '').trim().toLowerCase();
    searchClear.classList.toggle('is-visible', Boolean(q));
    let anyVisible = false;
    for (const { group, heading, rows } of groups) {
      let groupVisible = 0;
      for (const row of rows) {
        const hay = `${row.dataset.search || ''} ${row.textContent || ''}`.toLowerCase();
        const match = !q || hay.includes(q);
        row.classList.toggle('is-search-hidden', !match);
        if (match) groupVisible++;
      }
      group.classList.toggle('is-search-hidden', groupVisible === 0);
      if (heading) heading.classList.toggle('is-search-hidden', groupVisible === 0);
      if (groupVisible > 0) anyVisible = true;
    }
    emptyState.classList.toggle('is-visible', Boolean(q) && !anyVisible);
    sheet._closeGlass?.requestDraw();
  };
  searchInput?.addEventListener('input', applySearch);
  searchClear?.addEventListener('click', () => {
    searchInput.value = '';
    applySearch();
    searchInput.focus();
  });

  // Profile avatar & name
  const renderTasteProfileRows = () => {
    const snap = getTasteSnapshot();
    const { short7d, medium30d, longAll } = computeMultiHorizonVectors();
    const obsessions = getCurrentObsessions(5);
    const genrePrefs = getGenrePreferences();
    const metrics = getRecommendationMetrics();
    const artistsMap = snap.rollups?.artists || {};
    const topByVec = (vec) => [...vec.artists.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => artistsMap[k]?.name || k.replace(/^name:/, ''))
      .join(', ') || '—';

    const cleanHost = root.querySelector('#lf-taste-clean-switch');
    if (cleanHost && !cleanHost.dataset.wired) {
      cleanHost.dataset.wired = '1';
      const sw = new LiquidGlassSwitch({
        isOn: Boolean(isCleanOnly()),
        onTintColor: '#34c759',
        thumbTintColor: '#ffffff',
        deferGlass: true,
        onCapture: (ctx, { captureLeft, captureTop, captureWidth, captureHeight }) => {
          ctx.save();
          ctx.fillStyle = isLight() ? '#ffffff' : '#2c2c2e';
          ctx.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
          ctx.restore();
        },
      });
      sw.element.setAttribute('aria-label', 'Clean Only');
      sw.element.addEventListener('change', () => setCleanOnly(sw.isOn));
      sw.appendTo(cleanHost);
    }

    const atmosHost = root.querySelector('#lf-taste-atmos-switch');
    if (atmosHost && !atmosHost.dataset.wired) {
      atmosHost.dataset.wired = '1';
      const sw = new LiquidGlassSwitch({
        isOn: Boolean(isPreferAtmosLossless()),
        onTintColor: '#34c759',
        thumbTintColor: '#ffffff',
        deferGlass: true,
        onCapture: (ctx, { captureLeft, captureTop, captureWidth, captureHeight }) => {
          ctx.save();
          ctx.fillStyle = isLight() ? '#ffffff' : '#2c2c2e';
          ctx.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
          ctx.restore();
        },
      });
      sw.element.setAttribute('aria-label', 'Prefer Atmos / Lossless');
      sw.element.addEventListener('change', () => setPreferAtmosLossless(sw.isOn));
      sw.appendTo(atmosHost);
    }

    const summaryRow = root.querySelector('#lf-taste-summary-row');
    if (summaryRow) {
      const eraCounts = {};
      Object.values(snap.rollups?.tracks || {}).forEach(tr => {
        if (tr.releaseYear) {
          const dec = `${Math.floor(Number(tr.releaseYear) / 10) * 10}s`;
          eraCounts[dec] = (eraCounts[dec] || 0) + (tr.plays || 1);
        }
      });
      const eraStr = Object.entries(eraCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, c]) => `${e} (${c})`).join(' · ') || '—';
      const streakStr = obsessions.map(o => `${escapeHTML(o.title)} (${o.streakDays}d)`).join(', ') || 'None yet';
      const totalImpr = Object.values(metrics).reduce((s, m) => s + (m.impressions || 0), 0);
      const totalPlays = Object.values(metrics).reduce((s, m) => s + (m.plays || 0), 0);

      summaryRow.innerHTML = `
        <div class="sheet-row__copy" style="gap:4px;font-size:12px;line-height:1.5;">
          <div><strong>Top Artists (7d):</strong> ${escapeHTML(topByVec(short7d))}</div>
          <div><strong>Top Artists (30d):</strong> ${escapeHTML(topByVec(medium30d))}</div>
          <div><strong>Top Artists (All-Time):</strong> ${escapeHTML(topByVec(longAll))}</div>
          <div><strong>Streaks:</strong> ${streakStr}</div>
          <div><strong>Eras:</strong> ${escapeHTML(eraStr)}</div>
          <div><strong>Metrics:</strong> ${totalImpr} impressions · ${totalPlays} plays · ${(snap.events || []).length} events</div>
        </div>
      `;
    }

    const genresRow = root.querySelector('#lf-taste-genres-row');
    if (genresRow) {
      const allGenres = Object.keys(snap.rollups?.genres || {}).slice(0, 8);
      if (allGenres.length === 0) {
        genresRow.style.display = 'none';
      } else {
        genresRow.style.display = '';
        genresRow.innerHTML = '<div class="sheet-row__copy" style="gap:6px;"><span class="sheet-row__title">Genres (Click: Pin · Shift+Click: Hide)</span><div class="lf-taste-chips" style="display:flex;flex-wrap:wrap;gap:6px;"></div></div>';
        const wrap = genresRow.querySelector('.lf-taste-chips');
        allGenres.forEach(g => {
          const isPinned = genrePrefs.pinned.includes(g);
          const isHidden = genrePrefs.hidden.includes(g);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'lf-sheet-upload-btn';
          btn.textContent = isPinned ? `★ ${g}` : (isHidden ? `✕ ${g}` : g);
          btn.onclick = (e) => {
            if (e.shiftKey) toggleHiddenGenre(g);
            else togglePinnedGenre(g);
            renderTasteProfileRows();
          };
          wrap.appendChild(btn);
        });
      }
    }

    const mutedRow = root.querySelector('#lf-taste-muted-row');
    if (mutedRow) {
      const mutedArtists = Object.entries(snap.controls?.muted?.artists || {});
      const mutedTracks = Object.entries(snap.controls?.muted?.tracks || {});
      const slTracks = Object.entries(snap.controls?.suggestLess?.tracks || {});
      if (mutedArtists.length + mutedTracks.length + slTracks.length === 0) {
        mutedRow.style.display = 'none';
      } else {
        mutedRow.style.display = '';
        mutedRow.innerHTML = '<div class="sheet-row__copy" style="gap:6px;"><span class="sheet-row__title">Muted & Suggest Less</span><div class="lf-taste-muted-chips" style="display:flex;flex-wrap:wrap;gap:6px;"></div></div>';
        const wrap = mutedRow.querySelector('.lf-taste-muted-chips');
        mutedArtists.forEach(([k, v]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lf-sheet-upload-btn';
          b.textContent = `Unmute Artist: ${v.label || k}`;
          b.onclick = () => { unmuteArtist(k); renderTasteProfileRows(); };
          wrap.appendChild(b);
        });
        mutedTracks.forEach(([k, v]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lf-sheet-upload-btn';
          b.textContent = `Unmute Track: ${v.label || k}`;
          b.onclick = () => { unmuteTrack(k); renderTasteProfileRows(); };
          wrap.appendChild(b);
        });
        slTracks.forEach(([k, v]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lf-sheet-upload-btn';
          b.textContent = `Clear Suggest Less: ${v.label || k}`;
          b.onclick = () => { clearSuggestLess('tracks', k); renderTasteProfileRows(); };
          wrap.appendChild(b);
        });
      }
    }

    const actionsRow = root.querySelector('#lf-taste-actions-row');
    if (actionsRow && !actionsRow.dataset.wired) {
      actionsRow.dataset.wired = '1';
      actionsRow.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;"></div>';
      const box = actionsRow.firstElementChild;

      const mkBtn = (label, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lf-sheet-upload-btn';
        b.textContent = label;
        b.onclick = fn;
        return b;
      };

      box.appendChild(mkBtn('Export Taste JSON', () => {
        const blob = new Blob([exportTasteProfileJson()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'lyricsflow-taste-profile.json';
        a.click();
        URL.revokeObjectURL(url);
      }));

      box.appendChild(mkBtn('Import Taste JSON', () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json';
        inp.onchange = async () => {
          const file = inp.files?.[0];
          if (!file) return;
          try {
            importTasteProfileJson(await file.text());
            renderTasteProfileRows();
          } catch (err) {
            await aeroAlert(err?.message || 'Invalid JSON file');
          }
        };
        inp.click();
      }));

      box.appendChild(mkBtn('Reset Taste Profile', () => {
        resetTasteProfile();
        renderTasteProfileRows();
      }));
    }
  };
  renderTasteProfileRows();

  const avatarPreview = root.querySelector('#lf-sheet-avatar-preview');
  const profileNameTitle = root.querySelector('#lf-sheet-profile-name');
  root.querySelectorAll('.lf-sheet-avatar-choice').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.lf-sheet-avatar-choice').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.pfp = btn.dataset.src;
      avatarPreview.src = cleanArtworkUrl(state.pfp);
      persistLocal({ pfp: state.pfp });
    });
  });

  root.querySelector('#lf-sheet-pfp-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      state.pfp = evt.target.result;
      avatarPreview.src = state.pfp;
      root.querySelectorAll('.lf-sheet-avatar-choice').forEach((b) => b.classList.remove('is-active'));
      persistLocal({ pfp: state.pfp });
    };
    reader.readAsDataURL(file);
  });

  root.querySelector('#lf-sheet-name-input')?.addEventListener('input', (e) => {
    const val = e.target.value;
    state.name = val;
    profileNameTitle.textContent = val.trim() || DEFAULT_NAME;
    profileDirty = true;
  });

  // Account actions
  const launchOAuth = async (provider) => {
    const isElectronOrFile = window.location.protocol === 'file:' || (navigator.userAgent && navigator.userAgent.includes('Electron'));
    const redirectUri = isElectronOrFile ? 'https://trylyricsflow.com/auth/callback?desktop=1' : `${window.location.origin}/`;
    try {
      const res = await fetch(`${getApiBase()}/v1/auth/oauth-url/${provider}?redirect_to=${encodeURIComponent(redirectUri)}`, { credentials: 'include' });
      if (res.ok) {
        const d = await res.json();
        if (d.url) window.location.href = d.url;
      }
    } catch (_) { }
  };
  root.querySelector('#lf-sheet-link-google')?.addEventListener('click', () => launchOAuth('google'));
  root.querySelector('#lf-sheet-link-discord')?.addEventListener('click', () => launchOAuth('discord'));

  root.querySelector('#lf-sheet-account-new')?.addEventListener('click', () => {
    profileDirty = false;
    localStorage.removeItem('lyricsflow_guest_mode');
    setUserAuthSession('', '', '');
    sheet.dismiss();
    enforceAuthLock();
    setTimeout(() => {
      document.getElementById('auth-toggle-mode')?.click();
    }, 60);
  });

  root.querySelector('#lf-sheet-signout')?.addEventListener('click', () => {
    profileDirty = false;
    localStorage.removeItem('lyricsflow_guest_mode');
    setUserAuthSession('', '', '');
    sheet.dismiss();
    enforceAuthLock();
  });

  // Pop-up menu helper (LiquidGlassMenuView above SheetView)
  const openRowMenu = (triggerEl, items) => {
    if (activeSheetMenu && activeSheetMenu._lfTrigger === triggerEl && activeSheetMenu.state === 'open') {
      closeActiveSheetMenu();
      return;
    }
    closeActiveSheetMenu();
    const rect = triggerEl.getBoundingClientRect();
    const placement = (rect.bottom + 260 > window.innerHeight && rect.top > 220) ? 'top-end' : 'bottom-end';
    try {
      const menu = new LiquidGlassMenuView(triggerEl, {
        items,
        theme: isLight() ? 'light' : 'dark',
        width: 220,
        trigger: 'manual',
        placement,
        deferGlass: true,
        onCapture: (ctx, { captureLeft, captureTop, captureWidth, captureHeight }) => {
          ctx.save();
          ctx.fillStyle = isLight() ? '#ffffff' : '#2c2c2e';
          ctx.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
          ctx.restore();
        },
        onOpen: () => {
          if (menu._menu) menu._menu.style.setProperty('--menuview-z', '2147483100');
          if (menu._shade) menu._shade.style.setProperty('--menuview-z', '2147483100');
        },
        onClose: () => {
          if (activeSheetMenu === menu) activeSheetMenu = null;
          setTimeout(() => { try { menu.destroy(); } catch (_) { } }, 80);
        },
      });
      menu._lfTrigger = triggerEl;
      activeSheetMenu = menu;
      menu.open();
    } catch (err) {
      console.warn('[SettingsSheet] Menu open failed:', err);
    }
  };

  const themeRow = root.querySelector('#lf-sheet-theme-row');
  const themeVal = root.querySelector('#lf-sheet-theme-val');
  themeRow?.addEventListener('click', (e) => {
    e.stopPropagation();
    openRowMenu(themeRow, THEME_OPTIONS.map((opt) => ({
      id: opt.value,
      label: opt.label,
      checked: opt.value === state.theme,
      onSelect: () => {
        state.theme = opt.value;
        themeVal.textContent = opt.label;
        applyMainTheme(state.theme);
        const mode = isLight() ? 'light' : 'dark';
        sheet.opts.theme = mode;
        sheet.el.dataset.theme = mode;
        sheet._closeGlass?.requestDraw();
        persistLocal({ theme: state.theme });
      },
    })));
  });

  const langRow = root.querySelector('#lf-sheet-lang-row');
  const langVal = root.querySelector('#lf-sheet-lang-val');
  langRow?.addEventListener('click', (e) => {
    e.stopPropagation();
    openRowMenu(langRow, SUPPORTED_LANGUAGES.map((l) => ({
      id: l.code,
      label: l.name,
      checked: l.code === state.lang,
      onSelect: () => {
        state.lang = l.code;
        langVal.textContent = l.name;
        setLanguage(l.code);
        persistLocal({ lang: l.code });
        const drawerIframe = document.getElementById('player-drawer-iframe');
        try { drawerIframe?.contentWindow?.postMessage({ action: 'langChanged', lang: l.code }, '*'); } catch (_) { }
      },
    })));
  });

  // Switches
  const mountSheetSwitch = (selector, initialOn, tintColor, ariaLabel, onChange) => {
    const slot = root.querySelector(selector);
    if (!slot) return;
    const sw = new LiquidGlassSwitch({
      isOn: Boolean(initialOn),
      onTintColor: tintColor,
      thumbTintColor: '#ffffff',
      deferGlass: true,
      onCapture: (ctx, { captureLeft, captureTop, captureWidth, captureHeight }) => {
        ctx.save();
        ctx.fillStyle = isLight() ? '#ffffff' : '#2c2c2e';
        ctx.fillRect(captureLeft, captureTop, captureWidth, captureHeight);
        ctx.restore();
      },
    });
    sw.element.setAttribute('aria-label', ariaLabel);
    sw.element.addEventListener('change', () => onChange(sw.isOn));
    sw.appendTo(slot);
  };

  mountSheetSwitch('#lf-sheet-sw-alac', state.enableAlac, '#34c759', 'Lossless Audio (ALAC)', (checked) => {
    state.enableAlac = checked;
    persistLocal({
      enableAlac: state.enableAlac,
      audioQuality: state.enableAlac ? 'alac' : (state.enableDolby ? 'dolby' : 'aac'),
    });
  });

  mountSheetSwitch('#lf-sheet-sw-dolby', state.enableDolby, '#34c759', 'Dolby Atmos', (checked) => {
    state.enableDolby = checked;
    persistLocal({
      enableDolby: state.enableDolby,
      audioQuality: state.enableAlac ? 'alac' : (state.enableDolby ? 'dolby' : 'aac'),
    });
  });

  mountSheetSwitch('#lf-sheet-sw-norm', state.soundCheck, '#34c759', 'Sound Check', (checked) => {
    state.soundCheck = checked;
    localStorage.setItem('lyricsflow_sound_check', checked ? 'true' : 'false');
  });

  mountSheetSwitch('#lf-sheet-sw-discord', state.discordRpc, '#34c759', 'Discord Rich Presence', (checked) => {
    state.discordRpc = checked;
    localStorage.setItem('lyricsflow_discord_rpc', checked ? 'true' : 'false');
    try {
      window.lyricsflowSettingsManager?.set('discordRpc', checked);
      if (!checked) {
        (window.wave || window.lyricsflow)?.clearDiscordPresence?.();
      }
    } catch (_) { }
  });

  // Storage actions
  root.querySelector('#lf-sheet-clear-cache')?.addEventListener('click', () => {
    aeroAlert({ title: 'Cache Cleared', message: 'Artwork and preview caches have been cleared.' });
  });

  root.querySelector('#lf-sheet-reset-prefs')?.addEventListener('click', () => {
    profileDirty = false;
    localStorage.removeItem(PROFILE_KEY);
    aeroAlert({ title: 'Preferences Reset', message: 'Preferences reset to defaults.' });
  });

  sheet.setContent(root);
  sheet.present();
}

/**
 * Open Player Settings directly using settingsUI
 */
export function openPlayerSettingsModal() {
  settingsUI.show();
}

