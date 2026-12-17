---
name: ios27-design-language
description: Enforces Apple's iOS 27 Liquid Glass design principles, layout tokens, and fluid motion rules for AI-assisted interface development.
---

# iOS 27 Design Language (Liquid Glass & Fluid Motion)

## 1. Core Principles & Philosophy
Every screen must feel calm, confident, native, and inevitable. Prioritize clarity and user agency over trendy UI gimmicks.
* **Direct Manipulation:** Interface animations must be fully interruptible and track 1:1 with user pointer input.
* **Physical Motion:** Always use spring curves over fixed durations. Default spring damping is 1.0 (approx. 0.8 for momentum-based transitions). Hand off velocity exponentially during drag-to-dismiss states.
* **Instant Response:** Highlight interactive elements instantly on pointer-down (touch start) rather than waiting for touch release/click.

## 2. iOS 27 Liquid Glass Tokens
iOS 27 introduces a system-wide transparency pass, updating static blur effects into dynamic variables. Apply these canonical CSS/SwiftUI-mapped tokens:

| Token / Attribute | iOS 27 Spec & Usage |
| :--- | :--- |
| `--ios27-glass-transparency` | System-wide variable driven by user personalization slider (ultra-clear to fully tinted). |
| `--ios27-glass-edge-*` | A micro-darkened accent outline separating glass layers from background noise. |
| `--ios27-glass-specular-*` | Brighter specular lighting acting as a realistic lit rim instead of a flat sheen. |
| `.ios27-toolbar-uniform` | A consolidated uniform bar style when content scrolls cleanly underneath. |
| `.ios27-sidebar` | Edge-to-edge structural blocks with reinstated full-color system iconography. |

## 3. Typography & Spacing
* **Scale:** Use SF Pro with size-specific tracking and inversely scaled leading. Always respect Dynamic Type and AX title sizes.
* **Layout Grid:** Build strictly on an 8pt layout grid, maintaining clear structural hierarchy with distinct `--ios27-space-*` padding tiers.
* **Layered Icons:** iOS 27 replaces gyroscopic shimmer with deep multi-layered glass artwork assets mapped into background, middle, and foreground slots.

## 4. Absolute Avoid List
* ❌ Over-designed custom elements or rigid Tailwind/generic template aesthetics.
* ❌ Uniform `.body` fonts or completely flat backdrops devoid of depth cues.
* ❌ Heavy non-standard gradients, neon color themes, or harsh structural borders.
* ❌ Artificially added latency, debounces, or non-native interaction delays.
