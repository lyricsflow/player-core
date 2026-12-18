import { animateSpring, clamp, prefersReducedMotion } from './spring.js';
import { LiquidGlassView } from './glass-view.js';
import { LiquidGlass } from './liquid-glass.js';
import { createMenuMaterial } from './menu-material.js';

/**
 * Semantic iOS 27 optical defaults ported from Glasmio's NavigationGlassMaterial.kt.
 */
export const GLASMIO_NAVIGATION_MATERIAL = Object.freeze({
  regularSmall: Object.freeze({ frostRadius: 5, shadowRadius: 4, shadowOffsetY: 8, lightIntensity: 0.25 }),
  regularMedium: Object.freeze({ frostRadius: 5, shadowRadius: 24, shadowOffsetY: 8, lightIntensity: 0.25 }),
  regularLarge: Object.freeze({ frostRadius: 5, shadowRadius: 24, shadowOffsetY: 8, lightIntensity: 0.25 }),
  clear: Object.freeze({ frostRadius: 0.75, shadowRadius: 0, shadowOffsetY: 8, lightIntensity: 0.4 }),
});

/**
 * Ported from Glasmio's NavigationGlassGeometry.kt: navigationGlassGeometryProfile().
 */
export function navigationGlassGeometryProfile(minimumDimension = 58, material = 'regular') {
  const extent = Number.isFinite(minimumDimension) && minimumDimension > 0 ? minimumDimension : 50;
  const captureScale = clamp(50 / extent, 0.25, 0.5);
  if (material === 'clear') {
    return {
      blurRadius: 0.75,
      innerHeight: 18,
      innerAmount: 32.5,
      outerHeight: 6.25,
      outerAmount: 10,
      captureScale,
      mainBlurDistance0: -extent * 0.5,
      mainBlurAlpha0: 1,
      mainBlurAlpha1: 0.5,
    };
  }
  const sizeProgress = clamp((extent - 64) / 96, 0, 1);
  return {
    blurRadius: 5,
    innerHeight: Math.min(extent * 0.25, 20),
    innerAmount: Math.min(extent * 0.5, 60),
    outerHeight: Math.max(16, extent * 0.2),
    outerAmount: Math.max(16, extent * 0.25),
    captureScale,
    mainBlurDistance0: -extent * 0.5,
    mainBlurAlpha0: 0.8 * sizeProgress,
    mainBlurAlpha1: 0.4 * sizeProgress,
  };
}

/**
 * Exact Solarium WebGL2 LiquidGlass material matching lyrics-pill.is-solarium-glass
 * (createMenuMaterial('regular') with qtOptics: false and edge_opacity: 0),
 * with optional clear variant from Glasmio's NavigationGlassMaterial.
 */
export function createGlasmioTabBarMaterial(variant = 'regular', forceTheme = null, { isLens = false, isLifted = false } = {}) {
  const isClear = variant === 'clear';
  const baseMaterial = createMenuMaterial(isClear ? 'clear' : 'regular');
  const material = Object.assign(Object.create(Object.getPrototypeOf(baseMaterial)), baseMaterial);
  const resolveTint = baseMaterial.resolveTint.bind(baseMaterial);
  const resolveTone = baseMaterial.resolveBackdropTone.bind(baseMaterial);
  const resolveOptics = baseMaterial.resolveOptics.bind(baseMaterial);

  if (isLens && isLifted) {
    // Lifted / dragged magnifying lens: built on LiquidGlass.lens() so the capture
    // stays full-resolution with zero frost/blur in the center and crisp chromatic
    // aberration + refraction around the curved edges over the tab icons.
    const lensBase = LiquidGlass.lens();
    const lensMat = Object.assign(Object.create(Object.getPrototypeOf(lensBase)), lensBase);
    lensMat.backgroundTextureSizeCoefficient = 1.0;
    lensMat.backgroundTextureScaleCoefficient = 1.0;
    lensMat.backgroundTextureBlurRadius = 0;
    lensMat.resolveOptics = (_systemDark, geometry) => {
      const baseOpts = lensBase.resolveOptics(false, geometry) || {};
      return {
        ...baseOpts,
        bg_useFrost: 0,
        bg_blurRadius: 0,
        bg_blurFillEnabled: 0,
        bg_blurFillBlurRadius: 0,
        bg_blurAlpha: [0, 0, 0, 0],
        bg_faceOpacity: 0.06,
        bg_innerRefractionAmount: -22,
        bg_innerRefractionInverseHeight: 1 / 14,
        bg_outerRefractionAmount: 14,
        bg_outerRefractionInverseHeight: 1 / 12,
        bg_hasOuterRefraction: 1,
        bg_refractionThreshold0: -1,
        bg_refractionThreshold1: 0,
        bg_refractionOpacity: 0.85,
        bg_hasChromaticAberration: 1,
        bg_aberrationAmount: 1.25,
        bg_inverseAberrationHeight: 1 / 14,
        bg_aberrationDirection: [1, 0.25],
        hl_groupOpacity: 0.9,
        edge_opacity: 0,
      };
    };
    lensMat.resolveTint = () => [1, 1, 1, 0.01];
    return lensMat;
  }

  material.resolveOptics = (systemDark, geometry) => {
    const isDark = forceTheme ? forceTheme === 'dark' : systemDark;
    const opts = resolveOptics(isDark, { ...geometry, qtOptics: false });
    if (isLens) {
      return {
        ...opts,
        bg_hasChromaticAberration: 1,
        bg_aberrationAmount: 0.35,
        hl_effectiveGroupGain: isDark ? 1.5 : 1.3,
        edge_opacity: 0,
      };
    }
    return {
      ...opts,
      edge_opacity: 0,
    };
  };
  material.resolveBackdropTone = (systemDark) => resolveTone(forceTheme ? forceTheme === 'dark' : systemDark);
  material.resolveTint = (systemDark) => resolveTint(forceTheme ? forceTheme === 'dark' : systemDark);
  return material;
}

