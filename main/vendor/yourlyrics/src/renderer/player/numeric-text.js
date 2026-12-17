// Port of yourlyrics-qt NumericTextItem (src/ui/numerictextitem.cpp + numeric_text.frag):
// SwiftUI `.contentTransition(.numericText())` odometer animation:
// - Closed-form damped harmonic oscillator (underdamped / critical / overdamped)
//   with exact analytic position + velocity sampling on mid-flight interruption.
// - Right-aligned place-value diff with odometer carry & per-digit stagger.
// - Retina dual-atlas (crisp + pre-blurred) canvas renderer with 22%/78% vertical
//   feather mask and plus-lighter compositing.

const MAX_BLUR_PX = 4.0;
const CHARSET = '0123456789:-,./+ ';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeSpringParams(stiffness, damping) {
  const k = Math.max(10.0, stiffness);
  const c = Math.max(1.0, damping);
  const w0 = Math.sqrt(k);
  const z = c / (2.0 * w0);
  return { k, c, w0, z };
}

function solveSpring(sp, x0, v0, t) {
  if (t <= 0.0) return { x: x0, v: v0 };
  const { w0, z } = sp;
  if (z < 0.999) {
    const a = z * w0;
    const wd = w0 * Math.sqrt(1.0 - z * z);
    const B = (v0 + a * x0) / wd;
    const e = Math.exp(-a * t);
    const cs = Math.cos(wd * t);
    const sn = Math.sin(wd * t);
    return {
      x: e * (x0 * cs + B * sn),
      v: e * ((B * wd - a * x0) * cs - (a * B + x0 * wd) * sn),
    };
  }
  if (z <= 1.001) {
    const e = Math.exp(-w0 * t);
    const B = v0 + w0 * x0;
    return {
      x: e * (x0 + B * t),
      v: e * (B - w0 * (x0 + B * t)),
    };
  }
  const s = Math.sqrt(z * z - 1.0);
  const r1 = -w0 * (z - s);
  const r2 = -w0 * (z + s);
  const C2 = (v0 - r1 * x0) / (r2 - r1);
  const C1 = x0 - C2;
  const e1 = Math.exp(r1 * t);
  const e2 = Math.exp(r2 * t);
  return {
    x: C1 * e1 + C2 * e2,
    v: C1 * r1 * e1 + C2 * r2 * e2,
  };
}

class Channel {
  constructor(lo, hi, eps) {
    this.target = 0.0;
    this.x0 = 0.0;
    this.v0 = 0.0;
    this.t0 = 0.0;
    this.lo = lo;
    this.hi = hi;
    this.eps = eps;
    this.active = false;
    this.sp = makeSpringParams(210.0, 20.8);
  }

  sample(nowSec) {
    if (!this.active) return { val: this.target, vel: 0.0 };
    const t = nowSec - this.t0;
    if (t <= 0.0) {
      const raw = this.target + this.x0;
      const c = clamp(raw, this.lo, this.hi);
      return { val: c, vel: c === raw ? this.v0 : 0.0 };
    }
    const { x, v } = solveSpring(this.sp, this.x0, this.v0, t);
    const raw = this.target + x;
    const c = clamp(raw, this.lo, this.hi);
    return { val: c, vel: c === raw ? v : 0.0 };
  }

  sampleValue(nowSec) {
    return this.sample(nowSec).val;
  }

  stepCheckSettled(nowSec) {
    if (!this.active) return true;
    const t = nowSec - this.t0;
    if (t <= 0.0) return false;
    const { x, v } = solveSpring(this.sp, this.x0, this.v0, t);
    if ((Math.abs(x) < this.eps && Math.abs(v) < this.eps * 6.0) || t > 6.0) {
      this.active = false;
      this.x0 = 0.0;
      this.v0 = 0.0;
      return true;
    }
    return false;
  }

