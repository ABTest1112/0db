// Low-level canvas text painting shared by captions and hooks: letter spacing (native or manual),
// layered glow / shadow / outline / fill, blur that works without ctx.filter, rainbow fills.
import { graphemes } from "./text";

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

type Spacing = { letterSpacing?: string };

export function canSpace(ctx: Ctx2D): boolean {
  return typeof (ctx as unknown as Spacing).letterSpacing === "string";
}

function setSpacing(ctx: Ctx2D, px: number) {
  if (canSpace(ctx)) (ctx as unknown as Spacing).letterSpacing = `${px ? px.toFixed(2) : 0}px`;
}

function canFilter(ctx: Ctx2D): boolean {
  return typeof (ctx as { filter?: unknown }).filter === "string";
}

export type TextRun = { text: string; rtl: boolean; spacing: number };

// No native letterSpacing: space Latin by hand; RTL text is never split.
const manual = (ctx: Ctx2D, r: TextRun) => r.spacing !== 0 && !r.rtl && !canSpace(ctx);

export function measureRun(ctx: Ctx2D, r: TextRun): number {
  if (manual(ctx, r)) {
    const gs = graphemes(r.text);
    return gs.reduce((a, g) => a + ctx.measureText(g).width, 0) + r.spacing * gs.length;
  }
  setSpacing(ctx, r.spacing);
  return ctx.measureText(r.text).width;
}

function runOp(ctx: Ctx2D, op: "fill" | "stroke", r: TextRun, x: number, y: number) {
  if (manual(ctx, r)) {
    let cx = x;
    for (const g of graphemes(r.text)) {
      if (op === "fill") ctx.fillText(g, cx, y);
      else ctx.strokeText(g, cx, y);
      cx += ctx.measureText(g).width + r.spacing;
    }
    return;
  }
  setSpacing(ctx, r.spacing);
  if (op === "fill") ctx.fillText(r.text, x, y);
  else ctx.strokeText(r.text, x, y);
}

// Grapheme boxes (left offsets within the run) for per-letter animation of LTR words.
export function letterBoxes(ctx: Ctx2D, r: TextRun): { g: string; x: number; w: number }[] {
  const gs = graphemes(r.text);
  const out: { g: string; x: number; w: number }[] = [];
  if (manual(ctx, r)) {
    let x = 0;
    for (const g of gs) {
      const w = ctx.measureText(g).width;
      out.push({ g, x, w });
      x += w + r.spacing;
    }
    return out;
  }
  setSpacing(ctx, r.spacing);
  let prefix = "";
  let prev = 0;
  for (const g of gs) {
    prefix += g;
    const x1 = ctx.measureText(prefix).width;
    out.push({ g, x: prev, w: Math.max(0, x1 - prev - r.spacing) });
    prev = x1;
  }
  return out;
}

export function devScale(ctx: Ctx2D): number {
  const m = ctx.getTransform();
  return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
}

function devVector(ctx: Ctx2D, x: number, y: number): [number, number] {
  const m = ctx.getTransform();
  return [m.a * x + m.c * y, m.b * x + m.d * y];
}

function clearShadow(ctx: Ctx2D) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

export function roundRectPath(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function hueColor(h: number) {
  return `hsl(${((h % 360) + 360) % 360} 95% 62%)`;
}

function rainbow(ctx: Ctx2D, x0: number, x1: number, hue: number) {
  const g = ctx.createLinearGradient(x0, 0, Math.max(x0 + 1, x1), 0);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, hueColor(hue + i * 50));
  return g;
}

export type PaintStyle = {
  fill: string; // css colour, "rainbow" or "transparent"
  hue: number; // rainbow phase in degrees
  outline: number; // local px, 0 = none
  outlineColor: string;
  shadow: { dx: number; dy: number; blur: number; color: string } | null; // dx/dy/blur in local px
  glow: number; // local px blur radius, 0 = none
  glowColor: string;
  blur: number; // local px, 0 = none
};

// Paints one run at (x, middle baseline y) in the current transform; caller sets font/direction/alpha.
export function paintRun(ctx: Ctx2D, r: TextRun, x: number, y: number, w: number, p: PaintStyle) {
  const ds = devScale(ctx);
  const fillStyle = p.fill === "rainbow" ? rainbow(ctx, x, x + w, p.hue) : p.fill;
  const hasFill = p.fill !== "transparent";
  const body = (ox = 0) => {
    if (p.outline > 0) {
      ctx.lineWidth = p.outline * 2;
      ctx.strokeStyle = p.outlineColor;
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      runOp(ctx, "stroke", r, x + ox, y);
    }
    if (hasFill) {
      ctx.fillStyle = fillStyle;
      runOp(ctx, "fill", r, x + ox, y);
    }
  };

  let filtered = false;
  if (p.blur > 0.25) {
    if (canFilter(ctx)) {
      ctx.filter = `blur(${(p.blur * ds).toFixed(2)}px)`;
      filtered = true;
    } else {
      // Draw far off-canvas and let only the blurred shadow land in place.
      const L = (ctx.canvas.width + ctx.canvas.height) / ds + w * 2 + 100;
      const [ox, oy] = devVector(ctx, L, 0);
      ctx.shadowColor = p.fill === "rainbow" || !hasFill ? (hasFill ? "#ffffff" : p.outlineColor) : p.fill;
      ctx.shadowBlur = p.blur * ds;
      ctx.shadowOffsetX = ox;
      ctx.shadowOffsetY = oy;
      body(-L);
      clearShadow(ctx);
      return;
    }
  }
  if (p.glow > 0.25) {
    ctx.shadowColor = p.glowColor;
    ctx.shadowBlur = p.glow * ds;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    body();
    if (p.glow * ds > 8) body();
  }
  if (p.shadow) {
    ctx.shadowColor = p.shadow.color;
    ctx.shadowBlur = p.shadow.blur * ds;
    ctx.shadowOffsetX = p.shadow.dx * ds;
    ctx.shadowOffsetY = p.shadow.dy * ds;
    body();
  }
  clearShadow(ctx);
  body();
  if (filtered) ctx.filter = "none";
}
