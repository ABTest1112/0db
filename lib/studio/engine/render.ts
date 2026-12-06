"use client";

import type { Cut, FrameFormat, VideoSpec } from "@/lib/studio/types";
import type { Ctx } from "@/lib/studio/clips/procedural";
import { drawCaptions, drawHook, type FrameBox } from "@/lib/studio/captions/draw";
import { activeCutIndex, type AssetManager } from "./assets";
import {
  applyFxPost,
  applyLookPasses,
  canFilter,
  fxBlurGhosts,
  fxFilter,
  fxState,
  fxTransform,
  toneFallback,
  toneFilter,
  toneFor,
  type FxState,
  type Rect,
  type RenderMode,
} from "./looks";

// One render path for the wall, the editor and the exporter: what you watch is what exports.

export const FPS = 30;
export const OUT_W = 1080;
export const OUT_H = 1920;
export type { Rect };

const FORMAT_RATIO: Record<FrameFormat, number> = { portrait: 9 / 16, landscape: 16 / 9, photo: 3 / 2, square: 1 };

// Where footage sits inside the 9:16 frame: portrait fills it, the rest are full-width bands centred on black.
export function formatRect(format: FrameFormat, W: number, H: number): Rect {
  if (format === "portrait" || !FORMAT_RATIO[format]) return { x: 0, y: 0, w: W, h: H };
  const h = Math.min(H, Math.round(W / FORMAT_RATIO[format]));
  return { x: 0, y: Math.round((H - h) / 2), w: W, h };
}

export type RenderOptions = {
  mode?: RenderMode;
  captions?: boolean;
  hook?: boolean;
  override?: Partial<Pick<VideoSpec, "grade" | "color" | "format" | "zoom">>;
};

function placeholder(ctx: Ctx, r: Rect, t: number) {
  const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
  const p = (Math.sin(t * 3) + 1) / 2;
  g.addColorStop(0, "#1b1c21");
  g.addColorStop(p * 0.8 + 0.1, "#2a2c33");
  g.addColorStop(1, "#141518");
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function isIdentityTone(t: ReturnType<typeof toneFor>) {
  return t.brightness === 1 && t.contrast === 1 && t.saturate === 1 && !t.sepia && !t.grayscale && !t.hue;
}

function drawFootage(
  ctx: Ctx,
  spec: VideoSpec,
  assets: AssetManager,
  cut: Cut,
  cutIndex: number,
  dt: number,
  box: Rect,
  W: number,
  t: number,
  fx: FxState,
) {
  const z = Math.min(4, Math.max(0.2, spec.zoom || 1));
  // zoom < 1 shrinks the picture inside the format box (black around it); > 1 pushes in and crops.
  const target: Rect =
    z < 1 ? { x: box.x + (box.w * (1 - z)) / 2, y: box.y + (box.h * (1 - z)) / 2, w: box.w * z, h: box.h * z } : box;
  ctx.save();
  ctx.beginPath();
  ctx.rect(target.x, target.y, target.w, target.h);
  ctx.clip();
  const d = assets.drawable(cut.clipId, cut.clipOffset + dt, Math.round(target.w), Math.round(target.h));
  if (!d) {
    placeholder(ctx, target, t);
    ctx.restore();
    return;
  }
  const tf = fxTransform(fx, W, spec.seed + cutIndex * 13);
  const s = Math.max(target.w / d.width, target.h / d.height) * Math.max(1, z) * tf.scale;
  const dw = d.width * s;
  const dh = d.height * s;
  ctx.translate(target.x + target.w / 2 + tf.dx, target.y + target.h / 2 + tf.dy);
  if (tf.rot) ctx.rotate(tf.rot);
  const tone = toneFor(spec.grade, spec.color);
  const filtered = canFilter();
  const extra = fxFilter(fx, W);
  if (filtered && (extra || !isIdentityTone(tone))) ctx.filter = toneFilter(tone, extra);
  d.draw(ctx, -dw / 2, -dh / 2, dw, dh);
  ctx.filter = "none";
  ctx.restore();
  if (!filtered && !isIdentityTone(tone)) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(target.x, target.y, target.w, target.h);
    ctx.clip();
    toneFallback(ctx, target, tone);
    ctx.restore();
  }
}

export function renderFrame(
  ctx: Ctx,
  spec: VideoSpec,
  t: number,
  assets: AssetManager,
  W: number,
  H: number,
  opts: RenderOptions = {},
) {
  const mode = opts.mode ?? "preview";
  const s: VideoSpec = opts.override ? { ...spec, ...opts.override } : spec;
  const box = formatRect(s.format, W, H);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  const i = activeCutIndex(s, t);
  const cut = s.cuts[i];
  if (cut) {
    const dt = Math.max(0, t - cut.start);
    const fx = fxState(cut.fx, dt, Math.max(0.05, cut.end - cut.start));
    drawFootage(ctx, s, assets, cut, i, dt, box, W, t, fx);
    applyLookPasses(ctx, box, s.grade, s.color, t, mode, W);
    fxBlurGhosts(ctx, box, fx, W);
    applyFxPost(ctx, box, fx, W);
  } else {
    placeholder(ctx, box, t);
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  const frame: FrameBox = { W, H, content: box };
  if (opts.captions !== false && s.lyricsOn !== false && s.lyrics?.length) drawCaptions(ctx, s, t, frame);
  if (opts.hook !== false && s.hook?.text) drawHook(ctx, s, frame);
  ctx.restore();
}