  to(nextTarget, nowSec, delaySec, spring) {
    if (Math.abs(nextTarget - this.target) < this.eps * 0.25) return;
    const cur = this.sample(nowSec);
    this.target = nextTarget;
    this.x0 = cur.val - nextTarget;
    this.v0 = cur.vel;
    if (Math.abs(this.x0) < this.eps * 0.5 && Math.abs(this.v0) < this.eps * 6.0) {
      this.active = false;
      this.x0 = 0.0;
      this.v0 = 0.0;
      return;
    }
    this.sp = spring;
    this.t0 = nowSec + Math.max(0.0, delaySec);
    this.active = true;
  }

  snap(v) {
    this.target = v;
    this.x0 = 0.0;
    this.v0 = 0.0;
    this.t0 = 0.0;
    this.active = false;
  }
}

class Glyph {
  constructor(ch, x, y, s, o, b) {
    this.ch = ch;
    this.exiting = false;
    this.cx = new Channel(-1e6, 1e6, 0.04);
    this.cy = new Channel(-1e6, 1e6, 0.04);
    this.cs = new Channel(0.05, 4.0, 0.0008);
    this.co = new Channel(0.0, 1.0, 0.002);
    this.cb = new Channel(0.0, 12.0, 0.02);
    this.cx.snap(x);
    this.cy.snap(y);
    this.cs.snap(s);
    this.co.snap(o);
    this.cb.snap(b);
  }

  isActive() {
    return this.cx.active || this.cy.active || this.cs.active || this.co.active || this.cb.active;
  }

  go(x, y, s, o, b, nowSec, sp, delaySec) {
    const fk = sp.k * 1.45;
    const fw0 = Math.sqrt(fk);
    const fadeSp = { k: fk, c: 2.0 * fw0, w0: fw0, z: 1.0 };
    this.cx.to(x, nowSec, 0.0, sp);
    this.cy.to(y, nowSec, delaySec, sp);
    this.cs.to(s, nowSec, delaySec, sp);
    this.co.to(o, nowSec, delaySec, fadeSp);
    this.cb.to(b, nowSec, delaySec, fadeSp);
  }
}

function isDigitChar(ch) {
  return ch >= '0' && ch <= '9';
}

function parseOrderValue(str) {
  const trimmed = String(str || '').trim();
  if (!trimmed) return { ok: false, value: 0 };
  const neg = trimmed.startsWith('-') || trimmed.startsWith('\u2212');
  const body = neg ? trimmed.slice(1) : trimmed;
  if (body.includes(':')) {
    const parts = body.split(':');
    let total = 0;
    for (const part of parts) {
      const v = Number(part);
      if (!Number.isFinite(v)) return { ok: false, value: 0 };
      total = total * 60 + v;
    }
    return { ok: true, value: neg ? -total : total };
  }
  const digits = body.replace(/[^0-9.]/g, '');
  const v = Number(digits);
  if (!digits || !Number.isFinite(v)) return { ok: false, value: 0 };
  return { ok: true, value: neg ? -v : v };
}

export class NumericTextRenderer {
  constructor(element, options = {}) {
    this.element = element;
    this.trailingAnchor = options.trailingAnchor === true;
    this.countsDown = options.countsDown === true;
    this.stiffness = options.stiffness ?? 210.0;
    this.damping = options.damping ?? 20.8;
    this.staggerMs = options.staggerMs ?? 10.0;
    this.animate = false;

    this.text = '';
    this.numericValue = 0;
    this.lastNumericValue = 0;
    this.hasNumericValue = false;
    this.highlightMix = 0;
    this.highlightTarget = 0;
    this.highlightStart = 0;
    this.highlightStartTime = 0;

    this.glyphs = [];
    this.exiting = [];
    this.rafId = 0;
    this.disposed = false;

    this.fontKey = '';
    this.fontSize = 12;
    this.contentWidth = 0;
    this.contentHeight = 14;
    this.verticalPad = 10;
    this.digitAdvance = 8;
    this.dpr = Math.min(4, Math.max(1, window.devicePixelRatio || 1));

    this.atlasSharp = document.createElement('canvas');
    this.atlasBlur = document.createElement('canvas');
    this.atlasMap = new Map();

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'numeric-text-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');