/**
 * Geometry tokens ported from Glasmio's GlassBottomBar.kt & GlasmioTabBar.kt.
 */
export const GLASMIO_TAB_BAR_DEFAULTS = Object.freeze({
  portraitHeight: 58,
  horizontalHeight: 44,
  compactSize: 44,
  contentInset: 4,
  indicatorHeightHorizontal: 36,
  actionWidth: 54,
});

function easeOutQuad(t) {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) * (1 - u);
}

/**
 * Ported from Glasmio's navigationPlatterPressScale().
 * Gives the outer glass capsule a subtle lift/puff while pressing or dragging.
 */
function platterPressScale(width, height, pressProgress) {
  const longDim = Math.max(width, height, 1);
  const shortDim = Math.min(width, height, 1);
  // Matches Glasmio GlassBottomBar.kt navigationPlatterPressScale (16pt lift)
  const liftPts = longDim < 120
    ? 16
    : 16 - 10 * clamp((shortDim - 44) / 116, 0, 1);
  return 1 + (liftPts / longDim) * clamp(pressProgress, 0, 1);
}

/**
 * Solarium LiquidGlassTabBar
 *
 * Full web port of Glasmio's GlasmioNavigationBar / GlasmioTabBar:
 * - Portrait (stacked icon + label, 58px) and Horizontal (inline, 44px) styles
 * - Regular & Clear iOS 27 optical glass materials (with optional WebGL2 LiquidGlassView)
 * - Spring-animated floating Liquid Glass indicator lens with velocity stretch/squish
 * - Pointer drag-to-scrub with touchAnchor, platter rubber-band drift, and press puff
 * - InteractiveHighlight specular sheen tracking the lens / pointer
 * - Compact capsule-to-circle morph (setCompact)
 * - Optional standalone circular Search glass button (split-search)
 * - Full RTL, reduced-motion, reduced-transparency, and keyboard tablist support
 */
export class LiquidGlassTabBar {
  constructor(options = {}) {
    const {
      items = [],
      selectedKey = null,
      style = 'portrait', // 'portrait' | 'horizontal'
      theme = 'dark',     // 'dark' | 'light'
      material = 'regular', // 'regular' | 'clear'
      accent = null,
      compact = false,
      reducedTransparency = false,
      searchButton = null, // { key?, label?, icon?, onClick? }
      source = null,       // optional canvas/video source for WebGL2 LiquidGlassView
      sourceBounds = null,
      onCapture = null,    // optional (context, bounds) backdrop capture callback (e.g. capturePreviewBackdrop)
      adaptiveInk = false, // disabled by default to prevent black/white flicker; uses app theme ink
      onSelect = null,
      onReselect = null,
      onExpand = null,
    } = options;

    this.items = [];
    this.selectedKey = selectedKey;
    this.style = style === 'horizontal' ? 'horizontal' : 'portrait';
    this.theme = theme === 'light' ? 'light' : 'dark';
    this.material = material === 'clear' ? 'clear' : 'regular';
    this.compact = Boolean(compact);
    this.reducedTransparency = Boolean(reducedTransparency);
    this._source = source;
    this._sourceBounds = sourceBounds;
    this._onCapture = onCapture;
    this.adaptiveInk = Boolean(adaptiveInk);
    this._sampledInk = this.theme === 'light' ? 'dark' : 'light';
    this._sampledSearchInk = this._sampledInk;
    this._lastSampleAt = 0;
    this._lumaCanvas = null;
    this._lumaCtx = null;
    this.onSelect = onSelect;
    this.onReselect = onReselect;
    this.onExpand = onExpand;

    // Motion state
    this._lensX = 0;
    this._lensWidth = 0;
    this._targetX = 0;
    this._targetWidth = 0;
    this._lensScaleX = 1;
    this._lensScaleY = 1;
    this._lifted = false;
    this._dragging = false;
    this._pointerId = null;
    this._pressedIndex = -1;
    this._hoveredIndex = -1;
    this._touchAnchor = 0;
    this._dragStartX = 0;
    this._lastMoveX = 0;
    this._lastMoveTime = 0;
    this._velocityX = 0;
    this._moved = false;
    this._cancelLensSpring = null;
    this._cancelPlatterSpring = null;
    this._cancelHighlightSpring = null;
    this._platterDx = 0;
    this._pressScale = 1;
    this._hasMeasured = false;
    this._buttons = [];

    // Build DOM
    this.element = document.createElement('div');
    this.element.className = 'solarium-tabbar-shell';
    this.element.dataset.style = this.style;
    this.element.dataset.theme = this.theme;
    this.element.dataset.material = this.material;
    if (this.reducedTransparency) this.element.dataset.reducedTransparency = 'true';
    if (accent) this.element.style.setProperty('--st-accent', accent);

    this.bar = document.createElement('div');
    this.bar.className = 'solarium-tabbar';
    if (this.compact) {
      this.bar.classList.add('is-compact');
      this.element.classList.add('is-compact');
    }

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'solarium-tabbar__backdrop';

    this.glassView = null;
    this.searchGlassView = null;
    this.lensGlassView = null;

    this.rimEl = document.createElement('div');
    this.rimEl.className = 'solarium-tabbar__rim';

    this.highlightEl = document.createElement('div');
    this.highlightEl.className = 'solarium-tabbar__highlight';

    this.lensEl = document.createElement('div');
    this.lensEl.className = 'solarium-tabbar__lens';

    this.itemsEl = document.createElement('div');
    this.itemsEl.className = 'solarium-tabbar__items';
    this.itemsEl.setAttribute('role', 'tablist');

    this.bar.append(this.backdropEl, this.rimEl, this.highlightEl, this.lensEl, this.itemsEl);
    this.element.append(this.bar);
    if ((this._source || this._onCapture) && !this.reducedTransparency) {
      this._mountBarGlass();
      this._mountLensGlass();
    }

    this.searchEl = null;
    this._searchConfig = null;
    if (searchButton) {
      this._mountSearchButton(searchButton);
    }

    this.setItems(items, selectedKey ?? (items[0]?.key ?? null));
    this._bindEvents();

    this._resizeObserver = new ResizeObserver(() => {
      if (!this._dragging) this.layout(false);
      this.requestGlassDraw();
    });
    this._resizeObserver.observe(this.bar);
  }

