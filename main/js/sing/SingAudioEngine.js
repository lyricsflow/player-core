/**
 * SingAudioEngine.js
 *
 * Apple Music Sing real-time vocal remover audio engine for Electron renderer.
 * - Routes original audio and ONNX-separated instrumental stem into two synchronized
 *   WebAudio GainNodes for zero-latency crossfading via setVocalLevel(0.0 to 1.0).
 * - Implements a sliding look-ahead chunk pipeline (2.0s windows, 0.5s Hann overlap-add)
 *   processing 3–5 seconds ahead of the playhead via the main-process ONNX Worker IPC.
 */

export class SingAudioEngine {
  constructor(options = {}) {
    this.windowSeconds = options.windowSeconds ?? 2.0;
    this.overlapSeconds = options.overlapSeconds ?? 0.5;
    this.hopSeconds = this.windowSeconds - this.overlapSeconds; // 1.5s hop
    this.lookAheadSeconds = options.lookAheadSeconds ?? 4.5; // 3–5s ahead of playhead

    this.ctx = null;
    this.originalBuffer = null;
    this.instrumentalBuffer = null;

    this.originalSource = null;
    this.instrumentalSource = null;
    this.originalGain = null;
    this.instrumentalGain = null;
    this.masterGain = null;

    this.isPlaying = false;
    this.singEnabled = false;
    this.vocalLevel = 1.0; // 1.0 = full vocals, 0.0 = pure instrumental
    this.startTime = 0;
    this.pauseOffset = 0;

    this.processedChunks = new Set();
    this.inFlightChunks = new Set();
    this.lookAheadTimer = null;
    this.provider = 'uninitialized';
    this.onStatusChange = options.onStatusChange || null;
  }

  async ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.originalGain = this.ctx.createGain();
      this.instrumentalGain = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();

      this.originalGain.connect(this.masterGain);
      this.instrumentalGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._applyGainCrossfade(true);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  async initModel(options = {}) {
    if (window.singBridge?.init) {
      const res = await window.singBridge.init(options);
      this.provider = res?.provider || 'fallback-dsp';
      this._emitStatus({ ready: !!res?.ready, provider: this.provider, modelPath: res?.modelPath });
      return res;
    }
    this.provider = 'web-fallback';
    this._emitStatus({ ready: false, provider: this.provider });
    return { ready: false, provider: this.provider };
  }

  async loadArrayBuffer(arrayBuffer) {
    await this.ensureContext();
    this.stop();

    const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    this.originalBuffer = decoded;
    this.instrumentalBuffer = this.ctx.createBuffer(
      2,
      decoded.length,
      decoded.sampleRate
    );

    // Initialize instrumental buffer with a quiet copy until look-ahead chunks land
    const srcL = decoded.getChannelData(0);
    const srcR = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : srcL;
    this.instrumentalBuffer.getChannelData(0).set(srcL);
    this.instrumentalBuffer.getChannelData(1).set(srcR);

    this.processedChunks.clear();
    this.inFlightChunks.clear();
    this.pauseOffset = 0;

    // Pre-warm the first 2 chunks immediately if Sing Mode is enabled
    if (this.singEnabled) {
      this._scheduleLookAhead();
    }
    return { duration: decoded.duration, sampleRate: decoded.sampleRate };
  }

  async loadUrl(url) {
    const resp = await fetch(url);
    const buf = await resp.arrayBuffer();
    return this.loadArrayBuffer(buf);
  }

  get duration() {
    return this.originalBuffer ? this.originalBuffer.duration : 0;
  }

  get currentTime() {
    if (!this.ctx || !this.originalBuffer) return 0;
    if (!this.isPlaying) return this.pauseOffset;
    return Math.min(this.duration, Math.max(0, this.ctx.currentTime - this.startTime));
  }

