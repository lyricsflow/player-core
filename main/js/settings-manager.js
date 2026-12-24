/**
 * LyricsFlow — Settings Manager
 * Manages the application settings state and persistence.
 */

export const LYRICS_SOURCE_PROVIDER_DEFINITIONS = {
  lfcommunity: {
    label: "LyricsFlow Community",
    description: "Lyrics contributed and synced by our Discord community.",
    id: "lfcommunity"
  },
  lyricsplus: {
    label: "LyricsPlus",
    description: "High-quality database with community support.",
    id: "lyricsplus"
  },
  apple: {
    label: "Apple Music",
    description: "Premium animated and time-synced lyrics.",
    id: "apple"
  },
  betterlyrics: {
    label: "Better Lyrics",
    description: "High accuracy syllable and line-synced lyrics provider.",
    id: "betterlyrics"
  },
  musixmatch: {
    label: "Musixmatch",
    description: "Extensive database with word-sync support.",
    id: "musixmatch"
  },
  netease: {
    label: "NetEase Cloud Music",
    description: "Great for regional and international tracks.",
    id: "netease"
  },
  lrclib: {
    label: "LRCLIB",
    description: "Simple, open-source synced lyrics community.",
    id: "lrclib"
  },
  genius: {
    label: "Genius",
    description: "Unsynced crowd-sourced meanings and lyrics.",
    id: "genius"
  }
};

export const DEFAULT_LYRICS_SOURCE_ORDER = ["lyricsflow", "custom", "apple", "betterlyrics", "lyricsplus", "musixmatch", "lrclib", "netease"];



class SettingsManager {
  constructor() {
    this.defaults = {
      viewControlsPosition: "Top",
      lockedMediaBox: false,
      settingsOnTop: true,
      lyricsRenderer: "LyricsFlow",
      simpleLyricsMode: false,
      amlAnimation: true,
      minimalLyricsMode: false,
      syllableRendering: "Default", // Default, Merge Words
      staticBackground: false,
      staticBackgroundType: "Auto",
      hide_npv_bg: false,
      coverArtAnimation: true,
      rightAlignLyrics: false,
      lineBlur: true,
      amlLyricsAnimations: true,
      spicyLyricsAnimation: false,
      customFontEnabled: false,
      customFont: "",
      lyricsSourceOrder: [...DEFAULT_LYRICS_SOURCE_ORDER],
      disabledLyricsSources: [],
      musixmatchToken: "",
      ignoreMusixmatchWordSync: true,
      prioritizeAppleMusicQuality: true,
      language: "en-US",
      memeFormat: "Off", // Off, Gibberish, Weeb
      releaseYearPosition: "After Artist", // Off, Before Artist, After Artist
      videoExportOrientation: "Vertical", // Vertical, Horizontal
      videoExportResolution: "1080p", // 720p, 1080p
      forceWordSync: false,
      trimSyllableSpaces: true,
      showRomanized: false,
      showSongwriters: true,
      hideLyricsProvider: false,
      themePreset: "Aero Dark", // Aero Dark, Aero Glass / Tint, OLED Black, Dynamic Vibrant
      liquidGlassMode: "Full (All Buttons & Elements)", // Off (No Glass), Semi (Dropdowns & Elements), Full (All Buttons & Elements)
      audioQuality: "Lossless (ALAC)", // Lossless (ALAC), Dolby Atmos / Spatial, High Quality (AAC 256k)
      dolbyAtmos: false,
      spatialHrtf: false,
      energyMatchedCrossfade: true,
      airPodsIcon: false,
      bluetoothDeviceName: "AirPods Pro",
      eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      crossfadeDuration: 0,
      gaplessPlayback: true,
      loudnessNormalization: false,
      profanityFilter: false,
      deviceViewMode: "Auto", // Auto, Desktop, iOS, iPadOS, tvOS
      smoothPageTransitions: true,
      hardwareAccelerationHack: true,
      discordRpc: true,
      developerMode: false,
      ttmlMakerMode: false,
      playbackOffset: 0
    };

    this.settings = { ...this.defaults };
    this.load();
  }

