// Full 1:1 WebGPU (WGSL) port of Solarium shaders.js + shader-stages.js.
// Original GLSL files remain intact for easy revert.

export const PYRAMID_WGSL = /* wgsl */ `
struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  var p = vec2f(-1.0, -1.0);
  if (vid == 1u) { p = vec2f(3.0, -1.0); }
  else if (vid == 2u) { p = vec2f(-1.0, 3.0); }
  var out: VSOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

struct PyramidUniforms {
  sourceExtent: vec2f,
  sampleAxis: vec2f,
};

@group(0) @binding(0) var u_source: texture_2d<f32>;
@group(0) @binding(1) var u_sampler: sampler;
@group(0) @binding(2) var<uniform> u: PyramidUniforms;

fn sampleOffset(uv: vec2f, offset: f32) -> vec4f {
  return textureSampleLevel(u_source, u_sampler, uv + offset * u.sampleAxis / max(u.sourceExtent, vec2f(1.0)), 0.0);
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4f {
  let uv = in.uv;
  return sampleOffset(uv, 0.0) * 0.501429021358
    + (sampleOffset(uv, 0.5) + sampleOffset(uv, -0.5)) * 0.304832994938
    + (sampleOffset(uv, 1.5) + sampleOffset(uv, -1.5)) * -0.067740596831
    + (sampleOffset(uv, 2.5) + sampleOffset(uv, -2.5)) * 0.012193299830;
}
`;

export const FROST_WGSL = /* wgsl */ `
struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  var p = vec2f(-1.0, -1.0);
  if (vid == 1u) { p = vec2f(3.0, -1.0); }
  else if (vid == 2u) { p = vec2f(-1.0, 3.0); }
  var out: VSOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

struct FrostUniforms {
  sourceExtent: vec2f,
  sampleAxis: vec2f,
  sigma: f32,
  _pad0: f32,
  _pad1: f32,
  _pad2: f32,
};

@group(0) @binding(0) var u_source: texture_2d<f32>;
@group(0) @binding(1) var u_sampler: sampler;
@group(0) @binding(2) var<uniform> u: FrostUniforms;

@fragment
fn fs(in: VSOut) -> @location(0) vec4f {
  let uv = in.uv;
  let sigma = max(u.sigma, 0.5);
  let stepUv = u.sampleAxis / max(u.sourceExtent, vec2f(1.0));
  var acc = textureSampleLevel(u_source, u_sampler, uv, 0.0);
  var wsum: f32 = 1.0;
  let inv2s2 = 0.5 / (sigma * sigma);
  let stepPx = max(1.0, sigma * 0.45);
  for (var i: i32 = 1; i <= 6; i = i + 1) {
    let off = f32(i) * stepPx;
    let w = exp(-off * off * inv2s2);
    let delta = stepUv * off;
    let c1 = textureSampleLevel(u_source, u_sampler, clamp(uv + delta, vec2f(0.001), vec2f(0.999)), 0.0);
    let c2 = textureSampleLevel(u_source, u_sampler, clamp(uv - delta, vec2f(0.001), vec2f(0.999)), 0.0);
    acc += w * (c1 + c2);
    wsum += 2.0 * w;
  }
  return acc / wsum;
}
`;

