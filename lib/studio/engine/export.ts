"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { VideoSpec } from "@/lib/studio/types";
import { getAudioContext } from "@/lib/studio/audio/analyze";
import { AssetManager } from "./assets";
import { aspectSize, FPS, renderFrame } from "./render";
import { specDuration } from "./generate";

export type ExportProgress = { progress: number; stage: string };
export type ExportResult = { blob: Blob; ext: "mp4" | "webm"; fallback: boolean };

const VIDEO_CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42E028"];
const BITRATE = 8_000_000;

function abortError() {
  return new DOMException("Export cancelled", "AbortError");
}

export async function webCodecsSupport(width = 1080, height = 1920, sampleRate = 48000, channels = 2) {
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return { ok: false as const, reason: "This browser doesn't support WebCodecs." };
  }
  let videoCodec: string | null = null;
  for (const codec of VIDEO_CODECS) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: BITRATE, framerate: FPS });
      if (r.supported) {
        videoCodec = codec;
        break;
      }
    } catch {}
  }
  if (!videoCodec) return { ok: false as const, reason: "H.264 encoding isn't available in this browser." };
  try {
    const a = await AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate, numberOfChannels: channels, bitrate: 192_000 });
    if (!a.supported) return { ok: false as const, reason: "AAC audio encoding isn't available in this browser." };
  } catch {
    return { ok: false as const, reason: "AAC audio encoding isn't available in this browser." };
  }
  return { ok: true as const, videoCodec };
}

type Opts = {
  spec: VideoSpec;
  audio: AudioBuffer | null; // the full song
  onProgress?: (p: ExportProgress) => void;
  signal?: AbortSignal;
  width?: number;
};

export async function exportVideo(opts: Opts): Promise<ExportResult> {
  const { spec, audio } = opts;
  const { w, h } = aspectSize(spec.aspect, opts.width ?? 1080);
  const channels = Math.min(2, audio?.numberOfChannels ?? 2);
  const support = await webCodecsSupport(w, h, audio?.sampleRate ?? 48000, channels);
  if (!support.ok) return recordFallback(opts, w, h);
  return encodeMp4(opts, w, h, support.videoCodec, channels);
}

async function encodeMp4(opts: Opts, w: number, h: number, codec: string, channels: number): Promise<ExportResult> {
  const { spec, audio, signal, onProgress } = opts;
  const D = specDuration(spec);
  const totalFrames = Math.max(1, Math.round(D * FPS));
  const assets = new AssetManager("export");
  assets.register(spec.clips);
  await assets.ensureFonts([spec.font]);

  const canvas: HTMLCanvasElement | OffscreenCanvas =
    typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: w, height: h, frameRate: FPS },
    audio: audio ? { codec: "aac", numberOfChannels: channels, sampleRate: audio.sampleRate } : undefined,
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encodeError: unknown = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => (encodeError = e),
  });
  videoEncoder.configure({ codec, width: w, height: h, bitrate: BITRATE, framerate: FPS, avc: { format: "avc" } });

  const audioEncoder = audio
    ? new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => (encodeError = e),
      })
    : null;
  audioEncoder?.configure({ codec: "mp4a.40.2", sampleRate: audio!.sampleRate, numberOfChannels: channels, bitrate: 192_000 });

  const cleanup = () => {
    assets.dispose();
    if (videoEncoder.state !== "closed") videoEncoder.close();
    if (audioEncoder && audioEncoder.state !== "closed") audioEncoder.close();
  };

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) throw abortError();
      if (encodeError) throw encodeError;
      const t = i / FPS;
      await assets.prepare(spec, t);
      renderFrame(ctx, spec, t, assets, w, h);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      videoEncoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
      frame.close();
      while (videoEncoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      if (i % 3 === 0) onProgress?.({ progress: (i / totalFrames) * 0.92, stage: "Rendering frames" });
    }

    if (audio && audioEncoder) {
      onProgress?.({ progress: 0.93, stage: "Encoding audio" });
      const sr = audio.sampleRate;
      const s0 = Math.floor(spec.segment.start * sr);
      const n = Math.min(audio.length - s0, Math.round(D * sr));
      const src = Array.from({ length: channels }, (_, c) => audio.getChannelData(Math.min(c, audio.numberOfChannels - 1)));
      const fade = Math.round(sr * 0.015);
      const block = 4096;
      for (let off = 0; off < n; off += block) {
        if (signal?.aborted) throw abortError();
        const len = Math.min(block, n - off);
        const data = new Float32Array(len * channels);
        for (let c = 0; c < channels; c++) {
          for (let k = 0; k < len; k++) {
            const idx = off + k;
            let g = 1;
            if (idx < fade) g = idx / fade;
            else if (idx > n - fade) g = Math.max(0, (n - idx) / fade);
            data[c * len + k] = src[c][s0 + idx] * g;
          }
        }
        const ad = new AudioData({
          format: "f32-planar",
          sampleRate: sr,
          numberOfFrames: len,
          numberOfChannels: channels,
          timestamp: Math.round((off / sr) * 1e6),
          data,
        });
        audioEncoder.encode(ad);
        ad.close();
      }
      await audioEncoder.flush();
    }
    onProgress?.({ progress: 0.97, stage: "Finishing" });
    await videoEncoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();
    const buffer = (muxer.target as ArrayBufferTarget).buffer;
    onProgress?.({ progress: 1, stage: "Done" });
    return { blob: new Blob([buffer], { type: "video/mp4" }), ext: "mp4", fallback: false };
  } finally {
    cleanup();
  }
}

// Real-time fallback for browsers without WebCodecs H.264/AAC: MediaRecorder on a canvas stream.
async function recordFallback(opts: Opts, w: number, h: number): Promise<ExportResult> {
  const { spec, audio, signal, onProgress } = opts;
  if (typeof MediaRecorder === "undefined") throw new Error("This browser can't export video. Try a recent Chrome or Edge.");
  const D = specDuration(spec);
  const assets = new AssetManager("preview");
  assets.register(spec.clips);
  await assets.ensureFonts([spec.font]);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(FPS);
  const actx = getAudioContext();
  if (actx.state !== "running") await actx.resume().catch(() => {});
  let source: AudioBufferSourceNode | null = null;
  if (audio) {
    const dest = actx.createMediaStreamDestination();
    source = actx.createBufferSource();
    source.buffer = audio;
    source.connect(dest);
    for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
  }
  const mime = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((m) =>
    MediaRecorder.isTypeSupported(m),
  );
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATE });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));

  // Warm up the first frame's clips before starting.
  await assets.prepare(spec, 0).catch(() => {});
  rec.start(250);
  const t0 = actx.currentTime + 0.05;
  source?.start(t0, spec.segment.start, D);
  let raf = 0;
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      const t = Math.max(0, actx.currentTime - t0);
      if (t >= D) {
        resolve();
        return;
      }
      assets.sync(spec, t, true);
      renderFrame(ctx, spec, t, assets, w, h);
      onProgress?.({ progress: t / D, stage: "Recording (real-time)" });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }).finally(() => {
    cancelAnimationFrame(raf);
    try {
      source?.stop();
    } catch {}
    if (rec.state !== "inactive") rec.stop();
    assets.dispose();
  });
  await done;
  const type = rec.mimeType || mime || "video/webm";
  const ext = type.includes("mp4") ? "mp4" : "webm";
  onProgress?.({ progress: 1, stage: "Done" });
  return { blob: new Blob(chunks, { type }), ext, fallback: true };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function exportFilename(title: string | undefined, n: number, ext: string) {
  const base = (title || "0db")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${base || "0db"}-${n}.${ext}`;
}
