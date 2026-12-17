---
name: frontend-design
description: Production frontend design standards based on Anthropic's frontend-design and Apple Music design principles. Enforces accessible keyboard navigation (Tab/Shift+Tab, Arrow keys, Enter/Space), WCAG AAA color contrast ratios, responsive layouts, frosted glass vibrancy, typography hierarchies, ARIA live regions, zero dark patterns, and refined aesthetic craftsmanship.
---

# Production Frontend Design Standards

High-end UI engineering principles for building elegant, accessible, responsive desktop and web interfaces following Apple Music design foundations.

## 1. Visual Hierarchy & Materials

- **Translucent Depth & Vibrancy**:
  - Use layered frosted backdrops (`backdrop-filter: blur(28px) saturate(180%)`) with subtle 1px translucent borders (`rgba(255, 255, 255, 0.08)` in dark mode, `rgba(0, 0, 0, 0.06)` in light mode).
  - Never use harsh pure black (`#000000`) for surfaces; use deep slate grays (`#121214`, `#1C1C1E`) to allow shadows and depth to breathe.
- **Dynamic Color Palettes**:
  - Base accent colors on brand identities (LyricsFlow red `#FA2D48` / `#FF3B30`).
  - All text must satisfy WCAG AAA standards: minimum 7:1 contrast ratio for body text, 4.5:1 for large headers.

## 2. Keyboard Navigation & Accessibility (A11y)

- **Focus Rings**:
  - Never set `outline: none` without providing an explicit, beautiful custom focus indicator.
  - Recommended Apple-style focus ring:
    ```css
    :focus-visible {
      outline: 2px solid rgba(255, 59, 48, 0.85);
      outline-offset: 2px;
      border-radius: 6px;
    }
    ```
- **Keyboard Shortcuts & Flow**:
  - Full keyboard accessibility: interactive elements must respond to `Enter` and `Space`.
  - Lists and menus must support directional `ArrowUp` / `ArrowDown` navigation.
  - Modals and popovers must trap focus while open and close on `Escape`.
- **Screen Readers**:
  - Provide meaningful `aria-label` attributes on icon-only buttons (Play, Next, Shuffle, Star).
  - Use `aria-live="polite"` on current track metadata regions to announce song transitions smoothly.

## 3. Honest UX & Zero Dark Patterns

- **Zero Deceptive Patterns**:
  - No hidden fees, fake review counts, false scarcity timers, or pre-checked opt-ins.
  - Single-click, unburdened "Reject All" cookie and telemetry options that leave core playback completely functional.
  - Clean, transparent data deletion and account cancellation flows.

## 4. Typography & Layout Precision

- **Optical Sizing & Line-Heights**:
  - Use variable font axes (`Inter`, SF-style geometric sans) with tuned optical sizing.
  - Tight tracking on large titles (`letter-spacing: -0.02em`) and relaxed line-height on readable copy (`line-height: 1.55`).
  - Smooth fluid scaling using CSS `clamp()` to ensure clean layouts from mini-player to ultra-wide displays.

