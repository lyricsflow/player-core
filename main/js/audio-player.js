import { EQ_BANDS } from './equalizer-presets.js';
import { setKawarpVolume } from './dynamic-bg.js';
import { recordPlaySession } from './taste-signals.js';

const kProducerBufferFrames = 1024;
const kConsumerHz = 112.5;
const kBlendWeight = [0.1, 0.2, 0.3, 0.4];
const kLeakDecay = 0.99607;
const kOnePoleAlpha = 0.5;
const kAgcAttack = 0.3;
const kAgcRelease = 0.01;
const kAgcPeakFloor = 0.0005;
const kAgcGainLo = 0.1;
const kAgcGainHi = 30;
const kLogFloor = 1e-6;
const kLogScale = 1 / 6;
const kLogOffset = -0.25;
const kLogAnchorHz = 40;
const kLogS9 = 5.321928;
const kLogS8Shift = 0.886988;
const kLogTopHz = 16000;
const kBandPowerScale = 262144;

function quinticSmoothstep(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x * x * x * (10 + x * (-15 + 6 * x));
}

/**
 * LyricsFlow — Audio Engine
 * Dual-channel Web Audio graph supporting equalizers and seamless transitions.
 */
export default class AudioPlayer {
  constructor() {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    this.masterGain = this.audioContext.createGain();
    this.masterGain.connect(this.audioContext.destination);

    // Analysis tap: wired post-EQ but PRE-masterGain in setupEQ(), so beat
    // detection is independent of the user's output volume.
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0;
    this.analyser.minDecibels = -140;
    this.analyser.maxDecibels = 0;
    this._freqData = new Float32Array(this.analyser.frequencyBinCount);
    this._loudnessData = new Float32Array(this.analyser.fftSize);

    this._agcPeak = 0;
    this._bandPipe = [0, 0, 0, 0];
    this._bandLeak = 0;
    this._bandOut = 0;
    this._producerAcc = 0;
    this._lastTime = 0;

    const sampleRate = this.audioContext.sampleRate;
    const s8 = Math.log2(Math.min(sampleRate / 2, kLogTopHz)) / 6 - kLogS8Shift;
    const edge1 = Math.pow(2, s8 + kLogS9);
    const n = this.analyser.fftSize;
    const maxBin = n / 2 - 1;
    this._bandBinLo = Math.min(Math.max(Math.trunc((kLogAnchorHz * n) / sampleRate), 1), maxBin);
    this._bandBinHi = Math.min(Math.max(Math.trunc((edge1 * n) / sampleRate), 1), maxBin);
    if (this._bandBinHi <= this._bandBinLo) this._bandBinHi = this._bandBinLo + 1;
    this._producerInterval = kProducerBufferFrames / sampleRate;

    // Channel A
    this.audioA = new Audio();
    this.audioA.crossOrigin = 'anonymous';
    this.gainA = this.audioContext.createGain();
    this.sourceA = this.audioContext.createMediaElementSource(this.audioA);
    this.sourceA.connect(this.gainA);

    // Channel B
    this.audioB = new Audio();
    this.audioB.crossOrigin = 'anonymous';
    this.gainB = this.audioContext.createGain();
    this.sourceB = this.audioContext.createMediaElementSource(this.audioB);
    this.sourceB.connect(this.gainB);

    this.currentChannel = 'A';

    // Filter network
    this.eqNodes = [];
    this.setupEQ();

    this.isPlaying = false;
    this.duration = 0;
    this.playbackSpeedPercent = 0;
    this.playbackRate = 1;

    // Transition parameters
    this.crossfadeDuration = 0;
    this._crossfadeTriggered = false;
    this.energyMatchedCrossfade = true;
    this._recentRms = 0.15;
    this.gaplessPlayback = true;
    this._gaplessTriggered = false;
    this._prebufferTriggered = false;
    this._prebufferedUrl = null;
    this.spatialHrtf = false;

    // ReplayGain / Loudness Normalization (LUFS)
    this.loudnessNormalization = false;
    this.targetLufs = -14;
    this._currentLufs = -14;

    // Events
    this.onLoadedMetadata = null;
    this.onEnded = null;
    this.onPlay = null;
    this.onPause = null;
    this.onWaiting = null;
    this.onCanPlay = null;
    this.onError = null;
    this.onPositionUpdate = null;
    this.onCrossfadeTrigger = null;
    this.onGaplessTrigger = null;
    this.onPrebufferNext = null;

    this._bindChannelEvents(this.audioA, 'A');
    this._bindChannelEvents(this.audioB, 'B');
    this._applyPlaybackRate(this.audioA);
    this._applyPlaybackRate(this.audioB);

    this.repeatMode = 0;
    this.shuffleActive = false;

    // Implicit taste-signal session tracking
    this._sessionTrack = null;
    this._sessionPlayStartPerf = null;
    this._sessionAccumMs = 0;
    this._sessionRewinds = 0;
    this._sessionRepeats = 0;
    this._sessionFinalized = false;

    // Tracking loop
    setInterval(() => {
      if (this.isPlaying) {
        const pos = this.getPosition();
        if (this.onPositionUpdate) this.onPositionUpdate(pos);

        const remaining = this.duration > 0 ? (this.duration - pos) / 1000 : 0;

        // Pre-buffer next track into standby channel 15s before track end (client-only, no new endpoint)
        if (
          this.gaplessPlayback &&
          !this._prebufferTriggered &&
          this.repeatMode !== 2 &&
          this.duration > 15000 &&
          remaining <= 15 &&
          remaining > 0.5
        ) {
          this._prebufferTriggered = true;
          if (this.onPrebufferNext) this.onPrebufferNext();
        }

        // Sample outro RMS energy for energy-matched crossfade
        if (this.crossfadeDuration > 0 && this.energyMatchedCrossfade && remaining > 0 && remaining <= Math.max(this.crossfadeDuration + 4, 10)) {
          const rms = this.measureCurrentRms();
          if (rms > 0) this._recentRms = this._recentRms * 0.8 + rms * 0.2;
        }

        // Evaluate crossfade trigger threshold
        if (
          this.crossfadeDuration > 0 &&
          !this._crossfadeTriggered &&
          this.duration > 0
        ) {
          const effectiveCrossfade = this.getEffectiveCrossfadeDuration();
          if (remaining <= effectiveCrossfade && remaining > 0) {
            this._crossfadeTriggered = true;
            if (this.onCrossfadeTrigger) this.onCrossfadeTrigger(effectiveCrossfade);
          }
        } else if (
          this.gaplessPlayback &&
          this.crossfadeDuration === 0 &&
          !this._gaplessTriggered &&
          this.repeatMode !== 2 &&
          this.duration > 1000
        ) {
          if (remaining <= 0.18 && remaining > 0) {
            this._gaplessTriggered = true;
            if (this.onGaplessTrigger) this.onGaplessTrigger();
          }
        }

        if (this.loudnessNormalization) {
          this._updateLoudnessNormalization();
        }
      }
    }, 100);
  }

