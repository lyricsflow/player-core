
### Added

- **Line Fade Transition:** Smoothly fade between active and inactive lyric lines. Enabled by default; switch it off for instant opacity changes. Supports both line-timed and word-timed lyrics and respects Reduce Motion.
- **Enhanced Line Contrast:** Keep yourLyrics’ stronger dimming with 85% active and 17.5% inactive opacity. Enabled by default; switch it off for Music.app’s player values of 100% active and 40% inactive. Both new settings save between launches and return to their enabled defaults when settings are reset.

### Improved

- **Music.app-style word emphasis:** Refined character stagger, scale, lift, and glow timing to match Music.app’s spring behavior, including smoother emphasis release and syllable deglow.
- **Pronunciation alignment:** Align pronunciation directly beneath individual words on supported word-timed lines, including TTML pronunciation with different token counts. Arabic and other RTL lyrics retain pronunciation beneath each wrapped visual line.

### Fixed

- **Swapped pronunciation:** Preserve original lyrics and timing when swapping pronunciation with lyrics, and keep annotation requests tied to the original text.
- **Arabic typography:** Apply the SF Arabic fallback consistently and improve pronunciation spacing and wrapping.
- **Browser artwork:** Correct catalog cover fallback handling so browser-provided artwork no longer prevents the fallback cover from appearing.
- **Windows and Linux volume:** Read and control system volume through the platform audio backends, including mute handling. Prevent volume polling from fighting slider input, refresh on focus and visibility changes, and handle Liquid Glass slider changes consistently.
- **Windows helper builds:** Normalize the build environment’s PATH to improve Visual Studio compiler discovery.

### Removed

- **Spicy Lyrics:** Removed the provider integration, its dedicated parser, and its in-app provider and Discord links.

### Contributors

- Thanks to yxqo41 for the fixes merged in [#3](https://github.com/nurislamaibekuly/yourLyrics/pull/3).
