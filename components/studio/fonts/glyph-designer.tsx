"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BASELINE, buildGlyph, EM, GLYPH_SET, GlyphFont, readMeta, serializeFont, type Stroke } from "@/lib/studio/fonts/glyph";
import { api } from "@/lib/studio/repo";
import { fitCanvas } from "../hooks";
import { Button, Card, cx, Eyebrow, Icon, Notice, Spinner } from "../ui";

export type EditableFont = { id: string; name: string; glyphs: Record<string, string> | null };

const GUIDES = [
  { y: 180, label: "cap" },
  { y: 400, label: "x-height" },
  { y: BASELINE, label: "baseline" },
  { y: 950, label: "descender" },
];

const fallbackText = {
  measure: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, text: string, size: number) => {
    ctx.font = `700 ${size}px sans-serif`;
    return ctx.measureText(text).width;
  },
  fill: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, text: string, x: number, y: number, size: number) => {
    ctx.font = `700 ${size}px sans-serif`;
    ctx.fillText(text, x, y);
  },
  stroke: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, text: string, x: number, y: number, size: number) => {
    ctx.font = `700 ${size}px sans-serif`;
    ctx.strokeText(text, x, y);
  },
};

export function GlyphDesigner({ initial, onSaved, onCancel }: { initial?: EditableFont; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? "My handwriting");
  const [strokes, setStrokes] = useState<Record<string, Stroke[]>>(() => readMeta(initial?.glyphs).strokes);
  const [char, setChar] = useState("A");
  const [width, setWidth] = useState(70);
  const [preview, setPreview] = useState("Make music. Not content!");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const previewCanvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<number[] | null>(null);
  const smooth = useRef<[number, number] | null>(null);

  const built = useMemo(() => {
    const out: Record<string, NonNullable<ReturnType<typeof buildGlyph>>> = {};
    for (const [ch, s] of Object.entries(strokes)) {
      const g = buildGlyph(s);
      if (g) out[ch] = g;
    }
    return out;
  }, [strokes]);
  const glyphs = useMemo(() => serializeFont(built), [built]);
  const count = Object.keys(built).length;

  const draw = () => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const { w } = fitCanvas(c, 1000);
    const k = w / EM;
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = "#f4f5f7";
    ctx.fillRect(0, 0, w, w);
    ctx.font = `${11 * (w / 500)}px Inter, sans-serif`;
    for (const g of GUIDES) {
      ctx.fillStyle = g.label === "baseline" ? "#787f8a" : "#cfd3da";
      ctx.fillRect(0, g.y * k, w, g.label === "baseline" ? 2 : 1);
      ctx.fillStyle = "#9ea6b4";
      ctx.fillText(g.label, 6 * (w / 500), g.y * k - 4);
    }
    // Ghost of the reference letter.
    ctx.fillStyle = "rgba(25,26,30,0.06)";
    ctx.font = `700 ${620 * k}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(char, w / 2, BASELINE * k);
    ctx.textAlign = "left";
    ctx.strokeStyle = "#191a1e";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const all = [...(strokes[char] ?? []), ...(current.current ? [{ w: width, p: current.current }] : [])];
    for (const s of all) {
      ctx.lineWidth = s.w * k;
      ctx.beginPath();
      for (let i = 0; i + 1 < s.p.length; i += 2) {
        if (i === 0) ctx.moveTo(s.p[0] * k, s.p[1] * k);
        else ctx.lineTo(s.p[i] * k, s.p[i + 1] * k);
      }
      if (s.p.length === 2) ctx.lineTo(s.p[0] * k + 0.01, s.p[1] * k);
      ctx.stroke();
    }
  };

  useEffect(draw);

  useEffect(() => {
    const c = previewCanvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const { w, h } = fitCanvas(c, 1600);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#191a1e";
    ctx.fillRect(0, 0, w, h);
    const font = new GlyphFont(glyphs, fallbackText);
    let size = h * 0.42;
    const tw = font.measure(ctx, preview, size);
    if (tw > w * 0.92) size *= (w * 0.92) / tw;
    ctx.fillStyle = "#ffffff";
    font.fill(ctx, preview, (w - font.measure(ctx, preview, size)) / 2, h / 2 + size * 0.3, size);
  }, [glyphs, preview]);

  // Type a character to jump to it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setStrokes((s) => ({ ...s, [char]: (s[char] ?? []).slice(0, -1) }));
      } else if (e.key.length === 1 && GLYPH_SET.includes(e.key)) setChar(e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [char]);

  const toUnits = (e: React.PointerEvent): [number, number] => {
    const rect = canvas.current!.getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * EM, ((e.clientY - rect.top) / rect.height) * EM];
  };

  const onDown = (e: React.PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    const p = toUnits(e);
    smooth.current = p;
    current.current = [Math.round(p[0]), Math.round(p[1])];
    draw();
  };
  const onMove = (e: React.PointerEvent) => {
    if (!current.current || !smooth.current) return;
    // Lazy-brush smoothing.
    const [x, y] = toUnits(e);
    const s = smooth.current;
    s[0] += (x - s[0]) * 0.45;
    s[1] += (y - s[1]) * 0.45;
    const pts = current.current;
    const lx = pts[pts.length - 2];
    const ly = pts[pts.length - 1];
    if (Math.hypot(s[0] - lx, s[1] - ly) > 4) pts.push(Math.round(s[0]), Math.round(s[1]));
    draw();
  };
  const onUp = () => {
    const pts = current.current;
    current.current = null;
    smooth.current = null;
    if (pts?.length) setStrokes((s) => ({ ...s, [char]: [...(s[char] ?? []), { w: width, p: pts }] }));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (!count) throw new Error("Draw at least one glyph first.");
      if (initial) await api(`/api/fonts/${initial.id}`, { method: "PATCH", json: { name, glyphs } });
      else await api("/api/fonts", { method: "POST", json: { name, glyphs } });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the font.");
      setSaving(false);
    }
  };

  const idx = GLYPH_SET.indexOf(char);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            className="min-w-0 flex-1 bg-transparent text-xl font-semibold tracking-tight text-ink outline-none"
            aria-label="Font name"
          />
          <span className="text-xs text-muted">{count}/{GLYPH_SET.length} glyphs</span>
        </div>
        <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
          {GLYPH_SET.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChar(ch)}
              className={cx(
                "relative flex aspect-square items-center justify-center rounded-lg border text-[11px] transition",
                ch === char ? "border-ink bg-ink text-white" : built[ch] ? "border-line/40 bg-card" : "border-line/30 bg-card-3 text-muted",
              )}
            >
              {built[ch] ? (
                <svg viewBox="0 0 1000 1000" className="h-full w-full p-1">
                  <path d={built[ch].path} fill="currentColor" />
                </svg>
              ) : (
                ch
              )}
            </button>
          ))}
        </div>
        <div className="mt-5">
          <Eyebrow>Preview</Eyebrow>
          <input
            value={preview}
            onChange={(e) => setPreview(e.target.value)}
            className="mt-2 w-full rounded-xl border border-line/40 bg-card-3 px-3 py-2 text-sm outline-none focus:border-line"
          />
          <canvas ref={previewCanvas} className="mt-3 block h-28 w-full rounded-2xl" />
        </div>
        {error && (
          <Notice tone="error" className="mt-4">
            {error}
          </Notice>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving && <Spinner className="h-3 w-3" />} Save font
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setChar(GLYPH_SET[(idx - 1 + GLYPH_SET.length) % GLYPH_SET.length])} aria-label="Previous glyph">
              <Icon name="back" />
            </Button>
            <span className="w-10 text-center text-2xl font-semibold text-ink">{char}</span>
            <Button size="sm" variant="ghost" onClick={() => setChar(GLYPH_SET[(idx + 1) % GLYPH_SET.length])} aria-label="Next glyph">
              <Icon name="back" className="rotate-180" />
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-muted">
              Brush
              <input type="range" min={20} max={160} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-24 accent-[#191a1e]" />
            </label>
            <Button size="sm" variant="ghost" onClick={() => setStrokes((s) => ({ ...s, [char]: (s[char] ?? []).slice(0, -1) }))} aria-label="Undo stroke">
              <Icon name="undo" />
            </Button>
            <Button
              size="sm"
              onClick={() =>
                setStrokes((s) => {
                  const n = { ...s };
                  delete n[char];
                  return n;
                })
              }
            >
              Clear
            </Button>
          </div>
        </div>
        <canvas
          ref={canvas}
          className="block aspect-square w-full touch-none cursor-crosshair rounded-2xl"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
        <p className="mt-3 text-xs text-muted">
          Draw with a mouse, trackpad or pen. Sit letters on the baseline; descenders (g, j, p, q, y) go below it. Type a key to jump to that glyph.
        </p>
        <Button
          size="sm"
          variant="ghost"
          className="mt-2"
          onClick={() => setChar(GLYPH_SET[(idx + 1) % GLYPH_SET.length])}
        >
          Next glyph →
        </Button>
      </Card>
    </div>
  );
}
