# LyricsFlow Rebuild Plan — TypeScript Rebuild using yourLyrics Foundation

## Overview
Rebuild LyricsFlow from scratch using yourLyrics as the codebase foundation, converting to TypeScript, creating an Apple Music-style UI. All yourLyrics code elements are credited to the original developer (nurislamaibekuly / ligma-team).

## Attribution
- Original yourLyrics codebase: **nurislamaibekuly** (GitHub: nurislamaibekuly/yourLyrics)
- Original developers: **nurislamaibekuly, Yaseen Abou'asy & LyricsFlow™** (per LICENSE)
- This rebuild uses yourLyrics as the codebase foundation with TypeScript conversion
- All yourLyrics-derived code retains original copyright/license

## Source Code Base
**Source:** `temp-lyricsflow/player-core/temp/yourLyrics-sourcecode/`
- Electron main process (CommonJS)
- Renderer (ES modules)
- Preload bridge (CommonJS)
- Native vendors (amlbg, loudness, media adapters)

## Target Architecture

### 1. Project Structure (TypeScript)
```
yourLyrics/
├── package.json
├── tsconfig.json
├── tsconfig.main.json
├── tsconfig.renderer.json
├── tsconfig.preload.json
├── electron-builder.yml
├── src/
│   ├── main/                    # Electron main process (TypeScript)
│   │   ├── index.ts
│   │   ├── window.ts
│   │   ├── ipc/
│   │   │   ├── lyrics.ts
│   │   │   ├── nowPlaying.ts
│   │   │   ├── animatedArt.ts
│   │   │   ├── window.ts
│   │   │   ├── theme.ts
│   │   │   ├── cache.ts
│   │   │   ├── theme.ts
│   │   │   ├── discord.ts
│   │   │   ├── updates.ts
│   │   │   └── cache.ts
│   │   ├── media/
│   │   │   ├── provider.ts
│   │   │   ├── macos.ts
│   │   │   ├── windows.ts
│   │   │   └── linux.ts
│   │   ├── lyrics/
│   │   │   ├── providers.ts
│   │   │   ├── cache.ts
│   │   │   └── search.ts
110:     │   │   ├── cache.ts
111:     │   │   └── search.ts
112:     │   ├── animatedArt.ts
113:     │   ├── discord.ts
114:     │   ├── updates.ts
115:     │   ├── loudness.ts
116:     │   └── logger.ts
│   │
│   ├── preload/
│   │   └── index.ts
│   │
│   ├── renderer/
│   │   ├── index.html
│   │   ├── main.ts
│   │   ├── styles/
│   │   │   ├── global.css
│   │   │   ├── variables.css
│   │   │   ├── lyrics.css
│   │   │   ├── player.css
│   │   │   ├── menu.css
│   │   │   ├── sheet.css
│   │   │   └── solarium.css
│   │   ├── components/
│   │   │   ├── LyricsView.ts
│   │   │   ├── PlayerColumn.ts
│   │   │   ├── TabBar.ts
│   │   │   ├── MenuView.ts
│   │   │   ├── SheetView.ts
│   │   │   ├── AlertView.ts
│   │   │   ├── SheetView.ts
│   │   │   ├── ArtworkBlur.ts
│   │   │   ├── FrostedLabels.ts
│   │   │   ├── MetadataMarquee.ts
│   │   │   ├── MetadataTransition.ts
│   │   │   ├── PlaybackControls.ts
│   │   │   ├── PlaybackClock.ts
│   │   │   ├── VolumeSlider.ts
│   │   │   ├── ProgressBar.ts
│   │   │   └── WindowControls.ts
│   │   ├── solarium/
│   │   │   ├── LiquidGlass.ts
│   │   │   ├── LiquidGlassView.ts
│   │   │   ├── Slider.ts
│   │   │   ├── Switch.ts
│   │   │   ├── TabBar.ts
│   │   │   ├── MenuView.ts
│   │   │   ├── SheetView.ts
│   │   │   ├── AlertView.ts
│   │   │   ├── UpdateView.ts
│   │   │   ├── LensView.ts
│   │   │   ├── EffectView.ts
│   │   │   ├── ContextMenu.ts
│   │   │   ├── MenuBlob.ts
│   │   │   ├── MenuMaterial.ts
│   │   │   ├── MenuMorph.ts
│   │   │   ├── GlassOptics.ts
│   │   │   ├── shaders.ts
│   │   │   └── shaderStages.ts
│   │   ├── utils/
│   │   │   ├── api.ts
│   │   │   ├── storage.ts
│   │   │   ├── dom.ts
│   │   │   └── math.ts
│   │   ├── hooks/
│   │   │   ├── useNowPlaying.ts
│   │   │   ├── useLyrics.ts
│   │   │   ├── useAnimatedArt.ts
│   │   │   ├── useSettings.ts
│   │   │   └── useWindow.ts
│   │   └── types/
│   │       ├── lyrics.ts
│   │       ├── track.ts
│   │       ├── settings.ts
│   │       └── window.ts
│   │
│   └── shared/
│       ├── types/
│       └── constants.ts
│
├── vendor/
│   ├── amlbg/ (port to TypeScript)
│   ├── loudness/ (port to TypeScript)
│   └── progressive-blur/ (port to TypeScript)
│
├── assets/
│   ├── icons/
│   ├── fonts/
│   └── fallback.png
│
└── scripts/
    ├── build.ts
    └── test.ts
```