  async play(offsetSeconds) {
    if (!this.originalBuffer) return;
    await this.ensureContext();

    if (typeof offsetSeconds === 'number') {
      this.pauseOffset = Math.max(0, Math.min(this.duration, offsetSeconds));
    }

    this._stopSources();

    const origSrc = this.ctx.createBufferSource();
    origSrc.buffer = this.originalBuffer;
    origSrc.connect(this.originalGain);

    const instSrc = this.ctx.createBufferSource();
    instSrc.buffer = this.instrumentalBuffer;
    instSrc.connect(this.instrumentalGain);

    // Start both sources at the exact same WebAudio hardware timestamp for sample-accurate sync
    const syncStart = this.ctx.currentTime + 0.02;
    origSrc.start(syncStart, this.pauseOffset);
    instSrc.start(syncStart, this.pauseOffset);

    this.originalSource = origSrc;
    this.instrumentalSource = instSrc;
    this.startTime = syncStart - this.pauseOffset;
    this.isPlaying = true;

    origSrc.onended = () => {
      if (this.isPlaying && this.currentTime >= this.duration - 0.05) {
        this.isPlaying = false;
        this.pauseOffset = 0;
        this._stopLookAheadLoop();
      }
    };

    this._startLookAheadLoop();
  }

  pause() {
    if (!this.isPlaying) return;
    this.pauseOffset = this.currentTime;
    this._stopSources();
    this.isPlaying = false;
    this._stopLookAheadLoop();
  }

  stop() {
    this._stopSources();
    this.isPlaying = false;
    this.pauseOffset = 0;
    this._stopLookAheadLoop();
  }

  seek(timeSeconds) {
    const clamped = Math.max(0, Math.min(this.duration, timeSeconds));
    if (this.isPlaying) {
      this.play(clamped);
    } else {
      this.pauseOffset = clamped;
      if (this.singEnabled) this._scheduleLookAhead();
    }
  }

  setSingEnabled(enabled) {
    this.singEnabled = Boolean(enabled);
    this._applyGainCrossfade(false);
    if (this.singEnabled && this.originalBuffer) {
      this._scheduleLookAhead();
    }
  }

  /**
   * Zero-latency crossfade between original mix and separated instrumental stem.
   * @param {number} level 0.0 (pure instrumental / vocals removed) to 1.0 (full vocals)
   */
  setVocalLevel(level) {
    this.vocalLevel = Math.max(0, Math.min(1, Number(level)));
    this._applyGainCrossfade(false);
  }

  _applyGainCrossfade(immediate = false) {
    if (!this.ctx || !this.originalGain || !this.instrumentalGain) return;
    const now = this.ctx.currentTime;
    const effectiveVocal = this.singEnabled ? this.vocalLevel : 1.0;

    // Equal-power / linear-safe crossfade between original and instrumental
    const origTarget = effectiveVocal;
    const instTarget = 1.0 - effectiveVocal;

    if (immediate) {
      this.originalGain.gain.setValueAtTime(origTarget, now);
      this.instrumentalGain.gain.setValueAtTime(instTarget, now);
    } else {
      this.originalGain.gain.setTargetAtTime(origTarget, now, 0.015);
      this.instrumentalGain.gain.setTargetAtTime(instTarget, now, 0.015);
    }
  }

  _stopSources() {
    for (const src of [this.originalSource, this.instrumentalSource]) {
      if (src) {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch { /* ignore */ }
      }
    }
    this.originalSource = null;
    this.instrumentalSource = null;
  }

  _startLookAheadLoop() {
    this._stopLookAheadLoop();
    this._scheduleLookAhead();
    this.lookAheadTimer = setInterval(() => this._scheduleLookAhead(), 350);
  }

  _stopLookAheadLoop() {
    if (this.lookAheadTimer) {
      clearInterval(this.lookAheadTimer);
      this.lookAheadTimer = null;
    }
  }

