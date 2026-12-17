<div align="center">

![LyricsFlow Banner](main/images/banner.png)

# LyricsFlow

**A high-fidelity web & desktop music player with word-by-word synced lyrics, dynamic animated artwork backgrounds, Apple Music-inspired editorial discovery, and the AeroUI glassmorphism design system.**

[![License](https://img.shields.io/badge/License-AGPL--3.0-blue)](LICENSE)
[![Live Site](https://img.shields.io/badge/Live-trylyricsflow.com-fa2d48)](https://trylyricsflow.com)
[![Platform](https://img.shields.io/badge/Platform-Web%20%7C%20Electron-1c1c1e)](#desktop-electron-app)

**English** | [العربية](README.ar.md)

</div>

---

## Preview

<div align="center">

<video src="main/images/preview-en.mp4" controls autoplay loop muted playsinline width="90%"></video>

</div>

---

## Overview

LyricsFlow is a fast, dependency-light music player engineered for synchronized lyrics experiences. It renders syllable-level glow, spring scale animations, dynamic canvas mesh backgrounds sampled from album artwork, animated motion covers, and a full catalog/library experience — all without heavy frameworks or AMLL.

> **Note:** LyricsFlow draws inspiration from [Spicy Lyrics](https://github.com/Spikerko/spicy-lyrics). It **does not use AMLL** (Apple Music Lyrics Library); playback, synchronization, TTML/LRC parsing, and lyrics rendering are built with custom web engines in vanilla JavaScript, HTML, and CSS.

---

## Key Features

### Visuals & Interface
- **Apple Music-Inspired Layout**: Compact sidebar navigation (`Home`, `Search`, `New`, `Download`, `Local Upload`, `Library`, `Playlists`), editorial hero carousels, 4-row song grids, and responsive mobile bottom navigation.
- **AeroUI & Solarium Liquid Glass**: Frosted glassmorphism, spring physics (`js/spring.js`, `js/spline.js`), tactile controls, and translucent menus.
- **Dynamic Canvas Backgrounds** (`js/dynamic-bg.js`): Real-time GPU-friendly mesh gradients derived from the active track's artwork palette.
- **Animated Album Artwork** (`js/animated-art.js`): Supports animated motion covers and HLS/video artwork backgrounds.
- **Full-Screen Lyrics Mode**: Immersive split-view and centered lyrics presentation with progressive blur surfaces (`js/progressive-blur-surface.js`).

### Synchronized Lyrics & Full-Screen Player
- **Full-Screen Lyrics View**: Powered by a modified version of the legacy Electron **[yourLyrics](https://github.com/nurislamaibekuly)** by `nurislamaibekuly` (vendored in `main/vendor/yourlyrics/`), featuring Solarium Liquid Glass surfaces, word-by-word synced lyrics, and dynamic artwork backgrounds.
- **Multi-Format Parsing**: Native `.ttml` (`js/ttml-parser.js`), `.lrc`, and plain-text lyrics with RTL language support (`js/is-rtl.js`, `js/arabic-metadata.js`).
- **Multi-Source Retrieval**: Automatic fallback across Apple Music TTML, Musixmatch, Genius (`js/genius-service.js`), LRCLIB, Netease, and community caches (`js/lyrics-cache-tools.js`).
- **Typography**: Uses the `SF Pro Display` and `SF Arabic` font suite from `yourLyrics` across the entire UI (`main/fonts/`).

### Audio, Library & Discovery
- **New Tab (Editorial Discovery)**: 1:1 Apple Music-style `New` tab featuring wide editorial hero cards, 4-row `Best New Songs` grids, and horizontal album/playlist shelves.
- **Local File Playback & Audio Decoding** (`js/audio-player.js`, `js/decode-audio.js`, `decode-audio.wasm`): Drag-and-drop local MP3, M4A, FLAC, and WAV files with metadata parsing (`js/metadata-parser.js`).
- **10-Band Graphic Equalizer** (`js/equalizer-presets.js`): Built-in Apple-style EQ presets (Acoustic, Bass Booster, Electronic, Vocal Booster, etc.).
- **Library & Profiles** (`js/library-manager.js`, `js/user-profile.js`, `js/stores.js`): Persistent favorites, recently added, pinned items, playlists, and custom themes.
- **Media Session Integration** (`js/media-session.js`): OS-level lock screen, media keys, and hardware playback controls.
- **Sandboxed Extensions** (`js/extensions.js`, `EXTENSION_GUIDE.md`): Modular plugin system with permission controls and example extensions in `extensions-examples/`.

### Embeds & Social Sharing (GitHub Pages)
- **Interactive Embed Player** (`embed.html`): Embeddable player supporting songs and albums:
  - Song embed: `https://trylyricsflow.com/embed/song/<slug>/<id>`
  - Album embed: `https://trylyricsflow.com/embed/album/<slug>/<id>`
- **Theme Support**: Append `?theme=light` or `?theme=dark` to customize the embed appearance.
- **Discord / OpenGraph Meta**: `index.html` and `embed.html` emit `twitter:card="player"` and `twitter:player` metadata for **songs** and **albums** (artist pages intentionally use standard summary cards, not player embeds).
- **GitHub Pages SPA Routing** (`404.html`, `js/router.js`): Clean deep-link routing for `/song/...`, `/album/...`, `/artist/...`, `/embed/...`, and `/@username` without requiring server-side rewrites.

---

## Project Structure

```text
player-core/
├── LICENSE                  # GNU AGPL-3.0 License
├── package.json             # Electron Forge + Vite desktop build scripts
├── forge.config.js          # Electron Forge packaging config
└── main/                    # Static Web App (deployed to GitHub Pages)
    ├── index.html           # Main SPA shell & sidebar layout
    ├── embed.html           # Standalone embeddable player
    ├── 404.html             # GitHub Pages SPA & /embed/ redirector
    ├── serve.json           # Local static server routing config
    ├── CNAME                # Custom domain (trylyricsflow.com)
    ├── decode-audio.wasm    # WebAssembly audio decoder
    ├── css/                 # Global, Apple Music, lyrics, player & upload styles
    ├── js/                  # Core player, lyrics engine, router, library & EQ modules
    ├── svg/ & icons/        # Vector UI icons
    ├── fonts/               # Typography assets
    ├── images/              # Branding, banners & preview media
    ├── vendor/              # Solarium Liquid Glass UI components
    ├── extensions-examples/ # Sample LyricsFlow plugins
    └── electron/            # Electron renderer integration
```

---

## Running Locally

### Web App (Static Server)
No build step is required for `main/`:

```bash
cd main
npx serve
```

Then open the local URL shown in your terminal (typically `http://localhost:3000`).

### Desktop (Electron App)
From the repository root (`player-core/`):

```bash
npm install
npm start
```

---

## Credits & Acknowledgements

- **[Spicy Lyrics](https://github.com/Spikerko/spicy-lyrics)** — Inspiration for synchronized lyrics concepts.
- **[AeroUI](https://nurislamaibekuly.github.io/aeroui/)** — Glassmorphic UI components and spring motion design.
- **Apple Developer Fonts** — San Francisco Pro typography (all rights reserved by Apple Inc.).

---

## License

Licensed under the **GNU Affero General Public License v3.0**. See [LICENSE](LICENSE) in the repository root for details.