## Phases

### Phase 1: Project Setup & Configuration (Week 1)
- [ ] Create new TypeScript project structure
- [ ] Set up tsconfig files (main, renderer, preload)
- [ ] Configure electron-builder for TypeScript
- [ ] Set up build scripts with esbuild
- [ ] Configure ESLint/Prettier
- [ ] Set up path aliases

### Phase 2: Core Main Process (Week 1-2)
- [ ] Port main/index.ts (window creation, app lifecycle)
- [ ] Port window management (styles, controls, state)
- [ ] Port IPC handlers (lyrics, now-playing, animated-art, window, theme, cache, updates, discord)
- [ ] Port media providers (macOS, Windows, Linux)
- [ ] Port lyrics providers (lrclib, Flow, Apple, etc.)
- [ ] Port lyrics caching (file-based, versioned)
- [ ] Port animated art fetching
- [ ] Port Discord RPC
- [ ] Port auto-updater
- [ ] Port loudness (native module integration)
- [ ] Port window style controller (macOS/Windows/Linux)

### Phase 3: Preload Bridge (Week 2)
- [ ] Port preload bridge with contextBridge
- [ ] Define TypeScript interfaces for all exposed APIs
- [ ] Context isolation + proper typing

### Phase 4: Renderer Core & Types (Week 2-3)
- [ ] Define shared TypeScript types (track, lyrics, settings, window)
- [ ] Create API client for main process communication
- [ ] Create React-like component system (vanilla TS)
- [ ] Port state management (settings, now-playing, lyrics)
- [ ] Port settings persistence

### Phase 5: UI Components - Core (Week 3-4)
- [ ] LyricsView (port from lyrics.js - the core karaoke engine)
- [ ] PlayerColumn (artwork, metadata, controls)
- [ ] TabBar (Solarium LiquidGlassTabBar)
- [ ] PlaybackControls (play/pause, skip, shuffle, repeat)
- [ ] PlaybackClock (precise timing)
- [ ] ProgressBar (elastic slider)
- [ ] VolumeSlider (liquid glass)
- [ ] MetadataMarquee (scrolling text)
- [ ] FrostedLabels (glass text rendering)
- [ ] ArtworkBlur (blur background)
- [ ] MetadataTransition (iOS-style flip)

### Phase 6: UI Components - Overlays (Week 4)
- [ ] MenuView (iOS 18-style dropdown)
- [ ] SheetView (iOS 18-style modal)
- [ ] AlertView (liquid glass alerts)
- [ ] SheetView (modal sheets)
- [ ] AlertView (alerts/confirms)
- [ ] UpdateView (software update card)

