"use client";

import type { AudioAnalysis } from "./dsp";

let sharedCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedCtx || sharedCtx.state === "closed") {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedCtx = new Ctor({ latencyHint: "interactive" });
  }
  return sharedCtx;
}

export async function decodeAudio(data: Blob | ArrayBuffer): Promise<AudioBuffer> {
  const buf = data instanceof Blob ? await data.arrayBuffer() : data.slice(0);
  return await getAudioContext().decodeAudioData(buf);
}

export async function fetchAudio(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Couldn't load the song audio (${res.status}).`);
  return decodeAudio(await res.arrayBuffer());
}

export function toMono(buffer: AudioBuffer): Float32Array {
  const n = buffer.length;
  const out = new Float32Array(n);
  const ch = buffer.numberOfChannels;
  for (let c = 0; c < ch; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += d[i] / ch;
  }
  return out;
}

let worker: Worker | null = null;
let nextId = 1;

export async function analyzeBuffer(buffer: AudioBuffer): Promise<AudioAnalysis> {
  const mono = toMono(buffer);
  try {
    if (!worker) worker = new Worker(new URL("./beats.worker.ts", import.meta.url), { type: "module" });
    const w = worker;
    const id = nextId++;
    return await new Promise<AudioAnalysis>((resolve, reject) => {
      const onMessage = (e: MessageEvent<{ id: number; result?: AudioAnalysis; error?: string }>) => {
        if (e.data.id !== id) return;
        w.removeEventListener("message", onMessage);
        w.removeEventListener("error", onError);
        if (e.data.result) resolve(e.data.result);
        else reject(new Error(e.data.error ?? "Beat detection failed"));
      };
      const onError = (e: ErrorEvent) => {
        w.removeEventListener("message", onMessage);
        w.removeEventListener("error", onError);
        reject(e.error ?? new Error(e.message));
      };
      w.addEventListener("message", onMessage);
      w.addEventListener("error", onError);
      w.postMessage({ id, mono, sampleRate: buffer.sampleRate }, [mono.buffer]);
    });
  } catch {
    worker?.terminate();
    worker = null;
    // Fallback: run on the main thread.
    const { analyzeAudio } = await import("./dsp");
    return analyzeAudio(toMono(buffer), buffer.sampleRate);
  }
}

// Max-abs peaks per `bucket` samples, used to draw waveforms quickly at any zoom.
export function computePeaks(buffer: AudioBuffer, bucket = 256): Float32Array {
  const mono = toMono(buffer);
  const n = Math.ceil(mono.length / bucket);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    const e = Math.min(mono.length, (i + 1) * bucket);
    for (let k = i * bucket; k < e; k++) {
      const v = Math.abs(mono[k]);
      if (v > m) m = v;
    }
    out[i] = m;
  }
  return out;
}

// Start time of the most energetic window of `length` seconds, snapped to a downbeat.
export function mostEnergeticWindow(a: AudioAnalysis, length: number): number {
  const rate = a.energyRate;
  const w = Math.max(1, Math.round(length * rate));
  const e = a.energy;
  if (e.length <= w) return 0;
  let sum = 0;
  for (let i = 0; i < w; i++) sum += e[i];
  let best = sum;
  let bestI = 0;
  for (let i = w; i < e.length; i++) {
    sum += e[i] - e[i - w];
    if (sum > best) {
      best = sum;
      bestI = i - w + 1;
    }
  }
  let start = bestI / rate;
  const snap = a.downbeats.length ? a.downbeats : a.beats;
  let nearest = start;
  let d = Infinity;
  for (const b of snap) {
    if (Math.abs(b - start) < d && b + length <= a.duration) {
      d = Math.abs(b - start);
      nearest = b;
    }
  }
  if (d < 2) start = nearest;
  return Math.max(0, Math.min(start, a.duration - length));
}

// Slice [start, end] and resample to 16 kHz mono, for transcription.
export async function sliceTo16kMono(buffer: AudioBuffer, start: number, end: number): Promise<Float32Array> {
  const sr = 16000;
  const s = Math.max(0, start);
  const e = Math.min(buffer.duration, end);
  const length = Math.max(1, Math.ceil((e - s) * sr));
  const OfflineCtor =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const off = new OfflineCtor(1, length, sr);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start(0, s, e - s);
  const rendered = await off.startRendering();
  return rendered.getChannelData(0).slice();
}

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const bytes = 44 + samples.length * 2;
  const buf = new ArrayBuffer(bytes);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, bytes - 8, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

export function formatTime(sec: number, withTenths = false): string {
  if (!Number.isFinite(sec)) return "0:00";
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  const whole = Math.floor(r);
  const base = `${m}:${String(whole).padStart(2, "0")}`;
  return withTenths ? `${base}.${Math.floor((r - whole) * 10)}` : base;
}
