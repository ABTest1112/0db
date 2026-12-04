// Handmade caption fonts: each glyph is SVG path data (filled outlines) in a 1000-unit em box, y-down.
// glyphs["__meta"] holds JSON metadata (baseline, advances and the editable strokes).

export const EM = 1000;
export const BASELINE = 780;
export const META_KEY = "__meta";
export const SPACE_ADVANCE = 280;

export const GLYPH_SET = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  ..."abcdefghijklmnopqrstuvwxyz",
  ..."0123456789",
  ...".,!?'\"-&",
];

export type Stroke = { w: number; p: number[] }; // flattened [x0,y0,x1,y1,...]
export type GlyphMeta = {
  v: 1;
  baseline: number;
  advances: Record<string, number>;
  strokes: Record<string, Stroke[]>;
};

export function emptyMeta(): GlyphMeta {
  return { v: 1, baseline: BASELINE, advances: {}, strokes: {} };
}

export function readMeta(glyphs: Record<string, string> | null | undefined): GlyphMeta {
  try {
    const m = glyphs?.[META_KEY] ? (JSON.parse(glyphs[META_KEY]) as GlyphMeta) : null;
    if (m && m.v === 1) return { ...emptyMeta(), ...m };
  } catch {}
  return emptyMeta();
}

const r1 = (x: number) => Math.round(x * 10) / 10;

function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let maxD = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

function circle(cx: number, cy: number, r: number) {
  // sweep-flag 1 = clockwise on screen, matching the quads below (non-zero fill → union).
  return `M${r1(cx - r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(cx + r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(cx - r)} ${r1(cy)}Z`;
}

export function strokeToPath(s: Stroke): string {
  const raw: [number, number][] = [];
  for (let i = 0; i + 1 < s.p.length; i += 2) raw.push([s.p[i], s.p[i + 1]]);
  const pts = simplify(raw, 2.5);
  const r = s.w / 2;
  let d = "";
  for (const [x, y] of pts) d += circle(x, y, r);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.5) continue;
    const nx = (-(y1 - y0) / len) * r;
    const ny = ((x1 - x0) / len) * r;
    let q: [number, number][] = [
      [x0 + nx, y0 + ny],
      [x1 + nx, y1 + ny],
      [x1 - nx, y1 - ny],
      [x0 - nx, y0 - ny],
    ];
    let area = 0;
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = q[k];
      const [bx, by] = q[(k + 1) % 4];
      area += ax * by - bx * ay;
    }
    if (area < 0) q = q.reverse();
    d += `M${q.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z`;
  }
  return d;
}

// Normalise a glyph horizontally and compute its advance width.
export function buildGlyph(strokes: Stroke[]): { strokes: Stroke[]; path: string; advance: number } | null {
  if (!strokes.length) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const s of strokes) {
    for (let i = 0; i < s.p.length; i += 2) {
      minX = Math.min(minX, s.p[i] - s.w / 2);
      maxX = Math.max(maxX, s.p[i] + s.w / 2);
    }
  }
  const shift = 60 - minX;
  const moved = strokes.map((s) => ({ w: s.w, p: s.p.map((v, i) => r1(i % 2 === 0 ? v + shift : v)) }));
  return { strokes: moved, path: moved.map(strokeToPath).join(""), advance: Math.round(maxX - minX + 120) };
}

export function serializeFont(glyphs: Record<string, { strokes: Stroke[]; path: string; advance: number }>) {
  const meta = emptyMeta();
  const out: Record<string, string> = {};
  for (const [ch, g] of Object.entries(glyphs)) {
    out[ch] = g.path;
    meta.advances[ch] = g.advance;
    meta.strokes[ch] = g.strokes;
  }
  out[META_KEY] = JSON.stringify(meta);
  return out;
}

export function glyphCount(glyphs: Record<string, string> | null | undefined) {
  return glyphs ? Object.keys(glyphs).filter((k) => k !== META_KEY).length : 0;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type FallbackText = {
  measure(ctx: Ctx, text: string, size: number): number;
  fill(ctx: Ctx, text: string, x: number, y: number, size: number): void;
  stroke(ctx: Ctx, text: string, x: number, y: number, size: number): void;
};

// Draws handmade glyphs as Path2D with advance widths. Unknown characters fall back to a CSS font.
export class GlyphFont {
  private paths = new Map<string, Path2D>();
  private meta: GlyphMeta;
  constructor(
    private glyphs: Record<string, string>,
    private fallback: FallbackText,
  ) {
    this.meta = readMeta(glyphs);
  }

  private resolve(ch: string): string | null {
    if (this.glyphs[ch] && ch !== META_KEY) return ch;
    const up = ch.toUpperCase();
    if (this.glyphs[up]) return up;
    const low = ch.toLowerCase();
    if (this.glyphs[low]) return low;
    return null;
  }

  private path(ch: string): Path2D {
    let p = this.paths.get(ch);
    if (!p) {
      p = new Path2D(this.glyphs[ch]);
      this.paths.set(ch, p);
    }
    return p;
  }

  private advance(ctx: Ctx, ch: string, size: number): number {
    if (ch === " ") return (SPACE_ADVANCE * size) / EM;
    const g = this.resolve(ch);
    if (g) return ((this.meta.advances[g] ?? 600) * size) / EM;
    return this.fallback.measure(ctx, ch, size);
  }

  measure(ctx: Ctx, text: string, size: number): number {
    let w = 0;
    for (const ch of text) w += this.advance(ctx, ch, size);
    return w;
  }

  private draw(ctx: Ctx, text: string, x: number, y: number, size: number, mode: "fill" | "stroke") {
    const scale = size / EM;
    const lw = ctx.lineWidth;
    let cx = x;
    for (const ch of text) {
      const g = ch === " " ? null : this.resolve(ch);
      if (g) {
        ctx.save();
        ctx.translate(cx, y - this.meta.baseline * scale);
        ctx.scale(scale, scale);
        if (mode === "fill") ctx.fill(this.path(g));
        else {
          ctx.lineWidth = lw / scale;
          ctx.stroke(this.path(g));
        }
        ctx.restore();
      } else if (ch !== " ") {
        if (mode === "fill") this.fallback.fill(ctx, ch, cx, y, size);
        else this.fallback.stroke(ctx, ch, cx, y, size);
      }
      cx += this.advance(ctx, ch, size);
    }
  }

  fill(ctx: Ctx, text: string, x: number, y: number, size: number) {
    this.draw(ctx, text, x, y, size, "fill");
  }

  stroke(ctx: Ctx, text: string, x: number, y: number, size: number) {
    this.draw(ctx, text, x, y, size, "stroke");
  }
}