  get audio() {
    return this.currentChannel === 'A' ? this.audioA : this.audioB;
  }

  get _inactiveAudio() {
    return this.currentChannel === 'A' ? this.audioB : this.audioA;
  }

  get activeGain() {
    return this.currentChannel === 'A' ? this.gainA : this.gainB;
  }

  get _inactiveGain() {
    return this.currentChannel === 'A' ? this.gainB : this.gainA;
  }

  setupEQ() {
    this.eqNodes = EQ_BANDS.map(freq => {
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1;
      filter.gain.value = 0;
      return filter;
    });

    this.gainA.connect(this.eqNodes[0]);
    this.gainB.connect(this.eqNodes[0]);
    for (let i = 0; i < this.eqNodes.length - 1; i++) {
      this.eqNodes[i].connect(this.eqNodes[i + 1]);
    }
    this.normGain = this.audioContext.createGain();
    this.normGain.gain.value = 1;

    this.limiter = this.audioContext.createDynamicsCompressor();
    this.limiter.threshold.value = -1.0;
    this.limiter.knee.value = 6.0;
    this.limiter.ratio.value = 12.0;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.15;

    this.eqNodes[this.eqNodes.length - 1].connect(this.normGain);
    this.normGain.connect(this.limiter);

    // Optional Spatial HRTF Panner branch (dry/wet crossfade for click-free toggle)
    this.spatialDryGain = this.audioContext.createGain();
    this.spatialWetGain = this.audioContext.createGain();
    this.spatialDryGain.gain.value = 1;
    this.spatialWetGain.gain.value = 0;

    this.spatialPanner = this.audioContext.createPanner();
    this.spatialPanner.panningModel = 'HRTF';
    this.spatialPanner.distanceModel = 'inverse';
    this.spatialPanner.refDistance = 1;
    this.spatialPanner.maxDistance = 10;
    this.spatialPanner.rolloffFactor = 0.6;
    if (typeof this.spatialPanner.positionX !== 'undefined') {
      this.spatialPanner.positionX.value = 0;
      this.spatialPanner.positionY.value = 0.15;
      this.spatialPanner.positionZ.value = -0.8;
    } else {
      this.spatialPanner.setPosition(0, 0.15, -0.8);
    }

    this.limiter.connect(this.spatialDryGain);
    this.spatialDryGain.connect(this.masterGain);

    this.limiter.connect(this.spatialPanner);
    this.spatialPanner.connect(this.spatialWetGain);
    this.spatialWetGain.connect(this.masterGain);

    // Beat-detection tap: post-EQ, pre-volume, so detection never depends
    // on how loud the user listens.
    this.eqNodes[this.eqNodes.length - 1].connect(this.analyser);
  }

