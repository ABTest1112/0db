"use client";

import type { ColorAdjust, CutFx, Grade } from "@/lib/studio/types";
import { ctx2d, drawGrain, makeCanvas, softSprite, type AnyCanvas, type Ctx } from "@/lib/studio/clips/procedural";

// Grades, colour sliders, effects and cut FX. Built from ctx.filter + composite overlay passes so the
// wall can afford 8–12 live tiles; "export" mode adds the expensive bits (real sharpen convolution).

export type Rect = { x: number; y: number; w: number; h: number };
export type RenderMode = "preview" | "export";

export { GRADES, CUT_FX, CUT_FX_LETTER } from "./looks-meta";

// ---------- scratch canvases ----------

const scratch = new Map<string, { c: AnyCanvas; g: Ctx }>();
function getScratch(slot: string, w: number, h: number) {
  const key = `${slot}:${w}x${h}`;
  let s = scratch.get(key);
  if (!s) {
    if (scratch.size > 24) scratch.delete(scratch.keys().next().value!);
    const c = makeCanvas(w, h);
    s = { c, g: ctx2d(c) };
    scratch.set(key, s);
  }
  return s;
}

// Device-pixel rect of a user-space rect (renderFrame never rotates the base transform).
function deviceRect(ctx: Ctx, r: Rect): Rect {
  const m = ctx.getTransform();
  const x = Math.round(m.a * r.x + m.e);
  const y = Math.round(m.d * r.y + m.f);
  return { x, y, w: Math.max(1, Math.round(m.a * r.w)), h: Math.max(1, Math.round(m.d * r.h)) };
}

function snapshot(ctx: Ctx, r: Rect, slot = "snap") {
  const d = deviceRect(ctx, r);
  const s = getScratch(slot, d.w, d.h);
  s.g.globalCompositeOperation = "copy";
  s.g.globalAlpha = 1;
  s.g.filter = "none";
  s.g.drawImage(ctx.canvas as CanvasImageSource, d.x, d.y, d.w, d.h, 0, 0, d.w, d.h);
  s.g.globalCompositeOperation = "source-over";
  return s;
}

let filterOk: boolean | null = null;
export function canFilter(): boolean {
  if (filterOk !== null) return filterOk;
  try {
    const g = ctx2d(makeCanvas(2, 2));
    g.filter = "grayscale(1)";
    g.fillStyle = "#f00";
    g.fillRect(0, 0, 2, 2);
    const d = g.getImageData(0, 0, 1, 1).data;
    filterOk = Math.abs(d[0] - d[1]) < 16;
  } catch {
    filterOk = false;
  }
  return filterOk;
}