    this.element.classList.add('has-numeric-text');
    if (this.trailingAnchor) {
      this.element.classList.add('is-numeric-trailing');
    }
    this.textNode = document.createTextNode('');
    this.element.replaceChildren(this.textNode, this.canvas);
    this.rebuildAtlas();
  }

  nowSec() {
    return performance.now() * 0.001;
  }

  currentSpring() {
    return makeSpringParams(this.stiffness, this.damping);
  }

  setAnimate(enabled) {
    this.animate = Boolean(enabled);
  }

  setHighlighted(highlighted) {
    const next = highlighted ? 1 : 0;
    if (next === this.highlightTarget) return;
    this.highlightStart = this.highlightMix;
    this.highlightTarget = next;
    this.highlightStartTime = performance.now();
    this.scheduleFrame();
  }

  invalidateStyle() {
    this.fontKey = '';
    this.rebuildAtlas();
    this.relayoutActive(false);
    this.draw();
  }

  rebuildAtlas() {
    if (this.disposed) return false;
    const style = getComputedStyle(this.element);
    const fontSize = Math.max(6, Number.parseFloat(style.fontSize) || 12);
    const fontWeight = style.fontWeight || '400';
    const fontFamily = style.fontFamily || '"SF Pro Display", sans-serif';
    const color = style.getPropertyValue('--numeric-text-color').trim() || style.color || 'rgba(255, 255, 255, 0.35)';
    const dpr = Math.min(4, Math.max(1, window.devicePixelRatio || 1));
    const key = `${fontSize.toFixed(2)}|${fontWeight}|${fontFamily}|${dpr.toFixed(2)}`;

    this.color = color;
    if (key === this.fontKey && this.atlasMap.size > 0) {
      return false;
    }

    this.fontKey = key;
    this.fontSize = fontSize;
    this.dpr = dpr;
    this.atlasMap.clear();

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    const cssFont = `${fontWeight} ${fontSize}px ${fontFamily}`;
    mctx.font = cssFont;

    const refMetrics = mctx.measureText('0123456789:');
    const ascent = refMetrics.fontBoundingBoxAscent || fontSize * 0.8;
    const descent = refMetrics.fontBoundingBoxDescent || fontSize * 0.2;
    const lineH = Math.max(fontSize, Math.ceil(ascent + descent));

    let maxDigitAdv = 0;
    for (let d = 0; d <= 9; d += 1) {
      maxDigitAdv = Math.max(maxDigitAdv, mctx.measureText(String(d)).width);
    }
    this.digitAdvance = Math.max(4, maxDigitAdv);

    const padCss = Math.ceil(MAX_BLUR_PX * 2.2) + 2;
    const padPx = Math.ceil(padCss * dpr);
    const cellHPx = Math.ceil(lineH * dpr) + padPx * 2;
    const gapPx = 2;

    const cellWidthsPx = [];
    const advances = [];
    let totalW = gapPx;
    for (const ch of CHARSET) {
      const adv = isDigitChar(ch) ? this.digitAdvance : mctx.measureText(ch).width;
      const cw = Math.max(4, Math.ceil(adv * dpr)) + padPx * 2;
      advances.push(adv);
      cellWidthsPx.push(cw);
      totalW += cw + gapPx;
    }

    const atlasW = Math.max(16, totalW);
    const atlasH = Math.max(16, cellHPx + gapPx * 2);

    this.atlasSharp.width = atlasW;
    this.atlasSharp.height = atlasH;
    const sctx = this.atlasSharp.getContext('2d');
    sctx.clearRect(0, 0, atlasW, atlasH);
    sctx.font = `${fontWeight} ${fontSize * dpr}px ${fontFamily}`;
    sctx.fillStyle = '#ffffff';
    sctx.textBaseline = 'alphabetic';

    let cursorX = gapPx;
    for (let i = 0; i < CHARSET.length; i += 1) {
      const ch = CHARSET[i];
      const cw = cellWidthsPx[i];
      const adv = advances[i];
      const glyphW = mctx.measureText(ch).width;
      const centerOffPx = isDigitChar(ch) ? (adv - glyphW) * 0.5 * dpr : 0;
      const drawX = cursorX + padPx + centerOffPx;
      const drawBaselineY = gapPx + padPx + ascent * dpr;
      sctx.fillText(ch, drawX, drawBaselineY);

      this.atlasMap.set(ch, {
        advance: adv,
        sx: cursorX,
        sy: gapPx,
        sw: cw,
        sh: cellHPx,
        cellW: cw / dpr,
        cellH: cellHPx / dpr,
        padX: padPx / dpr,
        padY: padPx / dpr,
      });
      cursorX += cw + gapPx;
    }

    // Pre-blur row (sigma ~= 1.9 * dpr matches NumericTextItem's blur(4px) halo)
    this.atlasBlur.width = atlasW;
    this.atlasBlur.height = atlasH;
    const bctx = this.atlasBlur.getContext('2d');
    bctx.clearRect(0, 0, atlasW, atlasH);
    bctx.filter = `blur(${(1.9 * dpr).toFixed(2)}px)`;
    bctx.drawImage(this.atlasSharp, 0, 0);
    bctx.filter = 'none';

    this.contentHeight = lineH;
    this.verticalPad = Math.ceil(lineH * 0.75);
    this.boxWidth = Math.max(Math.ceil(fontSize * 7.5), 108);
    this.boxHeight = this.contentHeight + this.verticalPad * 2;

    this.canvas.width = Math.max(1, Math.round(this.boxWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.boxHeight * dpr));
    this.canvas.style.width = `${this.boxWidth}px`;
    this.canvas.style.height = `${this.boxHeight}px`;
    this.canvas.style.top = `${-this.verticalPad}px`;
    this.canvas.style.left = this.trailingAnchor ? 'auto' : '0px';
    this.canvas.style.right = this.trailingAnchor ? '0px' : 'auto';
    return true;
  }

  charAdvance(ch) {
    return this.atlasMap.get(ch)?.advance ?? this.digitAdvance;
  }

  computePositions(str) {
    const widths = [];
    let total = 0;
    for (const ch of str) {
      const w = this.charAdvance(ch);
      widths.push(w);
      total += w;
    }
    const boxW = Math.max(this.boxWidth || 0, total);
    let x = this.trailingAnchor ? boxW - total : 0;
    const pos = [];
    for (const w of widths) {
      pos.push(x);
      x += w;
    }
    return { pos, total };
  }

  relayoutActive(animate) {
    if (!this.glyphs.length) return;
    const cur = this.glyphs.map(g => g.ch).join('');
    const { pos, total } = this.computePositions(cur);
    this.contentWidth = total;
    const now = this.nowSec();
    const sp = this.currentSpring();
    for (let i = 0; i < this.glyphs.length; i += 1) {
      if (animate) this.glyphs[i].cx.to(pos[i], now, 0.0, sp);
      else this.glyphs[i].cx.snap(pos[i]);
    }
    if (animate) this.scheduleFrame();
    else this.draw();
  }

  setText(nextText, numericValue = null) {
    const str = String(nextText ?? '');
    if (numericValue !== null && Number.isFinite(numericValue)) {
      this.lastNumericValue = this.hasNumericValue ? this.numericValue : numericValue;
      this.numericValue = numericValue;
      this.hasNumericValue = true;
    }
    if (this.text === str) return;

    const hadText = this.text.length > 0 && this.glyphs.length > 0;
    let up = !this.countsDown;
    const prevParsed = parseOrderValue(this.text);
    const nextParsed = parseOrderValue(str);
    if (prevParsed.ok && nextParsed.ok && Math.abs(prevParsed.value - nextParsed.value) > 1e-6) {
      up = (nextParsed.value > prevParsed.value) !== this.countsDown;
    } else if (this.hasNumericValue && Math.abs(this.numericValue - this.lastNumericValue) > 1e-6) {
      up = (this.numericValue > this.lastNumericValue) !== this.countsDown;
    }

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    this.applyTransition(str, up, hadText && this.animate && !reduced);
  }

  snapText(nextText, numericValue = 0) {
    const str = String(nextText ?? '');
    this.numericValue = numericValue;
    this.lastNumericValue = numericValue;
    this.hasNumericValue = true;
    this.applyTransition(str, true, false);
  }

  applyTransition(nextText, up, animate) {
    this.rebuildAtlas();
    const { pos, total } = this.computePositions(nextText);
    this.contentWidth = total;
    this.text = nextText;
    if (this.textNode.nodeValue !== nextText) {
      this.textNode.nodeValue = nextText;
    }
    this.element.setAttribute('aria-label', nextText);

    if (!animate || !this.glyphs.length) {
      this.glyphs = [];
      this.exiting = [];
      for (let i = 0; i < nextText.length; i += 1) {
        this.glyphs.push(new Glyph(nextText[i], pos[i], 0.0, 1.0, 1.0, 0.0));
      }
      this.stopFrame();
      this.draw();
      return;
    }

    const now = this.nowSec();
    const sp = this.currentSpring();
    const travel = this.contentHeight * 0.62;
    const enterY = up ? travel : -travel;
    const exitY = -enterY;
    const staggerSec = this.staggerMs * 0.005;

    const oL = this.glyphs.length;
    const nL = nextText.length;
    const maxL = Math.max(oL, nL);

    let highestChanged = -1;
    for (let p = maxL - 1; p >= 0; p -= 1) {
      const oc = p < oL ? this.glyphs[oL - 1 - p].ch : '';
      const nc = p < nL ? nextText[nL - 1 - p] : '';
      if (oc !== nc) {
        highestChanged = p;
        break;
      }
    }

    if (highestChanged < 0) {
      this.relayoutActive(true);
      return;
    }

    const nextGlyphs = new Array(nL);
    for (let p = maxL - 1; p >= 0; p -= 1) {
      const oi = oL - 1 - p;
      const ni = nL - 1 - p;
      const hasOld = p < oL;
      const hasNew = p < nL;

      if (
        hasOld &&
        hasNew &&
        (p > highestChanged || (!isDigitChar(this.glyphs[oi].ch) && this.glyphs[oi].ch === nextText[ni]))
      ) {
        const g = this.glyphs[oi];
        g.exiting = false;
        g.go(pos[ni], 0.0, 1.0, 1.0, 0.0, now, sp, 0.0);
        nextGlyphs[ni] = g;
        continue;
      }

      const delay = p * staggerSec;
      if (hasOld) {
        const g = this.glyphs[oi];
        g.exiting = true;
        g.go(g.cx.target, exitY, 0.4, 0.0, MAX_BLUR_PX, now, sp, delay);
        this.exiting.push(g);
      }
      if (hasNew) {
        const g = new Glyph(nextText[ni], pos[ni], enterY, 0.4, 0.0, MAX_BLUR_PX);
        g.go(pos[ni], 0.0, 1.0, 1.0, 0.0, now, sp, delay);
        nextGlyphs[ni] = g;
      }
    }

    this.glyphs = nextGlyphs;
    this.scheduleFrame();
  }

  scheduleFrame() {
    if (this.disposed || this.rafId) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = 0;
      const active = this.draw();
      if (active) this.scheduleFrame();
    });
  }

  stopFrame() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  draw() {
    if (this.disposed || !this.ctx) return false;
    this.rebuildAtlas();

    const now = this.nowSec();
    let anyActive = false;

    for (const g of this.glyphs) {
      g.cx.stepCheckSettled(now);
      g.cy.stepCheckSettled(now);
      g.cs.stepCheckSettled(now);
      g.co.stepCheckSettled(now);
      g.cb.stepCheckSettled(now);
      if (g.isActive()) anyActive = true;
    }

    for (let i = this.exiting.length - 1; i >= 0; i -= 1) {
      const g = this.exiting[i];
      g.cx.stepCheckSettled(now);
      g.cy.stepCheckSettled(now);
      g.cs.stepCheckSettled(now);
      g.co.stepCheckSettled(now);
      g.cb.stepCheckSettled(now);
      if (!g.isActive()) this.exiting.splice(i, 1);
      else anyActive = true;
    }

    const ctx = this.ctx;
    const dpr = this.dpr;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (!this.glyphs.length && !this.exiting.length) return false;

    const baseY = (this.boxHeight - this.contentHeight) * 0.5;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.globalCompositeOperation = 'source-over';

    const drawGlyph = g => {
      const ag = this.atlasMap.get(g.ch);
      if (!ag) return;
      const op = clamp(g.co.sampleValue(now), 0.0, 1.0);
      if (op <= 0.002) return;

      const x = g.cx.sampleValue(now);
      const y = g.cy.sampleValue(now);
      const s = g.cs.sampleValue(now);
      const blurPx = g.cb.sampleValue(now);
      const blurMix = clamp(blurPx / MAX_BLUR_PX, 0.0, 1.0);

      const ox = x + ag.advance * 0.5;
      const oy = baseY + y + this.contentHeight * 0.55;
      const unscaledX0 = x - ag.padX;
      const unscaledY0 = baseY + y - ag.padY;
      const dx = ox + (unscaledX0 - ox) * s;
      const dy = oy + (unscaledY0 - oy) * s;
      const dw = ag.cellW * s;
      const dh = ag.cellH * s;

      if (blurMix < 0.999) {
        ctx.globalAlpha = op * (1.0 - blurMix);
        ctx.drawImage(this.atlasSharp, ag.sx, ag.sy, ag.sw, ag.sh, dx, dy, dw, dh);
      }
      if (blurMix > 0.001) {
        ctx.globalAlpha = op * blurMix;
        ctx.drawImage(this.atlasBlur, ag.sx, ag.sy, ag.sw, ag.sh, dx, dy, dw, dh);
      }
    };

    for (const g of this.exiting) drawGlyph(g);
    for (const g of this.glyphs) drawGlyph(g);

    // Step 220ms highlight color tween matching Qt ColorAnimation { duration: 220 }
    if (Math.abs(this.highlightMix - this.highlightTarget) > 0.001) {
      const t = clamp((performance.now() - this.highlightStartTime) / 220, 0, 1);
      this.highlightMix = this.highlightStart + (this.highlightTarget - this.highlightStart) * t;
      if (t < 1) anyActive = true;
      else this.highlightMix = this.highlightTarget;
    }

    // Tint white glyph alpha with current CSS color (brightening toward #ffffff while dragging)
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-in';
    if (this.highlightMix > 0.001) {
      const m = this.color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
      if (m) {
        const r = Math.round(Number(m[1]) + (255 - Number(m[1])) * this.highlightMix);
        const g = Math.round(Number(m[2]) + (255 - Number(m[2])) * this.highlightMix);
        const b = Math.round(Number(m[3]) + (255 - Number(m[3])) * this.highlightMix);
        const baseA = m[4] !== undefined ? Number(m[4]) : 1;
        const a = baseA + (1 - baseA) * this.highlightMix;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(4)})`;
      } else {
        ctx.fillStyle = this.highlightMix > 0.5 ? '#ffffff' : this.color;
      }
    } else {
      ctx.fillStyle = this.color;
    }
    ctx.fillRect(0, 0, this.boxWidth, this.boxHeight);

    // Vertical 22% / 78% feather mask matching numeric_text.frag
    ctx.globalCompositeOperation = 'destination-in';
    const grad = ctx.createLinearGradient(0, 0, 0, this.boxHeight);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.22, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.78, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.boxWidth, this.boxHeight);

    ctx.restore();
    return anyActive;
  }

  dispose() {
    this.disposed = true;
    this.stopFrame();
    this.canvas.remove();
    this.element.classList.remove('has-numeric-text', 'is-numeric-trailing');
  }
}
