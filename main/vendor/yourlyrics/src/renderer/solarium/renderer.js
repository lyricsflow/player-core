// Full 1:1 WebGPU port of Solarium LiquidGlassRenderer.
// Renders directly to each canvas's own WebGPU context sharing ONE GPUDevice
// (zero ctx2d.drawImage stalls, batched single-submit pyramid & frost passes).

import { resolveGlassOptics } from './glass-optics.js';
import { MAX_RECTANGLES } from './liquid-glass.js';
import { PYRAMID_WGSL, FROST_WGSL, GLASS_WGSL } from './shaders-wgsl.js';

let _sharedGPU = null;
let _sharedGPUPromise = null;

function initSharedGPU() {
  if (_sharedGPU) return Promise.resolve(_sharedGPU);
  if (_sharedGPUPromise) return _sharedGPUPromise;
  _sharedGPUPromise = (async () => {
    if (typeof navigator === 'undefined' || !navigator.gpu) {
      throw new Error('solarium: WebGPU is unavailable');
    }
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      throw new Error('solarium: failed to acquire WebGPU adapter');
    }
    const device = await adapter.requestDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();

    const pyramidModule = device.createShaderModule({ code: PYRAMID_WGSL });
    const frostModule = device.createShaderModule({ code: FROST_WGSL });
    const glassModule = device.createShaderModule({ code: GLASS_WGSL });

    const pyramidPipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: pyramidModule, entryPoint: 'vs' },
      fragment: { module: pyramidModule, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
      primitive: { topology: 'triangle-list' },
    });

    const frostPipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: frostModule, entryPoint: 'vs' },
      fragment: { module: frostModule, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
      primitive: { topology: 'triangle-list' },
    });

    const glassPipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: glassModule, entryPoint: 'vs' },
      fragment: { module: glassModule, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });

    const linearSampler = device.createSampler({
      minFilter: 'linear',
      magFilter: 'linear',
      mipmapFilter: 'linear',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });

    _sharedGPU = {
      device,
      format,
      pyramidPipeline,
      frostPipeline,
      glassPipeline,
      linearSampler,
    };
    return _sharedGPU;
  })();
  return _sharedGPUPromise;
}

function writeVec4(u, vec4Idx, arr, offset = 0) {
  const b = vec4Idx * 4;
  if (!arr) {
    u[b] = 0; u[b + 1] = 0; u[b + 2] = 0; u[b + 3] = 0;
    return;
  }
  u[b] = arr[offset] ?? 0;
  u[b + 1] = arr[offset + 1] ?? 0;
  u[b + 2] = arr[offset + 2] ?? 0;
  u[b + 3] = arr[offset + 3] ?? 0;
}

export class LiquidGlassRenderer {
  static isSupported() {
    if (LiquidGlassRenderer.supported === undefined) {
      LiquidGlassRenderer.supported = typeof navigator !== 'undefined' && Boolean(navigator.gpu);
    }
    return LiquidGlassRenderer.supported;
  }

  constructor(canvas) {
    if (!LiquidGlassRenderer.isSupported()) {
      throw new Error('solarium: WebGPU is unavailable');
    }
    const gpuCtx = canvas.getContext('webgpu');
    if (!gpuCtx) {
      throw new Error('solarium: WebGPU canvas context is unavailable');
    }

    this.canvas = canvas;
    this.gpuCtx = gpuCtx;
    this.configured = false;
    this.gpu = _sharedGPU;
    this.disposed = false;

    this.backgroundTexture = null;
    this.backgroundWidth = 0;
    this.backgroundHeight = 0;
    this.mipCount = 1;
    this.hasBackground = false;
    this.pyramidTargets = [];
    this.frostTarget = null;
    this._frostDirty = true;
    this._frostSigma = 0;

    this._glassUniformBuffer = null;
    this._frostUniformH = null;
    this._frostUniformV = null;
    this._glassBindGroup = null;
    this._glassBindGroupFrostTex = null;

    this._pendingBackground = null;
    this._pendingDraw = null;
    this._uniformData = new Float32Array(352);

    this.ready = initSharedGPU()
      .then((gpu) => {
        if (this.disposed) return gpu;
        this.gpu = gpu;
        this._ensureConfigured();
        if (this._pendingBackground) {
          const src = this._pendingBackground;
          this._pendingBackground = null;
          this.setBackground(src);
        }
        if (this._pendingDraw) {
          const { uniforms, blurSigma } = this._pendingDraw;
          this._pendingDraw = null;
          this.draw(uniforms, blurSigma);
        }
        return gpu;
      })
      .catch((err) => {
        console.warn('[solarium] WebGPU init failed:', err);
        LiquidGlassRenderer.supported = false;
      });
  }

