// Pure DSP used by the beat worker (and as a main-thread fallback).
// Spectral-flux onsets → autocorrelation tempo → dynamic-programming beat tracking (Ellis 2007).

export type AudioAnalysis = {
  bpm: number;
  beats: number[]; // seconds from song start
  downbeats: number[];
  energy: Float32Array; // 0..1 at energyRate Hz from song start
  energyRate: number;
  duration: number;
};

export const ANALYSIS_ENERGY_RATE = 10;

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

function decimate(x: Float32Array, factor: number): Float32Array {
  if (factor <= 1) return x;
  const out = new Float32Array(Math.floor(x.length / factor));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    const o = i * factor;
    for (let k = 0; k < factor; k++) s += x[o + k];
    out[i] = s / factor;
  }
  return out;
}

function movingAverage(x: Float32Array, radius: number): Float32Array {
  const n = x.length;
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + x[i];
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - radius);
    const b = Math.min(n, i + radius + 1);
    out[i] = (prefix[b] - prefix[a]) / (b - a);
  }
  return out;
}

function percentile(x: ArrayLike<number>, p: number): number {
  const a = Array.from(x).sort((m, n) => m - n);
  if (!a.length) return 0;
  return a[Math.min(a.length - 1, Math.floor(p * a.length))];
}

