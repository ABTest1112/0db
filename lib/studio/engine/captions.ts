"use client";

import type { LyricLine, LyricWord } from "@/lib/db/schema";
import type { CaptionStyle, VideoSpec } from "@/lib/studio/types";
import type { CaptionFont } from "@/lib/studio/fonts/registry";
import type { Ctx } from "@/lib/studio/clips/procedural";

type StyleDef = { size: number; upper: boolean; maxRows: number; maxWidth: number };

const STYLE: Record<CaptionStyle, StyleDef> = {
  "bold-center": { size: 0.095, upper: true, maxRows: 3, maxWidth: 0.84 },
  karaoke: { size: 0.075, upper: false, maxRows: 3, maxWidth: 0.86 },
  "word-pop": { size: 0.105, upper: true, maxRows: 3, maxWidth: 0.84 },
  typewriter: { size: 0.064, upper: false, maxRows: 4, maxWidth: 0.84 },
  "lower-third": { size: 0.056, upper: false, maxRows: 2, maxWidth: 0.78 },
  outline: { size: 0.1, upper: true, maxRows: 3, maxWidth: 0.84 },
  boxed: { size: 0.068, upper: false, maxRows: 3, maxWidth: 0.84 },
  stacked: { size: 0.125, upper: true, maxRows: 99, maxWidth: 0.9 },
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export function activeLine(lines: LyricLine[], t: number): { line: LyricLine; index: number } | null {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start - 0.08 <= t) idx = i;
    else break;
  }
  if (idx < 0) return null;
  const line = lines[idx];
  const next = lines[idx + 1];
  const hold = Math.min(0.8, next ? Math.max(0, next.start - line.end) : 0.8);
  if (t > line.end + hold) return null;
  return { line, index: idx };
}

type Item = { word: LyricWord; text: string; w: number; x: number; row: number };