  load() {
    const saved = localStorage.getItem("lyricsflow_settings");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        let migrated = false;

        // ── General Settings Migration ──
        // Start from defaults, overlay saved values on top.
        // This automatically fills in any NEW keys the user doesn't have yet.
        for (const key of Object.keys(this.defaults)) {
          if (!(key in parsed)) {
            migrated = true; // A new default key was missing from saved data
          }
        }
        this.settings = { ...this.defaults, ...parsed };

        // ── Lyrics Provider Migration ──
        // Inject any new providers into the user's saved source order
        this.defaults.lyricsSourceOrder.forEach(provider => {
          if (!this.settings.lyricsSourceOrder.includes(provider)) {
            if (provider === "apple") {
              this.settings.lyricsSourceOrder.unshift(provider);
            } else {
              this.settings.lyricsSourceOrder.push(provider);
            }
            migrated = true;
          }
        });

        // Remove 'apple' from disabled list if it was previously disabled
        // (it was marked unavailable before, users may have it force-disabled)
        if (Array.isArray(this.settings.disabledLyricsSources)) {
          const appleIdx = this.settings.disabledLyricsSources.indexOf("apple");
          if (appleIdx !== -1) {
            this.settings.disabledLyricsSources.splice(appleIdx, 1);
            migrated = true;
          }
        }

        // Persist the migration so new defaults are saved for next time
        if (migrated) {
          localStorage.setItem("lyricsflow_settings", JSON.stringify(this.settings));
        }
      } catch (e) {
        console.error("Failed to parse settings", e);
      }
    }
  }

  save() {
    localStorage.setItem("lyricsflow_settings", JSON.stringify(this.settings));
    this.apply();
  }

  get(key) {
    return this.settings[key] ?? this.defaults[key];
  }

  set(key, value) {
    this.settings[key] = value;
    if (key === 'spicyLyricsAnimation' && value === true) {
      this.settings.amlLyricsAnimations = false;
      this.settings.amlAnimation = false;
    } else if (key === 'amlLyricsAnimations' && value === true) {
      this.settings.spicyLyricsAnimation = false;
    }
    this.save();
  }

  apply() {
    const root = document.documentElement;
    const body = document.body;

    // Custom Font handling
    const existingLink = document.getElementById("lyricsflow-custom-font-link");
    if (this.settings.customFontEnabled && this.settings.customFont) {
      if (this.settings.customFont.startsWith("http")) {
        // It's a URL (Google Fonts, etc.)
        if (!existingLink || existingLink.href !== this.settings.customFont) {
          if (existingLink) existingLink.remove();
          const link = document.createElement("link");
          link.id = "lyricsflow-custom-font-link";
          link.rel = "stylesheet";
          link.href = this.settings.customFont;
          document.head.appendChild(link);
        }

        // Try to extract family name from Google Fonts URL
        let family = this.settings.customFont;
        try {
          const url = new URL(this.settings.customFont);
          const f = url.searchParams.get("family");
          if (f) family = f.split(":")[0].replace(/\+/g, " ");
        } catch (e) { }

        root.style.setProperty("--lyricsflow-custom-font", `"${family}"`);
        body.style.fontFamily = `var(--lyricsflow-custom-font), 'Inter', sans-serif`;
      } else {
        // It's a local font name
        if (existingLink) existingLink.remove();
        root.style.setProperty("--lyricsflow-custom-font", `"${this.settings.customFont}"`);
        body.style.fontFamily = `var(--lyricsflow-custom-font), 'Inter', sans-serif`;
      }
    } else {
      if (existingLink) existingLink.remove();
      root.style.removeProperty("--lyricsflow-custom-font");
      body.style.fontFamily = "";
    }

    // Alignment
    if (this.settings.rightAlignLyrics) {
      root.classList.add("lf-right-aligned");
    } else {
      root.classList.remove("lf-right-aligned");
    }

    // Minimal Mode
    if (this.settings.minimalLyricsMode) {
      body.classList.add("lf-minimal-mode");
    } else {
      body.classList.remove("lf-minimal-mode");
    }

    // Hardware Acceleration Hack
    if (this.settings.hardwareAccelerationHack) {
      root.classList.add("lf-hw-accel");
    } else {
      root.classList.remove("lf-hw-accel");
    }

    // Spicy Lyrics Animation Mode
    if (this.settings.spicyLyricsAnimation) {
      body.classList.add("is-spicy-lyrics");
      root.classList.add("is-spicy-lyrics");
    } else {
      body.classList.remove("is-spicy-lyrics");
      root.classList.remove("is-spicy-lyrics");
    }

    // Theme Preset
    if (this.settings.themePreset) {
      const themeSlug = this.settings.themePreset.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      root.setAttribute("data-theme", themeSlug);
      document.body.setAttribute("data-theme", themeSlug);
    }

    // Audio Quality Badge Indicator Hook
    if (this.settings.audioQuality) {
      root.setAttribute("data-audio-quality", this.settings.audioQuality);
    }

    // Background Visibility
    const dynamicBg = document.getElementById("dynamic-bg");
    if (dynamicBg) {
      dynamicBg.style.display = this.settings.hide_npv_bg ? "none" : "block";
    }

    // Device View Mode (Auto / Desktop / iOS / iPadOS / tvOS)
    const viewMode = this.settings.deviceViewMode || "Auto";
    root.setAttribute("data-device-view", viewMode.toLowerCase());
    if (this._lastDeviceViewMode !== viewMode) {
      const animate = this._lastDeviceViewMode !== undefined;
      this._lastDeviceViewMode = viewMode;
      const styleMap = {
        Auto: "macos",
        Desktop: "macos",
        iOS: "ios",
        iPadOS: "ipados",
        tvOS: "tvos"
      };
      const electronApi = window.lyricsflow || window.wave;
      if (electronApi && !electronApi.isWeb && typeof electronApi.setUiStyle === "function") {
        electronApi.setUiStyle(styleMap[viewMode] || "macos", { animate }).catch(() => { });
      }
    }
    const playerIframe = document.getElementById("player-drawer-iframe");
    if (playerIframe?.contentWindow) {
      try {
        playerIframe.contentWindow.postMessage({ action: "setDeviceViewMode", mode: viewMode }, "*");
      } catch (_) { }
    }

    // Audio Engine Settings
    const applyToPlayer = (p) => {
      if (!p) return;
      if (Array.isArray(this.settings.eqGains)) {
        this.settings.eqGains.forEach((g, i) => p.setEQGain?.(i, g));
      }
      p.crossfadeDuration = this.settings.crossfadeDuration ?? 0;
      p.gaplessPlayback = this.settings.gaplessPlayback !== false;
      p.setLoudnessNormalization?.(Boolean(this.settings.loudnessNormalization), -14);
    };
    applyToPlayer(window.lyricsflowPlayer);
    try { applyToPlayer(playerIframe?.contentWindow?.lyricsflowPlayer); } catch (_) { }

    // Dispatch event for other modules (e.g., animated-art.js)
    window.dispatchEvent(new CustomEvent("lyricsflow-settings-changed", { detail: this.settings }));
  }
}

export const settingsManager = new SettingsManager();
window.lyricsflowSettings = settingsManager; // Global access for debugging