  _ensureConfigured() {
    if (this.configured || !this.gpu || this.disposed) return;
    const { device, format } = this.gpu;
    this.gpuCtx.configure({
      device,
      format,
      alphaMode: 'premultiplied',
    });
    this._glassUniformBuffer = device.createBuffer({
      size: 1408,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this._frostUniformH = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this._frostUniformV = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.configured = true;
  }

  setBackground(source) {
    if (this.disposed || !source) return;
    const width = source.width;
    const height = source.height;
    if (!width || !height) return;

    if (!this.gpu) {
      this._pendingBackground = source;
      return;
    }
    this._ensureConfigured();

    const { device } = this.gpu;
    const resized = this.backgroundWidth !== width || this.backgroundHeight !== height;
    if (resized || !this.backgroundTexture) {
      this.disposeTargets();
      if (this.backgroundTexture) {
        this.backgroundTexture.destroy();
      }
      this._glassBindGroup = null;
      this.mipCount = Math.max(1, Math.floor(Math.log2(Math.max(width, height))) + 1);
      this.backgroundTexture = device.createTexture({
        size: [width, height, 1],
        mipLevelCount: this.mipCount,
        format: 'rgba8unorm',
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.backgroundWidth = width;
      this.backgroundHeight = height;
    }

    device.queue.copyExternalImageToTexture(
      { source, flipY: false },
      { texture: this.backgroundTexture, premultipliedAlpha: true },
      [width, height]
    );
    this.hasBackground = true;
    this._frostDirty = true;
    this.updatePyramid();
  }

  resize(width, height) {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  packUniforms(uniforms, o) {
    const u = this._uniformData;
    u.fill(0);

    const res = uniforms.resolution || [this.canvas.width, this.canvas.height];
    const touch = uniforms.touchPoint || [0, 0];
    const stretch = uniforms.pressStretch || [0, 0];
    const rects = uniforms.rectangles || [];
    const count = Math.min(rects.length, MAX_RECTANGLES);

    u[0] = res[0]; u[1] = res[1]; u[2] = touch[0]; u[3] = touch[1];
    u[4] = stretch[0]; u[5] = stretch[1]; u[6] = uniforms.contentsScale ?? 1; u[7] = uniforms.pressGlow ?? 0.3;
    u[8] = uniforms.pressGlowScale ?? 1.0; u[9] = uniforms.pressProgress ?? 0; u[10] = uniforms.pressInflate ?? 0; u[11] = uniforms.glassOutputOpacity ?? 1.0;
    u[12] = uniforms.shapeMergeSmoothness ?? 0; u[13] = uniforms.cornerRadius ?? 0; u[14] = uniforms.cornerRoundnessExponent ?? 2; u[15] = count;

    writeVec4(u, 4, o.bg_u_backdropMap0);
    writeVec4(u, 5, o.bg_u_sdfMap0);
    writeVec4(u, 6, o.bg_displacementMat);
    writeVec4(u, 7, o.bg_blurAlpha);
    writeVec4(u, 8, o.bg_blurDistance);
    writeVec4(u, 9, o.bg_backdropFill);
    writeVec4(u, 10, o.bg_faceCM, 0);
    writeVec4(u, 11, o.bg_faceCM, 4);
    writeVec4(u, 12, o.bg_faceCM, 8);
    writeVec4(u, 13, o.bg_bleedCM, 0);
    writeVec4(u, 14, o.bg_bleedCM, 4);
    writeVec4(u, 15, o.bg_bleedCM, 8);
    writeVec4(u, 16, o.bg_shadowCM, 0);
    writeVec4(u, 17, o.bg_shadowCM, 4);
    writeVec4(u, 18, o.bg_shadowCM, 8);

    u[76] = o.bg_u_sourceExtent?.[0] ?? 1; u[77] = o.bg_u_sourceExtent?.[1] ?? 1;
    u[78] = o.bg_u_backdropMap1?.[0] ?? 0; u[79] = o.bg_u_backdropMap1?.[1] ?? 0;

    u[80] = o.bg_u_sdfMap1?.[0] ?? 0; u[81] = o.bg_u_sdfMap1?.[1] ?? 0;
    u[82] = o.bg_u_sdfExtent?.[0] ?? 1; u[83] = o.bg_u_sdfExtent?.[1] ?? 1;

    u[84] = o.bg_shadowOffset?.[0] ?? 0; u[85] = o.bg_shadowOffset?.[1] ?? 0;
    u[86] = o.bg_edgeBleedDistance?.[0] ?? 0; u[87] = o.bg_edgeBleedDistance?.[1] ?? 0;

    u[88] = o.bg_bleedDarken?.[0] ?? 0; u[89] = o.bg_bleedDarken?.[1] ?? 0;
    u[90] = o.bg_ringShadowOffset?.[0] ?? 0; u[91] = o.bg_ringShadowOffset?.[1] ?? 0;

    u[92] = o.bg_keyFillHighlightDirection?.[0] ?? 0; u[93] = o.bg_keyFillHighlightDirection?.[1] ?? 0;
    u[94] = o.bg_aberrationDirection?.[0] ?? 0; u[95] = o.bg_aberrationDirection?.[1] ?? 0;

    u[96] = o.bg_u_lastMip ?? 0; u[97] = o.bg_u_sdfDistanceScale ?? 1;
    u[98] = o.bg_innerRefractionAmount ?? 0; u[99] = o.bg_innerRefractionInverseHeight ?? 0;

    u[100] = o.bg_outerRefractionAmount ?? 0; u[101] = o.bg_outerRefractionInverseHeight ?? 0;
    u[102] = o.bg_refractionThreshold0 ?? 0; u[103] = o.bg_refractionThreshold1 ?? 1;

    u[104] = o.bg_blurRadius ?? 0; u[105] = o.bg_edgeBleedBlurRadius ?? 0;
    u[106] = o.bg_edgeBleedAmount ?? 0; u[107] = o.bg_edgeBleedInverseHeight ?? 0;

    u[108] = o.bg_shadowAmount ?? 0; u[109] = o.bg_shadowInverseHeight ?? 0;
    u[110] = o.bg_shadowBlurRadius ?? 0; u[111] = o.bg_shadowInverseRadius ?? 0;

    u[112] = o.bg_shadowContribution ?? 0; u[113] = o.bg_shadowFaceOpacity ?? 0;
    u[114] = o.bg_edgeBleedOpacity ?? 0; u[115] = o.bg_faceOpacity ?? 0;

    u[116] = o.bg_shadowDistanceOffset ?? 0; u[117] = o.bg_shadowOpacity ?? 0;
    u[118] = o.bg_refractionOpacity ?? 0; u[119] = o.bg_holdingToneOpacity ?? 0;

    u[120] = o.bg_sdrShadowDistance0 ?? 0; u[121] = o.bg_sdrShadowInverse ?? 0;
    u[122] = o.bg_ringShadowStrokeWidth ?? 0; u[123] = o.bg_ringShadowRadius ?? 0;

    u[124] = o.bg_ringShadowOpacity ?? 0; u[125] = o.bg_ringShadowMask ?? 0;
    u[126] = o.bg_keyFillHighlightHeight ?? 0; u[127] = o.bg_keyFillHighlightSpread ?? 0;

    u[128] = o.bg_keyFillHighlightAmount ?? 0; u[129] = o.bg_keyFillHighlightEffectOffset ?? 0;
    u[130] = o.bg_keyFillHighlightColorBias ?? 0; u[131] = o.bg_blurFillBlurRadius ?? 0;

    u[132] = o.bg_blurFillLightenOpacity ?? 0; u[133] = o.bg_blurFillDarkenOpacity ?? 0;
    u[134] = o.bg_blurFillNormalOpacity ?? 0; u[135] = o.bg_aberrationAmount ?? 0;

    u[136] = o.bg_inverseAberrationHeight ?? 0; u[137] = o.bg_aberrationOffset ?? 0;
    u[138] = o.bg_sdrWhiteValue ?? 1; u[139] = o.bg_clampLimit ?? 0;

    u[140] = o.bg_faceMaxLumaComplement ?? 0; u[141] = o.bg_preserveHue ?? 0;
    u[142] = o.bg_blurFillEnabled ?? 0; u[143] = o.bg_strokeMode ?? 0;

    u[144] = o.bg_highlightExtension ?? 0; u[145] = o.bg_wantsHighlightBiasCorrection ?? 0;
    u[146] = o.bg_hasChromaticAberration ?? 0; u[147] = o.bg_hasOuterRefraction ?? 0;

    u[148] = o.bg_hasEdgeBleed ?? 0; u[149] = o.bg_edrScale ?? 1;
    u[150] = o.bg_useFrost ?? 0; u[151] = 0;

    writeVec4(u, 38, o.hl_u_sdfMap0);
    writeVec4(u, 39, o.hl_keyColor);
    writeVec4(u, 40, o.hl_fillColor);
    writeVec4(u, 41, o.hl_groupCM, 0);
    writeVec4(u, 42, o.hl_groupCM, 4);
    writeVec4(u, 43, o.hl_groupCM, 8);
    writeVec4(u, 44, o.hl_groupCM, 12);
    writeVec4(u, 45, o.hl_groupCM, 16);

    u[184] = o.hl_u_sdfMap1?.[0] ?? 0; u[185] = o.hl_u_sdfMap1?.[1] ?? 0;
    u[186] = o.hl_keyDirection?.[0] ?? 0; u[187] = o.hl_keyDirection?.[1] ?? 0;

    u[188] = o.hl_fillDirection?.[0] ?? 0; u[189] = o.hl_fillDirection?.[1] ?? 0;
    u[190] = o.hl_u_sdfDistanceScale ?? 1; u[191] = o.hl_keyHeight ?? 0;

    u[192] = o.hl_keySpread ?? 0; u[193] = o.hl_keyAmount ?? 0;
    u[194] = o.hl_fillHeight ?? 0; u[195] = o.hl_fillSpread ?? 0;

    u[196] = o.hl_fillAmount ?? 0; u[197] = o.hl_curvature ?? 0;
    u[198] = o.hl_effectOffset ?? 0; u[199] = o.hl_diffuseKeyHeight ?? 0;

    u[200] = o.hl_diffuseKeySpread ?? 0; u[201] = o.hl_diffuseKeyAmount ?? 0;
    u[202] = o.hl_diffuseFillHeight ?? 0; u[203] = o.hl_diffuseFillSpread ?? 0;

    u[204] = o.hl_diffuseFillAmount ?? 0; u[205] = o.hl_hasDiffuse ?? 0;
    u[206] = o.hl_effectiveGroupGain ?? 1; u[207] = o.hl_groupOpacity ?? 0;

    u[208] = o.hl_groupBlend ?? 0; u[209] = 0; u[210] = 0; u[211] = 0;

    writeVec4(u, 53, o.edge_u_sdfMap0);
    u[216] = o.edge_u_sdfMap1?.[0] ?? 0; u[217] = o.edge_u_sdfMap1?.[1] ?? 0;
    u[218] = o.edge_offsetHDR ?? 0; u[219] = o.edge_opacity ?? 0;
    u[220] = o.edge_width ?? 0; u[221] = 0; u[222] = 0; u[223] = 0;

    for (let i = 0; i < count; i += 1) {
      const rect = rects[i];
      const base = 224 + i * 4;
      u[base] = rect.x;
      u[base + 1] = rect.y;
      u[base + 2] = rect.width;
      u[base + 3] = rect.height;

      const pBase = 288 + i * 4;
      u[pBase] = rect.radius ?? -1;
      u[pBase + 1] = rect.opacity ?? 1;
    }
  }

  draw(uniforms, blurSigma) {
    if (this.disposed) return;
    if (!this.gpu) {
      this._pendingDraw = { uniforms, blurSigma };
      return;
    }
    this._ensureConfigured();
    if (!this.hasBackground || !this.backgroundTexture) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    if (!w || !h) return;

    const { device, glassPipeline, linearSampler } = this.gpu;

    const optics = resolveGlassOptics(uniforms, {
      width: this.backgroundWidth,
      height: this.backgroundHeight,
      blurRadius: blurSigma,
    });
    const useFrost = optics.bg_useFrost > 0.5 && optics.bg_blurFillBlurRadius > 0.5;
    if (useFrost) {
      this.updateFrost(optics.bg_blurFillBlurRadius);
    }

    this.packUniforms(uniforms, optics);
    device.queue.writeBuffer(this._glassUniformBuffer, 0, this._uniformData);

    const frostTex = useFrost && this.frostTarget ? this.frostTarget.texture : this.backgroundTexture;
    if (!this._glassBindGroup || this._glassBindGroupFrostTex !== frostTex) {
      this._glassBindGroup = device.createBindGroup({
        layout: glassPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.backgroundTexture.createView() },
          { binding: 1, resource: frostTex.createView({ baseMipLevel: 0, mipLevelCount: 1 }) },
          { binding: 2, resource: linearSampler },
          { binding: 3, resource: { buffer: this._glassUniformBuffer } },
        ],
      });
      this._glassBindGroupFrostTex = frostTex;
    }

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.gpuCtx.getCurrentTexture().createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
        },
      ],
    });
    pass.setPipeline(glassPipeline);
    pass.setBindGroup(0, this._glassBindGroup);
    pass.setViewport(0, 0, w, h, 0, 1);
    pass.setScissorRect(0, 0, w, h);
    pass.draw(3);
    pass.end();

