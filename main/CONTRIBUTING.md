# Contributing to LyricsFlow

Thank you for your interest in contributing to LyricsFlow!

## Local Development

1. **Web App (GitHub Pages static site in `main/`):**
   ```bash
   cd main
   npx serve
   ```
   Open `http://localhost:3000` in your browser.

2. **Desktop App (Electron Forge in `player-core/`):**
   ```bash
   npm install
   npm start
   ```

## Pull Request Checklist
- Keep changes modular and avoid introducing unused files in `main/js/`.
- Sanitize all dynamic HTML with `escapeHTML()` (`main/js/security-utils.js`).
- Verify both desktop and mobile viewports and keyboard navigation (`:focus-visible`).
- Update `main/README.md` if you add user-facing features or new routes.
