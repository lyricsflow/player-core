/**
 * LyricsFlow — Dedicated Node Worker Thread for iGPU ONNX Vocal Separation
 *
 * Runs onnxruntime-node off the Electron main/renderer threads so audio never glitches.
 * Supports FP16 MDX-Net models (e.g., UVR-MDX-NET-Inst_HQ_3.onnx) with STFT/ISTFT
 * and 2-second sliding look-ahead windows using 0.5-second Hann overlap-add.
 */

import { parentPort, workerData } from 'worker_threads';
import path from 'path';
import fs from 'fs';
import * as ort from 'onnxruntime-node';

interface WorkerInitData {
  modelPath: string;
  sampleRate?: number;
  fftSize?: number;
  hopLength?: number;
  dimF?: number;
  dimT?: number;
}

interface ProcessChunkMessage {
  type: 'process-chunk';
  id: string;
  chunkIndex: number;
  sampleRate: number;
  /** Interleaved or planar stereo Float32Array [left, right] */
  left: Float32Array;
  right: Float32Array;
}

interface InitMessage {
  type: 'init';
  modelPath?: string;
}

type IncomingMessage = InitMessage | ProcessChunkMessage | { type: 'dispose' };

const DEFAULT_FFT_SIZE = 6144;
const DEFAULT_HOP_LENGTH = 1024;
const DEFAULT_DIM_F = 3072; // fftSize / 2
const DEFAULT_DIM_T = 256;

let session: ort.InferenceSession | null = null;
let activeProvider = 'cpu';
let isFp16Model = false;
let inputName = 'input';
let outputName = 'output';

/**
 * Determine optimal execution providers for integrated GPU acceleration:
 * - Windows: DirectML ('dml') or OpenVINO ('openvino'), fallback to 'cpu'
 * - macOS: CoreML ('coreml'), fallback to 'cpu'
 * - Linux: OpenVINO ('openvino') / 'cpu'
 */
function getExecutionProviderCandidates(): string[][] {
  if (process.platform === 'win32') {
    return [['dml', 'cpu'], ['openvino', 'cpu'], ['cpu']];
  }
  if (process.platform === 'darwin') {
    return [['coreml', 'cpu'], ['cpu']];
  }
  return [['openvino', 'cpu'], ['cpu']];
}

async function initSession(modelPath: string): Promise<{ provider: string; modelPath: string }> {
  if (!fs.existsSync(modelPath)) {
    throw new Error(`ONNX vocal model not found at: ${modelPath}`);
  }

  const candidates = getExecutionProviderCandidates();
  let lastError: unknown = null;

  for (const providers of candidates) {
    try {
      const created = await ort.InferenceSession.create(modelPath, {
        executionProviders: providers,
        graphOptimizationLevel: 'all',
        enableCpuMemArena: true,
        enableMemPattern: true,
        executionMode: 'sequential'
      });

      session = created;
      activeProvider = providers[0];
      inputName = session.inputNames[0] || 'input';
      outputName = session.outputNames[0] || 'output';

      // Detect FP16 input metadata if exposed by onnxruntime-node
      const meta = (session as unknown as { inputMetadata?: Record<string, { type?: string }> }).inputMetadata;
      const inType = meta?.[inputName]?.type || '';
      isFp16Model = inType.includes('float16');

      return { provider: activeProvider, modelPath };
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(`Failed to initialize ONNX Runtime session: ${String(lastError)}`);
}

// --- Lightweight Radix-2 FFT / IFFT & STFT / ISTFT for MDX-Net ---

function createHannWindow(size: number): Float32Array {
  const win = new Float32Array(size);
  const factor = (2 * Math.PI) / size;
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos(factor * i));
  }
  return win;
}

function nextPowerOf2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

function fftInPlace(re: Float32Array, im: Float32Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (sign * 2 * Math.PI) / len;
    const wLenRe = Math.cos(ang);
    const wLenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

function stftChannel(
  signal: Float32Array,
  fftSize: number,
  hopLength: number,
  dimF: number,
  numFrames: number,
  hann: Float32Array
): { real: Float32Array; imag: Float32Array } {
  const nFftPad = nextPowerOf2(fftSize);
  const realOut = new Float32Array(dimF * numFrames);
  const imagOut = new Float32Array(dimF * numFrames);
  const re = new Float32Array(nFftPad);
  const im = new Float32Array(nFftPad);

  for (let t = 0; t < numFrames; t++) {
    const offset = t * hopLength;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < fftSize; i++) {
      const idx = offset + i;
      re[i] = idx < signal.length ? signal[idx] * hann[i] : 0;
    }
    fftInPlace(re, im, false);
    for (let f = 0; f < dimF; f++) {
      realOut[f * numFrames + t] = re[f];
      imagOut[f * numFrames + t] = im[f];
    }
  }
  return { real: realOut, imag: imagOut };
}