    device.queue.submit([encoder.finish()]);
  }

  updatePyramid() {
    if (!this.gpu || !this.backgroundTexture || this.mipCount <= 1) return;
    const { device, pyramidPipeline, linearSampler } = this.gpu;

    let width = this.backgroundWidth;
    let height = this.backgroundHeight;
    const encoder = device.createCommandEncoder();

    for (let level = 0; level < this.mipCount - 1; level += 1) {
      const nextWidth = Math.max(1, Math.floor(width / 2));
      const nextHeight = Math.max(1, Math.floor(height / 2));

      let target = this.pyramidTargets[level];
      if (!target) {
        const horizontal = device.createTexture({
          size: [nextWidth, height, 1],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
        });
        const bufH = device.createBuffer({
          size: 16,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        const bufV = device.createBuffer({
          size: 16,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(bufH, 0, new Float32Array([width, height, 1, 0]));
        device.queue.writeBuffer(bufV, 0, new Float32Array([nextWidth, height, 0, 1]));
        const bgH = device.createBindGroup({
          layout: pyramidPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: this.backgroundTexture.createView({ baseMipLevel: level, mipLevelCount: 1 }) },
            { binding: 1, resource: linearSampler },
            { binding: 2, resource: { buffer: bufH } },
          ],
        });
        const bgV = device.createBindGroup({
          layout: pyramidPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: horizontal.createView() },
            { binding: 1, resource: linearSampler },
            { binding: 2, resource: { buffer: bufV } },
          ],
        });
        target = {
          horizontal,
          bufH,
          bufV,
          bgH,
          bgV,
          viewH: horizontal.createView(),
          viewOut: this.backgroundTexture.createView({ baseMipLevel: level + 1, mipLevelCount: 1 }),
        };
        this.pyramidTargets[level] = target;
      }

      {
        const pass = encoder.beginRenderPass({
          colorAttachments: [{
            view: target.viewH,
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
          }],
        });
        pass.setPipeline(pyramidPipeline);
        pass.setBindGroup(0, target.bgH);
        pass.draw(3);
        pass.end();
      }

      {
        const pass = encoder.beginRenderPass({
          colorAttachments: [{
            view: target.viewOut,
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
          }],
        });
        pass.setPipeline(pyramidPipeline);
        pass.setBindGroup(0, target.bgV);
        pass.draw(3);
        pass.end();
      }

      width = nextWidth;
      height = nextHeight;
    }

    device.queue.submit([encoder.finish()]);
  }

  updateFrost(sigma) {
    if (!this.gpu || !this.backgroundTexture) return;
    const w = this.backgroundWidth;
    const h = this.backgroundHeight;
    if (!w || !h) return;
    if (!this._frostDirty && this.frostTarget && Math.abs(this._frostSigma - sigma) < 0.05) {
      return;
    }

    const { device, frostPipeline, linearSampler } = this.gpu;
    if (!this.frostTarget) {
      const makeTex = () =>
        device.createTexture({
          size: [w, h, 1],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
        });
      const texture = makeTex();
      const horizontal = makeTex();
      const bgH = device.createBindGroup({
        layout: frostPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.backgroundTexture.createView({ baseMipLevel: 0, mipLevelCount: 1 }) },
          { binding: 1, resource: linearSampler },
          { binding: 2, resource: { buffer: this._frostUniformH } },
        ],
      });
      const bgV = device.createBindGroup({
        layout: frostPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: horizontal.createView() },
          { binding: 1, resource: linearSampler },
          { binding: 2, resource: { buffer: this._frostUniformV } },
        ],
      });
      this.frostTarget = {
        texture,
        horizontal,
        bgH,
        bgV,
        viewH: horizontal.createView(),
        viewOut: texture.createView(),
      };
      this._glassBindGroup = null;
    }

    device.queue.writeBuffer(this._frostUniformH, 0, new Float32Array([w, h, 1, 0, sigma, 0, 0, 0]));
    device.queue.writeBuffer(this._frostUniformV, 0, new Float32Array([w, h, 0, 1, sigma, 0, 0, 0]));

    const encoder = device.createCommandEncoder();
    {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: this.frostTarget.viewH,
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
        }],
      });
      pass.setPipeline(frostPipeline);
      pass.setBindGroup(0, this.frostTarget.bgH);
      pass.draw(3);
      pass.end();
    }
    {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: this.frostTarget.viewOut,
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
        }],
      });
      pass.setPipeline(frostPipeline);
      pass.setBindGroup(0, this.frostTarget.bgV);
      pass.draw(3);
      pass.end();
    }

    device.queue.submit([encoder.finish()]);
    this._frostDirty = false;
    this._frostSigma = sigma;
  }

  disposeTargets() {
    for (const target of this.pyramidTargets) {
      target?.horizontal?.destroy();
      target?.bufH?.destroy();
      target?.bufV?.destroy();
    }
    this.pyramidTargets = [];
    if (this.frostTarget) {
      this.frostTarget.texture?.destroy();
      this.frostTarget.horizontal?.destroy();
      this.frostTarget = null;
    }
    this._glassBindGroup = null;
    this._frostDirty = true;
  }

  dispose() {
    this.disposed = true;
    this.disposeTargets();
    if (this.backgroundTexture) {
      this.backgroundTexture.destroy();
      this.backgroundTexture = null;
    }
    this._glassUniformBuffer?.destroy();
    this._frostUniformH?.destroy();
    this._frostUniformV?.destroy();
    this._glassUniformBuffer = null;
    this._frostUniformH = null;
    this._frostUniformV = null;
    this.hasBackground = false;
  }
}
