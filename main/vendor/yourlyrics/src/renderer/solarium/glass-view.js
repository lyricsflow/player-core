import { LiquidGlass } from './liquid-glass.js';
import { LiquidGlassRenderer } from './renderer.js';
import { clamp, prefersReducedMotion } from './spring.js';

const THEME_QUERY = window.matchMedia('(prefers-color-scheme: dark)');

// Rounding a device-pixel size keeps the canvas backing store from drifting
// half a pixel away from the CSS box, which shows up as a one-pixel transparent
// seam along the glass edge.
function devicePixels(cssPixels) {
  return Math.max(1, Math.round(cssPixels * (window.devicePixelRatio || 1)));
}

function makeMenuSpring(value, target, response, zeta) {
  const r = Math.max(response, 0.001);
  const z = clamp(zeta, 0, 2);
  const omega = (2 * Math.PI) / r;
  return {
    value,
    target,
    velocity: 0,
    response: r,
    zeta: z,
    stiffness: omega * omega,
    damping: 2 * z * omega,
    elapsed: 0,
    x0: value,
    v0: 0,
  };
}

function retargetMenuSpring(s, target, response, zeta) {
  const r = Math.max(response, 0.001);
  const z = clamp(zeta, 0, 2);
  if (s.target === target && Math.abs(s.response - r) <= 1e-6 && Math.abs(s.zeta - z) <= 1e-6) {
    return;
  }
  const omega = (2 * Math.PI) / r;
  s.target = target;
  s.response = r;
  s.zeta = z;
  s.stiffness = omega * omega;
  s.damping = 2 * z * omega;
  s.elapsed = 0;
  s.x0 = s.value;
  s.v0 = s.velocity;
}

function snapMenuSpring(s, val) {
  s.value = val;
  s.target = val;
  s.velocity = 0;
  s.x0 = val;
  s.v0 = 0;
  s.elapsed = 0;
}

