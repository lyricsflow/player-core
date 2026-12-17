import { LiquidGlass } from './liquid-glass.js';

// The regular platter has its own optical recipe. Its RGB rows already include
// contrast, saturation and material colour; a second tint would flatten it.
const FACE = {
  dark: [
    1.3095703125, -0.303955078125, -0.03057861328125, 0.125,
    -0.09033203125, 1.095703125, -0.0307159423828125, 0.125,
    -0.0904541015625, -0.303955078125, 1.369140625, 0.125,
  ],
  light: [
    0.86328125, -0.326171875, -0.0328369140625, 0.52001953125,
    -0.096923828125, 0.6337890625, -0.032958984375, 0.52001953125,
    -0.09698486328125, -0.326171875, 0.92724609375, 0.52001953125,
  ],
};

// The reflection supplies coverage for a destination colour operation. The
// five columns transform the colour under that mask, rather than the mask's
// white RGB, so the rim retains the surrounding material's hue and contrast.
const RIM_MATRIX = [
  1.1201999187469482, -0.056299999356269836, -0.056299999356269836, 0,
  -0.18940000236034393, 0.9870999455451965, -0.18930000066757202, 0,
  -0.01899999938905239, -0.019099999219179153, 1.1574000120162964, 0,
  0, 0, 0, 1,
  0.14710000157356262, 0.14710000157356262, 0.14710000157356262, 0,
];

