"use client";

import type { Look, VideoSpec } from "@/lib/studio/types";
import { ctx2d, drawGrain, makeCanvas, softSprite, type AnyCanvas, type Ctx } from "@/lib/studio/clips/procedural";
import { activeCutIndex, partnerClipId, type AssetManager, type Drawable } from "./assets";
import { drawCaptions } from "./captions";

// One render path for the wall, the editor and the exporter: what you watch is what exports.

export const FPS = 30;

export function aspectSize(aspect: VideoSpec["aspect"], width = 1080): { w: number; h: number } {
  const ratio = aspect === "1:1" ? 1 : aspect === "4:5" ? 5 / 4 : 16 / 9;
  const w = Math.round(width / 2) * 2;
  return { w, h: Math.round((w * ratio) / 2) * 2 };
}

let blurCanvas: AnyCanvas | null = null;

function cover(srcW: number, srcH: number, W: number, H: number) {
  const s = Math.max(W / srcW, H / srcH);
  return { w: srcW * s, h: srcH * s };
}
function contain(srcW: number, srcH: number, W: number, H: number) {
  const s = Math.min(W / srcW, H / srcH);
  return { w: srcW * s, h: srcH * s };
}

function placeholder(ctx: Ctx, x: number, y: number, W: number, H: number, t: number) {
  const g = ctx.createLinearGradient(x, y, x + W, y + H);
  const p = (Math.sin(t * 3) + 1) / 2;
  g.addColorStop(0, "#1b1c21");
  g.addColorStop(p * 0.8 + 0.1, "#2a2c33");
  g.addColorStop(1, "#141518");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, W, H);
}