  async _scheduleLookAhead() {
    if (!this.singEnabled || !this.originalBuffer) return;

    const sr = this.originalBuffer.sampleRate;
    const winSamples = Math.round(this.windowSeconds * sr);
    const hopSamples = Math.round(this.hopSeconds * sr);
    const overlapSamples = Math.round(this.overlapSeconds * sr);

    const playhead = this.currentTime;
    const startChunk = Math.max(0, Math.floor(playhead / this.hopSeconds));
    const endChunk = Math.min(
      Math.ceil(this.duration / this.hopSeconds),
      Math.ceil((playhead + this.lookAheadSeconds) / this.hopSeconds)
    );

    for (let chunkIdx = startChunk; chunkIdx <= endChunk; chunkIdx++) {
      if (this.processedChunks.has(chunkIdx) || this.inFlightChunks.has(chunkIdx)) continue;
      this.inFlightChunks.add(chunkIdx);

      const startSample = chunkIdx * hopSamples;
      if (startSample >= this.originalBuffer.length) {
        this.inFlightChunks.delete(chunkIdx);
        continue;
      }

      const sliceLen = Math.min(winSamples, this.originalBuffer.length - startSample);
      const srcL = this.originalBuffer.getChannelData(0);
      const srcR = this.originalBuffer.numberOfChannels > 1
        ? this.originalBuffer.getChannelData(1)
        : srcL;

      const chunkL = new Float32Array(winSamples);
      const chunkR = new Float32Array(winSamples);
      chunkL.set(srcL.subarray(startSample, startSample + sliceLen), 0);
      chunkR.set(srcR.subarray(startSample, startSample + sliceLen), 0);

      this._processChunk(chunkIdx, startSample, sliceLen, overlapSamples, sr, chunkL, chunkR);
    }
  }

  async _processChunk(chunkIdx, startSample, sliceLen, overlapSamples, sr, chunkL, chunkR) {
    try {
      let instL;
      let instR;

      if (window.singBridge?.processChunk) {
        const res = await window.singBridge.processChunk({
          chunkIndex: chunkIdx,
          sampleRate: sr,
          left: chunkL,
          right: chunkR
        });
        instL = res.instLeft instanceof Float32Array ? res.instLeft : new Float32Array(res.instLeft);
        instR = res.instRight instanceof Float32Array ? res.instRight : new Float32Array(res.instRight);
        if (res.provider && res.provider !== this.provider) {
          this.provider = res.provider;
          this._emitStatus({ ready: true, provider: this.provider });
        }
      } else {
        // Browser preview fallback (mid-side vocal attenuation)
        instL = new Float32Array(chunkL.length);
        instR = new Float32Array(chunkR.length);
        for (let i = 0; i < chunkL.length; i++) {
          const side = (chunkL[i] - chunkR[i]) * 0.5;
          const mid = (chunkL[i] + chunkR[i]) * 0.5;
          instL[i] = side + mid * 0.15;
          instR[i] = -side + mid * 0.15;
        }
      }

      // 0.5-second Hann overlap-add into the synchronized instrumental AudioBuffer
      this._overlapAddIntoBuffer(startSample, sliceLen, overlapSamples, instL, instR, chunkIdx === 0);
      this.processedChunks.add(chunkIdx);
    } catch (err) {
      console.warn(`[SingAudioEngine] Chunk ${chunkIdx} failed:`, err);
    } finally {
      this.inFlightChunks.delete(chunkIdx);
    }
  }

  _overlapAddIntoBuffer(startSample, sliceLen, overlapSamples, instL, instR, isFirstChunk) {
    if (!this.instrumentalBuffer) return;
    const dstL = this.instrumentalBuffer.getChannelData(0);
    const dstR = this.instrumentalBuffer.getChannelData(1);

    for (let i = 0; i < sliceLen; i++) {
      const dstIdx = startSample + i;
      if (dstIdx >= dstL.length) break;

      if (!isFirstChunk && i < overlapSamples) {
        // Raised-cosine (Hann) crossfade over the 0.5s overlap region
        const fadeIn = 0.5 * (1 - Math.cos((Math.PI * i) / overlapSamples));
        const fadeOut = 1.0 - fadeIn;
        dstL[dstIdx] = dstL[dstIdx] * fadeOut + instL[i] * fadeIn;
        dstR[dstIdx] = dstR[dstIdx] * fadeOut + instR[i] * fadeIn;
      } else {
        dstL[dstIdx] = instL[i];
        dstR[dstIdx] = instR[i];
      }
    }
  }

  _emitStatus(status) {
    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange(status);
    }
  }
}
