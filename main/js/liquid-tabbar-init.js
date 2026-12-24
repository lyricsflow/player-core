/**
 * Replaces the legacy static #am-liquid-nav-pill in /main with the
 * Solarium LiquidGlassTabBar (ported from Glasmio) using Apple Music SVGs.
 */
import { LiquidGlassTabBar } from '../vendor/yourlyrics/src/renderer/solarium/index.js';
import { capturePreviewBackdrop } from './preview-player.js';
import { initSolariumControls } from './solarium-controls.js';

const APPLE_MUSIC_ICONS = {
  home: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.93 20.16a1.94 1.94 0 0 1-1.43-.502c-.334-.335-.502-.794-.502-1.393v-7.142c0-.362.062-.688.177-.953.123-.264.326-.529.6-.75l6.145-5.157c.176-.141.344-.247.52-.318q.263-.105.564-.105c.194 0 .388.035.565.105s.352.177.52.318l6.146 5.158c.273.23.467.476.59.75.124.264.177.59.177.96v7.134c0 .59-.159 1.058-.503 1.393q-.503.503-1.428.503zm12.14-1.172q.334 0 .547-.212a.69.69 0 0 0 .22-.511v-7.142c0-.177-.026-.344-.087-.459a1 1 0 0 0-.265-.353l-6.154-5.149a.8.8 0 0 0-.177-.115.4.4 0 0 0-.15-.035.4.4 0 0 0-.158.035l-.177.115-6.145 5.15a1 1 0 0 0-.274.352 1.1 1.1 0 0 0-.088.468v7.133c0 .203.08.379.23.511a.74.74 0 0 0 .546.212zm-8.323-4.7c0-.176.062-.326.177-.432a.6.6 0 0 1 .423-.159h3.315c.176 0 .326.053.432.16s.159.255.159.431v4.973H9.756v-4.973Z"/></svg>`,
  new: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path fill-opacity=".95" d="M9.92 11.354c.966 0 1.453-.487 1.453-1.49v-3.4c0-1.004-.487-1.483-1.453-1.483H6.452C5.487 4.981 5 5.46 5 6.464v3.4c0 1.003.487 1.49 1.452 1.49zm7.628 0c.965 0 1.452-.487 1.452-1.49v-3.4c0-1.004-.487-1.483-1.452-1.483h-3.46c-.974 0-1.46.479-1.46 1.483v3.4c0 1.003.486 1.49 1.46 1.49zm-7.65-1.073h-3.43q-.397.002-.396-.418v-3.4q-.002-.41.396-.41h3.43c.265 0 .402.137.402.41v3.4c0 .281-.137.418-.403.418m7.634 0h-3.43c-.273 0-.402-.137-.402-.418v-3.4c0-.273.129-.41.403-.41h3.43q.396 0 .395.41v3.4q.002.42-.396.418m-7.612 8.7c.966 0 1.453-.48 1.453-1.483v-3.407c0-.996-.487-1.483-1.453-1.483H6.452c-.965 0-1.452.487-1.452 1.483v3.407c0 1.004.487 1.483 1.452 1.483zm7.628 0c.965 0 1.452-.48 1.452-1.483v-3.407c0-.996-.487-1.483-1.452-1.483h-3.46c-.974 0-1.46.487-1.46 1.483v3.407c0 1.004.486 1.483 1.46 1.483zm-7.65-1.072h-3.43q-.397 0-.396-.41v-3.4c0-.282.13-.418.396-.418h3.43c.265 0 .402.136.402.418v3.4c0 .273-.137.41-.403.41m7.634 0h-3.43c-.273 0-.402-.137-.402-.41v-3.4c0-.282.129-.418.403-.418h3.43c.265 0 .395.136.395.418v3.4q.002.41-.396.41"/></svg>`,
  download: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.25a9.75 9.75 0 1 0 0 19.5 9.75 9.75 0 0 0 0-19.5Zm0 1.5a8.25 8.25 0 1 1 0 16.5 8.25 8.25 0 0 1 0-16.5Zm0 3a.75.75 0 0 1 .75.75v6.69l2.47-2.47a.75.75 0 1 1 1.06 1.06l-3.75 3.75a.75.75 0 0 1-1.06 0l-3.75-3.75a.75.75 0 0 1 1.06-1.06l2.47 2.47V7.5a.75.75 0 0 1 .75-.75Z"/></svg>`,
  library: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.55 8.73H7.4c.45 0 .8-.13 1.06-.38.25-.26.37-.62.37-1.1V5.5c0-.46-.12-.83-.37-1.08-.26-.26-.6-.39-1.06-.39H5.55c-.45 0-.8.13-1.06.39-.25.25-.37.62-.37 1.08v1.77c0 .47.12.83.37 1.09.26.25.6.38 1.06.38Zm5.78 0h1.84c.46 0 .8-.13 1.06-.38.25-.26.37-.62.37-1.1V5.5c0-.46-.12-.83-.37-1.08a1.4 1.4 0 0 0-1.06-.39h-1.84q-.675 0-1.05.39A1.5 1.5 0 0 0 9.9 5.5v1.77c0 .47.13.83.38 1.09.25.25.6.38 1.05.38Zm5.79 0h1.84c.45 0 .8-.13 1.06-.38.25-.26.38-.62.38-1.1V5.5c0-.46-.13-.83-.38-1.08-.25-.26-.6-.39-1.06-.39h-1.84q-.675 0-1.05.39c-.26.25-.38.62-.38 1.08v1.77c0 .47.12.83.38 1.09.25.25.6.38 1.05.38ZM5.55 14.35H7.4c.45 0 .8-.13 1.06-.38.25-.26.37-.62.37-1.08V11.1c0-.47-.12-.83-.37-1.09-.26-.25-.6-.38-1.06-.38H5.55c-.45 0-.8.13-1.06.38-.25.26-.37.62-.37 1.09v1.78c0 .46.12.82.37 1.08.26.25.6.38 1.06.38Zm5.78 0h1.84c.46 0 .8-.13 1.06-.38.25-.26.37-.62.37-1.08V11.1c0-.47-.12-.83-.37-1.09a1.4 1.4 0 0 0-1.06-.38h-1.84c-.45 0-.8.13-1.05.38-.25.26-.38.62-.38 1.09v1.78c0 .46.13.82.38 1.08.25.25.6.38 1.05.38Zm5.79 0h1.84c.45 0 .8-.13 1.06-.38.25-.26.38-.62.38-1.08V11.1c0-.47-.13-.83-.38-1.09-.25-.25-.6-.38-1.06-.38h-1.84c-.45 0-.8.13-1.05.38-.26.26-.38.62-.38 1.09v1.78c0 .46.12.82.38 1.08.25.25.6.38 1.05.38ZM5.55 19.97H7.4c.45 0 .8-.13 1.06-.38.25-.26.37-.62.37-1.1v-1.76c0-.47-.12-.83-.37-1.09-.26-.25-.6-.38-1.06-.38H5.55c-.45 0-.8.13-1.06.38-.25.26-.37.62-.37 1.09v1.77c0 .47.12.83.37 1.09.26.25.6.38 1.06.38Zm5.78 0h1.84c.46 0 .8-.13 1.06-.38.25-.26.37-.62.37-1.1v-1.76c0-.47-.12-.83-.37-1.09a1.4 1.4 0 0 0-1.06-.38h-1.84c-.45 0-.8.13-1.05.38-.25.26-.38.62-.38 1.09v1.77c0 .47.13.83.38 1.09.25.25.6.38 1.05.38Zm5.79 0h1.84c.45 0 .8-.13 1.06-.38.25-.26.38-.62.38-1.1v-1.76c0-.47-.13-.83-.38-1.09-.25-.25-.6-.38-1.06-.38h-1.84c-.45 0-.8.13-1.05.38-.26.26-.38.62-.38 1.09v1.77c0 .47.12.83.38 1.09.25.25.6.38 1.05.38Z" transform="translate(.7 .94)scale(.92237)"/></svg>`,
  search: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path fill-opacity=".95" d="M17.979 18.553c.476 0 .813-.366.813-.835a.8.8 0 0 0-.235-.586l-3.45-3.457a5.6 5.6 0 0 0 1.158-3.413c0-3.098-2.535-5.633-5.633-5.633C7.542 4.63 5 7.156 5 10.262c0 3.098 2.534 5.632 5.632 5.632a5.6 5.6 0 0 0 3.274-1.055l3.472 3.472a.84.84 0 0 0 .6.242m-7.347-3.875c-2.417 0-4.416-2-4.416-4.416s2-4.417 4.416-4.417 4.417 2 4.417 4.417-2 4.416-4.417 4.416"/></svg>`,
};

function navigateToPage(pageId) {
  if (typeof window.__lyricsflowSwitchPage === 'function') {
    window.__lyricsflowSwitchPage(pageId);
    return;
  }
  const sidebarBtn = document.querySelector(`.am-sidebar-nav .am-nav-item[data-page="${pageId}"]`);
  if (sidebarBtn) {
    sidebarBtn.click();
  }
}

function initLiquidTabBar() {
  const dock = document.getElementById('mobile-bottom-nav');
  const legacyPill = document.getElementById('am-liquid-nav-pill');
  if (!dock || !legacyPill) return;

  const isLight = document.documentElement.getAttribute('data-theme') === 'light-mode'
    || document.body.getAttribute('data-theme') === 'light-mode';

  const tabBar = new LiquidGlassTabBar({
    items: [
      { id: 'mob-nav-home', key: 'home', label: 'Home', i18nKey: 'nav_home', icon: APPLE_MUSIC_ICONS.home, className: 'am-mob-nav-btn', dataset: { page: 'home' } },
      { id: 'mob-nav-new', key: 'new', label: 'New', i18nKey: 'nav_new', icon: APPLE_MUSIC_ICONS.new, className: 'am-mob-nav-btn', dataset: { page: 'new' } },
      { id: 'mob-nav-download', key: 'download-song', label: 'Download', i18nKey: 'nav_download', icon: APPLE_MUSIC_ICONS.download, className: 'am-mob-nav-btn', dataset: { page: 'download-song' } },
      { id: 'mob-nav-library', key: 'library-hub', label: 'Library', i18nKey: 'nav_library', icon: APPLE_MUSIC_ICONS.library, className: 'am-mob-nav-btn', dataset: { page: 'library-hub' } },
    ],
    selectedKey: 'home',
    theme: isLight ? 'light' : 'dark',
    material: 'regular',
    accent: '#fa2d48',
    onCapture: (ctx, bounds) => capturePreviewBackdrop(ctx, bounds, { blurPx: 22 }),
    searchButton: {
      id: 'mob-nav-search',
      key: 'listen',
      label: 'Search',
      icon: APPLE_MUSIC_ICONS.search,
      onClick: () => {
        tabBar.setSelectedKey('listen', true);
        navigateToPage('listen');
        const input = document.getElementById('catalog-search');
        if (input) {
          setTimeout(() => {
            input.focus();
            input.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
        }
      },
    },
    onSelect: (key) => navigateToPage(key),
    onReselect: () => {
      const main = document.querySelector('.am-main');
      if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onExpand: () => {
      dock.classList.remove('collapsed', 'is-collapsed');
      document.body.classList.remove('mobile-dock-collapsed');
      tabBar.setCompact(false);
    },
  });

  tabBar.element.id = 'am-liquid-nav-pill';
  tabBar.element.classList.add('am-solarium-nav-dock');

  const legacySearch = document.getElementById('mob-nav-search');
  if (legacySearch) legacySearch.remove();
  legacyPill.replaceWith(tabBar.element);

  window.lyricsflowMobileTabBar = tabBar;

  // Keep theme in sync with LyricsFlow settings
  const syncTheme = () => {
    const t = document.documentElement.getAttribute('data-theme') || document.body.getAttribute('data-theme') || '';
    tabBar.setTheme(t === 'light-mode' ? 'light' : 'dark');
    try {
      const saved = JSON.parse(localStorage.getItem('lyricsflow_settings') || '{}');
      const lg = saved.liquidGlassMode || 'Full (All Buttons & Elements)';
      const mode = lg.startsWith('Off') ? 'off' : lg.startsWith('Semi') ? 'semi' : 'full';
      document.documentElement.setAttribute('data-liquid-glass', mode);
    } catch {}
  };
  const observer = new MutationObserver(syncTheme);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('lyricsflow-settings-changed', syncTheme);

  // Sync compact state if dock toggles .is-collapsed or .collapsed
  const syncCollapsedState = () => {
    const isCollapsed = dock.classList.contains('is-collapsed') || dock.classList.contains('collapsed');
    tabBar.setCompact(isCollapsed);
    document.body.classList.toggle('mobile-dock-collapsed', isCollapsed);
    requestAnimationFrame(() => tabBar.requestGlassDraw());
  };
  const dockObserver = new MutationObserver(syncCollapsedState);
  dockObserver.observe(dock, { attributes: true, attributeFilter: ['class'] });

  // Continuously re-render Solarium WebGL2 Liquid Glass as the page scrolls or themes change
  const drawGlass = () => {
    if (document.hidden) return;
    if (document.body.classList.contains('player-drawer-open')) return;
    tabBar.requestGlassDraw();
  };
  const mainEl = document.querySelector('.am-main');
  if (mainEl) mainEl.addEventListener('scroll', drawGlass, { passive: true });
  window.addEventListener('resize', drawGlass, { passive: true });
  window.addEventListener('am-theme-change', () => requestAnimationFrame(drawGlass));
  setInterval(drawGlass, 100);
  requestAnimationFrame(() => {
    tabBar.layout(false);
    drawGlass();
  });

  // Sync active tab when upload.js updates page visibility
  const activePage = document.querySelector('.am-page.active');
  if (activePage?.id?.startsWith('page-')) {
    tabBar.setSelectedKey(activePage.id.slice(5), false);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    initLiquidTabBar();
    initSolariumControls();
  }, { once: true });
} else {
  initLiquidTabBar();
  initSolariumControls();
}