function stepMenuSpring(s, dt) {
  if (dt <= 0) return;
  s.elapsed += dt;
  const t = s.elapsed;
  const dx0 = s.x0 - s.target;
  if (s.zeta < 1 - 1e-6) {
    const gamma = s.damping * 0.5;
    const wd = 0.5 * Math.sqrt(Math.max(0, 4 * s.stiffness - s.damping * s.damping));
    const a = dx0;
    const b = wd > 1e-6 ? (s.v0 + gamma * dx0) / wd : 0;
    const decay = Math.exp(-gamma * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    s.value = s.target + decay * (a * cos + b * sin);
    s.velocity = decay * ((b * wd - gamma * a) * cos - (a * wd + gamma * b) * sin);
  } else {
    const w0 = Math.sqrt(s.stiffness);
    const decay = Math.exp(-w0 * t);
    const a = dx0;
    const b = s.v0 + w0 * dx0;
    s.value = s.target + decay * (a + b * t);
    s.velocity = decay * (b - w0 * (a + b * t));
  }
}

function isMenuSpringSettled(s, posEps = 0.01, velEps = 0.02) {
  return Math.abs(s.target - s.value) <= posEps && Math.abs(s.velocity) <= velEps;
}

export class LiquidGlassView {
  constructor(liquidGlass = LiquidGlass.regular(), options = {}) {
    this.liquidGlass = liquidGlass;
    this.frames = [];
    this.touchPoint = null;
    this.interactive = options.interactive ?? liquidGlass.interactive ?? false;
    this.autoCapture = options.autoCapture !== false;
    this.shapeMergeSmoothness = options.shapeMergeSmoothness
      ?? liquidGlass.uniforms.shapeMergeSmoothness
      // The Swift view overwrites whatever the material says with 0.2.
      ?? 0.2;

    this.source = options.source ?? null;
    this.sourceBounds = options.sourceBounds ?? null;
    this.onCapture = options.onCapture ?? null;
    // Controls add their own track layers here. The page's drawable cannot
    // contain DOM-painted tracks, and the thumb must not capture itself.
    this.backgroundLayers = options.backgroundLayers ?? [];
    this.captureUntil = 0;
    this.rasterSize = null;
    this.captureRasterSize = null;
    this.fixedViewBounds = options.fixedViewBounds ?? null;
    this.staticCapture = options.staticCapture ?? false;
    this._capturedOnce = false;
    this.pressProgress = 0;
    this._pressVelocity = 0;
    this._pressTarget = 0;
    this._pressLastTime = 0;
    this._pressAnimating = false;
    this.pressStretch = [0, 0];
    this._stretchVelocity = [0, 0];
    this._stretchTarget = [0, 0];
    this.pressInflate = options.pressInflate ?? 0;
    this.pressTransformTarget = options.pressTransformTarget ?? null;
    this.pressScaleAmount = options.pressScaleAmount ?? 0.055;
    this.pressTranslateAmount = options.pressTranslateAmount ?? 7.0;
    this.pressGrowPx = options.pressGrowPx ?? 8.0;
    this.pressGlowScale = options.pressGlowScale ?? 1.0;
    this.crossSquash = options.crossSquash ?? 1.4;
    this.glassAppearance = options.glassAppearance ?? 0.5;
    this.glassOpacity = options.glassOpacity ?? 1.0;
    this.menuTouchPhysics = options.menuTouchPhysics ?? false;
    this.menuAnchorY = options.menuAnchorY ?? 0.0;
    this.touchBoundsOffset = options.touchBoundsOffset ?? [0, 0];
    this.touchBoundsSize = options.touchBoundsSize ?? [0, 0];
    this._menuTouch = null;
    this._menuScaleX = 1.0;
    this._menuScaleY = 1.0;
    this._menuTx = 0.0;
    this._menuTy = 0.0;
    this._menuDragOrigin = [0, 0];
    this._pressTransform = { tx: 0, ty: 0, scaleX: 1, scaleY: 1 };
    this._interactiveRect = null;
    this._interactiveOrigin = null;
    this.disposed = false;

    this.element = document.createElement('div');
    // The outer box must not clip. The thumb and lens materials paint a drop
    // shadow outside their pill, and an `overflow: hidden` ancestor cuts it off
    // along the edges it overhangs. Only the surface itself is clipped.
    Object.assign(this.element.style, {
      position: 'relative',
      overflow: 'visible',
      pointerEvents: 'none',
    });

    this.surface = document.createElement('div');
    Object.assign(this.surface.style, {
      position: 'absolute',
      inset: '0',
      overflow: 'hidden',
      pointerEvents: 'none',
    });
    this.element.append(this.surface);

    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, {
      display: 'block',
      width: '100%',
      height: '100%',
    });
    this.surface.append(this.canvas);

    this._restoredParentClass = null;
    this._onContextLost = (event) => {
      event.preventDefault();
      if (this.frameHandle) {
        cancelAnimationFrame(this.frameHandle);
        this.frameHandle = 0;
      }
      this.renderer = null;
      this.canvas.style.visibility = 'hidden';
      this.element.dataset.solariumFallback = 'true';
      const parent = this.element.parentElement;
      if (parent && parent.classList.contains('is-solarium-glass')) {
        parent.classList.remove('is-solarium-glass');
        this._restoredParentClass = parent;
      }
    };
    this._onContextRestored = () => {
      if (this.disposed) return;
      try {
        this.renderer = new LiquidGlassRenderer(this.canvas);
        this.canvas.style.visibility = '';
        delete this.element.dataset.solariumFallback;
        if (this._restoredParentClass?.isConnected) {
          this._restoredParentClass.classList.add('is-solarium-glass');
        }
        this._restoredParentClass = null;
        this._capturedOnce = false;
        this.requestDraw();
      } catch (err) {
        console.warn('[solarium] Failed to restore WebGL2 context, keeping CSS fallback:', err);
      }
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this.captureCanvas = document.createElement('canvas');
    this.captureContext = this.captureCanvas.getContext('2d');

    this.renderer = null;
    if (LiquidGlassRenderer.isSupported()) {
      try {
        this.renderer = new LiquidGlassRenderer(this.canvas);
      } catch (err) {
        console.warn('[solarium] LiquidGlassRenderer init failed, using CSS glass fallback:', err);
        this.element.dataset.solariumFallback = 'true';
      }
    } else {
      // No WebGL2: the shell stays in the layout so callers do not have to
      // special-case it, and nothing is painted inside it.
      this.element.dataset.solariumFallback = 'true';
    }

    this.shadow = null;
    if (liquidGlass.shadowOverlay) {
      this.createShadowOverlay();
    }

    this.cornerRadius = options.cornerRadius ?? 0;
    if (this.cornerRadius) {
      this.setCornerRadius(this.cornerRadius);
    }

    this._interactivePress = false;
    if (this.interactive) {
      this._bindInteractive();
    }

    this.frameHandle = 0;
  }

  // UIGlassEffect.isInteractive: a press held inside the view's bounds feeds
  // the material a touch point. The element itself never receives pointer
  // events, so the press is watched on the document and the move/up pair only
  // exists for the duration of the touch.
  _bindInteractive() {
    if (this._interactiveBound) return;
    this._interactiveBound = true;
    this._onInteractiveDown = event => {
      if (event.button !== 0 || !this.interactive) return;
      const rect = this.element.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) return;
      this._interactivePress = true;
      this._interactiveRect = rect;
      this._interactiveOrigin = [event.clientX, event.clientY];
      const lx = event.clientX - rect.left;
      const ly = event.clientY - rect.top;
      this.setPressed(true, [lx, ly], [0, 0]);
      window.addEventListener('pointermove', this._onInteractiveMove, true);
      window.addEventListener('pointerup', this._onInteractiveEnd, true);
      window.addEventListener('pointercancel', this._onInteractiveEnd, true);
    };
    this._onInteractiveMove = event => {
      if (this._interactivePress) this._setInteractivePoint(event);
    };
    this._onInteractiveEnd = () => {
      if (!this._interactivePress) return;
      this._interactivePress = false;
      this._interactiveRect = null;
      this._interactiveOrigin = null;
      window.removeEventListener('pointermove', this._onInteractiveMove, true);
      window.removeEventListener('pointerup', this._onInteractiveEnd, true);
      window.removeEventListener('pointercancel', this._onInteractiveEnd, true);
      this.setPressed(false, null, [0, 0]);
    };
    document.addEventListener('pointerdown', this._onInteractiveDown, true);
  }

  _unbindInteractive() {
    if (!this._interactiveBound) return;
    this._interactiveBound = false;
    document.removeEventListener('pointerdown', this._onInteractiveDown, true);
    if (this._interactivePress) this._onInteractiveEnd();
  }

  get isPressed() {
    return this._pressTarget === 1 || this._interactivePress || Boolean(this._menuTouch?.pressed);
  }

  _menuBounds() {
    const w = this.touchBoundsSize[0] > 0
      ? this.touchBoundsSize[0]
      : (this.frames[0]?.width > 0 ? this.frames[0].width : Math.max(1, this.element.clientWidth || 120));
    const h = this.touchBoundsSize[1] > 0
      ? this.touchBoundsSize[1]
      : (this.frames[0]?.height > 0 ? this.frames[0].height : Math.max(1, this.element.clientHeight || 44));
    return [w, h];
  }

  _ensureMenuTouch() {
    if (this._menuTouch) return this._menuTouch;
    const [w, h] = this._menuBounds();
    this._menuTouch = {
      pressed: false,
      origLocalX: w * 0.5,
      origLocalY: h * 0.5,
      curLocalX: w * 0.5,
      curLocalY: h * 0.5,
      pullX: 0,
      pullY: 0,
      scaleX: makeMenuSpring(1, 1, 0.15, 0.50),
      scaleY: makeMenuSpring(1, 1, 0.15, 0.50),
      tx: makeMenuSpring(0, 0, 0.15, 0.50),
      ty: makeMenuSpring(0, 0, 0.15, 0.50),
      pullImpulseY: makeMenuSpring(0, 0, 0.574, 0.548),
      touchX: makeMenuSpring(w * 0.5, w * 0.5, 0.15, 1.0),
      touchY: makeMenuSpring(h * 0.5, h * 0.5, 0.15, 1.0),
      glowStrength: makeMenuSpring(0, 0, 0.10, 1.0),
      glowRadius: makeMenuSpring(1, 1, 0.10, 1.0),
    };
    return this._menuTouch;
  }

  resetMenuPress() {
    this._pressAnimating = false;
    this._pressTarget = 0;
    this._pressVelocity = 0;
    this.pressProgress = 0;
    this.pressGlowScale = 1.0;
    this.pressStretch = [0, 0];
    this._stretchTarget = [0, 0];
    this._stretchVelocity = [0, 0];
    this._menuScaleX = 1.0;
    this._menuScaleY = 1.0;
    this._menuTx = 0.0;
    this._menuTy = 0.0;
    this._pressTransform = { tx: 0, ty: 0, scaleX: 1, scaleY: 1 };
    if (this._menuTouch) {
      const mt = this._menuTouch;
      mt.pressed = false;
      mt.pullX = 0;
      mt.pullY = 0;
      snapMenuSpring(mt.scaleX, 1);
      snapMenuSpring(mt.scaleY, 1);
      snapMenuSpring(mt.tx, 0);
      snapMenuSpring(mt.ty, 0);
      snapMenuSpring(mt.pullImpulseY, 0);
      snapMenuSpring(mt.glowStrength, 0);
      snapMenuSpring(mt.glowRadius, 1);
    }
    if (this.pressTransformTarget) {
      this.pressTransformTarget.style.transform = '';
    }
  }

  beginMenuPress(gx, gy, lx, ly) {
    this._menuDragOrigin = [gx, gy];
    if (!this.menuTouchPhysics) {
      this.setPressed(true, [lx, ly], [0, 0]);
      return;
    }
    const mt = this._ensureMenuTouch();
    const [w, h] = this._menuBounds();
    const localX = lx ?? w * 0.5;
    const localY = ly ?? h * 0.5;
    mt.pressed = true;
    mt.origLocalX = localX;
    mt.origLocalY = localY;
    mt.curLocalX = localX;
    mt.curLocalY = localY;
    mt.pullX = 0;
    mt.pullY = 0;
    const cx = clamp(localX, 0, w);
    const cy = clamp(localY, 0, h);
    snapMenuSpring(mt.touchX, cx);
    snapMenuSpring(mt.touchY, cy);
    snapMenuSpring(mt.pullImpulseY, 0);
    retargetMenuSpring(mt.glowStrength, 0.50, 0.10, 1.0);
    retargetMenuSpring(mt.glowRadius, 1.0, 0.10, 1.0);
    this.setTouchPoint([cx + this.touchBoundsOffset[0], cy + this.touchBoundsOffset[1]]);
    if (!this._pressAnimating) {
      this._pressLastTime = 0;
      this._pressAnimating = true;
    }
    this.requestDraw();
  }

  updateMenuPress(gx, gy, lx, ly) {
    if (!this.menuTouchPhysics) {
      this.setPressed(true, [lx, ly], null);
      return;
    }
    const mt = this._ensureMenuTouch();
    const [w, h] = this._menuBounds();
    const localX = lx ?? w * 0.5;
    const localY = ly ?? h * 0.5;
    if (!mt.pressed) {
      this.beginMenuPress(gx, gy, localX, localY);
      return;
    }
    mt.curLocalX = localX;
    mt.curLocalY = localY;
    mt.pullX = gx - this._menuDragOrigin[0];
    mt.pullY = gy - this._menuDragOrigin[1];
    const cx = clamp(localX, 0, w);
    const cy = clamp(localY, 0, h);
    retargetMenuSpring(mt.touchX, cx, 0.15, 1.0);
    retargetMenuSpring(mt.touchY, cy, 0.15, 1.0);
    const dist = Math.hypot(localX - mt.origLocalX, localY - mt.origLocalY);
    retargetMenuSpring(mt.glowStrength, dist > 50 ? 0.25 : 0.50, 0.50, 1.0);
    retargetMenuSpring(mt.glowRadius, dist > 50 ? 2.0 : 1.0, 0.50, 1.0);
    retargetMenuSpring(mt.pullImpulseY, mt.pullY, 0.574, 0.548);
    if (!this._pressAnimating) {
      this._pressLastTime = 0;
      this._pressAnimating = true;
    }
    this.requestDraw();
  }

  endMenuPress() {
    if (!this.menuTouchPhysics) {
      this.setPressed(false, null, [0, 0]);
      return;
    }
    if (!this._menuTouch) return;
    const mt = this._menuTouch;
    mt.pressed = false;
    mt.pullX = 0;
    mt.pullY = 0;
    retargetMenuSpring(mt.scaleX, 1.0, 0.60, 0.50);
    retargetMenuSpring(mt.scaleY, 1.0, 0.60, 0.50);
    retargetMenuSpring(mt.tx, 0.0, 0.60, 0.50);
    retargetMenuSpring(mt.ty, 0.0, 0.60, 0.50);
    retargetMenuSpring(mt.pullImpulseY, 0.0, 0.574, 0.548);
    retargetMenuSpring(mt.glowStrength, 0.0, 0.50, 1.0);
    if (!this._pressAnimating) {
      this._pressLastTime = 0;
      this._pressAnimating = true;
    }
    this.requestDraw();
  }

  setInteractive(enabled) {
    this.interactive = !!enabled;
    if (this.interactive) {
      this._bindInteractive();
    } else {
      this._unbindInteractive();
      this.setPressed(false, null, [0, 0]);
    }
  }

  setPressed(pressed, point = null, stretch = null) {
    if (point) {
      this.setTouchPoint(point);
    }
    const target = pressed ? 1 : 0;
    const nextStretch = pressed
      ? (stretch ?? this._stretchTarget)
      : [0, 0];
    if (
      this._pressTarget === target &&
      this._stretchTarget[0] === nextStretch[0] &&
      this._stretchTarget[1] === nextStretch[1] &&
      !this._pressAnimating &&
      this.pressProgress === target
    ) {
      return;
    }
    this._pressTarget = target;
    this._stretchTarget = [nextStretch[0], nextStretch[1]];
    if (prefersReducedMotion()) {
      this.pressProgress = target;
      this._pressVelocity = 0;
      this.pressStretch = [0, 0];
      this._stretchVelocity = [0, 0];
      this._pressAnimating = false;
      this._applyPressTransform();
      this.requestDraw();
      return;
    }
    if (!this._pressAnimating) {
      this._pressLastTime = 0;
      this._pressAnimating = true;
    }
    this.requestDraw();
  }

  _stepPress(now = performance.now()) {
    if (!this._pressAnimating) return false;
    const dt = this._pressLastTime ? Math.min((now - this._pressLastTime) / 1000, 0.05) : 1 / 60;
    this._pressLastTime = now;

    if (this.menuTouchPhysics && this._menuTouch) {
      const mt = this._menuTouch;
      stepMenuSpring(mt.pullImpulseY, dt);

      if (mt.pressed) {
        const [w, h] = this._menuBounds();
        const clampedX = clamp(mt.curLocalX, 0, w);
        const clampedY = clamp(mt.curLocalY, 0, h);

        let sxDelta = 0;
        if (mt.pullX !== 0) {
          const dragInX = Math.abs(clampedX - mt.origLocalX);
          const excessX = Math.abs(mt.pullX) - dragInX;
          sxDelta = ((dragInX / w) * 40 + excessX) / 6000;
        }
        let syDelta = 0;
        if (mt.pullY !== 0) {
          const dragInY = Math.abs(clampedY - mt.origLocalY);
          const excessY = Math.abs(mt.pullY) - dragInY;
          syDelta = ((dragInY / h) * 40 + excessY) / 6000;
        }

        const dirSign = 1 - 2 * clamp(this.menuAnchorY, 0, 1);
        const verticalBounce = 1 + dirSign * (mt.pullImpulseY.velocity / 8000) * (32 / h);

        const targetScaleX = clamp(1 + sxDelta - syDelta, 0.90, 1.10);
        const targetScaleY = clamp((1 - sxDelta + syDelta) * verticalBounce, 0.90, 1.10);
        const signX = mt.pullX < 0 ? -1 : 1;
        const signY = mt.pullY < 0 ? -1 : 1;
        const targetTx = signX * (w * sxDelta);
        const targetTy = signY * (h * syDelta) + (1 - verticalBounce) * h * (-0.70) * dirSign;

        retargetMenuSpring(mt.scaleX, targetScaleX, 0.15, 0.50);
        retargetMenuSpring(mt.scaleY, targetScaleY, 0.15, 0.50);
        retargetMenuSpring(mt.tx, targetTx, 0.15, 0.50);
        retargetMenuSpring(mt.ty, targetTy, 0.15, 0.50);
      }

      stepMenuSpring(mt.scaleX, dt);
      stepMenuSpring(mt.scaleY, dt);
      stepMenuSpring(mt.tx, dt);
      stepMenuSpring(mt.ty, dt);
      stepMenuSpring(mt.touchX, dt);
      stepMenuSpring(mt.touchY, dt);
      stepMenuSpring(mt.glowStrength, dt);
      stepMenuSpring(mt.glowRadius, dt);

      this._menuScaleX = mt.scaleX.value;
      this._menuScaleY = mt.scaleY.value;
      this._menuTx = mt.tx.value;
      this._menuTy = mt.ty.value;
      this.touchPoint = [
        mt.touchX.value + this.touchBoundsOffset[0],
        mt.touchY.value + this.touchBoundsOffset[1],
      ];
      this.pressProgress = clamp(mt.glowStrength.value * 2.0, 0, 1);
      this.pressGlowScale = Math.max(0.25, mt.glowRadius.value);
      this._applyPressTransform();

      const settled = !mt.pressed
        && isMenuSpringSettled(mt.scaleX, 0.0004, 0.004)
        && isMenuSpringSettled(mt.scaleY, 0.0004, 0.004)
        && isMenuSpringSettled(mt.tx, 0.05, 0.5)
        && isMenuSpringSettled(mt.ty, 0.05, 0.5)
        && isMenuSpringSettled(mt.pullImpulseY, 0.5, 5.0)
        && isMenuSpringSettled(mt.touchX, 0.25, 2.0)
        && isMenuSpringSettled(mt.touchY, 0.25, 2.0)
        && isMenuSpringSettled(mt.glowStrength, 0.001, 0.01)
        && isMenuSpringSettled(mt.glowRadius, 0.005, 0.05);

      if (settled) {
        this._menuScaleX = 1.0;
        this._menuScaleY = 1.0;
        this._menuTx = 0.0;
        this._menuTy = 0.0;
        this.pressProgress = 0.0;
        this.pressGlowScale = 1.0;
        this.touchPoint = null;
        this._pressAnimating = false;
        this._applyPressTransform();
        return false;
      }
      return true;
    }

    const pressResp = this._pressTarget ? 0.62 : 0.59;
    const pressZeta = this._pressTarget ? 0.58 : 0.50;
    const stretchResp = pressResp;
    const stretchZeta = pressZeta;

    const pOmega = (2 * Math.PI) / pressResp;
    const pK = pOmega * pOmega;
    const pC = 2 * pressZeta * pOmega;
    const sOmega = (2 * Math.PI) / stretchResp;
    const sK = sOmega * sOmega;
    const sC = 2 * stretchZeta * sOmega;

    const substeps = 4;
    const h = dt / substeps;
    for (let i = 0; i < substeps; i += 1) {
      const pAccel = -pK * (this.pressProgress - this._pressTarget) - pC * this._pressVelocity;
      this._pressVelocity += pAccel * h;
      this.pressProgress += this._pressVelocity * h;

      for (let axis = 0; axis < 2; axis += 1) {
        const sAccel = -sK * (this.pressStretch[axis] - this._stretchTarget[axis]) - sC * this._stretchVelocity[axis];
        this._stretchVelocity[axis] += sAccel * h;
        this.pressStretch[axis] += this._stretchVelocity[axis] * h;
      }
    }
    this.pressProgress = clamp(this.pressProgress, -0.05, 1.35);
    this.pressStretch[0] = clamp(this.pressStretch[0], -1.35, 1.35);
    this.pressStretch[1] = clamp(this.pressStretch[1], -1.35, 1.35);

    this._applyPressTransform();

    const pSettled = Math.abs(this._pressTarget - this.pressProgress) < 0.002 && Math.abs(this._pressVelocity) < 0.01;
    const sSettled =
      Math.abs(this._stretchTarget[0] - this.pressStretch[0]) < 0.002 &&
      Math.abs(this._stretchTarget[1] - this.pressStretch[1]) < 0.002 &&
      Math.abs(this._stretchVelocity[0]) < 0.01 &&
      Math.abs(this._stretchVelocity[1]) < 0.01;

    if (pSettled && sSettled) {
      this.pressProgress = this._pressTarget;
      this._pressVelocity = 0;
      this.pressStretch = [this._stretchTarget[0], this._stretchTarget[1]];
      this._stretchVelocity = [0, 0];
      this._pressAnimating = false;
      this._applyPressTransform();
      if (this._pressTarget === 0) {
        this.touchPoint = null;
      }
      return false;
    }
    return true;
  }

  _applyPressTransform() {
    const target = this.pressTransformTarget;
    if (!target) return;
    if (this.menuTouchPhysics) {
      const tx = this._menuTx;
      const ty = this._menuTy;
      const scaleX = this._menuScaleX;
      const scaleY = this._menuScaleY;
      if (Math.abs(tx) < 0.01 && Math.abs(ty) < 0.01 &&
          Math.abs(scaleX - 1) < 0.0003 && Math.abs(scaleY - 1) < 0.0003) {
        this._pressTransform = { tx: 0, ty: 0, scaleX: 1, scaleY: 1 };
        target.style.transform = '';
        return;
      }
      this._pressTransform = { tx, ty, scaleX, scaleY };
      target.style.transformOrigin = '50% 50%';
      target.style.willChange = 'transform';
      target.style.backfaceVisibility = 'hidden';
      target.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale3d(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}, 1)`;
      return;
    }
    const p = this.pressProgress;
    const sx = this.pressStretch[0];
    const sy = this.pressStretch[1];
    const mag = Math.hypot(sx, sy);
    if (Math.abs(p) < 0.001 && mag < 0.001) {
      this._pressTransform = { tx: 0, ty: 0, scaleX: 1, scaleY: 1 };
      target.style.transform = '';
      return;
    }
    const w = Math.max(target.offsetWidth || 120, 24);
    const h = Math.max(target.offsetHeight || 34, 24);
    // Calibrate press expansion and rubber-band stretch in physical CSS pixels (~5-9px),
    // so large panels (#panel-card), effect cards (div.row), and menus flex crisply without bloating.
    const uniformScaleBoost = Math.min(this.pressScaleAmount, this.pressGrowPx / Math.max(w, h));
    const baseScale = 1 + uniformScaleBoost * p;
    const ax = Math.min(Math.abs(sx), 1.25);
    const ay = Math.min(Math.abs(sy), 1.25);
    const gainX = Math.min(0.068, 11.0 / w);
    const gainY = Math.min(0.068, 11.0 / h);
    const scaleX = baseScale * (1 + gainX * ax - gainY * this.crossSquash * ay);
    const scaleY = baseScale * (1 + gainY * ay - gainX * this.crossSquash * ax);
    const tx = sx * this.pressTranslateAmount;
    const ty = sy * this.pressTranslateAmount;
    this._pressTransform = { tx, ty, scaleX, scaleY };
    target.style.transformOrigin = '50% 50%';
    target.style.willChange = 'transform';
    target.style.backfaceVisibility = 'hidden';
    target.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale3d(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}, 1)`;
  }

  _setInteractivePoint(event) {
    const rect = this._interactiveRect ?? this.element.getBoundingClientRect();
    const ox = this._interactiveOrigin ? this._interactiveOrigin[0] : event.clientX;
    const oy = this._interactiveOrigin ? this._interactiveOrigin[1] : event.clientY;
    const dx = event.clientX - ox;
    const dy = event.clientY - oy;
    const limitX = 48;
    const limitY = 36;
    const rx = Math.abs(dx) < 0.001 ? 0 : dx / (Math.abs(dx) + limitX);
    const ry = Math.abs(dy) < 0.001 ? 0 : dy / (Math.abs(dy) + limitY);
    this.setPressed(true, [event.clientX - rect.left, event.clientY - rect.top], [rx, ry]);
  }

  // The Swift ShadowView casts a multiply-blended shadow from a ring around the
  // pill, so the glass itself is never darkened. A transparent element with a
  // box-shadow paints outside the same way.
  createShadowOverlay() {
    const shadow = document.createElement('div');
    Object.assign(shadow.style, {
      position: 'absolute',
      inset: '0',
      borderRadius: '0',
      boxShadow: '0 5.5px 3.5px rgba(0, 0, 0, 0.2)',
      mixBlendMode: 'multiply',
      pointerEvents: 'none',
    });
    this.element.append(shadow);
    this.shadow = shadow;
  }

  // The radius lives on the clipped surface, on the shadow's own outline and in
  // the shader. The surface clips the canvas to the same pill, which hides any
  // anti-aliased fringing the distance field leaves at the very edge, while the
  // shadow keeps the matching silhouette without being clipped itself.
  setCornerRadius(radius) {
    this.cornerRadius = radius;
    this.surface.style.borderRadius = `${radius}px`;
    if (this.shadow) {
      this.shadow.style.borderRadius = `${radius}px`;
    }
  }

  // Rects are in the view's own CSS pixels with an upper-left origin, exactly
  // like the `frames` array in the Swift view. An empty list falls back to the
  // view bounds.
  setFrames(frames) {
    this.frames = frames;
    this.requestDraw();
  }

  // Allocates the fixed backing from the stored raster size without waiting
  // for a draw. The menu morph starts from a zero-size box, so the first
  // visible frame would otherwise find the canvas still at its default
  // 300x150 allocation (and the capture canvas at its own default) and report
  // two distinct sizes to the tests — as well as doing a needless
  // reallocation at that.
  prepareRaster() {
    this._capturedOnce = false;
    if (!this.renderer || !this.rasterSize) return;
    this.renderer.resize(devicePixels(this.rasterSize.width),
      devicePixels(this.rasterSize.height));
    if (!this.captureRasterSize) return;
    const sizeCoefficient = this.liquidGlass.backgroundTextureSizeCoefficient;
    const scaleCoefficient = Math.max(this.liquidGlass.backgroundTextureScaleCoefficient, 0.5);
    this.captureCanvas.width = devicePixels(this.captureRasterSize.width * sizeCoefficient * scaleCoefficient);
    this.captureCanvas.height = devicePixels(this.captureRasterSize.height * sizeCoefficient * scaleCoefficient);
  }

  setBackgroundSource(source, sourceBounds = null) {
    this.source = source;
    this.sourceBounds = sourceBounds;
    this._capturedOnce = false;
    this.requestDraw();
  }

  setTouchPoint(point) {
    if (this.touchPoint?.[0] === point?.[0] && this.touchPoint?.[1] === point?.[1]) return;
    this.touchPoint = point;
    // A held press can finish its spring while the pointer keeps moving.
    // Updating the light must still invalidate that otherwise idle surface.
    this.requestDraw();
  }

  // Coalesces every invalidation in a frame into one draw. The Swift view is an
  // unpaused MTKView and redraws continuously; here the caller decides the
  // cadence, which keeps an idle panel from holding the GPU awake.
  requestDraw() {
    if (this.disposed || this.frameHandle || !this.renderer) {
      return;
    }
    this.frameHandle = requestAnimationFrame(now => {
      this.frameHandle = 0;
      this.draw(now);
      if (this._pressAnimating || performance.now() < this.captureUntil) this.requestDraw();
    });
  }

  // CSS track colours keep changing after their target style is assigned.
  // Capture those intermediate colours even when the backdrop itself is still.
  requestDrawFor(milliseconds) {
    this.captureUntil = Math.max(this.captureUntil, performance.now() + milliseconds);
    this.requestDraw();
  }

  draw(now = performance.now()) {
    // A frame owner can draw immediately after updating its geometry. Cancel
    // the deferred copy so it cannot repaint the previous geometry next frame.
    if (this.frameHandle) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }
    if (this.disposed || !this.renderer || (!this.source && !this.backgroundLayers.length && !this.onCapture)) {
      // Without a named backdrop there is nothing to refract; leaving the
      // canvas untouched keeps the control transparent instead of painting a
      // black rectangle.
      return;
    }

    if (this._pressAnimating) {
      this._stepPress(now);
    }

    if (this.autoCapture) {
      this.captureBackground();
    }

    const uniforms = this.buildUniforms();
    if (!uniforms) {
      return;
    }

    const blurSigma = this.liquidGlass.backgroundTextureBlurRadius * (window.devicePixelRatio || 1);
    this.renderer.draw(uniforms, blurSigma);
  }

  setGlassAppearance(value) {
    const next = clamp(Number(value), 0, 1);
    if (!Number.isFinite(next) || next === this.glassAppearance) return;
    this.glassAppearance = next;
    this.requestDraw();
  }

  setGlassOpacity(value) {
    const next = clamp(Number(value), 0, 1);
    if (!Number.isFinite(next) || next === this.glassOpacity) return;
    this.glassOpacity = next;
    this.requestDraw();
  }

  buildUniforms() {
    let width;
    let height;
    if (this.fixedViewBounds) {
      width = this.fixedViewBounds.width;
      height = this.fixedViewBounds.height;
    } else {
      const style = getComputedStyle(this.element);
      width = Number.parseFloat(style.width) || this.element.clientWidth;
      height = Number.parseFloat(style.height) || this.element.clientHeight;
    }
    if (!width || !height) {
      return null;
    }

    const dpr = window.devicePixelRatio || 1;
    // Keep lens storage large enough for its full deformation range. Logical
    // geometry still changes every frame; its texture allocation need not.
    this.renderer.resize(devicePixels(this.rasterSize?.width ?? width),
      devicePixels(this.rasterSize?.height ?? height));

    const rectangles = this.frames.length
      ? this.frames
      : [{ x: 0, y: 0, width, height }];
    const primary = rectangles[0];
    const controlWidth = Math.max(1, primary?.width || width);
    const controlHeight = Math.max(1, primary?.height || height);

    const glassInv = 1 - clamp(this.glassOpacity, 0, 1);
    const optU = clamp(glassInv / 0.55, 0, 1);
    const opticalWeight = 1 - 0.75 * (optU * optU * (3 - 2 * optU));
    const faceU = clamp((glassInv - 0.20) / 0.52, 0, 1);
    const faceWeight = 1 - (faceU * faceU * (3 - 2 * faceU));
    const rimU = clamp((glassInv - 0.50) * 2.0, 0, 1);
    const rimWeight = 1 - (rimU * rimU * (3 - 2 * rimU));

    let optics = this.liquidGlass.resolveOptics(THEME_QUERY.matches, {
      width,
      height,
      sourceWidth: this.renderer.backgroundWidth,
      sourceHeight: this.renderer.backgroundHeight,
      qtOptics: true,
      glassAppearance: this.glassAppearance,
      controlWidth,
      controlHeight,
    });
    if (optics && glassInv > 0.0001) {
      optics = { ...optics };
      if (optics.bg_innerRefractionAmount !== undefined) optics.bg_innerRefractionAmount *= opticalWeight;
      if (optics.bg_outerRefractionAmount !== undefined) optics.bg_outerRefractionAmount *= opticalWeight;
      if (optics.bg_aberrationAmount !== undefined) optics.bg_aberrationAmount *= opticalWeight;
      if (optics.bg_keyFillHighlightAmount !== undefined) optics.bg_keyFillHighlightAmount *= opticalWeight;
      if (optics.bg_faceOpacity !== undefined) optics.bg_faceOpacity *= faceWeight;
      if (optics.hl_groupOpacity !== undefined) optics.hl_groupOpacity *= rimWeight;
    }

    const uniforms = this.liquidGlass.uniforms;
    return {
      ...uniforms,
      resolution: [width * dpr, height * dpr],
      contentsScale: dpr,
      touchPoint: this.touchPoint ?? [width / 2, height / 2],
      pressProgress: this.pressProgress,
      pressGlowScale: this.pressGlowScale,
      pressStretch: this.pressStretch,
      pressInflate: this.pressInflate,
      glassOutputOpacity: rimWeight,
      cornerRadius: this.cornerRadius,
      cornerRoundnessExponent: uniforms.cornerRoundnessExponent,
      shapeMergeSmoothness: this.shapeMergeSmoothness || 0.0001,
      optics,
      materialTint: this.liquidGlass.resolveTint(THEME_QUERY.matches),
      backdropTone: this.liquidGlass.resolveBackdropTone(THEME_QUERY.matches),
      rectangles,
    };
  }

  // Draws the part of the backdrop the glass covers, expanded by the material's
  // size coefficient and scaled by its capture coefficient. For the lens the
  // expansion is what magnifies the content; for the regular material the
  // downscale is the cheap frost.
  captureBackground() {
    const source = this.source;
    if (!this.captureContext) return;
    if (this.staticCapture && this._capturedOnce && !this._pressAnimating) return;
    const sourceBounds = this.resolveSourceBounds();

    // The on-screen rect (transforms included) is used here, unlike the shader
    // geometry, because a squashed lens is still sampling what is really behind
    // it. Fixed-surface menus supply `fixedViewBounds` to skip synchronous
    // DOM layout reads during spring frames; apply any active press transform
    // analytically so stretching never stretches the cached backdrop.
    let viewRect = this.fixedViewBounds ?? this.element.getBoundingClientRect();
    const pt = this._pressTransform;
    if (this.fixedViewBounds && pt &&
      (pt.scaleX !== 1 || pt.scaleY !== 1 || pt.tx !== 0 || pt.ty !== 0) &&
      this.pressTransformTarget?.contains(this.element)) {
      const sw = this.fixedViewBounds.width * pt.scaleX;
      const sh = this.fixedViewBounds.height * pt.scaleY;
      viewRect = {
        left: this.fixedViewBounds.left + (this.fixedViewBounds.width - sw) * 0.5 + pt.tx,
        top: this.fixedViewBounds.top + (this.fixedViewBounds.height - sh) * 0.5 + pt.ty,
        width: sw,
        height: sh,
      };
    }
    if (!viewRect.width || !viewRect.height) {
      return;
    }

    const sizeCoefficient = this.liquidGlass.backgroundTextureSizeCoefficient;
    const scaleCoefficient = Math.max(this.liquidGlass.backgroundTextureScaleCoefficient, 0.5);
    const dpr = window.devicePixelRatio || 1;

    const captureWidth = viewRect.width * sizeCoefficient;
    const captureHeight = viewRect.height * sizeCoefficient;
    const captureLeft = viewRect.left + (viewRect.width - captureWidth) / 2;
    const captureTop = viewRect.top + (viewRect.height - captureHeight) / 2;

    const sourcePixelWidth = source && (source.naturalWidth || source.videoWidth || source.width);
    const sourcePixelHeight = source && (source.naturalHeight || source.videoHeight || source.height);
    const pixelWidth = devicePixels((this.captureRasterSize?.width ?? viewRect.width) * sizeCoefficient * scaleCoefficient);
    const pixelHeight = devicePixels((this.captureRasterSize?.height ?? viewRect.height) * sizeCoefficient * scaleCoefficient);
    if (this.captureCanvas.width !== pixelWidth) {
      this.captureCanvas.width = pixelWidth;
    }
    if (this.captureCanvas.height !== pixelHeight) {
      this.captureCanvas.height = pixelHeight;
    }

    const context = this.captureContext;
    context.clearRect(0, 0, pixelWidth, pixelHeight);
    if (sourcePixelWidth && sourcePixelHeight && sourceBounds?.width && sourceBounds?.height) {
      const scaleX = sourcePixelWidth / sourceBounds.width;
      const scaleY = sourcePixelHeight / sourceBounds.height;
      context.drawImage(source,
        (captureLeft - sourceBounds.left) * scaleX,
        (captureTop - sourceBounds.top) * scaleY,
        captureWidth * scaleX, captureHeight * scaleY,
        0, 0, pixelWidth, pixelHeight);
    }

    // Composite scene elements beneath the control first, then paint the
    // control's own backgroundLayers (track/fill) on top before refraction.
    context.save();
    context.setTransform(pixelWidth / captureWidth, 0, 0, pixelHeight / captureHeight,
      -captureLeft * pixelWidth / captureWidth, -captureTop * pixelHeight / captureHeight);
    this.onCapture?.(context, {
      captureLeft,
      captureTop,
      captureWidth,
      captureHeight,
      pixelWidth,
      pixelHeight,
    });
    for (const layer of this.backgroundLayers) {
      const style = getComputedStyle(layer);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = layer.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      context.globalAlpha = Number.parseFloat(style.opacity) || 0;
      context.fillStyle = style.backgroundColor;
      const radius = Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0,
        rect.width / 2, rect.height / 2);
      context.beginPath();
      context.roundRect(rect.left, rect.top, rect.width, rect.height, radius);
      context.fill();
    }
    context.restore();

    this.renderer.setBackground(this.captureCanvas);
    this._capturedOnce = true;
  }

  resolveSourceBounds() {
    if (typeof this.sourceBounds === 'function') {
      return this.sourceBounds();
    }
    if (this.sourceBounds) {
      return this.sourceBounds;
    }
    if (this.source && typeof this.source.getBoundingClientRect === 'function') {
      return this.source.getBoundingClientRect();
    }
    return null;
  }

  appendTo(parent) {
    parent.append(this.element);
    return this;
  }

  remove() {
    this.element.remove();
  }

  dispose() {
    this.disposed = true;
    this._unbindInteractive();
    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false);
      this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored, false);
    }
    this._restoredParentClass = null;
    if (this.pressTransformTarget) {
      this.pressTransformTarget.style.transform = '';
    }
    if (this.frameHandle) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.element.remove();
  }
}