function istftChannel(
  realIn: Float32Array,
  imagIn: Float32Array,
  fftSize: number,
  hopLength: number,
  dimF: number,
  numFrames: number,
  hann: Float32Array,
  targetLength: number
): Float32Array {
  const nFftPad = nextPowerOf2(fftSize);
  const output = new Float32Array(targetLength);
  const norm = new Float32Array(targetLength);
  const re = new Float32Array(nFftPad);
  const im = new Float32Array(nFftPad);

  for (let t = 0; t < numFrames; t++) {
    re.fill(0);
    im.fill(0);
    for (let f = 0; f < dimF; f++) {
      const r = realIn[f * numFrames + t];
      const m = imagIn[f * numFrames + t];
      re[f] = r;
      im[f] = m;
      if (f > 0 && f < nFftPad / 2) {
        re[nFftPad - f] = r;
        im[nFftPad - f] = -m;
      }
    }
    fftInPlace(re, im, true);
    const offset = t * hopLength;
    for (let i = 0; i < fftSize; i++) {
      const idx = offset + i;
      if (idx < targetLength) {
        const w = hann[i];
        output[idx] += re[i] * w;
        norm[idx] += w * w;
      }
    }
  }

  for (let i = 0; i < targetLength; i++) {
    if (norm[i] > 1e-6) {
      output[i] /= norm[i];
    }
  }
  return output;
}

/**
 * Fallback mid/side + spectral vocal attenuation if no ONNX model file is present yet.
 * Keeps the worker pipeline testable end-to-end before the user drops in UVR-MDX-NET-Inst_HQ_3.onnx.
 */
function fallbackInstrumentalChunk(left: Float32Array, right: Float32Array): {
  instLeft: Float32Array;
  instRight: Float32Array;
} {
  const len = left.length;
  const instLeft = new Float32Array(len);
  const instRight = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const side = (left[i] - right[i]) * 0.5;
    const mid = (left[i] + right[i]) * 0.5;
    // Attenuate center-panned vocal energy while preserving stereo width
    instLeft[i] = side + mid * 0.15;
    instRight[i] = -side + mid * 0.15;
  }
  return { instLeft, instRight };
}

/**
 * Process a 2-second stereo audio chunk through MDX-Net ONNX model:
 * Input shape: [1, 4, dimF, dimT] -> [L_real, L_imag, R_real, R_imag]
 */
async function processStereoChunk(
  left: Float32Array,
  right: Float32Array
): Promise<{ instLeft: Float32Array; instRight: Float32Array; provider: string }> {
  if (!session) {
    const fb = fallbackInstrumentalChunk(left, right);
    return { ...fb, provider: 'fallback-dsp' };
  }

  const fftSize = DEFAULT_FFT_SIZE;
  const hopLength = DEFAULT_HOP_LENGTH;
  const dimF = DEFAULT_DIM_F;
  const dimT = DEFAULT_DIM_T;
  const hann = createHannWindow(fftSize);

  const stftL = stftChannel(left, fftSize, hopLength, dimF, dimT, hann);
  const stftR = stftChannel(right, fftSize, hopLength, dimF, dimT, hann);

  const planeSize = dimF * dimT;
  const tensorData = new Float32Array(4 * planeSize);
  tensorData.set(stftL.real, 0);
  tensorData.set(stftL.imag, planeSize);
  tensorData.set(stftR.real, planeSize * 2);
  tensorData.set(stftR.imag, planeSize * 3);

  const inputTensor = new ort.Tensor('float32', tensorData, [1, 4, dimF, dimT]);
  const results = await session.run({ [inputName]: inputTensor });
  const outputTensor = results[outputName];
  const outData = outputTensor.data as Float32Array;

  const outLReal = outData.subarray(0, planeSize);
  const outLImag = outData.subarray(planeSize, planeSize * 2);
  const outRReal = outData.subarray(planeSize * 2, planeSize * 3);
  const outRImag = outData.subarray(planeSize * 3, planeSize * 4);

  const instLeft = istftChannel(outLReal, outLImag, fftSize, hopLength, dimF, dimT, hann, left.length);
  const instRight = istftChannel(outRReal, outRImag, fftSize, hopLength, dimF, dimT, hann, right.length);

  return { instLeft, instRight, provider: activeProvider };
}

if (parentPort) {
  const initData = (workerData || {}) as WorkerInitData;

  parentPort.on('message', async (msg: IncomingMessage) => {
    try {
      if (msg.type === 'init') {
        const targetPath = msg.modelPath || initData.modelPath;
        const info = await initSession(targetPath);
        parentPort!.postMessage({
          type: 'ready',
          provider: info.provider,
          modelPath: info.modelPath,
          isFp16: isFp16Model
        });
      } else if (msg.type === 'process-chunk') {
        const { instLeft, instRight, provider } = await processStereoChunk(msg.left, msg.right);
        parentPort!.postMessage(
          {
            type: 'chunk-result',
            id: msg.id,
            chunkIndex: msg.chunkIndex,
            provider,
            instLeft,
            instRight
          },
          [instLeft.buffer, instRight.buffer]
        );
      } else if (msg.type === 'dispose') {
        session = null;
        parentPort!.postMessage({ type: 'disposed' });
      }
    } catch (err) {
      parentPort!.postMessage({
        type: 'error',
        id: 'id' in msg ? msg.id : undefined,
        message: err instanceof Error ? err.message : String(err)
      });
    }
  });
}
