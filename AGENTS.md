# LyricsFlow Agent Guidelines

## Protected / Do-Not-Modify Files
- **NEVER modify `main/js/settings-ui.js`** (legacy settings UI). Treat it as read-only.

## Where Settings & UI Changes Belong
- Place user/account/profile settings and preferences in **`main/js/user-profile.js`** (e.g., `openProfileSettingsModal`).
- Place player/lyrics settings and UI components in **`main/vendor/yourlyrics/`** (and its Solarium/YourLyrics settings modules) or the active feature modules (`main/js/upload.js`, `main/js/settings-manager.js`).
