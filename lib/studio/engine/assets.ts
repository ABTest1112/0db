"use client";

import type { ClipSource, Cut, VideoSpec } from "@/lib/studio/types";
import { drawProcedural, PROCEDURAL_COLLECTIONS, type Ctx } from "@/lib/studio/clips/procedural";
import { isProcedural } from "@/lib/studio/clips/collections";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { fontRegistry, type CaptionFont } from "@/lib/studio/fonts/registry";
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

export function partnerClipId(spec: VideoSpec, clipId: string): string {
  const clips = spec.clips ?? [];
  if (clips.length < 2) return clipId;
  const i = clips.findIndex((c) => c.id === clipId);
  return clips[(i + 1) % clips.length].id;
}

function fallbackProcId(clipId: string) {
  const c = PROCEDURAL_COLLECTIONS[hashString(clipId) % PROCEDURAL_COLLECTIONS.length];
  return `proc:${c.id}:${hashString(clipId) % 8}`;
}

// Loads clip media and fonts for the renderer. Preview mode keeps <video>s playing with drift
// correction; export mode seeks frame-accurately before every frame.
export class AssetManager {
  private clips = new Map<string, ClipSource>();
  private entries = new Map<string, Entry>();
  onChange?: () => void;

  constructor(public mode: AssetMode = "preview") {}

  register(clips: ClipSource[] | undefined) {
    for (const c of clips ?? []) this.clips.set(c.id, c);
  }

  font(id: string): CaptionFont {
    return fontRegistry.get(id);
  }

  ensureFonts(ids: string[]) {
    return fontRegistry.ensure(ids);
  }

  private entry(clipId: string): Entry | null {
    if (isProcedural(clipId)) return null;
    const e = this.entries.get(clipId);
    if (e) {
      e.lastUsed = performance.now();
      return e;
    }
    const clip = this.clips.get(clipId);
    if (!clip) return null;
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    el.loop = this.mode === "preview";
    const entry: Entry = { clipId, el, ready: false, failed: false, lastUsed: performance.now() };
    el.addEventListener("loadeddata", () => {
      entry.ready = true;
      this.onChange?.();
    });
    el.addEventListener("error", () => {
      entry.failed = true;
      this.onChange?.();
    });
    this.entries.set(clipId, entry);
    resolveClipUrl(clip)
      .then((url) => {
        // Released while resolving: don't start a decoder nobody will use.
        if (this.entries.get(clipId) !== entry) return;
        if (!url) {
          entry.failed = true;
          return;
        }
        // Remote media must be CORS-enabled or the canvas would be tainted.
        if (!url.startsWith("blob:") && !url.startsWith("data:")) el.crossOrigin = "anonymous";
        el.src = url;
        el.load();
      })
      .catch(() => {
        entry.failed = true;
      });
    return entry;
  }

  clipTime(cut: Cut, t: number, durationHint?: number): number {
    const raw = cut.clipOffset + Math.max(0, t - cut.start);
    const d = durationHint && Number.isFinite(durationHint) && durationHint > 0.2 ? durationHint : 0;
    return d ? raw % d : raw;
  }

  private neededAt(spec: VideoSpec, t: number): { clipId: string; time: number }[] {
    const i = activeCutIndex(spec, t);
    if (i < 0) return [];
    const cut = spec.cuts[i];
    const out = [{ clipId: cut.clipId, time: this.timeFor(cut.clipId, cut, t) }];
    if (spec.framing === "split") {
      const pid = partnerClipId(spec, cut.clipId);
      // With a single clip both halves share one element (and one time).
      if (pid !== cut.clipId) {
        const pcut: Cut = { ...cut, clipId: pid, clipOffset: cut.clipOffset + 1.1 };
        out.push({ clipId: pid, time: this.timeFor(pid, pcut, t) });
      }
    }
    return out;
  }

  private timeFor(clipId: string, cut: Cut, t: number) {
    const e = this.entries.get(clipId);
    const dur = e?.el.duration || this.clips.get(clipId)?.durationSec;
    return this.clipTime(cut, t, dur);
  }