  _mountBarGlass() {
    if (this.glassView || (!this._source && !this._onCapture)) return;
    try {
      const h = this.style === 'horizontal' ? GLASMIO_TAB_BAR_DEFAULTS.horizontalHeight : GLASMIO_TAB_BAR_DEFAULTS.portraitHeight;
      this.glassView = new LiquidGlassView(
        createGlasmioTabBarMaterial(this.material, this.theme),
        {
          source: this._source,
          sourceBounds: this._sourceBounds,
          onCapture: this._onCapture,
          cornerRadius: Math.round(h / 2),
          pressInflate: 0,
          interactive: false,
        },
      );
      this.glassView.element.classList.add('solarium-tabbar__webgl');
      Object.assign(this.glassView.element.style, {
        position: 'absolute',
        inset: '0',
        zIndex: '0',
        pointerEvents: 'none',
      });
      this.glassView.element.setAttribute('aria-hidden', 'true');
      this.bar.prepend(this.glassView.element);
      this.bar.dataset.glass = 'webgl';
      this.bar.classList.add('is-solarium-glass');
    } catch {
      this.glassView = null;
    }
  }

  _captureLensBackdrop(ctx, bounds) {
    // 1. Draw the outer bar's rendered WebGL2 frosted glass (if available) or page backdrop
    const barCanvas = this.glassView?.element?.querySelector?.('canvas') || (this.glassView?.element?.tagName === 'CANVAS' ? this.glassView.element : null);
    if (this._onCapture) {
      this._onCapture(ctx, bounds);
    }
    if (barCanvas && barCanvas.width > 0 && barCanvas.height > 0) {
      const br = this.bar.getBoundingClientRect();
      if (br.width > 0 && br.height > 0) {
        try {
          ctx.drawImage(barCanvas, br.left, br.top, br.width, br.height);
        } catch { /* ignore */ }
      }
    }
    // 2. When lifted over the tabs, paint the SVG icons & labels into the capture
    //    so Solarium's WebGL2 lens refracts and applies chromatic aberration to them!
    if (!this._lifted) return;
    if (!this._svgPathCache) this._svgPathCache = new WeakMap();
    const isHorizontal = this.style === 'horizontal';
    ctx.save();
    ctx.filter = 'none';
    for (const btn of this._buttons) {
      const cs = getComputedStyle(btn);
      const color = cs.color || '#ffffff';
      const iconEl = btn.querySelector('.solarium-tabbar__icon svg');
      if (iconEl) {
        const ir = iconEl.getBoundingClientRect();
        if (ir.width > 0 && ir.height > 0) {
          let cached = this._svgPathCache.get(iconEl);
          if (!cached) {
            const vb = (iconEl.getAttribute('viewBox') || '0 0 24 24').split(/[\s,]+/).map(Number);
            const paths = Array.from(iconEl.querySelectorAll('path')).map((p) => {
              const d = p.getAttribute('d');
              return d ? new Path2D(d) : null;
            }).filter(Boolean);
            cached = { vb: vb.length === 4 ? vb : [0, 0, 24, 24], paths };
            this._svgPathCache.set(iconEl, cached);
          }
          const [vx, vy, vw, vh] = cached.vb;
          ctx.save();
          ctx.translate(ir.left, ir.top);
          ctx.scale(ir.width / Math.max(vw, 1), ir.height / Math.max(vh, 1));
          ctx.translate(-vx, -vy);
          ctx.fillStyle = color;
          for (const p2d of cached.paths) ctx.fill(p2d);
          ctx.restore();
        }
      }
      const labelEl = btn.querySelector('.solarium-tabbar__label');
      if (labelEl && labelEl.textContent) {
        const lr = labelEl.getBoundingClientRect();
        if (lr.width > 0 && lr.height > 0) {
          const lcs = getComputedStyle(labelEl);
          ctx.save();
          ctx.fillStyle = color;
          ctx.font = `${lcs.fontWeight || '500'} ${isHorizontal ? '13px' : '10px'} ${lcs.fontFamily || 'sans-serif'}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(labelEl.textContent, lr.left + lr.width / 2, lr.top + lr.height / 2);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  _setLensLifted(lifted) {
    const next = Boolean(lifted);
    if (this._lifted === next) return;
    this._lifted = next;
    this.lensEl.classList.toggle('is-lifted', next);
    if (this.lensGlassView) {
      this.lensGlassView.liquidGlass = createGlasmioTabBarMaterial(this.material, this.theme, {
        isLens: true,
        isLifted: next,
      });
      this.lensGlassView.requestDraw();
    }
  }

  _mountLensGlass() {
    if (!this.lensEl || this.lensGlassView || (!this._source && !this._onCapture) || this.reducedTransparency) return;
    try {
      const h = (this.style === 'horizontal' ? GLASMIO_TAB_BAR_DEFAULTS.horizontalHeight : GLASMIO_TAB_BAR_DEFAULTS.portraitHeight) - GLASMIO_TAB_BAR_DEFAULTS.contentInset * 2;
      this.lensGlassView = new LiquidGlassView(
        createGlasmioTabBarMaterial(this.material, this.theme, { isLens: true, isLifted: false }),
        {
          source: this._source,
          sourceBounds: this._sourceBounds,
          onCapture: (ctx, bounds) => this._captureLensBackdrop(ctx, bounds),
          cornerRadius: Math.round(h / 2),
          pressInflate: 0,
          interactive: false,
        },
      );
      this.lensGlassView.element.classList.add('solarium-tabbar__lens-glass');
      Object.assign(this.lensGlassView.element.style, {
        position: 'absolute',
        inset: '0',
        borderRadius: '999px',
        zIndex: '0',
        pointerEvents: 'none',
      });
      this.lensGlassView.element.setAttribute('aria-hidden', 'true');
      this.lensEl.prepend(this.lensGlassView.element);
      this.lensEl.dataset.glass = 'webgl';
      this.lensEl.classList.add('is-solarium-glass');
    } catch {
      this.lensGlassView = null;
    }
  }

  _mountSearchGlass() {
    if (!this.searchEl || this.searchGlassView || (!this._source && !this._onCapture) || this.reducedTransparency) return;
    try {
      const h = this.style === 'horizontal' ? GLASMIO_TAB_BAR_DEFAULTS.horizontalHeight : GLASMIO_TAB_BAR_DEFAULTS.portraitHeight;
      this.searchGlassView = new LiquidGlassView(
        createGlasmioTabBarMaterial(this.material, this.theme),
        {
          source: this._source,
          sourceBounds: this._sourceBounds,
          onCapture: this._onCapture,
          cornerRadius: Math.round(h / 2),
          interactive: true,
          pressTransformTarget: this.searchEl,
          pressScaleAmount: 0.16,
          pressTranslateAmount: 6.0,
        },
      );
      Object.assign(this.searchGlassView.element.style, {
        position: 'absolute',
        inset: '0',
        zIndex: '0',
        pointerEvents: 'none',
      });
      this.searchGlassView.element.setAttribute('aria-hidden', 'true');
      this.searchEl.prepend(this.searchGlassView.element);
      this.searchEl.dataset.glass = 'webgl';
      this.searchEl.classList.add('is-solarium-glass');
    } catch {
      this.searchGlassView = null;
    }
  }

  _updateGlassRadius(view, height) {
    const r = Math.round(height / 2);
    if (typeof view.setCornerRadius === 'function') view.setCornerRadius(r);
    else view.cornerRadius = r;
  }

  _sampleElementLuminance(el, currentInk) {
    if (!this.adaptiveInk || !el) return currentInk;
    if (!this._onCapture && !this._source) return currentInk;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return currentInk;
    try {
      if (!this._lumaCanvas) {
        this._lumaCanvas = document.createElement('canvas');
        this._lumaCanvas.width = 12;
        this._lumaCanvas.height = 4;
        this._lumaCtx = this._lumaCanvas.getContext('2d', { willReadFrequently: true });
      }
      const ctx = this._lumaCtx;
      if (!ctx) return currentInk;
      const cw = this._lumaCanvas.width;
      const ch = this._lumaCanvas.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      if (this._onCapture) {
        ctx.scale(cw / r.width, ch / r.height);
        ctx.translate(-r.left, -r.top);
        this._onCapture(ctx, {
          captureLeft: r.left,
          captureTop: r.top,
          captureWidth: r.width,
          captureHeight: r.height,
        });
      } else if (this._source) {
        ctx.drawImage(this._source, 0, 0, cw, ch);
      }
      ctx.restore();
      const data = ctx.getImageData(0, 0, cw, ch).data;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255;
        if (a < 0.05) continue;
        // Relative luminance (Rec. 709)
        sum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
        count += 1;
      }
      if (count === 0) return currentInk;
      const luma = sum / count;
      // Glasmio-style hysteresis to prevent flicker while scrolling
      if (currentInk === 'light' && luma > 0.62) return 'dark';
      if (currentInk === 'dark' && luma < 0.46) return 'light';
      return currentInk;
    } catch {
      return currentInk;
    }
  }

  _updateAdaptiveInk() {
    if (!this.adaptiveInk || this._dragging || this._lifted) return;
    const now = performance.now();
    if (now - this._lastSampleAt < 180) return;
    this._lastSampleAt = now;

    const nextBarInk = this._sampleElementLuminance(this.bar, this._sampledInk);
    if (nextBarInk !== this._sampledInk) {
      this._sampledInk = nextBarInk;
      this.bar.dataset.ink = nextBarInk;
    }
    if (this.searchEl) {
      const nextSearchInk = this._sampleElementLuminance(this.searchEl, this._sampledSearchInk);
      if (nextSearchInk !== this._sampledSearchInk) {
        this._sampledSearchInk = nextSearchInk;
        this.searchEl.dataset.ink = nextSearchInk;
      }
    }
  }

  requestGlassDraw() {
    if (document.hidden) return;
    this._updateAdaptiveInk();
    if (this.glassView) {
      const r = this.bar.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        this._updateGlassRadius(this.glassView, r.height);
        this.glassView.requestDraw();
      }
    }
    if (this.lensGlassView && this.lensEl && !this.compact) {
      const lr = this.lensEl.getBoundingClientRect();
      if (lr.width > 0 && lr.height > 0) {
        this._updateGlassRadius(this.lensGlassView, lr.height);
        this.lensGlassView.requestDraw();
      }
    }
    if (this.searchGlassView && this.searchEl) {
      const sr = this.searchEl.getBoundingClientRect();
      if (sr.width > 0 && sr.height > 0) {
        this._updateGlassRadius(this.searchGlassView, sr.height);
        this.searchGlassView.requestDraw();
      }
    }
  }

  _mountSearchButton(cfg) {
    this._searchConfig = cfg;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'solarium-tabbar-search';
    btn.setAttribute('aria-label', cfg.label || 'Search');
    btn.title = cfg.label || 'Search';
    if (cfg.id) btn.id = cfg.id;
    if (cfg.key != null) btn.dataset.page = String(cfg.key);
    btn.innerHTML = cfg.icon || `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-opacity=".95" d="M17.979 18.553c.476 0 .813-.366.813-.835a.8.8 0 0 0-.235-.586l-3.45-3.457a5.6 5.6 0 0 0 1.158-3.413c0-3.098-2.535-5.633-5.633-5.633C7.542 4.63 5 7.156 5 10.262c0 3.098 2.534 5.632 5.632 5.632a5.6 5.6 0 0 0 3.274-1.055l3.472 3.472a.84.84 0 0 0 .6.242m-7.347-3.875c-2.417 0-4.416-2-4.416-4.416s2-4.417 4.416-4.417 4.417 2 4.417 4.417-2 4.416-4.417 4.416"/></svg>`;
    this._bindSearchPhysics(btn, cfg);
    this.searchEl = btn;
    this.element.append(btn);
    this._mountSearchGlass();
  }

  _bindSearchPhysics(btn, cfg) {
    let pid = null;
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;
    let scale = 1;
    let moved = false;
    let cancelSpring = null;

    const apply = () => {
      btn.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      if (this.searchGlassView) this.searchGlassView.requestDraw();
    };

    const animateTo = (tx, ty, ts, duration = 0.42, damping = 0.56) => {
      cancelSpring?.();
      const fx = dx, fy = dy, fs = scale;
      cancelSpring = animateSpring({
        duration,
        damping,
        onFrame: (p) => {
          dx = fx + (tx - fx) * p;
          dy = fy + (ty - fy) * p;
          scale = fs + (ts - fs) * p;
          apply();
        },
        onDone: () => {
          dx = tx; dy = ty; scale = ts;
          apply();
          cancelSpring = null;
        },
      });
    };

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.isPrimary === false) return;
      pid = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      moved = false;
      try { btn.setPointerCapture(pid); } catch { /* ignore */ }
      animateTo(0, 0, 1.18, 0.26, 0.62);
    });

    btn.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const rx = e.clientX - startX;
      const ry = e.clientY - startY;
      if (Math.hypot(rx, ry) > 10) moved = true;
      cancelSpring?.();
      cancelSpring = null;
      // Rubber-band pull (max ~14px in any direction)
      dx = 14 * Math.tanh(rx / 42);
      dy = 14 * Math.tanh(ry / 42);
      scale = 1.18 + Math.min(Math.hypot(rx, ry) / 400, 0.06);
      apply();
    });

    const finish = (e, cancelled) => {
      if (e.pointerId !== pid) return;
      try { if (btn.hasPointerCapture(pid)) btn.releasePointerCapture(pid); } catch { /* ignore */ }
      pid = null;
      animateTo(0, 0, 1, 0.44, 0.55);
      if (!cancelled && !moved) {
        cfg.onClick?.();
      }
    };

    btn.addEventListener('pointerup', (e) => finish(e, false));
    btn.addEventListener('pointercancel', (e) => finish(e, true));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        cfg.onClick?.();
      }
    });
  }

  setItems(items, selectedKey = this.selectedKey) {
    this.items = Array.isArray(items) ? items : [];
    this.itemsEl.innerHTML = '';
    this._buttons = this.items.map((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'solarium-tabbar__item';
      if (item.className) btn.className += ` ${item.className}`;
      if (item.id) btn.id = item.id;
      btn.dataset.key = String(item.key);
      btn.dataset.index = String(idx);
      if (item.dataset) {
        Object.entries(item.dataset).forEach(([k, v]) => { btn.dataset[k] = v; });
      }
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-label', item.contentDescription || item.label || String(item.key));
      btn.title = item.label || String(item.key);

      const iconWrap = document.createElement('span');
      iconWrap.className = 'solarium-tabbar__icon';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = item.icon || '';

      const labelEl = document.createElement('span');
      labelEl.className = 'solarium-tabbar__label';
      if (item.i18nKey) labelEl.dataset.i18n = item.i18nKey;
      labelEl.textContent = item.label || '';

      btn.append(iconWrap, labelEl);

      if (item.badge != null && item.badge !== '' && item.badge !== 0) {
        const badge = document.createElement('span');
        badge.className = 'solarium-tabbar__badge';
        badge.textContent = String(item.badge);
        btn.append(badge);
      }

      btn.addEventListener('keydown', (e) => this._handleKeyDown(e, idx));
      this.itemsEl.append(btn);
      return btn;
    });

    this.setSelectedKey(selectedKey, false);
    requestAnimationFrame(() => this.layout(false));
  }

  _isRtl() {
    return getComputedStyle(this.element).direction === 'rtl';
  }

  _indexOfKey(key) {
    return this.items.findIndex((it) => it.key === key);
  }

  setSelectedKey(key, animate = true) {
    this.selectedKey = key;
    const activeIdx = this._indexOfKey(key);
    this._buttons.forEach((btn, idx) => {
      const selected = idx === activeIdx;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected || (activeIdx === -1 && idx === 0) ? 0 : -1;
      btn.classList.toggle('am-mob-active', selected);
      btn.classList.toggle('is-selected', selected);
    });

    if (this.searchEl && this._searchConfig?.key != null) {
      const searchActive = key === this._searchConfig.key;
      this.searchEl.classList.toggle('is-active', searchActive);
      this.searchEl.setAttribute('aria-selected', searchActive ? 'true' : 'false');
    }

    if (activeIdx === -1) {
      this.lensEl.style.opacity = '0';
    } else if (!this.compact) {
      this.lensEl.style.opacity = '1';
      this.layout(animate);
    }
  }

  setStyle(style) {
    this.style = style === 'horizontal' ? 'horizontal' : 'portrait';
    this.element.dataset.style = this.style;
    requestAnimationFrame(() => this.layout(false));
  }

  setTheme(theme) {
    this.theme = theme === 'light' ? 'light' : 'dark';
    this.element.dataset.theme = this.theme;
    const fallbackInk = this.theme === 'light' ? 'dark' : 'light';
    this._sampledInk = fallbackInk;
    this._sampledSearchInk = fallbackInk;
    this.bar.dataset.ink = fallbackInk;
    if (this.searchEl) this.searchEl.dataset.ink = fallbackInk;
    this._lastSampleAt = 0;
    this._refreshGlassMaterial();
  }

  setMaterial(material) {
    this.material = material === 'clear' ? 'clear' : 'regular';
    this.element.dataset.material = this.material;
    this._refreshGlassMaterial();
  }

  _refreshGlassMaterial() {
    if (this.glassView) {
      this.glassView.liquidGlass = createGlasmioTabBarMaterial(this.material, this.theme);
    }
    if (this.lensGlassView) {
      this.lensGlassView.liquidGlass = createGlasmioTabBarMaterial(this.material, this.theme, { isLens: true, isLifted: this._lifted });
    }
    if (this.searchGlassView) {
      this.searchGlassView.liquidGlass = createGlasmioTabBarMaterial(this.material, this.theme);
    }
    requestAnimationFrame(() => this.requestGlassDraw());
  }

  setAccent(color) {
    if (color) this.element.style.setProperty('--st-accent', color);
    else this.element.style.removeProperty('--st-accent');
  }

  setCompact(compact) {
    const next = Boolean(compact);
    if (this.compact === next) return;
    this.compact = next;
    this.bar.classList.toggle('is-compact', next);
    this.element.classList.toggle('is-compact', next);
    if (!next) {
      requestAnimationFrame(() => {
        if (this._indexOfKey(this.selectedKey) !== -1) this.lensEl.style.opacity = '1';
        this.layout(false);
      });
    } else {
      this.lensEl.style.opacity = '0';
    }
  }

  setReducedTransparency(enabled) {
    this.reducedTransparency = Boolean(enabled);
    if (this.reducedTransparency) this.element.dataset.reducedTransparency = 'true';
    else delete this.element.dataset.reducedTransparency;
  }

  _measureSlot(index) {
    const btn = this._buttons[index];
    if (!btn) return null;
    const trackRect = this.itemsEl.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (trackRect.width <= 0 || btnRect.width <= 0) return null;
    return {
      x: btnRect.left - trackRect.left,
      width: btnRect.width,
      trackWidth: trackRect.width,
    };
  }

  layout(animate = true) {
    const idx = this._indexOfKey(this.selectedKey);
    if (idx === -1 || this.compact) return;
    const slot = this._measureSlot(idx);
    if (!slot) return;
    const shouldAnimate = animate && this._hasMeasured && !prefersReducedMotion();
    this._hasMeasured = true;
    this._moveLens(slot.x, slot.width, shouldAnimate, 1, 1);
  }

  _applyLensTransform() {
    this.lensEl.style.width = `${Math.max(1, this._lensWidth).toFixed(2)}px`;
    this.lensEl.style.transform = `translate3d(${this._lensX.toFixed(2)}px, 0, 0) scale(${this._lensScaleX.toFixed(4)}, ${this._lensScaleY.toFixed(4)})`;
    const inset = GLASMIO_TAB_BAR_DEFAULTS.contentInset;
    const cx = inset + this._lensX + this._lensWidth / 2;
    this.bar.style.setProperty('--st-highlight-x', `${cx.toFixed(1)}px`);
    if (this.lensGlassView && !this.compact) {
      const lr = this.lensEl.getBoundingClientRect();
      if (lr.width > 0 && lr.height > 0) {
        this._updateGlassRadius(this.lensGlassView, lr.height);
        this.lensGlassView.requestDraw();
      }
    }
  }

  _applyPlatterTransform() {
    this.bar.style.setProperty('--st-platter-dx', `${this._platterDx.toFixed(2)}px`);
    this.bar.style.setProperty('--st-press-scale', this._pressScale.toFixed(4));
  }

  _moveLens(targetX, targetWidth, animate = true, scaleX = 1, scaleY = 1) {
    this._cancelLensSpring?.();
    this._cancelLensSpring = null;
    this._targetX = targetX;
    this._targetWidth = targetWidth;

    if (!animate) {
      this._lensX = targetX;
      this._lensWidth = targetWidth;
      this._lensScaleX = scaleX;
      this._lensScaleY = scaleY;
      this._applyLensTransform();
      return;
    }

    const fromX = this._lensX;
    const fromW = this._lensWidth;
    const fromSX = this._lensScaleX;
    const fromSY = this._lensScaleY;

    this._cancelLensSpring = animateSpring({
      duration: 0.44,
      damping: 0.72,
      onFrame: (p) => {
        this._lensX = fromX + (targetX - fromX) * p;
        this._lensWidth = fromW + (targetWidth - fromW) * p;
        this._lensScaleX = fromSX + (scaleX - fromSX) * p;
        this._lensScaleY = fromSY + (scaleY - fromSY) * p;
        this._applyLensTransform();
      },
      onDone: () => {
        this._lensX = targetX;
        this._lensWidth = targetWidth;
        this._lensScaleX = scaleX;
        this._lensScaleY = scaleY;
        this._applyLensTransform();
        this._cancelLensSpring = null;
      },
    });
  }

  _setHoveredIndex(idx) {
    if (this._hoveredIndex === idx) return;
    this._hoveredIndex = idx;
    this._buttons.forEach((btn, i) => {
      btn.classList.toggle('is-hovered-lens', i === idx);
    });
  }

  _indexAtClientX(clientX) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this._buttons.length; i += 1) {
      const r = this._buttons[i].getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const d = Math.abs(clientX - cx);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  _setPlatterState(pressed, dx = 0, animate = true) {
    this._cancelPlatterSpring?.();
    this._cancelPlatterSpring = null;
    const rect = this.bar.getBoundingClientRect();
    const targetScale = pressed ? platterPressScale(rect.width || 300, rect.height || 58, 1) : 1;
    this.bar.style.setProperty('--st-highlight-alpha', pressed ? '1' : '0');

    if (!animate || prefersReducedMotion()) {
      this._pressScale = targetScale;
      this._platterDx = dx;
      this._applyPlatterTransform();
      return;
    }

    const fromScale = this._pressScale;
    const fromDx = this._platterDx;
    this._cancelPlatterSpring = animateSpring({
      duration: pressed ? 0.28 : 0.4,
      damping: pressed ? 0.65 : 0.6,
      onFrame: (p) => {
        this._pressScale = fromScale + (targetScale - fromScale) * p;
        this._platterDx = fromDx + (dx - fromDx) * p;
        this._applyPlatterTransform();
      },
      onDone: () => {
        this._pressScale = targetScale;
        this._platterDx = dx;
        this._applyPlatterTransform();
        this._cancelPlatterSpring = null;
      },
    });
  }

  _handleKeyDown(e, idx) {
    if (this.items.length === 0) return;
    const rtl = this._isRtl();
    let next = null;
    if (e.key === 'ArrowRight') next = (idx + (rtl ? -1 : 1) + this.items.length) % this.items.length;
    else if (e.key === 'ArrowLeft') next = (idx + (rtl ? 1 : -1) + this.items.length) % this.items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = this.items.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this._commitSelection(idx, true);
      return;
    }
    if (next !== null) {
      e.preventDefault();
      this._buttons[next]?.focus();
      this._commitSelection(next, false);
    }
  }

  _commitSelection(index, isTap) {
    const item = this.items[index];
    if (!item) return;
    if (this.compact) {
      this.onExpand?.();
      return;
    }
    const prevKey = this.selectedKey;
    this.setSelectedKey(item.key, true);
    if (item.key !== prevKey) {
      this.onSelect?.(item.key, item, index);
    } else if (isTap) {
      this.onReselect?.(item.key, item, index);
    }
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      if (e.button !== 0 || e.isPrimary === false || this.items.length === 0) return;
      this._pointerId = e.pointerId;
      this._dragging = true;
      this._moved = false;
      this._dragStartX = e.clientX;
      this._lastMoveX = e.clientX;
      this._lastMoveTime = performance.now();
      this._velocityX = 0;

      try { this.bar.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this._setPlatterState(true, 0, true);

      if (this.compact) return;

      const idx = this._indexAtClientX(e.clientX);
      this._pressedIndex = idx;
      const slot = this._measureSlot(idx);
      if (slot) {
        const trackRect = this.itemsEl.getBoundingClientRect();
        const localX = e.clientX - trackRect.left;
        const center = slot.x + slot.width / 2;
        this._touchAnchor = clamp((localX - center) / Math.max(slot.width, 1), -0.5, 0.5);
        this.lensEl.style.opacity = '1';
        this._setLensLifted(true);
        this._setHoveredIndex(idx);
        // Glasmio-style big outward lens expansion on grab (with chromatic aberration over icons)
        this._moveLens(slot.x, slot.width, true, 1.26, 1.38);
      }
    };

    this._onPointerMove = (e) => {
      if (!this._dragging || e.pointerId !== this._pointerId) return;
      const dxTotal = e.clientX - this._dragStartX;
      if (Math.abs(dxTotal) > 4) this._moved = true;

      const barRect = this.bar.getBoundingClientRect();
      const frac = clamp(dxTotal / Math.max(barRect.width, 1), -1, 1);
      const drift = GLASMIO_TAB_BAR_DEFAULTS.contentInset * Math.sign(frac) * easeOutQuad(Math.abs(frac));
      this._platterDx = drift;
      this._applyPlatterTransform();

      if (this.compact) return;

      const now = performance.now();
      const dt = Math.max(now - this._lastMoveTime, 4);
      const instantVel = (e.clientX - this._lastMoveX) / dt; // px/ms
      this._velocityX = this._velocityX * 0.6 + instantVel * 0.4;
      this._lastMoveX = e.clientX;
      this._lastMoveTime = now;

      const idx = this._indexAtClientX(e.clientX);
      const slot = this._measureSlot(idx);
      const firstSlot = this._measureSlot(0);
      const lastSlot = this._measureSlot(this.items.length - 1);
      if (!slot || !firstSlot || !lastSlot) return;

      const trackRect = this.itemsEl.getBoundingClientRect();
      const localX = e.clientX - trackRect.left;
      const desiredCenter = localX - this._touchAnchor * slot.width;
      const minCenter = firstSlot.x + firstSlot.width / 2;
      const maxCenter = lastSlot.x + lastSlot.width / 2;
      const clampedCenter = clamp(desiredCenter, Math.min(minCenter, maxCenter), Math.max(minCenter, maxCenter));

      // Glasmio-style big outward zoom + velocity-driven liquid stretch/squish
      const speed = Math.min(Math.abs(this._velocityX), 2.4);
      const stretchX = 1.28 + speed * 0.12;
      const squishY = 1.36 - speed * 0.05;

      this._setHoveredIndex(idx);
      this._cancelLensSpring?.();
      this._cancelLensSpring = null;
      this._lensWidth = slot.width;
      this._lensX = clampedCenter - slot.width / 2;
      this._lensScaleX = stretchX;
      this._lensScaleY = squishY;
      this._applyLensTransform();
    };

    this._finishDrag = (e, cancelled = false) => {
      if (!this._dragging || e.pointerId !== this._pointerId) return;
      const pid = this._pointerId;
      this._dragging = false;
      this._pointerId = null;
      try {
        if (this.bar.hasPointerCapture(pid)) this.bar.releasePointerCapture(pid);
      } catch { /* ignore */ }

      this._setLensLifted(false);
      this._setHoveredIndex(-1);
      this._setPlatterState(false, 0, true);

      if (this.compact) {
        if (!cancelled) this.onExpand?.();
        return;
      }

      if (cancelled) {
        this.layout(true);
        return;
      }

      const targetIdx = this._moved ? this._indexAtClientX(e.clientX) : this._pressedIndex;
      const safeIdx = clamp(targetIdx, 0, this.items.length - 1);
      const slot = this._measureSlot(safeIdx);
      if (slot) this._moveLens(slot.x, slot.width, true, 1, 1);
      this._commitSelection(safeIdx, !this._moved);
    };

    this._onPointerUp = (e) => this._finishDrag(e, false);
    this._onPointerCancel = (e) => this._finishDrag(e, true);

    this.bar.addEventListener('pointerdown', this._onPointerDown);
    this.bar.addEventListener('pointermove', this._onPointerMove);
    this.bar.addEventListener('pointerup', this._onPointerUp);
    this.bar.addEventListener('pointercancel', this._onPointerCancel);
  }

  appendTo(parent) {
    parent.append(this.element);
    requestAnimationFrame(() => {
      this.layout(false);
      this.requestGlassDraw();
    });
    return this;
  }

  destroy() {
    this._cancelLensSpring?.();
    this._cancelPlatterSpring?.();
    this._resizeObserver?.disconnect();
    this.bar.removeEventListener('pointerdown', this._onPointerDown);
    this.bar.removeEventListener('pointermove', this._onPointerMove);
    this.bar.removeEventListener('pointerup', this._onPointerUp);
    this.bar.removeEventListener('pointercancel', this._onPointerCancel);
    (this.glassView?.dispose ?? this.glassView?.destroy)?.call(this.glassView);
    (this.searchGlassView?.dispose ?? this.searchGlassView?.destroy)?.call(this.searchGlassView);
    (this.lensGlassView?.dispose ?? this.lensGlassView?.destroy)?.call(this.lensGlassView);
    this.element.remove();
  }
}

export { LiquidGlassTabBar as TabBar };
