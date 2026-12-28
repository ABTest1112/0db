// Caption scene: picks the active lyric line, lays words out (bidi-aware, wrap/shrink, scatter) and
// animates every CaptionEffect. Shared by the video renderer, preset tiles and the style builder preview.
import type { LyricLine, LyricWord } from "@/lib/db/schema";
import type { Appear, CaptionStyleDef, Reveal } from "@/lib/studio/types";
import { fontString, requestFace } from "@/lib/studio/fonts/faces";
import { applyCase, isRtlText, paragraphRtl, visualOrder } from "./text";
import { hueColor, letterBoxes, measureRun, paintRun, roundRectPath, type Ctx2D, type PaintStyle, type TextRun } from "./canvas";

export type SceneInput = {
  style: CaptionStyleDef;
  lines: LyricLine[];
  t: number;
  reveal: Reveal;
  W: number;
  H: number;
  unit: number; // px for style.size = 1
  k: number; // px per 1080-wide frame px (outline, shadow, box units)
  maxWidth: number;
  centerY: number;
  safe: { top: number; bottom: number; left: number; right: number };
  beats?: number[];
  seed: number;
};

const LEAD = 0.06;
const HOLD = 0.7;
const FADE = 0.12;
// Arabic letters join; any tracking would break them apart.
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const clamp01 = (x: number) => clamp(x, 0, 1);
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = clamp01(x) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function revealFromAppear(appear: Appear): Reveal {
  return appear === "word" ? "single" : appear === "build" ? "word" : "line";
}

export function activeLine(lines: LyricLine[], t: number): { line: LyricLine; index: number; until: number } | null {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start - LEAD <= t) idx = i;
    else break;
  }
  if (idx < 0) return null;
  const line = lines[idx];
  const next = lines[idx + 1];
  let until = line.end + HOLD;
  if (next) until = Math.min(until, next.start - LEAD);
  return t > until ? null : { line, index: idx, until };
}

function lineWords(line: LyricLine): LyricWord[] {
  const ws = (line.words ?? []).map((w) => ({ ...w, text: w.text.trim() })).filter((w) => w.text);
  if (ws.length) return ws;
  const parts = line.text.trim().split(/\s+/).filter(Boolean);
  const len = Math.max(0.1, line.end - line.start) / Math.max(1, parts.length);
  return parts.map((text, i) => ({ text, start: line.start + i * len, end: line.start + (i + 1) * len }));
}

