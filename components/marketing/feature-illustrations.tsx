"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useMessages } from "@/lib/i18n/client";

const PACING = {
  smart: [4, 2, 2, 6, 2, 4, 4],
  steady: [4, 4, 4, 4, 4, 4],
  energy: [2, 1, 1, 2, 1, 1, 4, 2, 1, 1, 2, 2, 4],
} as const;
type Pacing = keyof typeof PACING;
const BEATS = 24;
const MAX_SEGMENTS = 13;
const SEG_COLORS = ["#191a1e", "#484b52", "#787f8a", "#9ea6b4"];

const WAVE = Array.from({ length: 72 }, (_, i) => {
  const v = Math.abs(Math.sin(i * 0.61) * Math.cos(i * 0.17)) * 0.75 + (i % 3 === 0 ? 0.25 : 0.1);
  return Math.round(Math.min(1, v) * 100);
});

export function BeatIllustration() {
  const m = useMessages("marketing").features;
  const [pacing, setPacing] = useState<Pacing>("smart");
  const lengths = PACING[pacing];
  const cuts = new Set<number>();
  lengths.reduce((acc, n) => {
    cuts.add(acc);
    return acc + n;
  }, 0);
  const segments = Array.from({ length: MAX_SEGMENTS }, (_, i) => lengths[i] ?? 0);

  return (
    <div className="flex h-full flex-col justify-between gap-4 p-5">
      <div className="relative h-16" dir="ltr">
        <div className="absolute inset-0 flex items-center gap-[2px]" aria-hidden>
          {WAVE.map((h, i) => (
            <span key={i} className="flex-1 rounded-full bg-ink/25" style={{ height: `${h}%` }} />
          ))}
        </div>
        <div className="absolute inset-0" aria-hidden>
          {Array.from({ length: BEATS }, (_, b) => (
            <span
              key={b}
              className={`absolute top-0 bottom-0 w-px transition-colors duration-300 ${cuts.has(b) ? "bg-ink" : "bg-ink/10"}`}
              style={{ left: `${(b / BEATS) * 100}%` }}
            >
              {cuts.has(b) && <span className="absolute -top-1 -left-[3px] size-[7px] rounded-full bg-ink" />}
            </span>
          ))}
          <span className="mk-playhead absolute top-[-6px] bottom-[-6px] w-[2px] rounded-full bg-[#ff4d3d]" style={{ "--len": "6s" } as CSSProperties} />
        </div>
      </div>
      <div className="flex h-9 overflow-hidden rounded-lg" dir="ltr" aria-hidden>
        {segments.map((n, i) => (
          <div
            key={i}
            className="h-full basis-0 transition-[flex-grow,padding] duration-500 ease-out"
            style={{ flexGrow: n, paddingRight: n ? 2 : 0 }}
          >
            <div
              className="h-full rounded-[5px]"
              style={{
                background: `linear-gradient(135deg, ${SEG_COLORS[i % 4]}, ${SEG_COLORS[(i + 1) % 4]})`,
                opacity: n ? 1 : 0,
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5" role="group" aria-label={m.pacingLabel}>
        {(Object.keys(PACING) as Pacing[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={pacing === p}
            onClick={() => setPacing(p)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              pacing === p ? "border-ink bg-ink text-white" : "border-line/50 bg-card text-ink hover:bg-card-2"
            }`}
          >
            {m.pacing[p]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LyricIllustration() {
  const lyrics = useMessages("marketing").features.lyrics;
  const total = lyrics.reduce((n, l) => n + l.words.length, 0);
  const starts = lyrics.map((_, i) => lyrics.slice(0, i).reduce((n, l) => n + l.words.length, 0));
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(6);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let id: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !id) id = setInterval(() => setPos((p) => (p + 1) % (total + 3)), 340);
      if (!entry.isIntersecting && id) {
        clearInterval(id);
        id = undefined;
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      if (id) clearInterval(id);
    };
  }, [total]);

  return (
    <div ref={ref} className="flex h-full flex-col justify-center gap-1.5 p-5" aria-hidden>
      {lyrics.map((line, li) => {
        const start = starts[li];
        const active = pos >= start && pos < start + line.words.length;
        return (
          <div
            key={line.t}
            className={`flex items-baseline gap-3 rounded-xl px-3 py-2 transition-colors duration-300 ${active ? "bg-card shadow-sm" : ""}`}
          >
            <span className="w-11 shrink-0 font-mono text-[10px] tabular-nums text-muted" dir="ltr">
              {line.t}
            </span>
            <span className="flex flex-wrap gap-x-1.5 text-[15px] font-semibold tracking-[-0.01em]">
              {line.words.map((w, j) => {
                const idx = start + j;
                return (
                  <span
                    key={j}
                    className={`rounded px-0.5 transition-colors duration-150 ${
                      idx === pos ? "bg-ink text-white" : idx < pos ? "text-ink" : "text-placeholder/60"
                    }`}
                  >
                    {w}
                  </span>
                );
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const GLYPHS: { ch: string; d: string }[] = [
  { ch: "B", d: "M32 15 L32 85 M32 15 C76 15 76 50 32 50 C82 50 82 85 32 85" },
  { ch: "c", d: "M70 48 C58 34 30 40 30 64 C30 88 58 92 70 78" },
  { ch: "D", d: "M30 15 L30 85 C88 85 88 15 30 15" },
  { ch: "e", d: "M30 64 L70 64 C70 40 30 40 30 64 C30 88 60 90 70 80" },
  { ch: "0", d: "M50 15 C20 15 20 85 50 85 C80 85 80 15 50 15 M36 70 L64 30" },
  { ch: "!", d: "M50 15 L50 64 M50 80 L50 84" },
];

export function GlyphIllustration() {
  return (
    <div className="grid h-full grid-cols-[1.3fr_1fr] gap-2 p-4" dir="ltr" aria-hidden>
      <div className="relative rounded-xl border border-line/40 bg-card">
        <span className="absolute inset-x-3 top-[28%] border-t border-dashed border-line/50" />
        <span className="absolute inset-x-3 top-[50%] border-t border-dashed border-line/40" />
        <span className="absolute inset-x-3 top-[78%] border-t border-line/60" />
        <svg viewBox="0 0 200 100" className="absolute inset-0 size-full p-3 text-ink" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength={1} className="mk-draw" d="M22 78 L55 20 L88 78 M36 56 L74 56" />
          <path
            pathLength={1}
            className="mk-draw"
            style={{ "--d": "700ms" } as CSSProperties}
            d="M168 52 C168 38 128 36 126 60 C124 84 166 86 168 64 M168 46 L168 78"
          />
        </svg>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {GLYPHS.map((g, i) => (
          <div key={g.ch} className="grid place-items-center rounded-lg border border-line/30 bg-card">
            <svg viewBox="0 0 100 100" className="size-[70%] text-ink" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
              <path pathLength={1} className="mk-draw" style={{ "--d": `${200 + i * 260}ms`, "--len": "4s" } as CSSProperties} d={g.d} />
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}