function layout(ctx: Ctx, font: CaptionFont, words: LyricWord[], upper: boolean, size: number, maxW: number) {
  const space = font.measure(ctx, " ", size) || size * 0.28;
  const items: Item[] = [];
  const rowWidths: number[] = [0];
  let row = 0;
  let x = 0;
  let overflow = false;
  for (const word of words) {
    const text = upper ? word.text.toUpperCase() : word.text;
    const w = font.measure(ctx, text, size);
    if (w > maxW) overflow = true;
    if (x > 0 && x + space + w > maxW) {
      row++;
      x = 0;
      rowWidths.push(0);
    }
    const ix = x === 0 ? 0 : x + space;
    items.push({ word, text, w, x: ix, row });
    x = ix + w;
    rowWidths[row] = x;
  }
  return { items, rowWidths, rows: rowWidths.length, overflow };
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawCaptions(ctx: Ctx, spec: VideoSpec, t: number, font: CaptionFont, W: number, H: number) {
  const act = activeLine(spec.lyrics, t);
  if (!act) return;
  const { line } = act;
  const style = spec.captionStyle;
  const def = STYLE[style] ?? STYLE["bold-center"];
  const maxW = W * def.maxWidth;
  let size = W * def.size * (spec.captionScale || 1);
  const age = t - line.start;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  if (style === "stacked") {
    drawStacked(ctx, spec, line, t, font, W, H, size);
    ctx.restore();
    return;
  }

  let lay = layout(ctx, font, line.words, def.upper, size, maxW);
  for (let k = 0; k < 10 && (lay.rows > def.maxRows || lay.overflow); k++) {
    size *= 0.9;
    lay = layout(ctx, font, line.words, def.upper, size, maxW);
  }
  const lh = size * 1.18;
  const blockH = lay.rows * lh;
  const left = style === "lower-third" ? W * 0.1 : 0;
  let cy = spec.captionY * H;
  cy = Math.max(H * 0.08 + blockH / 2, Math.min(H * 0.88 - blockH / 2, cy));
  const top = cy - blockH / 2;
  const rowX = (r: number) => (style === "lower-third" ? left : (W - lay.rowWidths[r]) / 2);
  const baseY = (r: number) => top + r * lh + size * 0.86;

  const shadow = (on: boolean) => {
    ctx.shadowColor = on ? "rgba(0,0,0,0.55)" : "transparent";
    ctx.shadowBlur = on ? size * 0.18 : 0;
    ctx.shadowOffsetY = on ? size * 0.04 : 0;
  };
  const isActive = (w: LyricWord) => t >= w.start && t < w.end + 0.05;

  // Line entrance.
  const enter = clamp01(age / 0.14);
  if (style === "bold-center" || style === "outline" || style === "boxed") {
    const s = 0.92 + 0.08 * enter;
    ctx.translate(W / 2, cy);
    ctx.scale(s, s);
    ctx.translate(-W / 2, -cy);
    ctx.globalAlpha = enter;
  }

  switch (style) {
    case "bold-center": {
      for (const it of lay.items) {
        const x = rowX(it.row) + it.x;
        const y = baseY(it.row);
        ctx.lineWidth = size * 0.14;
        ctx.strokeStyle = "rgba(0,0,0,0.9)";
        shadow(true);
        font.stroke(ctx, it.text, x, y, size);
        shadow(false);
        ctx.fillStyle = isActive(it.word) ? spec.accentColor : spec.textColor;
        font.fill(ctx, it.text, x, y, size);
      }
      break;
    }
    case "karaoke": {
      for (const it of lay.items) {
        const x = rowX(it.row) + it.x;
        const y = baseY(it.row);
        const p = clamp01((t - it.word.start) / Math.max(0.05, it.word.end - it.word.start));
        shadow(true);
        ctx.fillStyle = spec.textColor;
        ctx.globalAlpha = 0.62;
        font.fill(ctx, it.text, x, y, size);
        shadow(false);
        ctx.globalAlpha = 1;
        if (p > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - size * 0.1, y - size * 1.1, (it.w + size * 0.2) * p, size * 1.5);
          ctx.clip();
          ctx.fillStyle = spec.accentColor;
          font.fill(ctx, it.text, x, y, size);
          ctx.restore();
        }
      }
      break;
    }
    case "word-pop": {
      for (const it of lay.items) {
        if (t < it.word.start - 0.02) continue;
        const a = clamp01((t - it.word.start) / 0.2);
        const s = a < 1 ? 0.4 + 0.6 * easeOutBack(a) : 1;
        const x = rowX(it.row) + it.x;
        const y = baseY(it.row);
        const cx = x + it.w / 2;
        const cyy = y - size * 0.35;
        ctx.save();
        ctx.translate(cx, cyy);
        ctx.scale(s, s);
        ctx.translate(-cx, -cyy);
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.lineWidth = size * 0.16;
        ctx.strokeStyle = "#000";
        shadow(true);
        font.stroke(ctx, it.text, x, y, size);
        shadow(false);
        ctx.fillStyle = isActive(it.word) ? spec.accentColor : spec.textColor;
        font.fill(ctx, it.text, x, y, size);
        ctx.restore();
      }
      break;
    }
    case "typewriter": {
      let lastX = -1;
      let lastY = 0;
      for (const it of lay.items) {
        const dur = Math.max(0.08, (it.word.end - it.word.start) * 0.7);
        const p = clamp01((t - it.word.start) / dur);
        if (p <= 0) break;
        const n = Math.max(1, Math.ceil(p * it.text.length));
        const part = it.text.slice(0, n);
        const x = rowX(it.row) + it.x;
        const y = baseY(it.row);
        shadow(true);
        ctx.fillStyle = spec.textColor;
        font.fill(ctx, part, x, y, size);
        lastX = x + font.measure(ctx, part, size);
        lastY = y;
      }
      shadow(false);
      if (lastX >= 0 && Math.floor(t * 2.5) % 2 === 0) {
        ctx.fillStyle = spec.accentColor;
        ctx.fillRect(lastX + size * 0.08, lastY - size * 0.78, size * 0.45, size * 0.9);
      }
      break;
    }
    case "lower-third": {
      const pad = size * 0.55;
      const boxW = W * 0.88;
      const bx = W * 0.06;
      const by = top - pad - size * 0.9;
      const bh = blockH + pad * 2 + size * 0.9;
      const slide = 1 - Math.pow(1 - clamp01(age / 0.25), 3);
      ctx.globalAlpha = slide;
      ctx.translate((1 - slide) * -W * 0.08, 0);
      ctx.fillStyle = "rgba(10,10,12,0.62)";
      roundRect(ctx, bx, by, boxW, bh, size * 0.35);
      ctx.fill();
      ctx.fillStyle = spec.accentColor;
      ctx.fillRect(bx, by + size * 0.4, size * 0.14, bh - size * 0.8);
      if (spec.title) {
        ctx.fillStyle = spec.accentColor;
        font.fill(ctx, `♪ ${spec.title}`.toUpperCase().slice(0, 40), left, by + pad + size * 0.5, size * 0.5);
      }
      for (const it of lay.items) {
        ctx.fillStyle = isActive(it.word) ? spec.accentColor : spec.textColor;
        font.fill(ctx, it.text, rowX(it.row) + it.x, baseY(it.row) + size * 0.3, size);
      }
      break;
    }
    case "outline": {
      for (const it of lay.items) {
        const x = rowX(it.row) + it.x;
        const y = baseY(it.row);
        if (isActive(it.word)) {
          ctx.fillStyle = spec.accentColor;
          shadow(true);
          font.fill(ctx, it.text, x, y, size);
          shadow(false);
        } else {
          ctx.lineWidth = Math.max(1, size * 0.045);
          ctx.strokeStyle = spec.textColor;
          font.stroke(ctx, it.text, x, y, size);
        }
      }
      break;
    }
    case "boxed": {
      const padX = size * 0.28;
      const padY = size * 0.16;
      for (let r = 0; r < lay.rows; r++) {
        ctx.fillStyle = spec.textColor;
        roundRect(ctx, rowX(r) - padX, top + r * lh - padY + size * 0.05, lay.rowWidths[r] + padX * 2, lh + padY * 0.6, size * 0.22);
        ctx.fill();
      }
      for (const it of lay.items) {
        const x = rowX(it.row) + it.x;
        const y = baseY(it.row);
        if (isActive(it.word)) {
          ctx.fillStyle = spec.accentColor;
          roundRect(ctx, x - size * 0.12, top + it.row * lh + size * 0.04, it.w + size * 0.24, lh - size * 0.06, size * 0.16);
          ctx.fill();
        }
        ctx.fillStyle = "#111113";
        font.fill(ctx, it.text, x, y, size);
      }
      break;
    }
  }
  ctx.restore();
}