  setSpatialHrtf(enabled) {
    this.spatialHrtf = Boolean(enabled);
    const now = this.audioContext.currentTime;
    if (this.spatialDryGain && this.spatialWetGain) {
      this.spatialDryGain.gain.setTargetAtTime(this.spatialHrtf ? 0.25 : 1.0, now, 0.08);
      this.spatialWetGain.gain.setTargetAtTime(this.spatialHrtf ? 0.95 : 0.0, now, 0.08);
    }
  }

  setEnergyMatchedCrossfade(enabled) {
    this.energyMatchedCrossfade = Boolean(enabled);
  }

  measureCurrentRms() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this._loudnessData);
    let sumSq = 0;
    const len = this._loudnessData.length;
    for (let i = 0; i < len; i++) {
      const s = this._loudnessData[i];
      sumSq += s * s;
    }
    return Math.sqrt(sumSq / Math.max(len, 1));
  }

  getEffectiveCrossfadeDuration() {
    if (this.crossfadeDuration <= 0) return 0;
    if (!this.energyMatchedCrossfade) return this.crossfadeDuration;
    // Quiet fade-out outro -> shorter crossfade; high-energy outro -> slightly longer smooth blend
    let factor = 1.0;
    if (this._recentRms < 0.04) factor = 0.55;
    else if (this._recentRms < 0.09) factor = 0.8;
    else if (this._recentRms > 0.18) factor = 1.25;
    return Math.max(1, Math.min(12, Number((this.crossfadeDuration * factor).toFixed(2))));
  }

  prebufferNextTrack(url) {
    if (!url || this._prebufferedUrl === url) return;
    const standby = this._inactiveAudio;
    if (!standby) return;
    try {
      this._prebufferedUrl = url;
      standby.preload = 'auto';
      standby.src = url;
      standby.load();
    } catch (err) {
      console.warn('[AudioPlayer] Gapless pre-buffer skipped:', err);
    }
  }

  _bindChannelEvents(audioEl, channel) {
    audioEl.addEventListener('loadedmetadata', () => {
      this._applyPlaybackRate(audioEl);
      if (this.currentChannel !== channel) return;
      this.duration = audioEl.duration * 1000;
      if (this.onLoadedMetadata) this.onLoadedMetadata(this.duration);
    });

    audioEl.addEventListener('error', () => {
      if (this.currentChannel !== channel) return;
      const err = audioEl.error;
      console.error(`[AudioPlayer] Media error on channel ${channel}:`, err ? { code: err.code, message: err.message } : 'Unknown');
      if (this.onError) this.onError(err);
    });

    audioEl.addEventListener('ended', () => {
      if (this.currentChannel !== channel) return;
      this.handleEnded();
    });

    audioEl.addEventListener('play', () => {
      this._applyPlaybackRate(audioEl);
      if (this.currentChannel !== channel) return;
      this.isPlaying = true;
      if (this._sessionPlayStartPerf === null) {
        this._sessionPlayStartPerf = performance.now();
      }
      this._startPulseLoop();
      if (this.onPlay) this.onPlay();
    });

    audioEl.addEventListener('pause', () => {
      if (this.currentChannel !== channel) return;
      this.isPlaying = false;
      if (this._sessionPlayStartPerf !== null) {
        this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
        this._sessionPlayStartPerf = null;
      }
      this._stopPulseLoop();
      if (this.onPause) this.onPause();
    });

    audioEl.addEventListener('waiting', () => {
      if (this.currentChannel !== channel) return;
      if (this.onWaiting) this.onWaiting();
    });

    audioEl.addEventListener('canplay', () => {
      if (this.currentChannel !== channel) return;
      if (this.onCanPlay) this.onCanPlay();
    });
  }

  setEQGain(index, value) {
    if (this.eqNodes[index]) {
      this.eqNodes[index].gain.setTargetAtTime(value, this.audioContext.currentTime, 0.1);
    }
  }

  setLoudnessNormalization(enabled, targetLufs = -14) {
    this.loudnessNormalization = Boolean(enabled);
    if (Number.isFinite(targetLufs)) {
      this.targetLufs = Math.max(-24, Math.min(-6, targetLufs));
    }
    if (!this.loudnessNormalization && this.normGain) {
      this.normGain.gain.setTargetAtTime(1, this.audioContext.currentTime, 0.25);
    }
  }

  _updateLoudnessNormalization() {
    if (!this.normGain || !this.analyser || !this.isPlaying) return;
    this.analyser.getFloatTimeDomainData(this._loudnessData);
    let sumSq = 0;
    const len = this._loudnessData.length;
    for (let i = 0; i < len; i++) {
      const s = this._loudnessData[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(len, 1));
    if (rms < 1e-4) return; // Ignore near-silence gaps
    // Approximate integrated LUFS from RMS (-0.691 dB offset)
    const instantLufs = 20 * Math.log10(rms) - 0.691;
    this._currentLufs = this._currentLufs * 0.92 + instantLufs * 0.08;
    const deltaDb = Math.max(-10, Math.min(8, this.targetLufs - this._currentLufs));
    const targetLinear = Math.pow(10, deltaDb / 20);
    const tc = targetLinear < this.normGain.gain.value ? 0.35 : 1.2;
    this.normGain.gain.setTargetAtTime(targetLinear, this.audioContext.currentTime, tc);
  }

  getCastSupport() {
    const a = this.audio;
    return {
      airplay: typeof a?.webkitShowPlaybackTargetPicker === 'function',
      remotePlayback: typeof a?.remote?.prompt === 'function',
    };
  }

  async openCastPicker() {
    const a = this.audio;
    if (!a) return { ok: false, reason: 'No active audio element' };
    if (typeof a.webkitShowPlaybackTargetPicker === 'function') {
      a.webkitShowPlaybackTargetPicker();
      return { ok: true, method: 'airplay' };
    }
    if (a.remote && typeof a.remote.prompt === 'function') {
      try {
        await a.remote.prompt();
        return { ok: true, method: 'remote-playback' };
      } catch (err) {
        return { ok: false, reason: err?.message || 'Cast cancelled or unavailable' };
      }
    }
    return { ok: false, reason: 'AirPlay / Chromecast is not supported in this browser.' };
  }

  _applyPlaybackRate(audioEl) {
    if (!audioEl) return;
    const rate = this.playbackRate;
    audioEl.preservesPitch = false;
    audioEl.mozPreservesPitch = false;
    audioEl.webkitPreservesPitch = false;
    audioEl.defaultPlaybackRate = rate;
    audioEl.playbackRate = rate;
  }

  setPlaybackSpeed(percent) {
    const num = Number(percent);
    const clamped = Number.isFinite(num) ? Math.max(-25, Math.min(25, Math.round(num))) : 0;
    this.playbackSpeedPercent = clamped;
    this.playbackRate = Number((1 + clamped / 100).toFixed(4));
    this._applyPlaybackRate(this.audioA);
    this._applyPlaybackRate(this.audioB);
  }

  getPlaybackRate() {
    return this.playbackRate;
  }

  /**
   * Preload the next track's audio on the inactive channel so that
   * crossfading starts instantaneously without network latency.
   */
  preloadNext(url) {
    if (!url) return;
    const nextAudio = this._inactiveAudio;
    const nextGain = this._inactiveGain;

    nextGain.gain.cancelScheduledValues(this.audioContext.currentTime);
    nextGain.gain.setValueAtTime(0, this.audioContext.currentTime);

    if (nextAudio.src !== url) {
      nextAudio.src = url;
      nextAudio.preload = 'auto';
      nextAudio.load();
      this._applyPlaybackRate(nextAudio);
    }
  }

  setTrackMeta(meta) {
    this._sessionTrack = meta ? { ...meta } : null;
  }

  _resetSessionTracking() {
    this._sessionPlayStartPerf = this.isPlaying ? performance.now() : null;
    this._sessionAccumMs = 0;
    this._sessionRewinds = 0;
    this._sessionRepeats = 0;
    this._sessionFinalized = false;
  }

  _flushPlaySession(reason = 'switch') {
    if (this._sessionPlayStartPerf !== null) {
      this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
      this._sessionPlayStartPerf = null;
    }
    if (!this._sessionTrack || this._sessionFinalized) return;
    if (this._sessionAccumMs < 500 && reason !== 'ended') return;
    this._sessionFinalized = true;
    recordPlaySession({
      ...this._sessionTrack,
      dur: this.duration || this._sessionTrack.dur || this._sessionTrack.durationMs || 0,
      played: Math.round(this._sessionAccumMs),
      rw: this._sessionRewinds,
      rpt: this._sessionRepeats,
      vol: this.getVolume(),
      foc: typeof document !== 'undefined' ? (document.visibilityState === 'visible' ? 1 : 0) : 1
    });
  }

  /**
   * Sets new source URL on the active channel and fully tears down inactive
   * channel state to release decoder buffers and prevent split-second playbacks.
   */
  setSource(url) {
    this._flushPlaySession('switch');
    this._resetSessionTracking();
    this._silenceChannel(this._inactiveAudio, this._inactiveGain);
    this._crossfadeTriggered = false;
    this._gaplessTriggered = false;
    this._prebufferTriggered = false;
    this._prebufferedUrl = null;
    this._recentRms = 0.15;
    this._lastTime = 0;
    this._resetLoudness();

    this.activeGain.gain.cancelScheduledValues(this.audioContext.currentTime);
    this.activeGain.gain.setValueAtTime(1, this.audioContext.currentTime);

    const wasPlaying = this.isPlaying;
    this.audio.src = url;
    this.audio.load();
    this._applyPlaybackRate(this.audio);
    if (wasPlaying) this.play();
  }

  /**
   * Crossfades active channel down while ramping inactive channel up.
   */
  transitionTo(url, crossfadeSeconds) {
    this._flushPlaySession('crossfade');
    this._resetSessionTracking();
    const ctx = this.audioContext;
    const now = ctx.currentTime;
    const dur = crossfadeSeconds;

    const nextAudio = this._inactiveAudio;
    const nextGain = this._inactiveGain;
    const prevGain = this.activeGain;
    const prevAudio = this.audio;

    const alreadyLoaded = (nextAudio.src === url || nextAudio.currentSrc === url) && nextAudio.readyState >= 2;

    if (!alreadyLoaded) {
      nextAudio.pause();
      nextAudio.src = url;
      nextAudio.load();
    }
    this._applyPlaybackRate(nextAudio);

    const steps = 64;
    const fadeInCurve = new Float32Array(steps);
    const fadeOutCurve = new Float32Array(steps);
    const startPrev = prevGain.gain.value;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      // Equal-power sine/cosine crossfade prevents a volume dip at midpoint
      fadeInCurve[i] = Math.sin(t * Math.PI * 0.5);
      fadeOutCurve[i] = Math.cos(t * Math.PI * 0.5) * startPrev;
    }

    nextGain.gain.cancelScheduledValues(now);
    nextGain.gain.setValueAtTime(0, now);
    if (dur > 0.02) {
      nextGain.gain.setValueCurveAtTime(fadeInCurve, now, dur);
    } else {
      nextGain.gain.setValueAtTime(1, now);
    }

    this.currentChannel = this.currentChannel === 'A' ? 'B' : 'A';
    this._crossfadeTriggered = false;
    this._gaplessTriggered = false;
    this._prebufferTriggered = false;
    this._prebufferedUrl = null;
    this._recentRms = 0.15;

    nextAudio.play().catch(e => console.warn('Crossfade play failed:', e));

    prevGain.gain.cancelScheduledValues(now);
    prevGain.gain.setValueAtTime(startPrev, now);
    if (dur > 0.02) {
      prevGain.gain.setValueCurveAtTime(fadeOutCurve, now, dur);
    } else {
      prevGain.gain.setValueAtTime(0, now);
    }

    setTimeout(() => {
      this._silenceChannel(prevAudio, prevGain);
    }, (dur + 0.12) * 1000);
  }

  /**
   * Hard-resets a media element's source state and volume to release OS audio resources.
   */
  _silenceChannel(audioEl, gainNode) {
    gainNode.gain.cancelScheduledValues(this.audioContext.currentTime);
    gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
  }

  getPosition() {
    return this.audio.currentTime * 1000;
  }

  getLatencyCompensatedPosition() {
    const latencyMs = ((this.audioContext.outputLatency ?? 0) + (this.audioContext.baseLatency ?? 0)) * 1000;
    return Math.max(0, this.audio.currentTime * 1000 - latencyMs);
  }

  seek(ms) {
    if (this.audioContext.state === 'suspended') this.audioContext.resume();
    const prevMs = this.getPosition();
    if (Number.isFinite(prevMs) && Number.isFinite(ms) && prevMs - ms >= 3000) {
      this._sessionRewinds += 1;
    }
    this.audio.currentTime = ms / 1000;
  }

  play() {
    if (this.audioContext.state === 'suspended') this.audioContext.resume();
    return this.audio.play().catch(e => console.warn('Playback failed:', e));
  }

  pause() {
    this.audio.pause();
  }

  togglePlay() {
    if (this.audio.paused) {
      this.play();
    } else {
      this.pause();
    }
    return !this.audio.paused;
  }

  handleEnded() {
    if (this.repeatMode === 2) {
      this._sessionRepeats += 1;
      if (this._sessionPlayStartPerf !== null) {
        this._sessionAccumMs += Math.max(0, performance.now() - this._sessionPlayStartPerf);
        this._sessionPlayStartPerf = performance.now();
      }
      this.seek(0);
      this.play();
    } else {
      this._flushPlaySession('ended');
      if (this.onEnded) this.onEnded();
    }
  }

  setVolume(v) {
    this.masterGain.gain.setTargetAtTime(v, this.audioContext.currentTime, 0.1);
  }

  getVolume() {
    return this.masterGain.gain.value;
  }

  _resetLoudness() {
    this._agcPeak = 0;
    this._bandPipe[0] = 0;
    this._bandPipe[1] = 0;
    this._bandPipe[2] = 0;
    this._bandPipe[3] = 0;
    this._bandLeak = 0;
    this._bandOut = 0;
    this._producerAcc = 0;
  }

  _measureBand() {
    this.analyser.getFloatTimeDomainData(this._loudnessData);
    let peak = this._agcPeak;
    for (let i = 0; i < this._loudnessData.length; i++) {
      const x = Math.abs(this._loudnessData[i]);
      peak += (x > peak ? kAgcAttack : kAgcRelease) * (x - peak);
    }
    if (peak < kAgcPeakFloor) peak = kAgcPeakFloor;
    this._agcPeak = peak;
    const gain = Math.min(Math.max(0.5 / peak, kAgcGainLo), kAgcGainHi);

    this.analyser.getFloatFrequencyData(this._freqData);
    const gainDb = 20 * Math.log10(gain);
    let sum = 0;
    for (let i = this._bandBinLo; i < this._bandBinHi; i++) {
      const db = this._freqData[i] + gainDb;
      if (Number.isFinite(db)) sum += Math.pow(10, db / 10);
    }
    const v =
      Math.log10(kLogFloor + sum * kBandPowerScale) * kLogScale + kLogOffset;
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  getLowFreqLevel() {
    const now = performance.now() / 1000;
    const dt = this._lastTime ? Math.min(0.5, now - this._lastTime) : 0.016;
    this._lastTime = now;

    const raw = this.isPlaying ? this._measureBand() : 0;

    this._producerAcc += dt;
    if (this._producerAcc >= this._producerInterval) {
      this._producerAcc = 0;
      const pipe = this._bandPipe;
      pipe[3] = pipe[2];
      pipe[2] = pipe[1];
      pipe[1] = pipe[0];
      pipe[0] = raw;
    }

    const steps = dt * kConsumerHz;
    const pipe = this._bandPipe;
    const blend =
      kBlendWeight[0] * pipe[0] +
      kBlendWeight[1] * pipe[1] +
      kBlendWeight[2] * pipe[2] +
      kBlendWeight[3] * pipe[3];
    this._bandLeak = Math.max(blend, this._bandLeak * Math.pow(kLeakDecay, steps));
    const alpha = 1 - Math.pow(1 - kOnePoleAlpha, steps);
    const out = this._bandOut + alpha * (this._bandLeak - this._bandOut);
    this._bandOut = out < 0 ? 0 : out > 1 ? 1 : out;
    const published = quinticSmoothstep(this._bandOut);

    window.__lyricsflowLoudness = {
      raw,
      leak: this._bandLeak,
      out: this._bandOut,
      published,
    };
    return published;
  }

  _startPulseLoop() {
    if (this._pulseRafId) return;
    const tick = () => {
      if (!this.isPlaying) {
        this._pulseRafId = null;
        setKawarpVolume(0);
        return;
      }
      setKawarpVolume(this.getLowFreqLevel());
      this._pulseRafId = requestAnimationFrame(tick);
    };
    this._pulseRafId = requestAnimationFrame(tick);
  }

  _stopPulseLoop() {
    if (this._pulseRafId) {
      cancelAnimationFrame(this._pulseRafId);
      this._pulseRafId = null;
    }
    setKawarpVolume(0);
  }

  static formatTime(ms, negative = false) {
    if (isNaN(ms)) return '0:00';
    const totalSeconds = Math.floor(Math.abs(ms) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const formatted = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    return negative ? `-${formatted}` : formatted;
  }
}