function fill(ctx: Ctx, r: Rect, op: GlobalCompositeOperation, color: string, alpha: number) {
  if (alpha <= 0) return;
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = color;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

function vignette(ctx: Ctx, r: Rect, strength: number) {
  if (strength <= 0) return;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const g = ctx.createRadialGradient(cx, cy, Math.min(r.w, r.h) * 0.35, cx, cy, Math.hypot(r.w, r.h) * 0.6);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

// ---------- grade + colour ----------

type Tone = { brightness: number; contrast: number; saturate: number; sepia: number; grayscale: number; hue: number };

const GRADE_TONE: Record<Grade, Omit<Tone, "hue">> = {
  none: { brightness: 1, contrast: 1, saturate: 1, sepia: 0, grayscale: 0 },
  vivid: { brightness: 1.02, contrast: 1.08, saturate: 1.38, sepia: 0, grayscale: 0 },
  punch: { brightness: 0.95, contrast: 1.38, saturate: 1.14, sepia: 0, grayscale: 0 },
  warm: { brightness: 1.02, contrast: 1.05, saturate: 1.12, sepia: 0.16, grayscale: 0 },
  cool: { brightness: 1, contrast: 1.04, saturate: 0.94, sepia: 0, grayscale: 0 },
  bw: { brightness: 1.02, contrast: 1.16, saturate: 1, sepia: 0, grayscale: 1 },
  bright: { brightness: 1.17, contrast: 0.92, saturate: 1.06, sepia: 0, grayscale: 0 },
  faded: { brightness: 1.04, contrast: 0.82, saturate: 0.68, sepia: 0.05, grayscale: 0 },
  subtle: { brightness: 1.01, contrast: 1.07, saturate: 1.06, sepia: 0.06, grayscale: 0 },
};

export function toneFor(grade: Grade, color: ColorAdjust): Tone {
  const g = GRADE_TONE[grade] ?? GRADE_TONE.none;
  return {
    brightness: g.brightness * (1 + 0.55 * color.exposure),
    contrast: Math.max(0.2, g.contrast * (1 + 0.6 * color.contrast)),
    saturate: Math.max(0, g.saturate * (1 + color.saturation)),
    sepia: g.sepia,
    grayscale: g.grayscale,
    hue: color.hue,
  };
}

const r2 = (x: number) => Math.round(x * 100) / 100;

// CSS filter for drawing footage. Extra parts (e.g. blur from a cut FX) are appended.
export function toneFilter(tone: Tone, extra = ""): string {
  const parts: string[] = [];
  if (tone.brightness !== 1) parts.push(`brightness(${r2(tone.brightness)})`);
  if (tone.contrast !== 1) parts.push(`contrast(${r2(tone.contrast)})`);
  if (tone.saturate !== 1) parts.push(`saturate(${r2(tone.saturate)})`);
  if (tone.sepia) parts.push(`sepia(${r2(tone.sepia)})`);
  if (tone.grayscale) parts.push(`grayscale(${r2(tone.grayscale)})`);
  if (tone.hue) parts.push(`hue-rotate(${Math.round(tone.hue)}deg)`);
  if (extra) parts.push(extra);
  return parts.length ? parts.join(" ") : "none";
}

// Composite approximation of toneFilter for browsers without ctx.filter (older Safari).
export function toneFallback(ctx: Ctx, r: Rect, tone: Tone) {
  const desat = tone.grayscale ? 1 : Math.max(0, 1 - tone.saturate);
  fill(ctx, r, "saturation", "#808080", desat);
  if (tone.saturate > 1.05 && !tone.grayscale) {
    const s = snapshot(ctx, r);
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = Math.min(0.5, (tone.saturate - 1) * 0.6);
    ctx.drawImage(s.c as CanvasImageSource, r.x, r.y, r.w, r.h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  if (tone.sepia) fill(ctx, r, "color", "#a07850", tone.sepia * 0.5);
  if (tone.contrast > 1) {
    const s = snapshot(ctx, r);
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = Math.min(1, (tone.contrast - 1) * 1.6);
    ctx.drawImage(s.c as CanvasImageSource, r.x, r.y, r.w, r.h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  } else if (tone.contrast < 1) {
    fill(ctx, r, "source-over", "#808080", (1 - tone.contrast) * 0.5);
  }
  if (tone.brightness > 1) {
    const v = Math.round(Math.min(1, (tone.brightness - 1) * 0.9) * 255);
    fill(ctx, r, "screen", `rgb(${v},${v},${v})`, 1);
  } else if (tone.brightness < 1) {
    const v = Math.round(Math.max(0, tone.brightness) * 255);
    fill(ctx, r, "multiply", `rgb(${v},${v},${v})`, 1);
  }
}

// Grade overlays, warmth, fade, effects and grain — everything after the footage is drawn.
export function applyLookPasses(
  ctx: Ctx,
  r: Rect,
  grade: Grade,
  color: ColorAdjust,
  t: number,
  mode: RenderMode,
  W: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  switch (grade) {
    case "punch":
      vignette(ctx, r, 0.32);
      break;
    case "warm":
      fill(ctx, r, "soft-light", "#ff8a3d", 0.38);
      fill(ctx, r, "lighten", "#0c2a2e", 0.75);
      break;
    case "cool":
      fill(ctx, r, "soft-light", "#2f6fd6", 0.4);
      fill(ctx, r, "lighten", "#0b1733", 0.7);
      break;
    case "bw":
      vignette(ctx, r, 0.25);
      break;
    case "bright":
      fill(ctx, r, "screen", "#fff3e0", 0.09);
      break;
    case "faded":
      fill(ctx, r, "screen", "#3a3640", 1);
      fill(ctx, r, "soft-light", "#ffe4c4", 0.2);
      break;
    case "subtle":
      fill(ctx, r, "soft-light", "#ffd8a8", 0.14);
      vignette(ctx, r, 0.15);
      break;
    default:
      break;
  }
  if (color.warmth > 0) fill(ctx, r, "soft-light", "#ff9d3b", color.warmth * 0.55);
  else if (color.warmth < 0) fill(ctx, r, "soft-light", "#3b8dff", -color.warmth * 0.55);
  if (color.fade > 0) {
    const v = Math.round(color.fade * 0.34 * 255);
    fill(ctx, r, "screen", `rgb(${v},${v - 2},${v + 4})`, 1);
  }
  const fx = color.effects;
  if (fx.duotone) duotone(ctx, r);
  if (fx.lightLeak) lightLeak(ctx, r, t);
  if (fx.vhs) vhs(ctx, r, t, W);
  if (fx.rgbSplit) rgbSplit(ctx, r, Math.max(1, (r.w / 1080) * 7));
  if (fx.sharpen) sharpen(ctx, r, mode);
  if (color.grain > 0) drawGrain(ctx, W, r.y + r.h, Math.floor(t * 30), color.grain * 0.75);
  ctx.restore();
}

function duotone(ctx: Ctx, r: Rect) {
  fill(ctx, r, "saturation", "#808080", 1);
  fill(ctx, r, "multiply", "#ff9ec4", 1);
  fill(ctx, r, "screen", "#2a1466", 1);
}

function lightLeak(ctx: Ctx, r: Rect, t: number) {
  const colors = ["#ff5e1a", "#ffb347", "#ff2d55"];
  ctx.globalCompositeOperation = "screen";
  for (let k = 0; k < 3; k++) {
    const s = r.w * (1.1 + 0.3 * Math.sin(t * 0.4 + k));
    const x = r.x + r.w * (k === 1 ? 0.1 : 0.9) + Math.sin(t * 0.33 + k * 2.1) * r.w * 0.35;
    const y = r.y + r.h * (0.15 + 0.35 * k) + Math.cos(t * 0.27 + k) * r.h * 0.15;
    ctx.globalAlpha = 0.32 + 0.18 * Math.sin(t * 0.8 + k * 1.7);
    ctx.drawImage(softSprite(colors[k], 0.08) as CanvasImageSource, x - s / 2, y - s / 2, s, s * 1.2);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

function vhs(ctx: Ctx, r: Rect, t: number, W: number) {
  const unit = r.w / 1080;
  const s = snapshot(ctx, r);
  // Chroma bleed: a soft, shifted warm ghost.
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.12;
  ctx.drawImage(s.c as CanvasImageSource, r.x + 7 * unit, r.y, r.w, r.h);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  fill(ctx, r, "color", "#ff3b3b", 0.06);
  fill(ctx, r, "saturation", "#808080", 0.22);
  // Tracking wobble band rolling down the picture.
  const bandH = r.h * 0.07;
  const band = r.y + (((t * 0.23) % 1.25) - 0.1) * r.h;
  const slices = 6;
  for (let k = 0; k < slices; k++) {
    const y = band + (k * bandH) / slices;
    const dx = Math.sin(t * 37 + k * 1.9) * 14 * unit;
    const sy = ((y - r.y) / r.h) * s.c.height;
    const sh = (bandH / slices / r.h) * s.c.height;
    if (sy < 0 || sy + sh > s.c.height) continue;
    ctx.drawImage(s.c as CanvasImageSource, 0, sy, s.c.width, sh, r.x + dx, y, r.w, bandH / slices);
  }
  fill(ctx, { x: r.x, y: band, w: r.w, h: bandH * 0.25 }, "screen", "#ffffff", 0.08);
  // Scanlines.
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  const step = Math.max(2, Math.round(r.h / 360));
  for (let y = r.y; y < r.y + r.h; y += step * 2) ctx.fillRect(r.x, y, r.w, step);
  drawGrain(ctx, W, r.y + r.h, Math.floor(t * 30) + 7, 0.18);
  vignette(ctx, r, 0.35);
}

export function rgbSplit(ctx: Ctx, r: Rect, d: number) {
  if (d < 0.5) return;
  const s = snapshot(ctx, r, "rgb-src");
  const ch = getScratch("rgb-ch", s.c.width, s.c.height);
  fill(ctx, r, "source-over", "#000", 1);
  const channels: [string, number][] = [
    ["#ff0000", -d],
    ["#00ff00", 0],
    ["#0000ff", d],
  ];
  for (const [col, dx] of channels) {
    ch.g.globalCompositeOperation = "copy";
    ch.g.drawImage(s.c as CanvasImageSource, 0, 0);
    ch.g.globalCompositeOperation = "multiply";
    ch.g.fillStyle = col;
    ch.g.fillRect(0, 0, ch.c.width, ch.c.height);
    ch.g.globalCompositeOperation = "source-over";
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(ch.c as CanvasImageSource, r.x + dx, r.y, r.w, r.h);
  }
  ctx.globalCompositeOperation = "source-over";
}

function sharpen(ctx: Ctx, r: Rect, mode: RenderMode) {
  if (mode === "preview") {
    // Cheap local-contrast boost; the real unsharp kernel only runs on export.
    const s = snapshot(ctx, r);
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = 0.22;
    ctx.drawImage(s.c as CanvasImageSource, r.x, r.y, r.w, r.h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    return;
  }
  const d = deviceRect(ctx, r);
  const cw = ctx.canvas.width;
  const chh = ctx.canvas.height;
  const x0 = Math.max(0, d.x);
  const y0 = Math.max(0, d.y);
  const w = Math.min(cw, d.x + d.w) - x0;
  const h = Math.min(chh, d.y + d.h) - y0;
  if (w < 3 || h < 3) return;
  const img = ctx.getImageData(x0, y0, w, h);
  const src = img.data;
  const out = new Uint8ClampedArray(src);
  const k = 0.4;
  const c = 1 + 4 * k;
  const row = w * 4;
  for (let y = 1; y < h - 1; y++) {
    let i = y * row + 4;
    for (let x = 1; x < w - 1; x++, i += 4) {
      out[i] = c * src[i] - k * (src[i - 4] + src[i + 4] + src[i - row] + src[i + row]);
      out[i + 1] = c * src[i + 1] - k * (src[i - 3] + src[i + 5] + src[i + 1 - row] + src[i + 1 + row]);
      out[i + 2] = c * src[i + 2] - k * (src[i - 2] + src[i + 6] + src[i + 2 - row] + src[i + 2 + row]);
    }
  }
  img.data.set(out);
  ctx.putImageData(img, x0, y0);
}

// ---------- cut FX ----------

const FX_LEN: Record<CutFx, number> = {
  flash: 0.3,
  punch: 0.32,
  shake: 0.4,
  zoom: 0.35,
  glow: 0.4,
  blur: 0.3,
  glitch: 0.35,
  dolly: Infinity,
};

export type FxState = { fx: CutFx; p: number; dt: number; len: number } | null;

export function fxState(fx: CutFx | null | undefined, dt: number, cutLen: number): FxState {
  if (!fx) return null;
  const span = fx === "dolly" ? Math.max(0.1, cutLen) : FX_LEN[fx];
  if (fx !== "zoom" && fx !== "dolly" && dt > span) return null;
  return { fx, p: Math.min(1, Math.max(0, dt / span)), dt, len: cutLen };
}

const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);

// Camera move applied to the footage draw: scale about the box centre, offset and roll.
export function fxTransform(s: FxState, W: number, seed: number): { scale: number; dx: number; dy: number; rot: number } {
  const out = { scale: 1, dx: 0, dy: 0, rot: 0 };
  if (!s) return out;
  const unit = W / 1080;
  switch (s.fx) {
    case "punch":
      out.scale = 1 + 0.12 * (1 - easeOut(s.p));
      break;
    case "zoom":
      out.scale = 1 + 0.24 * easeOut(s.p);
      break;
    case "dolly":
      out.scale = 1 + 0.1 * s.p;
      break;
    case "shake": {
      const a = Math.pow(1 - s.p, 1.5);
      out.dx = a * 32 * unit * Math.sin(s.dt * 90 + seed);
      out.dy = a * 26 * unit * Math.cos(s.dt * 77 + seed * 0.7);
      out.rot = a * 0.025 * Math.sin(s.dt * 61 + seed);
      out.scale = 1 + 0.05 * a;
      break;
    }
    default:
      break;
  }
  return out;
}

// Extra filter while drawing footage (motion blur in).
export function fxFilter(s: FxState, W: number): string {
  if (!s || s.fx !== "blur") return "";
  const px = Math.pow(1 - s.p, 2) * 20 * (W / 1080);
  return px > 0.3 ? `blur(${r2(px)}px)` : "";
}

// Fallback / extra smear for "blur" without ctx.filter: offset ghost copies.
export function fxBlurGhosts(ctx: Ctx, r: Rect, s: FxState, W: number) {
  if (!s || s.fx !== "blur" || canFilter()) return;
  const a = Math.pow(1 - s.p, 2);
  if (a < 0.02) return;
  const snap = snapshot(ctx, r);
  ctx.globalAlpha = 0.25 * a;
  for (const k of [-2, -1, 1, 2]) ctx.drawImage(snap.c as CanvasImageSource, r.x + k * 10 * a * (W / 1080), r.y, r.w, r.h);
  ctx.globalAlpha = 1;
}

// Overlays that play after the grade: flash, glow burst, glitch.
export function applyFxPost(ctx: Ctx, r: Rect, s: FxState, W: number) {
  if (!s) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  if (s.fx === "flash") {
    fill(ctx, r, "source-over", "#ffffff", 0.9 * Math.pow(1 - s.p, 2));
  } else if (s.fx === "glow") {
    const a = Math.pow(1 - s.p, 1.4);
    const snap = snapshot(ctx, r);
    const bw = Math.max(8, Math.round(snap.c.width / 14));
    const bh = Math.max(8, Math.round(snap.c.height / 14));
    const small = getScratch("glow", bw, bh);
    small.g.globalCompositeOperation = "copy";
    small.g.imageSmoothingEnabled = true;
    small.g.drawImage(snap.c as CanvasImageSource, 0, 0, bw, bh);
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.85 * a;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small.c as CanvasImageSource, r.x - r.w * 0.03, r.y - r.h * 0.03, r.w * 1.06, r.h * 1.06);
    ctx.globalAlpha = 0.25 * a;
    ctx.drawImage(snap.c as CanvasImageSource, r.x, r.y, r.w, r.h);
  } else if (s.fx === "glitch") {
    const a = 1 - s.p;
    const unit = W / 1080;
    const snap = snapshot(ctx, r, "glitch");
    const frame = Math.floor(s.dt * 30);
    let seed = (frame + 1) * 9301;
    const rnd = () => ((seed = (seed * 49297 + 233280) % 233280) / 233280);
    for (let k = 0; k < 9; k++) {
      const hFrac = 0.02 + rnd() * 0.08;
      const yFrac = rnd() * (1 - hFrac);
      const dx = (rnd() - 0.5) * 2 * 70 * unit * a;
      ctx.drawImage(
        snap.c as CanvasImageSource,
        0,
        yFrac * snap.c.height,
        snap.c.width,
        hFrac * snap.c.height,
        r.x + dx,
        r.y + yFrac * r.h,
        r.w,
        hFrac * r.h,
      );
    }
    rgbSplit(ctx, r, 22 * unit * a);
  }
  ctx.restore();
}
