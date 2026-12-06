import { mulberry32 } from "@/lib/studio/prng";

// Zero-key footage: animated canvas "clips". Browser-only at draw time; safe to import anywhere.

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function ctx2d(c: AnyCanvas): Ctx {
  const ctx = c.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("Canvas 2D is not available in this browser.");
  return ctx;
}

const spriteCache = new Map<string, AnyCanvas>();

// Soft round light used for bokeh, glows and smoke. Pre-rendered once per colour.
export function softSprite(color: string, hardness = 0.15): AnyCanvas {
  const key = `${color}|${hardness}`;
  let c = spriteCache.get(key);
  if (!c) {
    c = makeCanvas(128, 128);
    const g = ctx2d(c);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, color);
    grad.addColorStop(hardness, color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    spriteCache.set(key, c);
  }
  return c;
}

let noise: AnyCanvas | null = null;
export function noiseTile(): AnyCanvas {
  if (!noise) {
    const size = 256;
    noise = makeCanvas(size, size);
    const g = ctx2d(noise);
    const img = g.createImageData(size, size);
    const rnd = mulberry32(1337);
    for (let i = 0; i < size * size; i++) {
      const v = Math.floor(rnd() * 255);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  return noise;
}

const patternCache = new WeakMap<Ctx, CanvasPattern>();
export function noisePattern(ctx: Ctx): CanvasPattern | null {
  let p = patternCache.get(ctx);
  if (!p) {
    p = ctx.createPattern(noiseTile() as CanvasImageSource, "repeat") ?? undefined;
    if (p) patternCache.set(ctx, p);
  }
  return p ?? null;
}

// Film grain overlay. `frame` seeds the offset so the grain is deterministic per frame.
export function drawGrain(ctx: Ctx, w: number, h: number, frame: number, alpha: number) {
  const p = noisePattern(ctx);
  if (!p) return;
  const r = mulberry32(frame * 7919 + 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  const ox = Math.floor(r() * 256);
  const oy = Math.floor(r() * 256);
  const scale = Math.max(1, w / 540);
  ctx.translate(-ox, -oy);
  ctx.scale(scale, scale);
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, (w + 512) / scale, (h + 512) / scale);
  ctx.restore();
}

type Gen = (ctx: Ctx, w: number, h: number, t: number, variant: number) => void;

const palettes = {
  night: [
    ["#ffb347", "#ff4d4d", "#fff3d6", "#5ad1ff"],
    ["#ff7ac8", "#8a7dff", "#ffe8a3", "#55ffd0"],
    ["#ffd27a", "#ff6a3d", "#ffffff", "#7aa7ff"],
    ["#9dff8a", "#ffc94d", "#ffffff", "#ff5d8f"],
  ],
};

const nightDrive: Gen = (ctx, w, h, t, v) => {
  const rnd = mulberry32(1000 + v);
  const pal = palettes.night[v % palettes.night.length];
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, ["#05060f", "#0a0414", "#020b12", "#0b0710"][v % 4]);
  sky.addColorStop(0.65, ["#1b1240", "#2a0b33", "#08263a", "#271a0b"][v % 4]);
  sky.addColorStop(1, "#05050a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const sway = Math.sin(t * 0.4 + v) * w * 0.02;
  const speed = 0.04 + (v % 3) * 0.025;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 34; i++) {
    const x0 = rnd();
    const y0 = rnd();
    const depth = 0.3 + rnd() * 0.7;
    const color = pal[Math.floor(rnd() * pal.length)];
    const size = (0.06 + rnd() * 0.16) * w * depth;
    const dir = rnd() < 0.5 ? -1 : 1;
    const phase = rnd() * 10;
    const x = ((((x0 + dir * t * speed * depth) % 1) + 1) % 1) * (w + size) - size / 2 + sway * depth;
    const y = (0.25 + y0 * 0.7) * h;
    ctx.globalAlpha = 0.25 + 0.3 * depth * (0.7 + 0.3 * Math.sin(t * 2 + phase));
    ctx.drawImage(softSprite(color, 0.45) as CanvasImageSource, x - size / 2, y - size / 2, size, size);
  }
  // Passing headlights / tail lights.
  for (let i = 0; i < 6; i++) {
    const lane = 0.72 + rnd() * 0.22;
    const len = (0.4 + rnd() * 0.6) * w;
    const spd = 0.3 + rnd() * 0.5;
    const color = i % 2 ? pal[0] : pal[1];
    const x = (((rnd() + t * spd) % 1.6) - 0.3) * w;
    ctx.globalAlpha = 0.5;
    ctx.drawImage(softSprite(color, 0.6) as CanvasImageSource, x, lane * h - w * 0.012, len, w * 0.024);
  }
  ctx.restore();
};

const grainFilm: Gen = (ctx, w, h, t, v) => {
  const bases = ["#2b1d14", "#1d2422", "#2a2420", "#1c1a22", "#302018", "#14201f", "#251b22", "#262217"];
  const colors = [
    ["#f2a65a", "#c4543a", "#6fa3a0"],
    ["#d9c7a3", "#5b8a7a", "#b5654a"],
    ["#e8b07a", "#7b6d9e", "#c9a46b"],
    ["#c98d6b", "#6c8d9e", "#e6d1a8"],
  ][v % 4];
  ctx.fillStyle = bases[v % bases.length];
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 3; i++) {
    const cx = w * (0.5 + 0.35 * Math.sin(t * (0.13 + i * 0.05) + v + i * 2));
    const cy = h * (0.5 + 0.35 * Math.cos(t * (0.11 + i * 0.04) + v * 1.3 + i));
    const s = w * (1.1 + 0.3 * Math.sin(t * 0.2 + i));
    ctx.globalAlpha = 0.55;
    ctx.drawImage(softSprite(colors[i], 0.05) as CanvasImageSource, cx - s / 2, cy - s / 2, s, s);
  }
  ctx.restore();
  const frame = Math.floor(t * 24);
  const fr = mulberry32(frame + v * 100000);
  ctx.fillStyle = `rgba(255,240,220,${0.03 + fr() * 0.05})`;
  ctx.fillRect(0, 0, w, h);
  drawGrain(ctx, w, h, frame, 0.35);
  ctx.save();
  ctx.strokeStyle = "rgba(255,245,230,0.25)";
  ctx.lineWidth = Math.max(1, w / 900);
  for (let i = 0; i < 2; i++) {
    if (fr() < 0.5) continue;
    const x = fr() * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (fr() - 0.5) * 6, h);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,250,240,0.5)";
  for (let i = 0; i < 6; i++) ctx.fillRect(fr() * w, fr() * h, (1 + fr() * 2) * (w / 540), (1 + fr() * 2) * (w / 540));
  ctx.restore();
};