  // Preview: keep the right videos playing near the right time.
  sync(spec: VideoSpec, t: number, playing: boolean) {
    this.register(spec.clips);
    const needed = this.neededAt(spec, t);
    const ids = new Set(needed.map((n) => n.clipId));
    for (const n of needed) {
      const e = this.entry(n.clipId);
      if (!e || !e.ready) continue;
      const drift = Math.abs(e.el.currentTime - n.time);
      if (playing) {
        if (e.el.paused) e.el.play().catch(() => {});
        if (drift > 0.3) e.el.currentTime = n.time;
      } else {
        if (!e.el.paused) e.el.pause();
        if (drift > 0.04) e.el.currentTime = n.time;
      }
    }
    // Preload the next cut so the switch is instant.
    const i = activeCutIndex(spec, t);
    const next = spec.cuts[i + 1];
    if (next && !ids.has(next.clipId)) {
      const e = this.entry(next.clipId);
      if (e?.ready) {
        ids.add(next.clipId);
        if (!e.el.paused) e.el.pause();
        const target = this.timeFor(next.clipId, next, next.start);
        if (Math.abs(e.el.currentTime - target) > 0.1 && !e.el.seeking) e.el.currentTime = target;
      }
    }
    const now = performance.now();
    for (const [id, e] of this.entries) {
      if (ids.has(id)) continue;
      if (!e.el.paused) e.el.pause();
      if (now - e.lastUsed > 15000) this.drop(id);
    }
  }

  // Export: seek every needed video to the exact frame time and wait for the decoded frame.
  async prepare(spec: VideoSpec, t: number): Promise<void> {
    this.register(spec.clips);
    await Promise.all(
      this.neededAt(spec, t).map(async (n) => {
        const e = this.entry(n.clipId);
        if (e && !e.ready && !e.failed) await waitFor(e.el, "loadeddata", 15000).catch(() => (e.failed = true));
      }),
    );
    // Recompute now that durations are known (for looping clips).
    await Promise.all(
      this.neededAt(spec, t).map(async (n) => {
        const e = this.entry(n.clipId);
        if (!e || e.failed) return;
        const target = Math.min(n.time, Math.max(0, (e.el.duration || n.time) - 0.04));
        if (Math.abs(e.el.currentTime - target) < 0.001 && e.el.readyState >= 2) return;
        const seeked = waitFor(e.el, "seeked", 8000);
        e.el.currentTime = target;
        await seeked.catch(() => {});
        await waitForFrame(e.el);
      }),
    );
  }

  // Returns something to draw for a clip at the current time. Procedural clips adapt to the box.
  drawable(clipId: string, procTime: number, boxW: number, boxH: number): Drawable | null {
    const procId = isProcedural(clipId) ? clipId : null;
    const e = procId ? null : this.entry(clipId);
    const pid = procId ?? (e?.failed ? fallbackProcId(clipId) : null);
    if (pid) {
      return {
        width: boxW,
        height: boxH,
        draw: (ctx, dx, dy, dw, dh) => {
          ctx.save();
          ctx.translate(dx, dy);
          ctx.scale(dw / boxW, dh / boxH);
          drawProcedural(ctx, pid, procTime, boxW, boxH);
          ctx.restore();
        },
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
      if (isProcedural(n.clipId)) return false;
      const e = this.entries.get(n.clipId);
      return !e || (!e.ready && !e.failed);
    });
  }

  private drop(id: string) {
    const e = this.entries.get(id);
    if (!e) return;
    e.el.pause();
    e.el.removeAttribute("src");
    e.el.load();
    this.entries.delete(id);
  }

  pauseAll() {
    for (const e of this.entries.values()) if (!e.el.paused) e.el.pause();
  }

  // Free decoders (browsers cap concurrent media players).
  release() {
    for (const id of [...this.entries.keys()]) this.drop(id);
  }

  dispose() {
    this.release();
  }
}

function waitFor(el: HTMLVideoElement, event: string, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      el.removeEventListener(event, on);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeout);
    const on = () => {
      clearTimeout(timer);
      el.removeEventListener(event, on);
      resolve();
    };
    el.addEventListener(event, on);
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
