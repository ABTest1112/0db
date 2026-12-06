"use client";

import type { ClipSource, Cut, VideoSpec } from "@/lib/studio/types";
import {
  ctx2d,
  drawProcedural,
  makeCanvas,
  PROCEDURAL_COLLECTIONS,
  VARIANTS_PER_COLLECTION,
  type AnyCanvas,
  type Ctx,
} from "@/lib/studio/clips/procedural";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { hashString } from "@/lib/studio/prng";

export type Drawable = {
  width: number;
  height: number;
  draw(ctx: Ctx, dx: number, dy: number, dw: number, dh: number): void;
};

type Entry = {
  clipId: string;
  el: HTMLVideoElement;
  ready: boolean;
  failed: boolean;
  lastUsed: number;
  notify: () => void;
};

export type AssetMode = "preview" | "export";

export function activeCutIndex(spec: VideoSpec, t: number): number {
  const cuts = spec.cuts;
  if (!cuts.length) return -1;
  let lo = 0;
  let hi = cuts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cuts[mid].start <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// "proc:<collection>:<n>" ids, or pack clips whose url points at a procedural clip (zero-key fallback).
export function proceduralIdOf(clipId: string, clip?: ClipSource): string | null {
  if (clipId.startsWith("proc:")) return clipId;
  if (clip?.url.startsWith("proc:")) return clip.url;
  return null;
}

function fallbackProcId(clipId: string) {
  const h = hashString(clipId);
  const c = PROCEDURAL_COLLECTIONS[h % PROCEDURAL_COLLECTIONS.length];
  return `proc:${c.id}:${h % VARIANTS_PER_COLLECTION}`;
}

// Preview <video> elements outlive the manager that created them, so a tile scrolling back into view
// (or another tile using the same clip) gets an already-decoded element instead of a fresh download.
const idle = new Map<string, Entry[]>();
let idleCount = 0;
const MAX_IDLE = 12;

function takeIdle(clipId: string): Entry | undefined {
  const list = idle.get(clipId);
  const e = list?.pop();
  if (!e) return undefined;
  idleCount--;
  if (!list!.length) idle.delete(clipId);
  return e;
}

function destroy(e: Entry) {
  e.notify = () => {};
  e.el.pause();
  e.el.removeAttribute("src");
  e.el.load();
}

function giveIdle(e: Entry) {
  if (e.failed || !e.ready) return destroy(e);
  e.notify = () => {};
  if (!e.el.paused) e.el.pause();
  e.lastUsed = performance.now();
  const list = idle.get(e.clipId) ?? [];
  list.push(e);
  idle.set(e.clipId, list);
  idleCount++;
  while (idleCount > MAX_IDLE) {
    let oldestId = "";
    let oldestIndex = -1;
    let at = Infinity;
    for (const [id, l] of idle) {
      l.forEach((x, i) => {
        if (x.lastUsed < at) {
          at = x.lastUsed;
          oldestId = id;
          oldestIndex = i;
        }
      });
    }
    if (oldestIndex < 0) break;
    const l = idle.get(oldestId)!;
    destroy(l.splice(oldestIndex, 1)[0]);
    if (!l.length) idle.delete(oldestId);
    idleCount--;
  }
}

// Loads clip media for the renderer. Preview mode keeps <video>s playing with drift correction;
// export mode seeks frame-accurately before every frame.
export class AssetManager {
  private clips = new Map<string, ClipSource>();
  private entries = new Map<string, Entry>();
  private procCanvas: AnyCanvas | null = null;
  onChange?: () => void;

  constructor(public mode: AssetMode = "preview") {}

  register(clips: ClipSource[] | undefined) {
    for (const c of clips ?? []) this.clips.set(c.id, c);
  }

  clip(id: string): ClipSource | undefined {
    return this.clips.get(id);
  }

  private procId(clipId: string) {
    return proceduralIdOf(clipId, this.clips.get(clipId));
  }

  private entry(clipId: string): Entry | null {
    if (this.procId(clipId)) return null;
    const e = this.entries.get(clipId);
    if (e) {
      e.lastUsed = performance.now();
      return e;
    }
    const clip = this.clips.get(clipId);
    if (!clip) return null;
    const notify = () => this.onChange?.();
    if (this.mode === "preview") {
      const reused = takeIdle(clipId);
      if (reused) {
        reused.notify = notify;
        reused.lastUsed = performance.now();
        this.entries.set(clipId, reused);
        return reused;
      }
    }
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    el.loop = this.mode === "preview";
    const entry: Entry = { clipId, el, ready: false, failed: false, lastUsed: performance.now(), notify };
    el.addEventListener("loadeddata", () => {
      entry.ready = true;
      entry.notify();
    });
    el.addEventListener("seeked", () => entry.notify());
    el.addEventListener("error", () => {
      entry.failed = true;
      entry.notify();
    });
    this.entries.set(clipId, entry);
    resolveClipUrl(clip)
      .then((url) => {
        if (this.entries.get(clipId) !== entry) return;
        if (!url) {
          entry.failed = true;
          entry.notify();
          return;
        }
        // Remote media must be CORS-enabled or the canvas would be tainted.
        if (!url.startsWith("blob:") && !url.startsWith("data:")) el.crossOrigin = "anonymous";
        el.src = url;
        el.load();
      })
      .catch(() => {
        entry.failed = true;
        entry.notify();
      });
    return entry;
  }

  private timeFor(clipId: string, cut: Cut, t: number) {
    const raw = cut.clipOffset + Math.max(0, t - cut.start);
    const e = this.entries.get(clipId);
    const d = e?.el.duration || this.clips.get(clipId)?.durationSec || 0;
    return Number.isFinite(d) && d > 0.2 ? raw % d : raw;
  }

  private neededAt(spec: VideoSpec, t: number): { clipId: string; time: number }[] {
    const i = activeCutIndex(spec, t);
    if (i < 0) return [];
    const cut = spec.cuts[i];
    return [{ clipId: cut.clipId, time: this.timeFor(cut.clipId, cut, t) }];
  }

  // Preview: keep the right video playing near the right time and preload the next cut.
  sync(spec: VideoSpec, t: number, playing: boolean) {
    this.register(spec.clips);
    const needed = this.neededAt(spec, t);
    const keep = new Set(needed.map((n) => n.clipId));
    for (const n of needed) {
      const e = this.entry(n.clipId);
      if (!e || !e.ready) continue;
      const drift = Math.abs(e.el.currentTime - n.time);
      if (playing) {
        if (e.el.paused) e.el.play().catch(() => {});
        if (drift > 0.3 && !e.el.seeking) e.el.currentTime = n.time;
      } else {
        if (!e.el.paused) e.el.pause();
        if (drift > 0.04 && !e.el.seeking) e.el.currentTime = n.time;
      }
    }
    const i = activeCutIndex(spec, t);
    const next = spec.cuts[i + 1];
    if (next && !keep.has(next.clipId)) {
      const e = this.entry(next.clipId);
      if (e) keep.add(next.clipId);
      if (e?.ready) {
        if (!e.el.paused) e.el.pause();
        const target = this.timeFor(next.clipId, next, next.start);
        if (Math.abs(e.el.currentTime - target) > 0.1 && !e.el.seeking) e.el.currentTime = target;
      }
    }
    const now = performance.now();
    for (const [id, e] of this.entries) {
      if (keep.has(id)) continue;
      if (!e.el.paused) e.el.pause();
      if (now - e.lastUsed > 8000) this.drop(id);
    }
  }

  // Export: seek the needed video to the exact frame time and wait for the decoded frame.
  async prepare(spec: VideoSpec, t: number): Promise<void> {
    this.register(spec.clips);
    const i = activeCutIndex(spec, t);
    if (i < 0) return;
    const cut = spec.cuts[i];
    const next = spec.cuts[i + 1];
    if (next) this.entry(next.clipId);
    const e = this.entry(cut.clipId);
    if (e && !e.failed) {
      if (!e.ready) await waitFor(e.el, "loadeddata", 20000).catch(() => (e.failed = true));
      if (!e.failed) {
        const time = this.timeFor(cut.clipId, cut, t);
        const target = Math.min(time, Math.max(0, (e.el.duration || time) - 0.04));
        if (Math.abs(e.el.currentTime - target) > 0.5 / 30 || e.el.readyState < 2 || e.el.seeking) {
          const seeked = waitFor(e.el, "seeked", 8000);
          e.el.currentTime = target;
          await seeked.catch(() => {});
          await waitForFrame(e.el);
        }
      }
    }
    // Export walks forward: anything not needed now or by the next cut can go.
    for (const id of [...this.entries.keys()]) if (id !== cut.clipId && id !== next?.clipId) this.drop(id);
  }

  // Something to draw for a clip at the current time. Procedural clips adapt to the box size.
  drawable(clipId: string, procTime: number, boxW: number, boxH: number): Drawable | null {
    const procId = this.procId(clipId);
    const e = procId ? null : this.entry(clipId);
    const pid = procId ?? (e?.failed || (!e && !this.clips.has(clipId)) ? fallbackProcId(clipId) : null);
    if (pid) {
      // Rendered off-screen first so the grade filter is applied to one blit, not every shape.
      const k = Math.min(1, 1080 / Math.max(1, boxW));
      const w = Math.max(1, Math.round(boxW * k));
      const h = Math.max(1, Math.round(boxH * k));
      if (!this.procCanvas) this.procCanvas = makeCanvas(w, h);
      const c = this.procCanvas;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      drawProcedural(ctx2d(c), pid, procTime, w, h);
      return {
        width: w,
        height: h,
        draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(c as CanvasImageSource, dx, dy, dw, dh),
      };
    }
    if (!e || !e.ready || e.el.readyState < 2 || !e.el.videoWidth) return null;
    const el = e.el;
    return {
      width: el.videoWidth,
      height: el.videoHeight,
      draw: (ctx, dx, dy, dw, dh) => ctx.drawImage(el, dx, dy, dw, dh),
    };
  }

  isLoading(spec: VideoSpec, t: number): boolean {
    return this.neededAt(spec, t).some((n) => {
      if (this.procId(n.clipId) || !this.clips.has(n.clipId)) return false;
      const e = this.entries.get(n.clipId);
      return !e || (!e.ready && !e.failed) || e.el.seeking;
    });
  }

  private drop(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    this.entries.delete(id);
    if (this.mode === "preview") giveIdle(e);
    else destroy(e);
  }

  pauseAll() {
    for (const e of this.entries.values()) if (!e.el.paused) e.el.pause();
  }

  // Hand decoders back (browsers cap concurrent media players).
  release() {
    for (const id of [...this.entries.keys()]) this.drop(id);
  }

  dispose() {
    this.release();
    this.onChange = undefined;
  }
}

function waitFor(el: HTMLVideoElement, event: string, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (err?: Error) => {
      clearTimeout(timer);
      el.removeEventListener(event, ok);
      el.removeEventListener("error", fail);
      if (err) reject(err);
      else resolve();
    };
    const ok = () => done();
    const fail = () => done(new Error("Media error"));
    const timer = setTimeout(() => done(new Error(`Timed out waiting for ${event}`)), timeout);
    el.addEventListener(event, ok);
    el.addEventListener("error", fail);
  });
}

function waitForFrame(el: HTMLVideoElement): Promise<void> {
  const v = el as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
  if (typeof v.requestVideoFrameCallback !== "function" || el.readyState >= 2) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 250);
    v.requestVideoFrameCallback!(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