const neon: Gen = (ctx, w, h, t, v) => {
  const pal = [
    ["#ff2bd6", "#22e6ff"],
    ["#7cff4f", "#ff3d7f"],
    ["#ffd400", "#8b5cff"],
    ["#00ffa3", "#ff7a00"],
  ][v % 4];
  ctx.fillStyle = "#07040f";
  ctx.fillRect(0, 0, w, h);
  // Synthwave floor grid.
  const horizon = h * 0.6;
  ctx.save();
  ctx.strokeStyle = pal[1];
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = Math.max(1, w / 500);
  const scroll = (t * 0.6) % 1;
  for (let i = 0; i < 14; i++) {
    const z = (i + scroll) / 14;
    const y = horizon + (h - horizon) * z * z;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * w * 0.04, horizon);
    ctx.lineTo(w / 2 + i * w * 0.4, h);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = "round";
  const shapes = 3 + (v % 3);
  for (let i = 0; i < shapes; i++) {
    const color = pal[i % 2];
    const cx = w * (0.5 + 0.25 * Math.sin(t * 0.3 + i * 2.1 + v));
    const cy = h * (0.32 + 0.12 * Math.cos(t * 0.25 + i * 1.7));
    const r = w * (0.12 + 0.08 * i) * (1 + 0.06 * Math.sin(t * 3 + i));
    const sides = [0, 3, 4, 6][(i + v) % 4];
    const rot = t * (0.3 + i * 0.15) * (i % 2 ? -1 : 1);
    const path = () => {
      ctx.beginPath();
      if (sides === 0) ctx.arc(cx, cy, r, 0, Math.PI * 2);
      else {
        for (let k = 0; k <= sides; k++) {
          const a = rot + (k / sides) * Math.PI * 2;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
    };
    ctx.strokeStyle = color;
    path();
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = w * 0.04;
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = w * 0.016;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = w * 0.005;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5;
  const s = w * 1.2;
  ctx.drawImage(softSprite(pal[0], 0.02) as CanvasImageSource, w / 2 - s / 2, horizon - s / 2, s, s);
  ctx.restore();
};

const ocean: Gen = (ctx, w, h, t, v) => {
  const skies = [
    ["#ff9a5a", "#ffd3a1", "#f8e6c9"],
    ["#5aa6ff", "#bfe2ff", "#eaf6ff"],
    ["#0b1230", "#2b2f5a", "#4c4470"],
    ["#ff6f91", "#ffc3a0", "#ffe8d6"],
  ][v % 4];
  const seas = [
    ["#d9714a", "#2b3a55", "#101a2c"],
    ["#3f8fd6", "#1f5f96", "#0d2d4f"],
    ["#30305a", "#1a1b38", "#080918"],
    ["#e07a8f", "#46406b", "#1a1830"],
  ][v % 4];
  const horizon = h * (0.42 + (v % 3) * 0.05);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, skies[0]);
  sky.addColorStop(0.7, skies[1]);
  sky.addColorStop(1, skies[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 2);
  const sunX = w * (0.5 + 0.15 * Math.sin(v));
  const sunR = w * 0.12;
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = v % 4 === 2 ? "#f4f1e8" : "#fff4dc";
  ctx.beginPath();
  ctx.arc(sunX, horizon - sunR * 0.9, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  sea.addColorStop(0, seas[0]);
  sea.addColorStop(0.3, seas[1]);
  sea.addColorStop(1, seas[2]);
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 9; i++) {
    const z = (i + 1) / 9;
    const y = horizon + (h - horizon) * z * z;
    const amp = h * 0.006 * (0.3 + z * 2);
    const freq = (6 / w) * (1.5 - z);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 24) {
      ctx.lineTo(x, y + Math.sin(x * freq + t * (0.8 + z) + i * 1.3) * amp);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = `rgba(0,10,30,${0.08 + z * 0.06})`;
    ctx.fill();
  }
  const fr = mulberry32(Math.floor(t * 12) + v * 991);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "rgba(255,240,210,0.7)";
  for (let i = 0; i < 40; i++) {
    const y = horizon + fr() * (h - horizon) * 0.8;
    const spread = ((y - horizon) / (h - horizon)) * w * 0.25 + w * 0.02;
    const x = sunX + (fr() - 0.5) * spread * 2;
    ctx.fillRect(x, y, w * 0.02 * fr(), Math.max(1, h * 0.0015));
  }
  ctx.restore();
};

const smoke: Gen = (ctx, w, h, t, v) => {
  const tints = [
    ["#8f8fa8", "#5d4f7a", "#c9c0d9"],
    ["#a3a3a3", "#6e6e6e", "#d6d6d6"],
    ["#8fa8a3", "#4f7a6e", "#c0d9d4"],
    ["#a88f8f", "#7a4f5d", "#d9c0c4"],
  ][v % 4];
  ctx.fillStyle = ["#0b0b10", "#0c0c0c", "#0a0f0e", "#100b0b"][v % 4];
  ctx.fillRect(0, 0, w, h);
  const rnd = mulberry32(500 + v);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 12; i++) {
    const px = rnd();
    const py = rnd();
    const sp = 0.05 + rnd() * 0.08;
    const sz = w * (0.6 + rnd() * 0.9);
    const color = tints[i % 3];
    const x = w * (px + 0.25 * Math.sin(t * sp + i)) - sz / 2;
    const y = h * (((py - t * sp * 0.3) % 1.4 + 1.4) % 1.4 - 0.2) - sz / 2;
    ctx.globalAlpha = 0.12 + 0.06 * Math.sin(t * 0.5 + i);
    ctx.drawImage(softSprite(color, 0.02) as CanvasImageSource, x, y, sz, sz * 1.3);
  }
  ctx.restore();
  drawGrain(ctx, w, h, Math.floor(t * 24), 0.12);
};

const concrete: Gen = (ctx, w, h, t, v) => {
  const base = ["#8d8f93", "#9b968e", "#7f858c", "#a4a29d"][v % 4];
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const rnd = mulberry32(42 + v);
  const layers = 3;
  for (let l = 0; l < layers; l++) {
    const depth = (l + 1) / layers;
    const speed = (0.02 + depth * 0.05) * (v % 2 ? 1 : -1);
    const shade = Math.round(70 + l * 40 + rnd() * 20);
    const count = 4 + l * 2;
    for (let i = 0; i < count; i++) {
      const bw = w * (0.18 + rnd() * 0.3) * depth;
      const bh = h * (0.3 + rnd() * 0.6);
      const x0 = rnd() * 1.6;
      const x = ((((x0 + t * speed) % 1.6) + 1.6) % 1.6) * w - bw * 0.6;
      const y = h - bh * (0.6 + 0.4 * depth);
      const g = ctx.createLinearGradient(x, 0, x + bw, 0);
      g.addColorStop(0, `rgb(${shade + 20},${shade + 20},${shade + 22})`);
      g.addColorStop(1, `rgb(${shade - 25},${shade - 25},${shade - 22})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, bw, bh * 2);
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      for (let k = 1; k < 6; k++) ctx.fillRect(x, y + (bh * k) / 6, bw, Math.max(1, h * 0.002));
    }
  }
  // Light sweep.
  const sweep = (((t * 0.08 + v * 0.2) % 1.5) - 0.25) * w * 2;
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  const lg = ctx.createLinearGradient(sweep - w * 0.5, 0, sweep + w * 0.5, h * 0.3);
  lg.addColorStop(0, "rgba(255,255,255,0)");
  lg.addColorStop(0.5, "rgba(255,250,235,0.85)");
  lg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  drawGrain(ctx, w, h, Math.floor(t * 24), 0.18);
};

// TV static: snow, rolling bars, occasional colour bars or a blue screen underneath.
const tvStatic: Gen = (ctx, w, h, t, v) => {
  const frame = Math.floor(t * 24);
  const r = mulberry32(frame * 131 + v * 7);
  const mode = v % 4;
  if (mode === 1) {
    const bars = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
    bars.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect((i * w) / bars.length, 0, w / bars.length + 1, h);
    });
  } else {
    ctx.fillStyle = mode === 2 ? "#1d3fd1" : "#5a5a5a";
    ctx.fillRect(0, 0, w, h);
  }
  const p = noisePattern(ctx);
  if (p) {
    const s = Math.max(1, w / 360) * (1 + (v % 3) * 0.4);
    ctx.save();
    ctx.globalAlpha = mode === 0 || mode === 3 ? 1 : 0.55;
    ctx.globalCompositeOperation = mode === 0 || mode === 3 ? "source-over" : "overlay";
    ctx.translate(-Math.floor(r() * 256) * s, -Math.floor(r() * 256) * s);
    ctx.scale(s, s);
    ctx.fillStyle = p;
    ctx.fillRect(0, 0, w / s + 512, h / s + 512);
    ctx.restore();
  }
  // Rolling hum bar and tearing lines.
  const bar = ((t * (0.18 + (v % 3) * 0.07)) % 1.3) * h - h * 0.15;
  const g = ctx.createLinearGradient(0, bar, 0, bar + h * 0.18);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.5, "rgba(0,0,0,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, bar, w, h * 0.18);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 4; i++) if (r() < 0.5) ctx.fillRect(0, r() * h, w, Math.max(1, h * 0.002 * (1 + r() * 3)));
  if (mode === 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.04 + 0.04 * Math.sin(t * 9)})`;
    ctx.fillRect(0, 0, w, h);
  }
};

// Handheld home video: a backyard / street at golden hour with silhouettes and camera wobble.
const camcorder: Gen = (ctx, w, h, t, v) => {
  const skies = [
    ["#f7b267", "#f79d65", "#f4845f"],
    ["#9fc5e8", "#d5e6f3", "#f4efe6"],
    ["#f6d6ad", "#e6a57e", "#b5838d"],
    ["#ffd1a1", "#ff9f80", "#6d597a"],
  ][v % 4];
  const dx = (Math.sin(t * 1.7 + v) * 0.6 + Math.sin(t * 4.3 + v * 2) * 0.25) * w * 0.012;
  const dy = (Math.cos(t * 1.3 + v) * 0.6 + Math.sin(t * 5.1) * 0.2) * h * 0.006;
  ctx.save();
  ctx.translate(w / 2 + dx, h / 2 + dy);
  ctx.rotate(Math.sin(t * 0.9 + v) * 0.012);
  ctx.scale(1.06, 1.06);
  ctx.translate(-w / 2, -h / 2);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
  sky.addColorStop(0, skies[2]);
  sky.addColorStop(0.6, skies[1]);
  sky.addColorStop(1, skies[0]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const sunX = w * (0.3 + 0.4 * ((v * 0.37) % 1));
  const sunY = h * 0.52;
  const s = w * 0.9;
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.8;
  ctx.drawImage(softSprite("#fff2cc", 0.12) as CanvasImageSource, sunX - s / 2, sunY - s / 2, s, s);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  // Silhouettes: roofs, poles and round trees.
  const rnd = mulberry32(77 + v);
  const ground = h * 0.62;
  ctx.fillStyle = "#1b1512";
  for (let x = -w * 0.1; x < w * 1.1; ) {
    const bw = w * (0.12 + rnd() * 0.22);
    const bh = h * (0.05 + rnd() * 0.12);
    const kind = rnd();
    if (kind < 0.45) {
      ctx.fillRect(x, ground - bh, bw, bh + 2);
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.05, ground - bh);
      ctx.lineTo(x + bw / 2, ground - bh - bh * 0.6);
      ctx.lineTo(x + bw * 1.05, ground - bh);
      ctx.fill();
    } else if (kind < 0.85) {
      const r = bw * 0.45;
      ctx.beginPath();
      ctx.arc(x + bw / 2, ground - r * 1.1, r, 0, Math.PI * 2);
      ctx.arc(x + bw * 0.25, ground - r * 0.7, r * 0.7, 0, Math.PI * 2);
      ctx.arc(x + bw * 0.75, ground - r * 0.7, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(x + bw / 2, ground - h * 0.25, Math.max(2, w * 0.008), h * 0.25);
    }
    x += bw * (0.8 + rnd() * 0.5);
  }
  ctx.fillRect(-w * 0.1, ground, w * 1.2, h);
  ctx.strokeStyle = "rgba(27,21,18,0.9)";
  ctx.lineWidth = Math.max(1, w / 500);
  ctx.beginPath();
  ctx.moveTo(-w * 0.1, h * 0.3);
  ctx.quadraticCurveTo(w * 0.5, h * 0.36, w * 1.1, h * 0.28);
  ctx.stroke();
  ctx.restore();
  // Cheap CCD: lifted blacks, a little bloom and noise.
  ctx.fillStyle = "rgba(60,50,70,0.18)";
  ctx.fillRect(0, 0, w, h);
  drawGrain(ctx, w, h, Math.floor(t * 30), 0.22);
};

// Twinkling glitter and soft bokeh.
const glitter: Gen = (ctx, w, h, t, v) => {
  const pal = [
    ["#1a0614", "#3b0a2e", "#ff8fd8", "#ffd6f2"],
    ["#120d03", "#2d2108", "#ffd36b", "#fff3c4"],
    ["#060a1a", "#121f45", "#9fc0ff", "#e7f0ff"],
    ["#150818", "#2c0f3a", "#d59bff", "#ffe9ff"],
  ][v % 4];
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, pal[0]);
  bg.addColorStop(1, pal[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const rnd = mulberry32(900 + v);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 14; i++) {
    const s = w * (0.15 + rnd() * 0.35);
    const x = rnd() * w + Math.sin(t * 0.3 + i) * w * 0.05;
    const y = ((rnd() + t * 0.02 * (1 + rnd())) % 1.2) * h - h * 0.1;
    ctx.globalAlpha = 0.12 + 0.08 * Math.sin(t + i);
    ctx.drawImage(softSprite(pal[2], 0.55) as CanvasImageSource, x - s / 2, y - s / 2, s, s);
  }
  const unit = w / 540;
  for (let i = 0; i < 110; i++) {
    const x = rnd() * w + Math.sin(t * 0.7 + i) * 6 * unit;
    const y = ((rnd() + t * (0.015 + rnd() * 0.03)) % 1.05) * h;
    const tw = Math.pow(Math.max(0, Math.sin(t * (2 + rnd() * 4) + rnd() * 10)), 6);
    if (tw < 0.05) continue;
    const len = (3 + rnd() * 9) * unit * tw;
    ctx.globalAlpha = tw;
    ctx.fillStyle = i % 3 ? pal[3] : pal[2];
    ctx.fillRect(x - len, y - 0.6 * unit, len * 2, 1.2 * unit);
    ctx.fillRect(x - 0.6 * unit, y - len, 1.2 * unit, len * 2);
    const g = len * 1.6;
    ctx.drawImage(softSprite(pal[3], 0.2) as CanvasImageSource, x - g / 2, y - g / 2, g, g);
  }
  ctx.restore();
};

// Retro-future wireframe tunnel with floating cubes.
const cyberspace: Gen = (ctx, w, h, t, v) => {
  const pal = [
    ["#00f0ff", "#ff2bd6"],
    ["#39ff14", "#00b3ff"],
    ["#ffb000", "#ff3860"],
    ["#b388ff", "#00ffd5"],
  ][v % 4];
  ctx.fillStyle = "#02040c";
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2 + Math.sin(t * 0.4 + v) * w * 0.06;
  const cy = h * 0.45 + Math.cos(t * 0.3) * h * 0.03;
  ctx.save();
  ctx.lineWidth = Math.max(1, w / 420);
  const rings = 12;
  const speed = 0.5 + (v % 3) * 0.2;
  for (let i = 0; i < rings; i++) {
    const z = ((i - t * speed) % rings + rings) % rings + 0.4;
    const s = 1 / z;
    const rw = w * 1.2 * s;
    const rh = h * 0.9 * s;
    ctx.strokeStyle = i % 2 ? pal[0] : pal[1];
    ctx.globalAlpha = Math.min(1, 1.4 / z);
    ctx.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh);
  }
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = pal[0];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + sx * w * 1.5, cy + sy * h * 1.1);
    ctx.stroke();
  }
  // Wireframe cubes.
  const rnd = mulberry32(300 + v);
  ctx.globalAlpha = 0.9;
  for (let k = 0; k < 3; k++) {
    const px = w * (0.2 + rnd() * 0.6) + Math.sin(t * 0.5 + k) * w * 0.08;
    const py = h * (0.25 + rnd() * 0.5) + Math.cos(t * 0.4 + k) * h * 0.05;
    const size = w * (0.07 + rnd() * 0.08);
    const a = t * (0.6 + k * 0.3);
    const b = t * (0.4 + k * 0.2);
    const pts = [];
    for (let i = 0; i < 8; i++) {
      let x = i & 1 ? 1 : -1;
      let y = i & 2 ? 1 : -1;
      let z = i & 4 ? 1 : -1;
      [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
      [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)];
      const p = 3 / (z + 4);
      pts.push([px + x * size * p, py + y * size * p]);
    }
    ctx.strokeStyle = pal[k % 2];
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      for (const bit of [1, 2, 4]) {
        const j = i | bit;
        if (j === i) continue;
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[j][0], pts[j][1]);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.35;
  const s = w * 0.8;
  ctx.drawImage(softSprite(pal[1], 0.05) as CanvasImageSource, cx - s / 2, cy - s / 2, s, s);
  ctx.restore();
};

// Endless fluorescent hallway, slowly walking forward.
const liminal: Gen = (ctx, w, h, t, v) => {
  const pal = [
    { wall: [205, 191, 134], floor: [139, 125, 82], ceil: [217, 211, 176] },
    { wall: [196, 205, 200], floor: [112, 118, 120], ceil: [228, 230, 226] },
    { wall: [214, 178, 170], floor: [120, 84, 80], ceil: [232, 214, 205] },
    { wall: [170, 190, 214], floor: [70, 82, 110], ceil: [214, 224, 236] },
  ][v % 4];
  const rgb = (c: number[], k: number) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;
  const vx = w / 2 + Math.sin(t * 0.5) * w * 0.01;
  const vy = h * 0.46 + Math.sin(t * 2.2) * h * 0.003;
  const W0 = w * 0.62;
  const T0 = h * 0.36;
  const B0 = h * 0.58;
  const far = 14;
  const near = 0.55;
  const at = (z: number) => ({ l: vx - W0 / z, r: vx + W0 / z, t: vy - T0 / z, b: vy + B0 / z });
  const n = at(near);
  const f = at(far);
  const quad = (pts: number[][], fill: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const lin = (x0: number, y0: number, x1: number, y1: number, c: number[]) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, rgb(c, 1));
    g.addColorStop(1, rgb(c, 0.35));
    return g;
  };
  ctx.fillStyle = rgb(pal.wall, 0.3);
  ctx.fillRect(0, 0, w, h);
  quad([[n.l, n.t], [n.r, n.t], [f.r, f.t], [f.l, f.t]], lin(0, n.t, 0, f.t, pal.ceil));
  quad([[n.l, n.b], [n.r, n.b], [f.r, f.b], [f.l, f.b]], lin(0, n.b, 0, f.b, pal.floor));
  quad([[n.l, n.t], [f.l, f.t], [f.l, f.b], [n.l, n.b]], lin(n.l, 0, f.l, 0, pal.wall));
  quad([[n.r, n.t], [f.r, f.t], [f.r, f.b], [n.r, n.b]], lin(n.r, 0, f.r, 0, pal.wall));
  ctx.fillStyle = rgb(pal.wall, 0.25);
  ctx.fillRect(f.l, f.t, f.r - f.l, f.b - f.t);
  const speed = 0.35 + (v % 3) * 0.1;
  const flicker = mulberry32(Math.floor(t * 12) + v)() < 0.04 ? 0.5 : 1;
  for (let k = 0; k < 7; k++) {
    const z = ((k * 2 - t * speed) % 14 + 14) % 14 + 0.7;
    const a = at(z);
    const b = at(z + 0.45);
    const lw = 0.28;
    quad(
      [
        [vx - (W0 * lw) / z, a.t],
        [vx + (W0 * lw) / z, a.t],
        [vx + (W0 * lw) / (z + 0.45), b.t],
        [vx - (W0 * lw) / (z + 0.45), b.t],
      ],
      `rgba(255,252,225,${Math.min(1, 2 / z) * flicker})`,
    );
    // Doors on alternating walls.
    const d0 = at(z + 0.9);
    const d1 = at(z + 1.5);
    const left = k % 2 === 0;
    const x0 = left ? d0.l : d0.r;
    const x1 = left ? d1.l : d1.r;
    const top0 = d0.b - (d0.b - d0.t) * 0.68;
    const top1 = d1.b - (d1.b - d1.t) * 0.68;
    quad(
      [
        [x0, top0],
        [x1, top1],
        [x1, d1.b],
        [x0, d0.b],
      ],
      rgb(pal.floor, 0.55 + 0.4 / z),
    );
  }
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.25;
  const s = w * 0.9;
  ctx.drawImage(softSprite("#fffbe6", 0.1) as CanvasImageSource, vx - s / 2, vy - s / 2, s, s);
  ctx.restore();
  drawGrain(ctx, w, h, Math.floor(t * 24), 0.12);
};

// Dreamy meadow: pastel sky, drifting clouds, swaying grass and flowers.
const meadow: Gen = (ctx, w, h, t, v) => {
  const skies = [
    ["#a8d8ff", "#fde2f3"],
    ["#ffd1dc", "#fff6d6"],
    ["#c9e7ff", "#e9fff2"],
    ["#ffcf9e", "#ffe9c7"],
  ][v % 4];
  const greens = [
    ["#8fcf72", "#5ea54c", "#3d7a34"],
    ["#a6d48a", "#76b35e", "#4f8a3f"],
    ["#9bd6a0", "#62ad73", "#3e7f52"],
    ["#c2c96b", "#8fa04a", "#5c6e2f"],
  ][v % 4];
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, skies[0]);
  sky.addColorStop(1, skies[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const rnd = mulberry32(600 + v);
  ctx.save();
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 6; i++) {
    const cw = w * (0.5 + rnd() * 0.5);
    const x = ((rnd() + t * 0.01 * (1 + rnd())) % 1.6) * w * 1.2 - cw * 0.6;
    const y = h * (0.05 + rnd() * 0.3);
    ctx.drawImage(softSprite("#ffffff", 0.3) as CanvasImageSource, x, y, cw, cw * 0.35);
  }
  ctx.restore();
  const hill = (base: number, amp: number, freq: number, phase: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 30) ctx.lineTo(x, base + Math.sin(x * freq + phase) * amp);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  hill(h * 0.58, h * 0.025, 4 / w, v, greens[0]);
  hill(h * 0.66, h * 0.03, 3 / w, v + 2, greens[1]);
  hill(h * 0.78, h * 0.02, 5 / w, v + 4, greens[2]);
  ctx.save();
  ctx.lineCap = "round";
  const unit = w / 540;
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w;
    const base = h * (0.8 + rnd() * 0.22);
    const len = h * (0.06 + rnd() * 0.1);
    const sway = Math.sin(t * 1.4 + x * 0.02 + i) * len * 0.25;
    ctx.strokeStyle = greens[i % 3];
    ctx.lineWidth = (2 + rnd() * 2) * unit;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + sway * 0.3, base - len * 0.6, x + sway, base - len);
    ctx.stroke();
    if (i % 5 === 0) {
      ctx.fillStyle = ["#fff7fb", "#ffd23f", "#ff8fab", "#c8b6ff"][i % 4];
      ctx.beginPath();
      ctx.arc(x + sway, base - len, 4 * unit, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.4;
  const s = w * 1.3;
  ctx.drawImage(softSprite("#fff4d6", 0.05) as CanvasImageSource, w * 0.75 - s / 2, h * 0.1 - s / 2, s, s);
  ctx.restore();
};

export const PROCEDURAL_COLLECTIONS = [
  { id: "night-drive", name: "Night Drive", blurb: "City lights through a windshield", gen: nightDrive },
  { id: "grain-film", name: "Grain Film", blurb: "Warm, noisy film gradients", gen: grainFilm },
  { id: "neon", name: "Neon", blurb: "Glowing shapes on a dark grid", gen: neon },
  { id: "ocean", name: "Ocean", blurb: "Horizons, waves and glints", gen: ocean },
  { id: "smoke", name: "Smoke", blurb: "Slow drifting haze", gen: smoke },
  { id: "concrete", name: "Concrete", blurb: "Brutalist blocks, moving light", gen: concrete },
  { id: "static", name: "Static", blurb: "Distorted", gen: tvStatic },
  { id: "camcorder", name: "Camcorder", blurb: "Candid", gen: camcorder },
  { id: "glitter", name: "Glitter", blurb: "Nostalgic", gen: glitter },
  { id: "cyberspace", name: "Cyberspace", blurb: "Retro-future", gen: cyberspace },
  { id: "liminal", name: "Liminal", blurb: "Surreal", gen: liminal },
  { id: "meadow", name: "Meadow", blurb: "Dreamy", gen: meadow },
] as const;

export const VARIANTS_PER_COLLECTION = 8;

export function parseProceduralId(id: string): { gen: Gen; variant: number } | null {
  if (!id.startsWith("proc:")) return null;
  const [, name, v] = id.split(":");
  const c = PROCEDURAL_COLLECTIONS.find((x) => x.id === name);
  if (!c) return null;
  return { gen: c.gen, variant: Number(v) || 0 };
}

// Draw a procedural clip in the local box (0,0,w,h).
export function drawProcedural(ctx: Ctx, id: string, t: number, w: number, h: number) {
  const p = parseProceduralId(id) ?? { gen: nightDrive, variant: 0 };
  p.gen(ctx, w, h, t, p.variant);
}