export function analyzeAudio(mono: Float32Array, sampleRate: number): AudioAnalysis {
  const duration = mono.length / sampleRate;
  const factor = Math.max(1, Math.round(sampleRate / 11025));
  const x = decimate(mono, factor);
  const sr = sampleRate / factor;
  const N = 1024;
  const hop = 128;
  const frames = Math.max(0, Math.floor((x.length - N) / hop));
  const fr = sr / hop;

  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const bins = N / 2;
  let prev = new Float32Array(bins);
  let cur = new Float32Array(bins);
  const lowBin = Math.max(2, Math.round((200 * N) / sr));
  const flux = new Float32Array(frames);
  const lowFlux = new Float32Array(frames);

  for (let f = 0; f < frames; f++) {
    const o = f * hop;
    for (let i = 0; i < N; i++) {
      re[i] = x[o + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    let sum = 0;
    let low = 0;
    for (let k = 1; k < bins; k++) {
      const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      const v = Math.log1p(100 * mag);
      cur[k] = v;
      const d = v - prev[k];
      if (d > 0) {
        sum += d;
        if (k < lowBin) low += d;
      }
    }
    flux[f] = sum;
    lowFlux[f] = low;
    const t = prev;
    prev = cur;
    cur = t;
  }

  // Onset envelope: subtract local mean, rectify, normalise.
  const smooth = movingAverage(flux, 1);
  const local = movingAverage(smooth, Math.round(fr * 0.15));
  const onset = new Float32Array(frames);
  let mean = 0;
  for (let i = 0; i < frames; i++) {
    onset[i] = Math.max(0, smooth[i] - local[i]);
    mean += onset[i];
  }
  mean /= Math.max(1, frames);
  let variance = 0;
  for (let i = 0; i < frames; i++) variance += (onset[i] - mean) ** 2;
  const std = Math.sqrt(variance / Math.max(1, frames)) || 1;
  for (let i = 0; i < frames; i++) onset[i] /= std;

  // Tempo via autocorrelation with a log-gaussian prior centred on 120 BPM.
  const minLag = Math.max(2, Math.floor((fr * 60) / 200));
  const maxLag = Math.ceil((fr * 60) / 60);
  const ac = new Float32Array(maxLag * 2 + 2);
  for (let lag = minLag; lag < ac.length; lag++) {
    let s = 0;
    for (let t = 0; t + lag < frames; t++) s += onset[t] * onset[t + lag];
    ac[lag] = s / Math.max(1, frames - lag);
  }
  let bestLag = Math.round((fr * 60) / 120);
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fr) / lag;
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const score = w * (ac[lag] + 0.5 * (ac[lag * 2] ?? 0));
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  let lagF = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const a = ac[bestLag - 1];
    const b = ac[bestLag];
    const c = ac[bestLag + 1];
    const denom = a - 2 * b + c;
    if (denom !== 0) lagF = bestLag + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom));
  }
  let bpm = (60 * fr) / lagF;
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm /= 2;
  if (!Number.isFinite(bpm) || frames < 10) bpm = 120;

  // Beat tracking via dynamic programming.
  const period = (60 * fr) / bpm;
  const tightness = 100;
  const score = new Float32Array(frames);
  const back = new Int32Array(frames).fill(-1);
  for (let t = 0; t < frames; t++) {
    const from = Math.max(0, Math.round(t - 2 * period));
    const to = Math.round(t - period / 2);
    let best = 0;
    let bestP = -1;
    for (let p = from; p <= to && p >= 0; p++) {
      const d = Math.log((t - p) / period);
      const v = score[p] - tightness * d * d;
      if (bestP === -1 || v > best) {
        best = v;
        bestP = p;
      }
    }
    score[t] = onset[t] + (bestP >= 0 ? Math.max(0, best) : 0);
    back[t] = bestP >= 0 && best > 0 ? bestP : -1;
  }
  let end = frames - 1;
  let endBest = -Infinity;
  for (let t = Math.max(0, Math.floor(frames - period)); t < frames; t++) {
    if (score[t] > endBest) {
      endBest = score[t];
      end = t;
    }
  }
  const beatFrames: number[] = [];
  for (let t = end; t >= 0; t = back[t]) {
    beatFrames.push(t);
    if (back[t] === -1) break;
  }
  beatFrames.reverse();
  const toSec = (f: number) => (f * hop + N / 2) / sr;
  let beats = beatFrames.map(toSec);

  // Extend the grid to cover intro/outro where the tracker had no onsets.
  const p = 60 / bpm;
  if (beats.length < 4) {
    beats = [];
    for (let t = 0; t < duration; t += p) beats.push(t);
  } else {
    const head: number[] = [];
    for (let t = beats[0] - p; t >= 0; t -= p) head.unshift(t);
    const tail: number[] = [];
    for (let t = beats[beats.length - 1] + p; t < duration; t += p) tail.push(t);
    beats = [...head, ...beats, ...tail];
  }

  // Downbeats: the phase (mod 4) with the strongest low-frequency onsets.
  const phaseScore = [0, 0, 0, 0];
  for (let i = 0; i < beats.length; i++) {
    const f = Math.round((beats[i] * sr - N / 2) / hop);
    let m = 0;
    for (let k = f - 2; k <= f + 2; k++) if (k >= 0 && k < frames) m = Math.max(m, lowFlux[k]);
    phaseScore[i % 4] += m;
  }
  const phase = phaseScore.indexOf(Math.max(...phaseScore));
  const downbeats = beats.filter((_, i) => i % 4 === phase);

  // Energy envelope at 10 Hz.
  const blk = Math.max(1, Math.round(sr / ANALYSIS_ENERGY_RATE));
  const nE = Math.ceil(x.length / blk);
  const energyRaw = new Float32Array(nE);
  for (let i = 0; i < nE; i++) {
    let s = 0;
    const o = i * blk;
    const e = Math.min(x.length, o + blk);
    for (let k = o; k < e; k++) s += x[k] * x[k];
    energyRaw[i] = Math.sqrt(s / Math.max(1, e - o));
  }
  const ref = percentile(energyRaw, 0.95) || 1;
  const energySm = movingAverage(energyRaw, 2);
  const energy = new Float32Array(nE);
  for (let i = 0; i < nE; i++) energy[i] = Math.min(1, energySm[i] / ref);

  return {
    bpm: Math.round(bpm * 10) / 10,
    beats: beats.map((b) => Math.round(b * 1000) / 1000),
    downbeats: downbeats.map((b) => Math.round(b * 1000) / 1000),
    energy,
    energyRate: ANALYSIS_ENERGY_RATE,
    duration,
  };
}