function drawStacked(ctx: Ctx, spec: VideoSpec, line: LyricLine, t: number, font: CaptionFont, W: number, H: number, size: number) {
  const words = line.words;
  let ai = words.findIndex((w) => t >= w.start && t < w.end + 0.05);
  if (ai < 0) ai = Math.max(0, words.filter((w) => w.start <= t).length - 1);
  const from = Math.max(0, Math.min(ai - 2, words.length - 5));
  const shown = words.slice(from, from + 5);
  const sizes = shown.map((w, k) => (from + k === ai ? size : size * 0.62));
  const widths = shown.map((w, k) => font.measure(ctx, w.text.toUpperCase(), sizes[k]));
  // Fit the widest row.
  const maxW = W * 0.9;
  const scale = Math.min(1, maxW / Math.max(1, ...widths));
  const total = sizes.reduce((a, s) => a + s * scale * 1.02, 0);
  let y = Math.max(H * 0.08, Math.min(H * 0.88 - total, spec.captionY * H - total / 2));
  shown.forEach((w, k) => {
    const s = sizes[k] * scale;
    y += s * 1.02;
    const text = w.text.toUpperCase();
    const x = (W - widths[k] * scale) / 2;
    const active = from + k === ai;
    ctx.globalAlpha = active ? 1 : w.start <= t ? 0.85 : 0.4;
    ctx.lineWidth = s * 0.12;
    ctx.strokeStyle = "#000";
    font.stroke(ctx, text, x, y - s * 0.12, s);
    ctx.fillStyle = active ? spec.accentColor : spec.textColor;
    font.fill(ctx, text, x, y - s * 0.12, s);
  });
  ctx.globalAlpha = 1;
}