export const GLASS_WGSL = /* wgsl */ `
const MAX_RECTANGLES: i32 = 16;

// All fields are vec4f or array<vec4f, N> so byte offsets are exact multiples of 16.
// Total: 88 vec4f = 352 f32 = 1408 bytes.
struct GlassUniforms {
  // Core (0..3)
  u0: vec4f, // resolution.xy, touchPoint.xy
  u1: vec4f, // pressStretch.xy, contentsScale, pressGlow
  u2: vec4f, // pressGlowScale, pressProgress, pressInflate, glassOpacity
  u3: vec4f, // shapeMergeSmoothness, cornerRadius, cornerRoundnessExponent, rectangleCount

  // Backdrop direct vec4s (4..18)
  bg_u_backdropMap0: vec4f,
  bg_u_sdfMap0: vec4f,
  bg_displacementMat: vec4f,
  bg_blurAlpha: vec4f,
  bg_blurDistance: vec4f,
  bg_backdropFill: vec4f,
  bg_faceCM: array<vec4f, 3>,
  bg_bleedCM: array<vec4f, 3>,
  bg_shadowCM: array<vec4f, 3>,

  // Backdrop packed vec2s & floats (19..37)
  bg0: vec4f,  // bg_u_sourceExtent.xy, bg_u_backdropMap1.xy
  bg1: vec4f,  // bg_u_sdfMap1.xy, bg_u_sdfExtent.xy
  bg2: vec4f,  // bg_shadowOffset.xy, bg_edgeBleedDistance.xy
  bg3: vec4f,  // bg_bleedDarken.xy, bg_ringShadowOffset.xy
  bg4: vec4f,  // bg_keyFillHighlightDirection.xy, bg_aberrationDirection.xy
  bg5: vec4f,  // bg_u_lastMip, bg_u_sdfDistanceScale, bg_innerRefractionAmount, bg_innerRefractionInverseHeight
  bg6: vec4f,  // bg_outerRefractionAmount, bg_outerRefractionInverseHeight, bg_refractionThreshold0, bg_refractionThreshold1
  bg7: vec4f,  // bg_blurRadius, bg_edgeBleedBlurRadius, bg_edgeBleedAmount, bg_edgeBleedInverseHeight
  bg8: vec4f,  // bg_shadowAmount, bg_shadowInverseHeight, bg_shadowBlurRadius, bg_shadowInverseRadius
  bg9: vec4f,  // bg_shadowContribution, bg_shadowFaceOpacity, bg_edgeBleedOpacity, bg_faceOpacity
  bg10: vec4f, // bg_shadowDistanceOffset, bg_shadowOpacity, bg_refractionOpacity, bg_holdingToneOpacity
  bg11: vec4f, // bg_sdrShadowDistance0, bg_sdrShadowInverse, bg_ringShadowStrokeWidth, bg_ringShadowRadius
  bg12: vec4f, // bg_ringShadowOpacity, bg_ringShadowMask, bg_keyFillHighlightHeight, bg_keyFillHighlightSpread
  bg13: vec4f, // bg_keyFillHighlightAmount, bg_keyFillHighlightEffectOffset, bg_keyFillHighlightColorBias, bg_blurFillBlurRadius
  bg14: vec4f, // bg_blurFillLightenOpacity, bg_blurFillDarkenOpacity, bg_blurFillNormalOpacity, bg_aberrationAmount
  bg15: vec4f, // bg_inverseAberrationHeight, bg_aberrationOffset, bg_sdrWhiteValue, bg_clampLimit
  bg16: vec4f, // bg_faceMaxLumaComplement, bg_preserveHue, bg_blurFillEnabled, bg_strokeMode
  bg17: vec4f, // bg_highlightExtension, bg_wantsHighlightBiasCorrection, bg_hasChromaticAberration, bg_hasOuterRefraction
  bg18: vec4f, // bg_hasEdgeBleed, bg_edrScale, bg_useFrost, pad

  // Highlight direct vec4s (38..45)
  hl_u_sdfMap0: vec4f,
  hl_keyColor: vec4f,
  hl_fillColor: vec4f,
  hl_groupCM: array<vec4f, 5>,

  // Highlight packed vec2s & floats (46..52)
  hl0: vec4f, // hl_u_sdfMap1.xy, hl_keyDirection.xy
  hl1: vec4f, // hl_fillDirection.xy, hl_u_sdfDistanceScale, hl_keyHeight
  hl2: vec4f, // hl_keySpread, hl_keyAmount, hl_fillHeight, hl_fillSpread
  hl3: vec4f, // hl_fillAmount, hl_curvature, hl_effectOffset, hl_diffuseKeyHeight
  hl4: vec4f, // hl_diffuseKeySpread, hl_diffuseKeyAmount, hl_diffuseFillHeight, hl_diffuseFillSpread
  hl5: vec4f, // hl_diffuseFillAmount, hl_hasDiffuse, hl_effectiveGroupGain, hl_groupOpacity
  hl6: vec4f, // hl_groupBlend, pad, pad, pad

  // Contrast / edge (53..55)
  edge_u_sdfMap0: vec4f,
  edge0: vec4f, // edge_u_sdfMap1.xy, edge_offsetHDR, edge_opacity
  edge1: vec4f, // edge_width, pad, pad, pad

  // Rectangles (56..87)
  rectangles: array<vec4f, 16>,
  rectangleParams: array<vec4f, 16>,
};

struct VSOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  var p = vec2f(-1.0, -1.0);
  if (vid == 1u) { p = vec2f(3.0, -1.0); }
  else if (vid == 2u) { p = vec2f(-1.0, 3.0); }
  var out: VSOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@group(0) @binding(0) var u_background: texture_2d<f32>;
@group(0) @binding(1) var u_frost: texture_2d<f32>;
@group(0) @binding(2) var u_sampler: sampler;
@group(0) @binding(3) var<uniform> u: GlassUniforms;

fn saturateExact(value: f32) -> f32 { return clamp(value, 0.0, 1.0); }

fn continuousCornerField(q: vec2f, shapeHalfExtent: vec2f, equalCornerRadius: f32, continuousCorner: vec2f) -> vec3f {
  let a = abs(q);
  let K: f32 = 1.5286649465560913;
  let C1: f32 = 0.9260540008544922;
  let C2: f32 = 3.1560099124908447;
  let C3: f32 = -3.6412200927734375;
  let C4: f32 = 1.268030047416687;
  let C5: f32 = 0.2685309946537018;
  let C6: f32 = -0.5286650061607361;
  let C7: f32 = 0.6541655659675598;
  let C8: f32 = 0.3458344340324402;

  let rho = abs(equalCornerRadius);
  let r0 = rho * K;
  let rc = mix(r0, rho, max(continuousCorner.x, continuousCorner.y));
  let d = a - shapeHalfExtent;
  let cq = d + rc;

  let uv = abs(max(vec2f(0.0), (d + r0) / r0));
  let uvLength = length(uv);
  let maximum = max(uv.x, uv.y);
  let minimum = min(uv.x, uv.y);
  let t = select(saturateExact(minimum / maximum), 0.0, maximum == 0.0);
  var polynomial = C2 - C1 * t;
  polynomial = polynomial * t + C3;
  polynomial = polynomial * t + C4;
  polynomial = polynomial * t + C5;
  let denominator = 1.0 - t * t * saturateExact(uvLength) * polynomial;
  let d0 = uvLength + 1.0 - 1.0 / denominator;

  let v = max(vec2f(0.0), K * uv + C6);
  let d1 = C7 * length(v) + C8;
  let dx = mix(d0, d1, continuousCorner.x);
  let dy = mix(d0, d1, continuousCorner.y);
  let direction = select(-1.0, 1.0, uv.y > uv.x);
  let alpha = saturateExact(0.5 - direction + direction * t);
  let dn = mix(dx, dy, alpha) - 1.0;

  let gp = max(vec2f(0.0), cq);
  let gpLength = length(gp);
  var gradient: vec2f;
  if (gpLength > 0.0) {
    gradient = gp / gpLength;
  } else {
    gradient = select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), cq.x > cq.y);
  }
  let distance = min(max(cq.x, cq.y), 0.0) + r0 * dn;
  let signedGradient = gradient * vec2f(
    select(-1.0, 1.0, q.x >= 0.0),
    select(-1.0, 1.0, q.y >= 0.0)
  );
  return vec3f(distance, signedGradient);
}

fn safeNormal(v: vec2f) -> vec2f {
  let magnitude = dot(v, v);
  return select(vec2f(1.0, 0.0), v * inverseSqrt(magnitude), magnitude > 1e-12);
}

fn pressedSampleCoord(fragmentCoord: vec2f) -> vec2f {
  let u_pressInflate = u.u2.z;
  let u_pressProgress = u.u2.y;
  let u_pressStretch = u.u1.xy;
  let u_contentsScale = u.u1.z;
  let u_resolution = u.u0.xy;
  let u_rectangleCount = i32(u.u3.w);
  if (u_pressInflate <= 0.0001 || (u_pressProgress <= 0.0005 && dot(u_pressStretch, u_pressStretch) <= 0.00001)) {
    return fragmentCoord;
  }
  var centerPx = u_resolution * 0.5;
  if (u_rectangleCount > 0) {
    let r0 = u.rectangles[0];
    centerPx = (r0.xy + r0.zw * 0.5) * u_contentsScale;
  }
  var local = fragmentCoord - centerPx;
  local -= u_pressStretch * (5.0 * u_contentsScale);
  let inflate = 1.0 + u_pressInflate * clamp(u_pressProgress, 0.0, 1.35);
  let ax = min(abs(u_pressStretch.x), 1.35);
  let ay = min(abs(u_pressStretch.y), 1.35);
  let sx = inflate * (1.0 + 0.065 * ax - 0.028 * ay);
  let sy = inflate * (1.0 + 0.065 * ay - 0.028 * ax);
  local /= vec2f(max(0.85, sx), max(0.85, sy));
  return centerPx + local;
}

fn rectangleField(p: vec2f, rectangle: vec4f, radiusIn: f32) -> vec3f {
  let halfSize = rectangle.zw * 0.5;
  let q = p - rectangle.xy - halfSize;
  let radius = clamp(radiusIn, 0.0, min(halfSize.x, halfSize.y));
  if (radius <= 0.0001) {
    let d = abs(q) - halfSize;
    let outside = max(d, vec2f(0.0));
    let outsideLen = length(outside);
    let gradient = select(
      select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), d.x > d.y),
      safeNormal(outside),
      outsideLen > 0.0001
    );
    return vec3f(
      outsideLen + min(max(d.x, d.y), 0.0),
      gradient * vec2f(select(1.0, -1.0, q.x < 0.0), select(1.0, -1.0, q.y < 0.0))
    );
  }
  let fits = clamp((vec2f(1.5286649465560913) - halfSize / radius) / 0.5286650061607361, vec2f(0.0), vec2f(1.0));
  let continuous = clamp((u.u3.z - 2.0) * 0.5, 0.0, 1.0);
  return continuousCornerField(q, halfSize, radius, mix(vec2f(1.0), fits, continuous));
}

fn glassField(pIn: vec2f) -> vec4f {
  let u_contentsScale = u.u1.z;
  let u_resolution = u.u0.xy;
  let u_shapeMergeSmoothness = u.u3.x;
  let u_cornerRadius = u.u3.y;
  let u_rectangleCount = i32(u.u3.w);
  let p = pressedSampleCoord(pIn * u_contentsScale) / u_contentsScale;
  var distance: f32 = 1e10;
  var gradient = vec2f(1.0, 0.0);
  var membership: f32 = 0.0;
  let k = max(u_shapeMergeSmoothness * u_resolution.y / u_contentsScale, 0.0);
  for (var i: i32 = 0; i < MAX_RECTANGLES; i = i + 1) {
    if (i >= u_rectangleCount) { break; }
    let rect = u.rectangles[i];
    let param = u.rectangleParams[i];
    let weight = clamp(param.y, 0.0, 1.0);
    if (min(rect.z, rect.w) <= 0.0 || weight <= 0.0) { continue; }
    let radius = select(u_cornerRadius, param.x, param.x >= 0.0);
    let field = rectangleField(p, rect, radius);
    if (membership == 0.0) {
      distance = field.x;
      gradient = field.yz;
      membership = weight;
    } else {
      let h = select(0.0, clamp(1.0 - abs(distance - field.x) / k, 0.0, 1.0), k > 0.0001);
      let blend = select(0.5 * h, 1.0 - 0.5 * h, distance <= field.x);
      let united = min(distance, field.x) - 0.25 * k * h * h;
      let normal = safeNormal(mix(field.yz, gradient, blend));
      distance = mix(distance, united, weight);
      gradient = safeNormal(mix(gradient, normal, weight));
      let support = max(membership, clamp(1.0 - field.x / max(k, 0.000001), 0.0, 1.0));
      membership = mix(membership, support, weight);
    }
  }
  return vec4f(distance, gradient, membership);
}

// ── BACKDROP STAGE ──
fn bg_mapPoint(p: vec2f, a: vec4f, b: vec2f) -> vec2f {
  return vec2f(dot(p, a.xy) + b.x, dot(p, a.zw) + b.y);
}
fn bg_lodForRadius(radius: f32) -> f32 {
  let q = select(radius, 1.0 + 0.5 * radius, radius < 2.0);
  return max(0.0, log2(max(q, 1e-6)));
}
fn bg_blurStopRamp(value: f32, lower: f32, upper: f32) -> f32 {
  let span = upper - lower;
  if (abs(span) <= 1e-6) { return select(1.0, 0.0, value < upper); }
  return saturate((value - lower) / span);
}
fn bg_blurStopWeights(value: f32) -> vec3f {
  return vec3f(
    bg_blurStopRamp(value, u.bg_blurDistance.x, u.bg_blurDistance.y),
    bg_blurStopRamp(value, u.bg_blurDistance.y, u.bg_blurDistance.z),
    bg_blurStopRamp(value, u.bg_blurDistance.z, u.bg_blurDistance.w)
  );
}
fn bg_samplePyramidLOD(p: vec2f, lod: f32) -> vec4f {
  return textureSampleLevel(u_background, u_sampler, p / u.bg0.xy, clamp(lod, 0.0, u.bg5.x));
}
fn bg_sampleSourceLOD(p: vec2f, semanticLOD: f32) -> vec4f {
  return bg_samplePyramidLOD(p, semanticLOD);
}
fn bg_sampleDiamond(p: vec2f, radius: f32) -> vec4f {
  let lod = bg_lodForRadius(radius);
  let d = vec2f(0.5 * exp2(lod));
  return 0.25 * (
    bg_sampleSourceLOD(p + vec2f( d.x,  d.y), lod) +
    bg_sampleSourceLOD(p + vec2f( d.x, -d.y), lod) +
    bg_sampleSourceLOD(p + vec2f(-d.x,  d.y), lod) +
    bg_sampleSourceLOD(p + vec2f(-d.x, -d.y), lod)
  );
}
fn bg_blur(p: vec2f, radius: f32, fragCoord: vec2f) -> vec4f {
  if (radius < 1.0) { return bg_sampleSourceLOD(p, 0.0); }
  let lod = max(0.0, log2(radius) - 1.5);
  let GOLDEN: f32 = 2.39996323;
  let spin = 6.2831853 * fract(52.9829189 * fract(dot(fragCoord, vec2f(0.06711056, 0.00583715))));
  var acc = bg_sampleSourceLOD(p, lod);
  var wsum: f32 = 1.0;
  for (var i: i32 = 0; i < 16; i = i + 1) {
    let f = (f32(i) + 0.5) / 16.0;
    let r = sqrt(f);
    let a = f32(i) * GOLDEN + spin;
    let w = exp(-2.0 * f);
    acc += w * bg_sampleSourceLOD(p + vec2f(cos(a), sin(a)) * (r * radius), lod);
    wsum += w;
  }
  return acc / wsum;
}
fn bg_sampleFrost(p: vec2f) -> vec4f {
  let uv = clamp(p / max(u.bg0.xy, vec2f(1.0)), vec2f(0.001), vec2f(0.999));
  return textureSampleLevel(u_frost, u_sampler, uv, 0.0);
}
fn bg_sampleAtRadius(p: vec2f, radius: f32, fragCoord: vec2f) -> vec4f {
  return bg_blur(p, radius, fragCoord);
}
fn bg_straight(pma: vec4f) -> vec3f {
  if (u.bg_backdropFill.a > 0.001) {
    return pma.rgb + u.bg_backdropFill.rgb * (1.0 - pma.a);
  }
  var rgb = pma.rgb;
  rgb.x = select(rgb.x, 0.0, abs(rgb.x) < 1e-6);
  rgb.y = select(rgb.y, 0.0, abs(rgb.y) < 1e-6);
  rgb.z = select(rgb.z, 0.0, abs(rgb.z) < 1e-6);
  return rgb / max(pma.a, 1e-6);
}
fn bg_faceAffine(c: vec3f) -> vec3f {
  return vec3f(
    dot(c, u.bg_faceCM[0].xyz) + u.bg_faceCM[0].w,
    dot(c, u.bg_faceCM[1].xyz) + u.bg_faceCM[1].w,
    dot(c, u.bg_faceCM[2].xyz) + u.bg_faceCM[2].w
  );
}
fn bg_bleedAffine(c: vec3f) -> vec3f {
  return vec3f(
    dot(c, u.bg_bleedCM[0].xyz) + u.bg_bleedCM[0].w,
    dot(c, u.bg_bleedCM[1].xyz) + u.bg_bleedCM[1].w,
    dot(c, u.bg_bleedCM[2].xyz) + u.bg_bleedCM[2].w
  );
}
fn bg_displacedGradient(g: vec2f) -> vec2f {
  return vec2f(dot(g, u.bg_displacementMat.xy), dot(g, u.bg_displacementMat.zw)) * u.bg0.xy;
}
fn bg_directionalGradient(g: vec2f, dir: vec2f, swapResult: bool) -> vec2f {
  let a = u.bg_displacementMat.xy;
  let b = u.bg_displacementMat.zw;
  let ra = vec2f(dot(a, dir), dir.x * a.y - dir.y * a.x);
  let rb = vec2f(dot(b, dir), dir.x * b.y - dir.y * b.x);
  let v = vec2f(dot(ra, g), dot(rb, g));
  return select(v, v.yx, swapResult) * u.bg0.xy;
}
fn bg_refractionCurve(distance: f32, amount: f32, inverseHeight: f32, offset: f32) -> f32 {
  let h = saturate((-distance - offset) * inverseHeight);
  return amount * (1.0 - saturate(sqrt(h * (2.0 - h))));
}
fn bg_aberrate(center: vec2f, delta: vec2f, radius: f32) -> vec4f {
  var acc = vec4f(0.0);
  var alpha: f32 = 0.0;
  var s = bg_sampleDiamond(center + delta, radius);
  var c = bg_straight(s); acc.r += c.r; alpha += s.a;
  s = bg_sampleDiamond(center + delta * (2.0 / 3.0), radius); c = bg_straight(s);
  acc.r += c.r * (2.0 / 3.0); acc.g += c.g * (1.0 / 3.0); alpha += s.a;
  s = bg_sampleDiamond(center + delta * (1.0 / 3.0), radius); c = bg_straight(s);
  acc.r += c.r * (1.0 / 3.0); acc.g += c.g * (2.0 / 3.0); alpha += s.a;
  s = bg_sampleDiamond(center, radius); c = bg_straight(s); acc.g += c.g; alpha += s.a;
  s = bg_sampleDiamond(center - delta * (1.0 / 3.0), radius); c = bg_straight(s);
  acc.g += c.g * (2.0 / 3.0); acc.b += c.b * (1.0 / 3.0); alpha += s.a;
  s = bg_sampleDiamond(center - delta * (2.0 / 3.0), radius); c = bg_straight(s);
  acc.g += c.g * (1.0 / 3.0); acc.b += c.b * (2.0 / 3.0); alpha += s.a;
  s = bg_sampleDiamond(center - delta, radius); c = bg_straight(s);
  acc.b += c.b; alpha += s.a;
  let a = alpha / 7.0;
  return vec4f(acc.rgb * vec3f(0.5, 1.0 / 3.0, 0.5) * a, a);
}
fn bg_cdfCurve(t: f32) -> f32 {
  let x = saturate(0.25 * t + 0.5);
  let z = 4.0 * x - 2.0;
  return (((0.002954483 * z * z - 0.034454346) * z * z + 0.16821289) * z * z - 0.560546875) * z + 0.5;
}
fn bg_sourceOver(source: vec4f, destination: vec4f) -> vec4f {
  return source + destination * (1.0 - source.a);
}
fn bg_lumaComplement(rgb: vec3f) -> vec3f {
  let bg_faceMaxLumaComplement = u.bg16.x;
  if (bg_faceMaxLumaComplement <= 0.0) { return rgb; }
  let l = dot(rgb, vec3f(0.2126, 0.7152, 0.0722));
  let a = saturate(1.0 - l * bg_faceMaxLumaComplement);
  return mix(vec3f(a * l), a * rgb, vec3f(1.0 + 0.3 * (1.0 - a)));
}
fn bg_sdfPixelWidth(gradient: vec2f, outputToSDF: vec4f) -> f32 {
  let ddx = gradient.x * outputToSDF.x + gradient.y * outputToSDF.z;
  let ddy = gradient.x * outputToSDF.y + gradient.y * outputToSDF.w;
  return max((abs(ddx) + abs(ddy)) * u.bg5.y, 1e-4);
}

fn bg_main(p: vec2f, fragCoord: vec2f) -> vec4f {
  let backdropP = bg_mapPoint(p, u.bg_u_backdropMap0, u.bg0.zw);
  let sdfP = bg_mapPoint(p, u.bg_u_sdfMap0, u.bg1.xy);
  let field = glassField(sdfP);
  let distance = field.r;
  let gradient = field.gb;
  let fw = bg_sdfPixelWidth(gradient, u.bg_u_sdfMap0);
  let coverage = saturate(0.5 - distance / fw) * field.a;

  var highlight: f32 = 0.0;
  let bg_keyFillHighlightHeight = u.bg12.z;
  let bg_keyFillHighlightSpread = u.bg12.w;
  let bg_keyFillHighlightAmount = u.bg13.x;
  let bg_keyFillHighlightEffectOffset = u.bg13.y;
  let bg_keyFillHighlightColorBias = u.bg13.z;
  let bg_strokeMode = u.bg16.w;
  if (bg_keyFillHighlightHeight > 0.0) {
    let x = distance + bg_keyFillHighlightEffectOffset;
    let halfAA = 0.5 * fw;
    var excluded = x >= halfAA;
    excluded = excluded || select(bg_keyFillHighlightHeight + halfAA <= -x, coverage >= 1.0, bg_strokeMode != 0.0);
    if (!excluded && field.a != 0.0) {
      let invH = 1.0 / bg_keyFillHighlightHeight;
      let invAA = 1.0 / fw;
      var edgeGain: f32 = 1.0;
      var edgeMask = 1.0 - coverage;
      if (bg_strokeMode == 0.0) {
        let v = 1.0 - saturate(-x * invH);
        edgeGain = mix(select(0.0, 1.0, v != 0.0), v, 0.75);
        edgeMask = saturate((x + bg_keyFillHighlightHeight) * invAA + 0.5);
      }
      let spatial = edgeGain * field.a * edgeMask * saturate(0.5 - x * invAA);
      let spreadDenom = max(1.0 - bg_keyFillHighlightSpread, 1e-6);
      let directional = dot(u.bg4.xy, gradient);
      var lobes = saturate((vec2f(directional, -directional) - bg_keyFillHighlightSpread) / spreadDenom);
      lobes *= spatial;
      lobes /= max(vec2f(1e-6), 1.0 + bg_keyFillHighlightAmount * (1.0 - lobes));
      highlight = lobes.x + lobes.y;
    }
  }

  var ringAlpha: f32 = 0.0;
  let bg_ringShadowOpacity = u.bg12.x;
  let bg_ringShadowMask = u.bg12.y;
  if (bg_ringShadowOpacity > 0.0 && (coverage > 0.0 || bg_ringShadowMask < 1.0)) {
    let ringField = glassField(sdfP + u.bg3.zw * u.bg1.zw);
    let radius = max(u.bg11.w, 1e-6);
    let x = ringField.r / radius;
    let stroke = u.bg11.z / radius;
    let core = saturate(bg_cdfCurve(0.70710678 * x) - bg_cdfCurve(0.70710678 * (x + stroke)));
    ringAlpha = bg_ringShadowOpacity * ringField.a * core * mix(1.0, coverage, bg_ringShadowMask);
  }

  var result = vec4f(0.0);
  let bg_shadowOpacity = u.bg10.y;
  if (coverage < 1.0 && bg_shadowOpacity > 0.0) {
    let sf = glassField(sdfP + u.bg2.xy * u.bg1.zw);
    let sd = sf.r;
    let shadowDisplacement = bg_refractionCurve(sd, u.bg8.x, u.bg8.y, u.bg10.x);
    let shadowP = backdropP + bg_displacedGradient(gradient) * shadowDisplacement;
    let shadowCoverage = bg_shadowOpacity * sf.a * bg_cdfCurve(sd * u.bg8.w);
    var shadowRGB: vec3f;
    var shadowA: f32;
    let bg_shadowContribution = u.bg9.x;
    let bg_shadowFaceOpacity = u.bg9.y;
    if (bg_shadowContribution > 1e-6) {
      let sc = bg_straight(bg_sampleAtRadius(shadowP, u.bg8.z, fragCoord));
      shadowRGB = vec3f(
        dot(sc, u.bg_shadowCM[0].xyz),
        dot(sc, u.bg_shadowCM[1].xyz),
        dot(sc, u.bg_shadowCM[2].xyz)
      ) * bg_shadowContribution + vec3f(u.bg_shadowCM[0].w, u.bg_shadowCM[1].w, u.bg_shadowCM[2].w);
      shadowA = mix(bg_shadowFaceOpacity, 1.0, bg_shadowContribution);
    } else {
      shadowRGB = vec3f(u.bg_shadowCM[0].w, u.bg_shadowCM[1].w, u.bg_shadowCM[2].w);
      shadowA = bg_shadowFaceOpacity;
    }
    result = vec4f(shadowRGB, shadowA) * shadowCoverage;
  }

  let bg_faceOpacity = u.bg9.w;
  if (coverage > 0.0) {
    let inner = bg_refractionCurve(distance, u.bg5.z, u.bg5.w, 0.0);
    let faceP = backdropP + bg_displacedGradient(gradient) * inner;
    let adjustedDistance = distance + inner;
    let w = bg_blurStopWeights(adjustedDistance);
    let radius = (u.bg_blurAlpha.x - dot(u.bg_blurAlpha.yzw, w)) * u.bg7.x;
    var facePMA: vec4f;
    if (u.bg17.z != 0.0 && u.bg14.w != 0.0) {
      let aberr = bg_refractionCurve(distance, u.bg14.w, u.bg15.x, u.bg15.y);
      let delta = bg_directionalGradient(gradient, u.bg4.zw, true) * aberr;
      facePMA = bg_aberrate(faceP, delta, radius);
    } else {
      facePMA = bg_sampleAtRadius(faceP, radius, fragCoord);
    }
    var face = bg_straight(facePMA);
    var faceA: f32 = 1.0;

    if (u.bg16.z != 0.0) {
      var broadSample: vec4f;
      if (u.bg18.z != 0.0) {
        broadSample = bg_sampleFrost(backdropP);
      } else {
        broadSample = bg_blur(backdropP, u.bg13.w, fragCoord);
      }
      let broad = bg_straight(broadSample);
      let bg_blurFillLightenOpacity = u.bg14.x;
      let bg_blurFillDarkenOpacity = u.bg14.y;
      let bg_blurFillNormalOpacity = u.bg14.z;
      let base = bg_blurFillDarkenOpacity * min(face, broad)
        + bg_blurFillLightenOpacity * max(face, broad)
        + (1.0 - bg_blurFillDarkenOpacity - bg_blurFillLightenOpacity) * face;
      face = mix(base, broad, bg_blurFillNormalOpacity);
    }

    let bg_refractionOpacity = u.bg10.z;
    if (u.bg17.w != 0.0 && bg_refractionOpacity > 0.0) {
      let outer = bg_refractionCurve(distance, u.bg6.x, u.bg6.y, 0.0);
      let outerDistance = distance + outer;
      let ow = bg_blurStopWeights(outerDistance);
      let outerRadius = (u.bg_blurAlpha.x - dot(u.bg_blurAlpha.yzw, ow)) * u.bg7.x;
      let outerP = backdropP + bg_displacedGradient(gradient) * outer;
      let outerPMA = bg_sampleAtRadius(outerP, outerRadius, fragCoord);
      let outerStraight = bg_straight(outerPMA);
      let t = saturate((distance - u.bg6.z) / (u.bg6.w - u.bg6.z));
      let outerMix = t * bg_refractionOpacity;
      face = mix(face, outerStraight, outerMix);
      faceA = mix(faceA, outerPMA.a, outerMix);
    }

    face = bg_lumaComplement(face);
    face = mix(face, bg_faceAffine(face), bg_faceOpacity);

    let bg_edgeBleedOpacity = u.bg9.z;
    if (u.bg18.x != 0.0 && bg_edgeBleedOpacity > 0.0) {
      let bleedAmount = bg_refractionCurve(distance, u.bg7.z, u.bg7.w, 0.0);
      let bleedP = backdropP + bg_displacedGradient(gradient) * bleedAmount;
      var bleed = bg_straight(bg_sampleAtRadius(bleedP, u.bg7.y, fragCoord));
      bleed = bg_bleedAffine(bleed);
      let edgeT = saturate((distance - u.bg2.z) / (u.bg2.w - u.bg2.z));
      let lum = saturate(dot(face, vec3f(0.2126, 0.7152, 0.0722)));
      let darkBase = u.bg3.x * lum + u.bg3.y;
      var dark = darkBase * darkBase;
      dark *= dark;
      face = mix(face, bleed, dark * edgeT * bg_edgeBleedOpacity);
    }

    let faceOut = vec4f(face, faceA);
    result = mix(result, faceOut, coverage);
  }

  result = bg_sourceOver(vec4f(0.0, 0.0, 0.0, ringAlpha), result);
  if (highlight > 1e-6) {
    let alphaComplement = 1.0 - result.a;
    var backdropOriginal = vec3f(0.0);
    var highlightRGB = result.rgb;
    if (result.a < 1.0) {
      backdropOriginal = bg_straight(bg_sampleSourceLOD(backdropP, 0.0));
      var transformed = bg_lumaComplement(backdropOriginal);
      transformed = bg_faceAffine(transformed);
      if (u.bg17.y != 0.0) {
        transformed = select(max(transformed, backdropOriginal), min(transformed, backdropOriginal), bg_keyFillHighlightColorBias < 0.0);
      }
      let fill = mix(backdropOriginal, transformed, bg_faceOpacity * highlight);
      highlightRGB += alphaComplement * fill;
    }
    let bias = bg_keyFillHighlightColorBias * highlight;
    highlightRGB *= 1.0 + bias * (3.0 - 2.0 * highlightRGB);
    let newAlpha = result.a + alphaComplement * highlight * select(0.0, 1.0, u.bg17.x != 0.0);
    result = vec4f(highlightRGB - (1.0 - newAlpha) * backdropOriginal, newAlpha);
  }

  let bg_holdingToneOpacity = u.bg10.w;
  if (bg_holdingToneOpacity > 0.0) {
    let fade = (1.0 - saturate((distance - u.bg11.x) * u.bg11.y)) * bg_holdingToneOpacity;
    let a = saturate(result.a);
    let toneTarget = vec4f(u.bg15.z * result.rgb * a / max(result.a, 1e-6), a);
    result = mix(result, toneTarget, fade);
  }

  let bg_clampLimit = u.bg15.w;
  if (bg_clampLimit > 0.0) {
    var c = result.rgb / max(result.a, 1e-6);
    if (u.bg16.y != 0.0) {
      let peak = max(c.r, max(c.g, c.b));
      if (peak > bg_clampLimit) { c *= bg_clampLimit / peak; }
    } else {
      c = clamp(c, vec3f(-0.75), vec3f(bg_clampLimit));
    }
    result = vec4f(c * result.a, result.a);
  }

  return vec4f(result.rgb * u.bg18.y, result.a);
}

// ── HIGHLIGHT STAGE ──
fn hl_mapPoint(p: vec2f, a: vec4f, b: vec2f) -> vec2f {
  return vec2f(dot(p, a.xy) + b.x, dot(p, a.zw) + b.y);
}
fn hl_nativeEpsilon() -> f32 { return 0.000100016594; }
fn hl_safeDenominator(v: f32) -> f32 { return max(v, hl_nativeEpsilon()); }
fn hl_correctedWeight(lobe: f32, amount: f32) -> f32 {
  return lobe / hl_safeDenominator(1.0 + (1.0 - lobe) * amount);
}
fn hl_pixelWidth(normal: vec2f) -> f32 {
  let dx = normal.x * u.hl_u_sdfMap0.x + normal.y * u.hl_u_sdfMap0.z;
  let dy = normal.x * u.hl_u_sdfMap0.y + normal.y * u.hl_u_sdfMap0.w;
  return max((abs(dx) + abs(dy)) * u.hl1.z, hl_nativeEpsilon());
}
fn hl_lobe(x: f32, fw: f32, normal: vec2f, direction: vec2f, height: f32, spread: f32, curve: f32, curvedProfile: bool) -> f32 {
  let radial = saturate(x / height);
  let profile = select(1.0 - radial, mix(select(0.0, 1.0, radial < 1.0), 1.0 - radial, curve), curvedProfile);
  let band = saturate(x / fw + 0.5) * profile * saturate((height - x) / fw + 0.5);
  let angular = saturate((dot(direction, normal) - spread) / max(1.0 - spread, hl_nativeEpsilon()));
  return select(band * angular, 0.0, x < -5.0);
}
fn hl_main(p: vec2f) -> vec4f {
  let field = glassField(hl_mapPoint(p, u.hl_u_sdfMap0, u.hl0.xy));
  let gradientLength = length(field.gb);
  if (field.a == 0.0 || gradientLength <= 1e-12) { return vec4f(0.0); }
  let normal = field.gb / gradientLength;
  let x = -(field.r + u.hl3.z) / gradientLength;
  let fw = hl_pixelWidth(normal);

  let hl_hasDiffuse = u.hl5.y;
  let hl_keyDirection = u.hl0.zw;
  let resolvedFillDirection = select(u.hl1.xy, -hl_keyDirection, hl_hasDiffuse != 0.0);
  let key = hl_lobe(x, fw, normal, hl_keyDirection, u.hl1.w, u.hl2.x, u.hl3.y, true);
  let fill = hl_lobe(x, fw, normal, resolvedFillDirection, u.hl2.z, u.hl2.w, u.hl3.y, true);
  var diffuseKey: f32 = 0.0;
  var diffuseFill: f32 = 0.0;
  if (hl_hasDiffuse != 0.0) {
    diffuseKey = hl_lobe(x, fw, normal, hl_keyDirection, u.hl3.w, u.hl4.x, 1.0, false);
    diffuseFill = hl_lobe(x, fw, normal, resolvedFillDirection, u.hl4.z, u.hl4.w, 1.0, false);
  }
  if (key + fill + diffuseKey + diffuseFill < hl_nativeEpsilon()) {
    return vec4f(0.0);
  }
  var keyWeight = hl_correctedWeight(key, u.hl2.y);
  var fillWeight = hl_correctedWeight(fill, u.hl3.x);
  if (hl_hasDiffuse != 0.0) {
    keyWeight += hl_correctedWeight(diffuseKey, u.hl4.y);
    fillWeight += hl_correctedWeight(diffuseFill, u.hl5.x);
  }
  let result = (u.hl_keyColor * keyWeight + u.hl_fillColor * fillWeight) * field.a;
  return vec4f(result.rgb * u.hl5.z, result.a) * u.hl5.w;
}
fn hl_composite(reflection: vec4f, destination: vec4f) -> vec4f {
  if (u.hl6.x == 0.0) { return bg_sourceOver(reflection, destination); }
  let inputColor = vec4f(destination.rgb / max(destination.a, 0.000001), destination.a);
  let transformed = inputColor.r * u.hl_groupCM[0]
    + inputColor.g * u.hl_groupCM[1]
    + inputColor.b * u.hl_groupCM[2]
    + inputColor.a * u.hl_groupCM[3] + u.hl_groupCM[4];
  let alpha = saturate(transformed.a) * saturate(reflection.a);
  return vec4f(transformed.rgb * alpha, alpha) + destination * (1.0 - alpha);
}

// ── CONTRAST / EDGE STAGE ──
fn edge_mapPoint(p: vec2f, a: vec4f, b: vec2f) -> vec2f {
  return vec2f(dot(p, a.xy) + b.x, dot(p, a.zw) + b.y);
}
fn edge_nativeEpsilon() -> f32 { return 0.000100016594; }
fn edge_cdfCurve(t: f32) -> f32 {
  let x = saturate(0.25 * t + 0.5);
  let z = 4.0 * x - 2.0;
  return (((0.002954483 * z * z - 0.034454346) * z * z + 0.16821289) * z * z - 0.560546875) * z + 0.5;
}
fn edge_distanceFootprint(q: vec2f, centerDistance: f32) -> f32 {
  let qdx = vec2f(u.edge_u_sdfMap0.x, u.edge_u_sdfMap0.z);
  let qdy = vec2f(u.edge_u_sdfMap0.y, u.edge_u_sdfMap0.w);
  let rx = glassField(q + qdx).r;
  let ry = glassField(q + qdy).r;
  return max(abs(rx - centerDistance) + abs(ry - centerDistance), edge_nativeEpsilon());
}
fn edge_main(p: vec2f) -> vec4f {
  let q = edge_mapPoint(p, u.edge_u_sdfMap0, u.edge0.xy);
  let field = glassField(q);
  let edge_opacity = u.edge0.w;
  let edge_width = u.edge1.x;
  if (field.a == 0.0 || edge_opacity <= 0.0 || edge_width <= 0.0) { return vec4f(0.0); }
  let shadowM = field.r + 1.0;
  let shadow = edge_cdfCurve(shadowM * (-1.0 / edge_width));
  let shapeM = field.r + 1.0;
  let fw = edge_distanceFootprint(q, field.r);
  let punchout = saturate((1.0 - shapeM) / fw + 0.5) * field.a;
  let scalar = shadow * field.a * punchout * edge_opacity;
  let hdr = u.edge0.z;
  return vec4f(hdr, hdr, hdr, 1.0) * scalar;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4f {
  let u_resolution = u.u0.xy;
  let u_contentsScale = u.u1.z;
  let p = in.uv * u_resolution / u_contentsScale;
  var face = bg_main(p, in.pos.xy);
  if (u.edge0.w > 0.0 && u.edge1.x > 0.0) {
    face = bg_sourceOver(edge_main(p), face);
  }
  if (u.hl5.w > 0.0) {
    face = hl_composite(hl_main(p), face);
  }
  let press = clamp(u.u2.y, 0.0, 1.0);
  let u_pressGlow = u.u1.w;
  if (press > 0.0001 && u_pressGlow > 0.0) {
    let field = glassField(p);
    let coverage = saturate(0.5 - field.r / max(fwidth(field.r), 0.0001)) * field.a;
    let size = u_resolution / u_contentsScale;
    let radius = clamp(min(size.x, size.y) * 0.8, 24.0, 140.0) * max(u.u2.x, 0.25);
    let delta = (p - u.u0.zw) / radius;
    let glow = exp(-2.0 * dot(delta, delta)) * press * u_pressGlow * coverage;
    face = vec4f(mix(face.rgb, vec3f(face.a), clamp(glow, 0.0, 1.0)), face.a);
  }
  return face * clamp(u.u2.w, 0.0, 1.0);
}
`;