### Phase 7: Solarium Liquid Glass (Week 4-5)
- [ ] Port LiquidGlass (core shader engine)
- [ ] Port LiquidGlassView
- [ ] Port Slider
- [ ] Port Switch
- [ ] Port TabBar
- [ ] Port MenuView
- [ ] Port SheetView
- [ ] Port AlertView
- [ ] Port UpdateView
- [ ] Port LensView
- [ ] Port EffectView
- [ ] Port ContextMenu
- [ ] Port MenuBlob/Material/Morph
- [ ] Port GlassOptics
- [ ] Port Shaders

### Phase 8: Vendor Ports (Week 5)
- [ ] amlbg (Apple Music animated backdrop) - TypeScript
- [ ] loudness - TypeScript wrapper for native module
- [ ] progressive-blur - TypeScript
- [ ] Media adapters (native modules)

### Phase 9: Apple Music-Style UI (Week 5-6)
- [ ] Global CSS variables (colors, spacing, typography)
- [ ] SF Pro font integration
- [ ] Liquid glass materials
- [ ] Animations (spring, transitions)
- [ ] Responsive layouts (macOS, iPadOS, iOS)
- [ ] Window controls (hover-reveal traffic lights)
- [ ] Dark/Light/System theme

### Phase 10: Homepage & Preview Player (Week 6)
- [ ] Apple Music-style landing page
- [ ] Preview player (embed mode)
- [ ] Search/browse UI
- [ ] Library view
- [ ] Playlist management

### Phase 11: Settings & Polish (Week 6-7)
- [ ] Settings UI (liquid glass sheets)
- [ ] Developer mode
- [ ] Keyboard shortcuts
- [ ] Accessibility
- [ ] Performance optimization

### Phase 11: Build, Test & Package (Week 7)
- [ ] TypeScript compilation
- [ ] Electron-builder config
- [ ] Code signing / notarization setup
- [ ] Smoke tests
- [ ] Release automation

## API Endpoints to Port

### Lyrics Providers
1. **lrclib.net** - Primary open source
2. **api.trylyricsflow.com** - Community lyrics
3. **Apple Music** (via iTunes Search API)
4. **Better Lyrics** - api.betterlyrics.org
8. **Paxsenix** - lyrics.paxsenix.org
9. **Liriqo** - api.liriqo-alfarrizi.my.id
10. **amll** - GitHub raw lyrics DB
11. **Local file** (LRC, TTML, QRC)

### Animated Art
- `https://api.trylyricsflow.com/animatedart?album={id}&aspect={square|tall}`

### Now Playing Sources
- macOS: MediaRemote
- Windows: SMTC (System Media Transport Controls)
- Linux: MPRIS

### Loudness
- macOS: loudness-tap (CoreAudio tap)
- Windows: windows-loudness (WASAPI loopback)
- Linux: loudness-common (PipeWire/PulseAudio)

## Rebranding Checklist
- [ ] App name: "yourLyrics"
- [ ] Bundle ID: `com.yourlyrics.app`
- [ ] Product name: "yourLyrics"
- [ ] Icons (macOS .icns, Windows .ico, Linux .png)
- [ ] App name in UI
- [ ] Window titles
- [ ] About dialog
- [ ] Discord RPC client ID
- [ ] Update server (GitHub releases)
- [ ] Privacy policy / Legal

## Testing Strategy
- Unit tests for lyrics parsing/matching
- Integration tests for IPC
- Visual regression for UI components
- Playback clock accuracy
- Lyrics sync accuracy
- Cross-platform testing (macOS, Windows, Linux)

## Timeline Estimate: 7-8 weeks

## Immediate Next Steps
1. Create new TypeScript project structure
2. Set up build system (esbuild + electron-builder)
3. Start porting main process (index.ts)
4. Set up renderer entry point with component system
5. Port LyricsView first (core feature)