// Fake blur that works in every browser: downscale then upscale with smoothing.
function blurredCover(ctx: Ctx, d: Drawable, W: number, H: number) {
  const bw = 24;
  const bh = Math.max(8, Math.round((bw * H) / W));
  if (!blurCanvas) blurCanvas = makeCanvas(bw, bh);
  if (blurCanvas.width !== bw || blurCanvas.height !== bh) {
    blurCanvas.width = bw;
    blurCanvas.height = bh;
  }
  const b = ctx2d(blurCanvas);
  const c = cover(d.width, d.height, bw, bh);
  b.imageSmoothingEnabled = true;
  d.draw(b, (bw - c.w) / 2, (bh - c.h) / 2, c.w, c.h);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(blurCanvas as CanvasImageSource, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawClip(
  ctx: Ctx,
  spec: VideoSpec,
  assets: AssetManager,
  clipId: string,
  procTime: number,
  boxX: number,
  boxY: number,
  W: number,
  H: number,
  progress: number,
  cutIndex: number,
  t: number,
) {
  const d = assets.drawable(clipId, procTime, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, W, H);
  ctx.clip();
  if (!d) {
    placeholder(ctx, boxX, boxY, W, H, t);
    ctx.restore();
    return;
  }
  ctx.translate(boxX, boxY);
  const framing = spec.framing;
  if (framing === "fit") {
    blurredCover(ctx, d, W, H);
    const c = contain(d.width, d.height, W, H);
    d.draw(ctx, (W - c.w) / 2, (H - c.h) / 2, c.w, c.h);
  } else {
    const c = cover(d.width, d.height, W, H);
    let scale = 1;
    let ox = 0;
    let oy = 0;
    if (framing === "zoom") {
      // Slow Ken Burns towards a seeded focus point.
      scale = 1.04 + 0.14 * progress;
      const fx = ((spec.seed + cutIndex * 31) % 7) / 6 - 0.5;
      const fy = ((spec.seed + cutIndex * 17) % 5) / 4 - 0.5;
      ox = fx * W * 0.08 * progress;
      oy = fy * H * 0.06 * progress;
    } else if (framing === "pan") {
      scale = 1.28;
      const dir = (cutIndex + spec.seed) % 2 ? 1 : -1;
      const range = (c.w * scale - W) / 2;
      ox = dir * range * (progress * 2 - 1) * 0.9;
    }
    const w = c.w * scale;
    const h = c.h * scale;
    d.draw(ctx, (W - w) / 2 + ox, (H - h) / 2 + oy, w, h);
  }
  ctx.restore();
}

function vignette(ctx: Ctx, W: number, H: number, strength: number) {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function tint(ctx: Ctx, op: GlobalCompositeOperation, color: string, alpha: number, W: number, H: number) {
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
}

// Looks are composite-operation grades + overlays, identical in preview and export.
export function applyLook(ctx: Ctx, look: Look, W: number, H: number, t: number) {
  if (look === "none") return;
  const frame = Math.floor(t * FPS);
  const canvas = ctx.canvas as CanvasImageSource;
  ctx.save();
  switch (look) {
    case "mono":
      tint(ctx, "saturation", "#808080", 1, W, H);
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = 0.35;
      ctx.drawImage(canvas, 0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      vignette(ctx, W, H, 0.45);
      break;
    case "warm": {
      tint(ctx, "soft-light", "#ff9a3c", 0.45, W, H);
      tint(ctx, "multiply", "#fff0dc", 0.6, W, H);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.3 + 0.1 * Math.sin(t * 0.7);
      const s = W * 1.3;
      const x = W * (0.85 + 0.15 * Math.sin(t * 0.3)) - s / 2;
      ctx.drawImage(softSprite("#ff7a2e", 0.05) as CanvasImageSource, x, -s * 0.35, s, s);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      vignette(ctx, W, H, 0.3);
      break;
    }
    case "cool":
      tint(ctx, "soft-light", "#2f6fd6", 0.5, W, H);
      tint(ctx, "multiply", "#e6f0ff", 0.7, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      vignette(ctx, W, H, 0.3);
      break;
    case "contrast":
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = 0.6;
      ctx.drawImage(canvas, 0, 0, W, H);
      tint(ctx, "saturation", "#ff0000", 0.12, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      vignette(ctx, W, H, 0.4);
      break;
    case "fade":
      tint(ctx, "saturation", "#808080", 0.35, W, H);
      tint(ctx, "screen", "#3a3640", 0.7, W, H);
      tint(ctx, "soft-light", "#ffd9b0", 0.35, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      break;
    case "grain":
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = 0.25;
      ctx.drawImage(canvas, 0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      drawGrain(ctx, W, H, frame, 0.55);
      vignette(ctx, W, H, 0.5);
      break;
    case "neon":
      tint(ctx, "saturation", "#ff00ff", 0.35, W, H);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.35;
      ctx.drawImage(canvas, -W * 0.004, 0, W, H);
      {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, "#ff2bd6");
        g.addColorStop(1, "#22e6ff");
        ctx.globalCompositeOperation = "soft-light";
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      vignette(ctx, W, H, 0.55);
      break;
    case "vhs": {
      // Chromatic ghosting, scanlines, a rolling tracking band and the timestamp.
      tint(ctx, "saturation", "#ff0000", 0.2, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.16;
      ctx.drawImage(canvas, W * 0.008, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = "#000";
      const step = Math.max(2, Math.round(H / 320));
      for (let y = 0; y < H; y += step * 2) ctx.fillRect(0, y, W, step);
      const band = ((t * 0.25) % 1.2) * H - H * 0.1;
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, band, W, H * 0.03);
      ctx.globalAlpha = 1;
      drawGrain(ctx, W, H, frame, 0.25);
      ctx.font = `700 ${Math.round(W * 0.04)}px ui-monospace, Menlo, monospace`;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("PLAY ▶", W * 0.07, H * 0.075);
      const sec = Math.floor(t);
      ctx.fillText(`00:${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`, W * 0.07, H * 0.94);
      vignette(ctx, W, H, 0.4);
      break;
    }
  }
  ctx.restore();
}

export type RenderOptions = { captions?: boolean };

export function renderFrame(
  ctx: Ctx,
  spec: VideoSpec,
  t: number,
  assets: AssetManager,
  W: number,
  H: number,
  opts: RenderOptions = {},
) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  const i = activeCutIndex(spec, t);
  const cut = spec.cuts[i];
  if (cut) {
    const len = Math.max(0.05, cut.end - cut.start);
    const dt = Math.max(0, t - cut.start);
    const progress = Math.min(1, dt / len);
    // Beat punch on every cut after the first.
    const punch = i > 0 && dt < 0.22 ? 1 + 0.045 * Math.pow(1 - dt / 0.22, 2) : 1;
    ctx.save();
    if (punch !== 1) {
      ctx.translate(W / 2, H / 2);
      ctx.scale(punch, punch);
      ctx.translate(-W / 2, -H / 2);
    }
    const procTime = cut.clipOffset + dt;
    if (spec.framing === "split") {
      const gap = Math.max(2, Math.round(W * 0.006));
      const half = (H - gap) / 2;
      const pid = partnerClipId(spec, cut.clipId);
      drawClip(ctx, { ...spec, framing: "fill" }, assets, cut.clipId, procTime, 0, 0, W, half, progress, i, t);
      drawClip(ctx, { ...spec, framing: "fill" }, assets, pid, procTime + 1.1, 0, half + gap, W, half, progress, i + 1, t);
    } else {
      drawClip(ctx, spec, assets, cut.clipId, procTime, 0, 0, W, H, progress, i, t);
    }
    ctx.restore();
    applyLook(ctx, spec.look, W, H, t);
    if (i > 0 && dt < 0.1) {
      ctx.globalAlpha = 0.16 * (1 - dt / 0.1);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  } else {
    placeholder(ctx, 0, 0, W, H, t);
  }

  if (opts.captions !== false && spec.lyrics.length) {
    drawCaptions(ctx, spec, t, assets.font(spec.font), W, H);
  }
  ctx.restore();
}