function clamp01(v) {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function blendFaceMatrix(matrix, tintRgb, amount) {
  if (amount <= 0.0001) return matrix;
  const inv = 1 - amount;
  const out = new Array(12);
  for (let r = 0; r < 3; r += 1) {
    const o = r * 4;
    out[o] = matrix[o] * inv;
    out[o + 1] = matrix[o + 1] * inv;
    out[o + 2] = matrix[o + 2] * inv;
    out[o + 3] = matrix[o + 3] * inv + tintRgb[r] * amount;
  }
  return out;
}

function buildTintMatrix(tint, saturation, brightness) {
  const a = Math.max(0, Math.min(1, tint[3]));
  const luma = [0.2126, 0.7152, 0.0722];
  const out = [];
  for (let r = 0; r < 3; r += 1) {
    out.push(
      ((1 - saturation) * luma[0] + (r === 0 ? saturation : 0)) * brightness * (1 - a),
      ((1 - saturation) * luma[1] + (r === 1 ? saturation : 0)) * brightness * (1 - a),
      ((1 - saturation) * luma[2] + (r === 2 ? saturation : 0)) * brightness * (1 - a),
      tint[r] * a,
    );
  }
  return out;
}

export function regularMenuOptics(isDark, {
  width,
  height,
  sourceWidth,
  sourceHeight,
  qtOptics = false,
  glassAppearance = 0.5,
  controlWidth = width,
  controlHeight = height,
}) {
  const texelsPerPoint = Math.sqrt(sourceWidth * sourceHeight / (width * height));
  if (qtOptics) {
    const appearance = clamp01(glassAppearance);
    const minDim = Math.min(Math.max(1, controlWidth || width), Math.max(1, controlHeight || height));
    const sizeRamp = Math.max(0, Math.min(1, (minDim - 64) / 96));
    const baseFace = FACE[isDark ? 'dark' : 'light'];

    let face = baseFace;
    let faceOp = 1.0;
    let bfLighten = isDark ? 0.0 : 0.90;
    let bfDarken = isDark ? 0.90 : 0.0;
    let bfNormal = 0.50;

    if (appearance < 0.4997) {
      const u = Math.max(0, Math.min(1, appearance * 2));
      const bfScale = 0.75 + 0.25 * u;
      bfLighten *= bfScale;
      bfDarken *= bfScale;
      bfNormal = (1 - u) * 0.25 + u * 0.50;
      faceOp = lerp(0.72, 1.0, u);
    } else if (appearance > 0.5003) {
      const v = Math.max(0, Math.min(1, (appearance - 0.5) * 2));
      const inv = 1 - v;
      bfLighten = inv * bfLighten + v * 0.90;
      bfDarken = inv * bfDarken + v * 0.90;
      bfNormal = inv * bfNormal + v * 1.0;
      const targetRgb = isDark ? [0.125, 0.125, 0.125] : [1.0, 1.0, 1.0];
      face = blendFaceMatrix(baseFace, targetRgb, 0.50 * v);
    }

    const innerH = Math.max(4, Math.min(0.25 * minDim, 20));
    const innerRefract = Math.max(-0.5 * minDim, -60);
    const outerH = Math.max(4, Math.min(0.20 * minDim, 16));
    const outerRefract = Math.min(0.25 * minDim, 16);
    const faceBlurPx = 4.0 * sizeRamp * texelsPerPoint;
    const maxLumaComp = isDark ? (0.6 - 0.2 * sizeRamp) : 0.0;
    const diffRimH = 8.0 * sizeRamp;

    return {
      bg_innerRefractionAmount: innerRefract,
      bg_innerRefractionInverseHeight: 1 / innerH,
      bg_outerRefractionAmount: outerRefract,
      bg_outerRefractionInverseHeight: 1 / outerH,
      bg_refractionThreshold0: -1,
      bg_refractionThreshold1: 0,
      bg_refractionOpacity: 0.6,
      bg_hasOuterRefraction: 1,
      bg_blurRadius: faceBlurPx,
      bg_blurAlpha: [1, 0.5, 0, -0.5],
      bg_blurDistance: [-0.5 * minDim, -1, 0, 0],
      bg_faceCM: face,
      bg_faceOpacity: faceOp,
      bg_faceMaxLumaComplement: maxLumaComp,
      bg_blurFillEnabled: 1,
      bg_useFrost: 1,
      bg_blurFillBlurRadius: 16.0 * texelsPerPoint,
      bg_blurFillLightenOpacity: bfLighten,
      bg_blurFillDarkenOpacity: bfDarken,
      bg_blurFillNormalOpacity: bfNormal,
      bg_keyFillHighlightDirection: [1, 0],
      bg_keyFillHighlightHeight: 2,
      bg_keyFillHighlightSpread: isDark ? 0.2587890625 : -0.275634765625,
      bg_keyFillHighlightAmount: 0.40,
      bg_keyFillHighlightEffectOffset: -2,
      bg_keyFillHighlightColorBias: -0.25,
      bg_wantsHighlightBiasCorrection: 1,
      bg_shadowAmount: 0,
      bg_shadowInverseHeight: 0,
      bg_shadowOffset: [0, -8 / height],
      bg_shadowInverseRadius: 1 / 8,
      bg_shadowOpacity: 0.040008544921875,
      bg_shadowContribution: 0.30000001192092896,
      bg_shadowFaceOpacity: 0.30000001192092896,
      bg_shadowCM: [
        0.7001953125, -0.000051915645599365234, 0.000051915645599365234, 0,
        0.0000036954879760742188, 0.7001953125, -0.00001531839370727539, 0,
        -0.0000362396240234375, 0.0000362396240234375, 0.7001953125, 0,
      ],
      bg_preserveHue: 0,
      bg_hasChromaticAberration: 0,
      hl_keyDirection: [0, -1],
      hl_fillDirection: [0, 1],
      hl_keyHeight: 1,
      hl_fillHeight: 1,
      hl_keySpread: 0.17364822328090668,
      hl_fillSpread: 0.17364822328090668,
      hl_keyAmount: 0.45,
      hl_fillAmount: 0.35,
      hl_keyColor: [1, 1, 1, 1],
      hl_fillColor: [1, 1, 1, 1],
      hl_curvature: 0.75,
      hl_effectOffset: 0,
      hl_diffuseKeyHeight: diffRimH,
      hl_diffuseFillHeight: diffRimH,
      hl_diffuseKeySpread: 0.6156615614891052,
      hl_diffuseFillSpread: 0.6156615614891052,
      hl_diffuseKeyAmount: 16.0,
      hl_diffuseFillAmount: 16.0,
      hl_hasDiffuse: sizeRamp > 0.01 ? 1 : 0,
      hl_effectiveGroupGain: 1.65,
      hl_groupOpacity: 1,
      hl_groupBlend: 1,
      hl_groupCM: RIM_MATRIX,
      edge_opacity: 0.22,
      edge_width: 1.0,
    };
  }
  return {
    bg_innerRefractionAmount: -24,
    bg_innerRefractionInverseHeight: 1 / 12,
    bg_outerRefractionAmount: 16,
    bg_outerRefractionInverseHeight: 1 / 16,
    bg_refractionThreshold0: -1,
    bg_refractionThreshold1: 0,
    bg_refractionOpacity: 0.60009765625,
    bg_hasOuterRefraction: 1,
    bg_blurRadius: 0,
    bg_blurAlpha: [1, 0.5, 0, -0.5],
    bg_blurDistance: [-24, -1, 0, 0],
    bg_faceCM: FACE[isDark ? 'dark' : 'light'],
    bg_faceOpacity: 1,
    bg_faceMaxLumaComplement: isDark ? 0.4 : 0,
    // Broad undistorted colour is mixed separately from the refracted face.
    // Dark appearance suppresses bright detail; light appearance lifts it.
    bg_blurFillEnabled: 1,
    bg_blurFillBlurRadius: 8 * texelsPerPoint,
    bg_blurFillLightenOpacity: isDark ? 0 : 0.89990234375,
    bg_blurFillDarkenOpacity: isDark ? 0.89990234375 : 0,
    bg_blurFillNormalOpacity: 0.5,
    bg_keyFillHighlightDirection: [1, 0],
    bg_keyFillHighlightHeight: 2,
    bg_keyFillHighlightSpread: isDark ? 0.2587890625 : -0.275634765625,
    bg_keyFillHighlightAmount: 0.5,
    bg_keyFillHighlightEffectOffset: -2,
    bg_keyFillHighlightColorBias: -0.25,
    bg_wantsHighlightBiasCorrection: 1,
    bg_shadowAmount: 0,
    bg_shadowInverseHeight: 0,
    bg_shadowOffset: [0, -8 / height],
    bg_shadowInverseRadius: 1 / 8,
    bg_shadowOpacity: 0.040008544921875,
    bg_shadowContribution: 0.30000001192092896,
    bg_shadowFaceOpacity: 0.30000001192092896,
    bg_shadowCM: [
      0.7001953125, -0.000051915645599365234, 0.000051915645599365234, 0,
      0.0000036954879760742188, 0.7001953125, -0.00001531839370727539, 0,
      -0.0000362396240234375, 0.0000362396240234375, 0.7001953125, 0,
    ],
    bg_preserveHue: 0,
    bg_hasChromaticAberration: 0,
    // The rim is a separate pair of directional lobes, not a uniform stroke.
    // A one-point reflection sits above a much softer eight-point shoulder;
    // both use point-space distances even when the backdrop is downsampled.
    hl_keyDirection: [0, -1],
    hl_fillDirection: [0, 1],
    hl_keyHeight: 1,
    hl_fillHeight: 1,
    hl_keySpread: 0.17364822328090668,
    hl_fillSpread: 0.17364822328090668,
    hl_keyAmount: 0,
    hl_fillAmount: 0,
    hl_keyColor: [1, 1, 1, 1],
    hl_fillColor: [1, 1, 1, 1],
    hl_curvature: 0.75,
    hl_effectOffset: 0,
    hl_diffuseKeyHeight: 8,
    hl_diffuseFillHeight: 8,
    hl_diffuseKeySpread: 0.6156615614891052,
    hl_diffuseFillSpread: 0.6156615614891052,
    hl_diffuseKeyAmount: 11.333333015441895,
    hl_diffuseFillAmount: 11.333333015441895,
    hl_hasDiffuse: 1,
    hl_effectiveGroupGain: 1.2000000476837158,
    hl_groupOpacity: 1,
    hl_groupBlend: 1,
    hl_groupCM: RIM_MATRIX,
    // The backdrop already carries its contrast edge. Adding the generic
    // enclosing stroke here would double the rim and illuminate the sides.
    edge_opacity: 0,
  };
}

export function alertMenuOptics(isDark, { width, height, sourceWidth, sourceHeight }) {
  const texelsPerPoint = Math.sqrt(sourceWidth * sourceHeight / (width * height));
  const tint = isDark ? [0.11, 0.11, 0.13, 0.56] : [0.96, 0.97, 0.99, 0.62];
  const face = buildTintMatrix(tint, isDark ? 1.18 : 1.0, isDark ? 1.04 : 1.0);
  return {
    bg_innerRefractionAmount: -14,
    bg_innerRefractionInverseHeight: 1 / 12,
    bg_outerRefractionAmount: 14,
    bg_outerRefractionInverseHeight: 1 / 14,
    bg_refractionThreshold0: -1,
    bg_refractionThreshold1: 0,
    bg_refractionOpacity: 0.58,
    bg_hasOuterRefraction: 1,
    bg_blurRadius: 0,
    bg_blurAlpha: [1, 0.5, 0, -0.5],
    bg_blurDistance: [-20, -1, 0, 0],
    bg_blurFillEnabled: 1,
    bg_useFrost: 1,
    bg_blurFillBlurRadius: 14.0 * texelsPerPoint,
    bg_blurFillLightenOpacity: isDark ? 0.0 : 0.72,
    bg_blurFillDarkenOpacity: isDark ? 0.72 : 0.0,
    bg_blurFillNormalOpacity: 0.5,
    bg_hasChromaticAberration: 1,
    bg_aberrationAmount: 0.35,
    bg_inverseAberrationHeight: 1 / 12,
    bg_aberrationDirection: [0, 1],
    bg_faceCM: face,
    bg_faceOpacity: 1,
    bg_faceMaxLumaComplement: 0,
    bg_preserveHue: 0,
    bg_keyFillHighlightDirection: [1, 0],
    bg_keyFillHighlightHeight: 2,
    bg_keyFillHighlightSpread: isDark ? 0.24 : -0.24,
    bg_keyFillHighlightAmount: 0.45,
    bg_keyFillHighlightEffectOffset: -2,
    bg_keyFillHighlightColorBias: -0.2,
    bg_wantsHighlightBiasCorrection: 1,
    hl_keyDirection: [0, -1],
    hl_fillDirection: [0, 1],
    hl_keyHeight: 1,
    hl_fillHeight: 1,
    hl_keySpread: 0.17364822328090668,
    hl_fillSpread: 0.17364822328090668,
    hl_keyAmount: 0,
    hl_fillAmount: 0,
    hl_keyColor: [1, 1, 1, 1],
    hl_fillColor: [1, 1, 1, 1],
    hl_curvature: 0.75,
    hl_effectOffset: 0,
    hl_diffuseKeyHeight: 8,
    hl_diffuseFillHeight: 8,
    hl_diffuseKeySpread: 0.6156615614891052,
    hl_diffuseFillSpread: 0.6156615614891052,
    hl_diffuseKeyAmount: 9.5,
    hl_diffuseFillAmount: 9.5,
    hl_hasDiffuse: 1,
    hl_effectiveGroupGain: 1.15,
    hl_groupOpacity: isDark ? 0.85 : 0.95,
    hl_groupBlend: 1,
    hl_groupCM: RIM_MATRIX,
    edge_opacity: 0,
  };
}

export function createMenuMaterial(effect = 'regular') {
  if (effect === 'clear') {
    return new LiquidGlass({
      uniforms: { ...LiquidGlass.clear().uniforms, dispersionStrength: 0 },
      backgroundTextureScaleCoefficient: 0.2,
      backgroundTextureBlurRadius: 1,
      tintColor: [1, 1, 1, 0.06],
    });
  }
  return new LiquidGlass({
    uniforms: { glassThickness: 12, dispersionStrength: 0, cornerRoundnessExponent: 4 },
    backgroundTextureScaleCoefficient: 0.25,
    backgroundTextureBlurRadius: 0,
    // Keep the shape's point-space geometry separate from capture texels.
    optics: regularMenuOptics,
  });
}
