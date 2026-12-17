"use strict";
/**
 * LyricsFlow - Electron Desktop Bridge
 * Injects macOS-style traffic lights on Windows and sets up window dragging.
 */
(function () {
    const isElectron = !!(window.wave || window.lyricsflow);
    if (!isElectron)
        return;
    const api = window.wave || window.lyricsflow;
    const platform = api.platform || (navigator.userAgent.includes('Windows') ? 'win32' : 'darwin');
    document.documentElement.classList.add('is-electron');
    document.body.classList.add(`platform-${platform}`);
    if (api.win10) {
        document.body.classList.add('platform-win10');
    }
    function setupControls() {
        const sidebar = document.getElementById('app-sidebar');
        if (!sidebar) {
            setTimeout(setupControls, 50);
            return;
        }
        if (sidebar.querySelector('.electron-drag-bar'))
            return;
        const dragBar = document.createElement('div');
        dragBar.className = 'electron-drag-bar';
        if (platform === 'win32') {
            const controls = document.createElement('div');
            controls.className = 'electron-window-controls';
            const createBtn = (action, title, svgContent, customClass) => {
                const btn = document.createElement('button');
                btn.className = `electron-window-control ${customClass || ''}`;
                btn.title = title;
                btn.innerHTML = `
          <svg class="electron-window-control-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            ${svgContent}
          </svg>
        `;
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    api.windowControls(action);
                });
                return btn;
            };
            const closeBtn = createBtn('close', 'Close', '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>', 'electron-window-control--close');
            const minBtn = createBtn('minimize', 'Minimize', '<line x1="5" y1="12" x2="19" y2="12"></line>', 'electron-window-control--minimize');
            const maxBtn = createBtn('maximize', 'Maximize', '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>', 'electron-window-control--maximize');
            controls.append(closeBtn, minBtn, maxBtn);
            dragBar.appendChild(controls);
            api.onMaximizeChange?.((isMaximized) => {
                const iconSvg = maxBtn.querySelector('svg');
                if (iconSvg) {
                    iconSvg.innerHTML = isMaximized
                        ? '<rect x="8" y="8" width="13" height="13" rx="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>'
                        : '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>';
                }
                maxBtn.title = isMaximized ? 'Restore' : 'Maximize';
            });
        }
        // Insert drag bar at the top of the sidebar
        sidebar.insertBefore(dragBar, sidebar.firstChild);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', setupControls);
    }
    else {
        setupControls();
    }
})();