function beatPhase(beats: number[] | undefined, t: number): { since: number; idx: number } {
  if (beats && beats.length) {
    let lo = 0;
    let hi = beats.length - 1;
    if (t < beats[0]) return { since: t - beats[0] + 10, idx: -1 };
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (beats[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return { since: t - beats[lo], idx: lo };
  }
  const period = 0.5;
  return { since: ((t % period) + period) % period, idx: Math.floor(t / period) };
}

type Item = {
  i: number; // index in line words
  word: LyricWord;
  run: TextRun;
  font: string;
  wideMul: number;
  mw: number; // measured width at base size (local units)
  age: number;
  visible: boolean;
  sw: number; // screen width before shrink factor
  x: number;
  y: number;
  scale: number; // layout scale (fisheye / scatter)
  rot: number;
};

type Fx = {
  alpha: number;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  blur: number; // in base-size units (× size)
  glow: number; // × size
  smear: number; // screen px
  echo: number;
  spray: number; // 1 = fully revealed
  sweep: number | null;
  flash: boolean;
  hidden: boolean;
  letters: boolean;
};

function wordFx(s: SceneInput, it: Item, idx: number, lineAge: number): Fx {
  const { age } = it;
  const a = clamp01(age / 0.12);
  const fx: Fx = { alpha: a, dx: 0, dy: (1 - easeOut(a)) * 0.08, sx: 1, sy: 1, rot: 0, blur: 0, glow: 0, smear: 0, echo: 0, spray: 1, sweep: null, flash: false, hidden: false, letters: false };
  const t = s.t;
  const heb = it.run.rtl;
  switch (s.style.effect) {
    case "morph":
      if (heb) {
        const e = easeOutBack(age / 0.35);
        fx.sx = fx.sy = 0.55 + 0.45 * e;
        fx.blur = (1 - clamp01(age / 0.3)) * 0.12;
      } else fx.letters = true;
      fx.dy = 0;
      break;
    case "glow-build": {
      fx.alpha = clamp01(age / 0.2);
      // The glow swells as the word lands and stays lit.
      fx.glow = 0.12 + 0.5 * easeOut(age / 0.8);
      fx.sx = fx.sy = 0.94 + 0.06 * easeOut(age / 0.3);
      break;
    }
    case "smear":
      fx.alpha = clamp01(age / 0.06);
      fx.dy = 0;
      fx.smear = 0.85 * (1 - easeOut(age / 0.45)) + 0.16; // × glyph height
      break;
    case "strobe": {
      const { since, idx: b } = beatPhase(s.beats, t);
      if (since < 0.07) fx.flash = true;
      else if (b % 2 === 1 && since < 0.16) fx.hidden = true;
      fx.alpha = 1;
      fx.dy = 0;
      break;
    }
    case "fisheye": {
      const { since } = beatPhase(s.beats, t);
      fx.glow = Math.exp(-since * 7) * 0.35;
      break;
    }
    case "drift":
      fx.alpha = clamp01(age / 0.3);
      fx.dy = 0;
      break;
    case "karaoke": {
      const w = it.word;
      fx.sweep = clamp01((t - w.start) / Math.max(0.08, w.end - w.start));
      fx.alpha = clamp01(age / 0.15);
      fx.dy = 0;
      break;
    }
    case "scatter": {
      const e = easeOut(age / 0.22);
      fx.sx = fx.sy = 1.3 - 0.3 * e;
      fx.alpha = clamp01(age / 0.1);
      fx.dy = 0;
      break;
    }
    case "echo":
      fx.echo = easeOut(age / 0.55);
      break;
    case "spray":
      fx.spray = clamp01(age / 0.42);
      fx.alpha = age >= 0 ? 1 : 0;
      fx.dy = 0;
      break;
    case "float":
      fx.alpha = clamp01(age / 0.25);
      fx.dy = (1 - easeOut(age / 0.4)) * 0.25 + Math.sin(t * 2.4 + idx * 0.9) * 0.07;
      fx.rot = Math.sin(t * 1.6 + idx * 1.3) * 0.035;
      break;
    case "spaced":
      fx.alpha = clamp01(lineAge / 0.3);
      fx.dy = 0;
      break;
    case "focus": {
      const e = easeOut(age / 0.45);
      fx.blur = (1 - e) * 0.3;
      fx.sx = fx.sy = 1.1 - 0.1 * e;
      fx.alpha = clamp01(age / 0.15);
      fx.dy = 0;
      break;
    }
  }
  return fx;
}

export function drawScene(ctx: Ctx2D, s: SceneInput) {
  const act = activeLine(s.lines, s.t);
  if (!act) return;
  const { line, index, until } = act;
  const st = s.style;
  const words = lineWords(line);
  if (!words.length) return;
  const t = s.t;
  const lineAge = t - line.start;
  const rtl = paragraphRtl(line.text || words.map((w) => w.text).join(" "));
  const blockAlpha = clamp01((until - t) / FADE);
  if (blockAlpha <= 0) return;

  let layoutIdx: number[];
  let showSet: Set<number>;
  if (s.reveal === "single") {
    let cur = 0;
    for (let i = 0; i < words.length; i++) if (words[i].start - LEAD <= t) cur = i;
    layoutIdx = [cur];
    showSet = new Set(layoutIdx);
  } else {
    layoutIdx = words.map((_, i) => i);
    showSet = new Set(s.reveal === "word" ? layoutIdx.filter((i) => words[i].start - LEAD <= t) : layoutIdx);
  }
  if (!showSet.size) return;

  const size = s.unit * st.size;
  const effect = st.effect;
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const items: Item[] = layoutIdx.map((i) => {
    const word = words[i];
    const text = applyCase(word.text, st.caseMode);
    const heb = isRtlText(text);
    // Hebrew has no italic tradition; keep it upright.
    const { font, wide } = fontString(st.face, st.weight, st.italic && !heb, size, heb);
    requestFace(st.face, st.weight, st.italic && !heb, heb);
    let spacingEm = heb ? (ARABIC.test(text) ? 0 : clamp(st.letterSpacing, -0.05, 0.12)) : st.letterSpacing;
    if (effect === "spaced" && !heb) spacingEm += 0.55 * (1 - easeOut(lineAge / 0.9));
    const run: TextRun = { text, rtl: heb, spacing: spacingEm * size };
    ctx.font = font;
    ctx.direction = heb ? "rtl" : "ltr";
    const mw = measureRun(ctx, run);
    const age = t - (s.reveal === "line" ? line.start : word.start);
    return { i, word, run, font, wideMul: wide, mw, age, visible: showSet.has(i), sw: mw * st.wide * wide, x: 0, y: 0, scale: 1, rot: 0 };
  });

  ctx.font = fontString(st.face, st.weight, st.italic, size, rtl).font;
  const space = ctx.measureText(" ").width * st.wide || size * 0.28;
  const glyphH = size * st.tall; // unshrunk glyph box height
  const maxW = s.maxWidth;
  const safeW = s.safe.right - s.safe.left;
  const safeH = s.safe.bottom - s.safe.top;

  const wrap = (f: number, target: number): Item[][] => {
    const rows: Item[][] = [[]];
    let w = 0;
    for (const it of items) {
      const row = rows[rows.length - 1];
      const iw = it.sw * f * it.scale;
      if (row.length && w + space * f + iw > target) {
        rows.push([it]);
        w = iw;
      } else {
        w += (row.length ? space * f : 0) + iw;
        row.push(it);
      }
    }
    return rows;
  };
  const rowWidth = (row: Item[], f: number) => row.reduce((a, it, j) => a + it.sw * f * it.scale + (j ? space * f : 0), 0);

  let f = 1;
  let rows: Item[][];
  const scatter = effect === "scatter";
  const stack = st.lines === "stack" && s.reveal !== "single";
  const target = stack ? maxW * 0.55 : maxW;

  if (scatter) {
    rows = [items];
  } else if (!stack) {
    rows = [items];
    const total = rowWidth(items, 1);
    if (total > maxW) {
      if (st.shrinkLongLines) f = Math.max(0.3, maxW / total);
      else rows = wrap(1, maxW);
    }
  } else {
    rows = wrap(1, target);
  }
  if (!scatter) {
    const widest = Math.max(...rows.map((r) => rowWidth(r, f)));
    if (widest > maxW) f *= maxW / widest;
    for (let g = 0; rows.length > 4 && g < 8; g++) {
      f *= 0.86;
      rows = wrap(f, target);
    }
    const blockH0 = glyphH * f * (1 + (rows.length - 1) * st.lineHeight);
    if (blockH0 > safeH) f *= safeH / blockH0;
  }

  const rowH = glyphH * f * st.lineHeight;
  const gh = glyphH * f;
  const blockH = scatter ? 0 : gh + rowH * (rows.length - 1);
  const blockW = scatter ? 0 : Math.max(...rows.map((r) => rowWidth(r, f)));

  // Block placement.
  let cx = (s.safe.left + s.safe.right) / 2;
  let cy = s.centerY;
  if (!scatter && st.placement === "moving") {
    const r = rng(s.seed * 31 + index * 7919 + 1);
    cx += (r() * 2 - 1) * s.W * 0.14 + Math.sin(lineAge * 0.9) * s.W * 0.01;
    cy += (r() * 2 - 1) * s.H * 0.12;
  }
  if (effect === "drift") {
    const dir = index % 2 ? -1 : 1;
    cx += dir * (-s.W * 0.05 + lineAge * s.W * 0.035);
  }
  if (!scatter) {
    cx = blockW < safeW ? clamp(cx, s.safe.left + blockW / 2, s.safe.right - blockW / 2) : (s.safe.left + s.safe.right) / 2;
    cy = blockH < safeH ? clamp(cy, s.safe.top + blockH / 2, s.safe.bottom - blockH / 2) : (s.safe.top + s.safe.bottom) / 2;
  }

  const place = () => {
    const top = cy - blockH / 2 + gh / 2;
    rows.forEach((row, r) => {
      const order = visualOrder(row.map((it) => it.run.text), rtl);
      let x = cx - rowWidth(row, f) / 2;
      for (const j of order) {
        const it = row[j];
        const w = it.sw * f * it.scale;
        it.x = x + w / 2;
        it.y = top + r * rowH;
        x += w + space * f;
      }
    });
  };

  if (scatter) {
    const n = items.length;
    const areaTop = Math.max(s.safe.top, cy - s.H * 0.3);
    const areaBot = Math.min(s.safe.bottom, cy + s.H * 0.3);
    const band = (areaBot - areaTop) / n;
    const r = rng(s.seed * 131 + index * 977 + 3);
    items.forEach((it, j) => {
      let sc = 0.85 + r() * 0.5;
      if (gh * sc > band * 1.15) sc = Math.max(0.4, (band * 1.15) / gh);
      const w = it.sw * f * sc;
      if (w > safeW * 0.95) sc *= (safeW * 0.95) / w;
      const ww = it.sw * f * sc;
      it.scale = sc;
      it.x = s.safe.left + ww / 2 + r() * Math.max(0, safeW - ww);
      it.y = areaTop + band * (j + 0.5) + (r() * 2 - 1) * band * 0.12;
      it.rot = st.placement === "moving" ? (r() * 2 - 1) * 0.38 : 0;
    });
  } else {
    place();
    if (effect === "fisheye") {
      const { since } = beatPhase(s.beats, t);
      const pulse = 0.85 + 0.25 * Math.exp(-since * 6);
      for (const row of rows) {
        const half = Math.max(1, rowWidth(row, f) / 2);
        for (const it of row) {
          const d = clamp((it.x - cx) / half, -1, 1);
          it.scale = 0.82 + 0.45 * (1 - d * d) * pulse;
        }
      }
      place();
    }
  }

  // Background tiles (TikTok-style boxes) behind each row of visible words.
  if (st.box) {
    const pad = st.box.padding * s.k;
    const rad = st.box.radius * s.k;
    ctx.save();
    ctx.globalAlpha = blockAlpha;
    ctx.fillStyle = st.box.color;
    const groups = scatter ? items.map((it) => [it]) : rows;
    for (const g of groups) {
      const vis = g.filter((it) => it.visible && it.age >= 0);
      if (!vis.length) continue;
      const x0 = Math.min(...vis.map((it) => it.x - (it.sw * f * it.scale) / 2)) - pad;
      const x1 = Math.max(...vis.map((it) => it.x + (it.sw * f * it.scale) / 2)) + pad;
      const h = gh * vis[0].scale * 0.86 + pad * 1.1;
      ctx.save();
      ctx.translate((x0 + x1) / 2, vis[0].y);
      if (vis[0].rot) ctx.rotate(vis[0].rot);
      roundRectPath(ctx, -(x1 - x0) / 2, -h / 2, x1 - x0, h, rad);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  const fillIsSolid = st.fill !== "rainbow" && st.fill !== "transparent";
  items.forEach((it, idx) => {
    if (!it.visible || it.age < -LEAD) return;
    const fx = wordFx(s, it, idx, lineAge);
    if (fx.hidden || fx.alpha <= 0) return;
    const sx = f * st.wide * it.wideMul * it.scale * fx.sx;
    const sy = f * st.tall * it.scale * fx.sy;
    const hue = t * 90 + (it.x / s.W) * 200;
    const fill = fx.flash ? "#ffffff" : st.fill;
    const outline = st.outlineWeight > 0 ? (st.outlineWeight * s.k) / (f * it.scale) : 0;
    const glowColor = fillIsSolid ? st.fill : st.fill === "rainbow" ? hueColor(hue) : st.outlineWeight > 0 ? st.outlineColor : "#ffffff";
    const paint: PaintStyle = {
      fill,
      hue,
      outline,
      outlineColor: st.outlineColor,
      shadow:
        st.shadowDistance > 0
          ? { dx: (st.shadowDistance * s.k * 0.35) / f, dy: (st.shadowDistance * s.k) / f, blur: st.shadowSoftness * size * 1.2, color: st.shadowColor }
          : null,
      glow: (st.glow * 0.55 + fx.glow) * size + (fx.flash ? size * 0.4 : 0),
      glowColor: fx.flash ? "#ffffff" : glowColor,
      blur: (st.blur * 0.14 + fx.blur) * size,
    };
    const x0 = -it.mw / 2;

    ctx.save();
    ctx.globalAlpha = blockAlpha * clamp01(fx.alpha);
    ctx.translate(it.x + fx.dx * gh, it.y + fx.dy * gh);
    if (it.rot || fx.rot) ctx.rotate(it.rot + fx.rot);
    ctx.scale(sx, sy);
    ctx.font = it.font;
    ctx.direction = it.run.rtl ? "rtl" : "ltr";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    if (fx.echo > 0) {
      const base = ctx.globalAlpha;
      for (let c = 3; c >= 1; c--) {
        for (const dir of [-1, 1]) {
          ctx.save();
          ctx.globalAlpha = base * (0.42 / c);
          ctx.translate(0, dir * c * size * 0.62 * fx.echo);
          paintRun(ctx, it.run, x0, 0, it.mw, {
            ...paint,
            fill: "transparent",
            outline: Math.max(outline, 1.1 / (f * it.scale * fx.sy)),
            outlineColor: fillIsSolid ? st.fill : "#ffffff",
            glow: 0,
            shadow: null,
          });
          ctx.restore();
        }
      }
    }

    if (fx.smear > 0) {
      const len = (fx.smear * gh * it.scale) / sy;
      const base = ctx.globalAlpha;
      const n = 9;
      for (let j = n; j >= 1; j--) {
        ctx.save();
        ctx.globalAlpha = base * 0.42 * (1 - j / (n + 1));
        ctx.translate(0, -len * (j / n));
        paintRun(ctx, it.run, x0, 0, it.mw, { ...paint, glow: 0, shadow: null });
        ctx.restore();
      }
    }

    if (fx.letters) {
      const boxes = letterBoxes(ctx, it.run);
      const base = ctx.globalAlpha;
      boxes.forEach((b, li) => {
        const la = clamp01((it.age - li * 0.035) / 0.3);
        if (la <= 0) return;
        const e = easeOutBack(la);
        ctx.save();
        ctx.globalAlpha = base * clamp01(la * 1.6);
        ctx.translate(x0 + b.x + b.w / 2, 0);
        ctx.scale(Math.max(0.05, e), 1 + (1 - la) * 0.8);
        paintRun(ctx, { text: b.g, rtl: false, spacing: 0 }, -b.w / 2, 0, b.w, { ...paint, blur: paint.blur + (1 - la) * size * 0.1 });
        ctx.restore();
      });
    } else if (fx.sweep !== null) {
      ctx.save();
      ctx.globalAlpha *= 0.65;
      paintRun(ctx, it.run, x0, 0, it.mw, {
        ...paint,
        fill: "transparent",
        outline: Math.max(outline, 1.2 / (f * it.scale)),
        outlineColor: fillIsSolid ? st.fill : "#ffffff",
        glow: 0,
        shadow: null,
      });
      ctx.restore();
      if (fx.sweep > 0) {
        ctx.save();
        if (fx.sweep < 1) {
          const sw = it.mw * fx.sweep;
          ctx.beginPath();
          // Hebrew words fill from the right edge.
          ctx.rect(it.run.rtl ? x0 + it.mw - sw : x0 - size, -size * 2, sw + size, size * 4);
          ctx.clip();
        }
        paintRun(ctx, it.run, x0, 0, it.mw, { ...paint, fill: st.fill === "transparent" ? "#ffffff" : fill });
        ctx.restore();
      }
    } else if (fx.spray < 1) {
      const r = rng(s.seed * 17 + index * 131 + it.i * 7 + 5);
      const n = Math.round(60 * (it.mw / size + 1));
      const rad = size * (0.02 + 0.17 * easeOut(fx.spray));
      ctx.save();
      ctx.beginPath();
      for (let d = 0; d < n; d++) {
        const px = x0 - size * 0.1 + r() * (it.mw + size * 0.2);
        const py = (r() * 2 - 1) * size * 0.6;
        const rr = rad * (0.5 + r());
        ctx.moveTo(px + rr, py);
        ctx.arc(px, py, rr, 0, Math.PI * 2);
      }
      ctx.clip();
      paintRun(ctx, it.run, x0, 0, it.mw, paint);
      ctx.restore();
    } else {
      paintRun(ctx, it.run, x0, 0, it.mw, paint);
      if (effect === "spray" && fillIsSolid) {
        // Overspray: a few loose paint specks around the letters.
        const r = rng(s.seed * 23 + index * 71 + it.i * 13 + 9);
        ctx.fillStyle = st.fill;
        ctx.globalAlpha *= 0.4;
        for (let d = 0; d < 14; d++) {
          ctx.beginPath();
          ctx.arc(x0 + r() * it.mw, (r() * 2 - 1) * size * 0.62, size * (0.008 + r() * 0.014), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  });
  ctx.restore();
}

// ---- samples for tiles and the builder preview ----

const SAMPLE_STEP = 0.34;

function sampleLines(text: string): { lines: LyricLine[]; period: number } {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  const start = 0.25;
  const words = parts.map((w, i) => ({ text: w, start: start + i * SAMPLE_STEP, end: start + (i + 1) * SAMPLE_STEP - 0.02 }));
  const end = start + parts.length * SAMPLE_STEP + 0.6;
  return { lines: [{ text: parts.join(" "), start, end, words }], period: end + HOLD + 0.2 };
}

const SAMPLE_BEATS = Array.from({ length: 40 }, (_, i) => i * 0.5);

export type SampleOpts = { W: number; H: number; t: number; text: string; reveal?: Reveal; seed?: number; unit?: number };

// Loops the style over a sample line; used by PresetTile and the "Make your own font" preview.
export function drawStyleSample(ctx: Ctx2D, style: CaptionStyleDef, o: SampleOpts) {
  const { lines, period } = sampleLines(o.text);
  const t = ((o.t % period) + period) % period;
  const unit = o.unit ?? Math.min(o.H * 0.21, o.W * 0.12);
  drawScene(ctx, {
    style,
    lines,
    t,
    reveal: o.reveal ?? revealFromAppear(style.appear),
    W: o.W,
    H: o.H,
    unit,
    k: unit / 81,
    maxWidth: o.W * 0.86,
    centerY: o.H / 2,
    safe: { top: o.H * 0.06, bottom: o.H * 0.94, left: o.W * 0.05, right: o.W * 0.95 },
    beats: SAMPLE_BEATS,
    seed: o.seed ?? 7,
  });
}

// Would this text overflow one line at this style (in a 1080-wide frame)? Drives the builder's "Long lines" note.
export function lineOverflows(ctx: Ctx2D, style: CaptionStyleDef, text: string): boolean {
  const size = 1080 * 0.075 * style.size;
  const heb = isRtlText(text);
  ctx.save();
  ctx.font = fontString(style.face, style.weight, style.italic, size, heb).font;
  ctx.direction = heb ? "rtl" : "ltr";
  const w = measureRun(ctx, { text: applyCase(text, style.caseMode), rtl: heb, spacing: style.letterSpacing * size });
  ctx.restore();
  return w * style.wide > 1080 * 0.88;
}
