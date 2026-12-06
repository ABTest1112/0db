"use client";

import { useMemo, useRef, type CSSProperties } from "react";
import { BrowserWindow } from "@/components/marketing/browser-window";
import { FakeVideo, makeBatch, useBeat } from "@/components/marketing/fake-video";
import { useMessages } from "@/lib/i18n/client";

const CLIPS = [
  { grow: 3, bg: "linear-gradient(135deg,#1c2a4a,#e0533d)" },
  { grow: 2, bg: "linear-gradient(135deg,#4b0f5a,#ff2bd6)" },
  { grow: 4, bg: "linear-gradient(135deg,#0d3b55,#57c7e3)", selected: true },
  { grow: 2, bg: "linear-gradient(135deg,#6e3219,#f2a65a)" },
  { grow: 3, bg: "linear-gradient(135deg,#353535,#cfcfcf)" },
  { grow: 2, bg: "linear-gradient(135deg,#5c0f12,#ff4d3d)" },
];

const WORDS = [
  { w: "say", l: 2, len: 6 },
  { w: "it", l: 9, len: 5 },
  { w: "back", l: 15, len: 9 },
  { w: "to", l: 26, len: 5 },
  { w: "me", l: 32, len: 6 },
  { w: "slow", l: 40, len: 12, active: true },
  { w: "the", l: 58, len: 6 },
  { w: "city", l: 65, len: 9 },
  { w: "sleeps", l: 76, len: 13 },
];

const WAVE = Array.from({ length: 90 }, (_, i) =>
  Math.round(20 + 80 * Math.abs(Math.sin(i * 0.47) * Math.cos(i * 0.13))),
);

function Control({ label, options, active }: { label: string; options: readonly string[]; active: number }) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted rtl:tracking-normal">{label}</p>
      <div className="flex flex-wrap gap-1">
        {options.map((o, i) => (
          <span
            key={o}
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
              i === active ? "border-ink bg-ink text-white" : "border-line/40 bg-card text-ink"
            }`}
          >
            {o}
          </span>
        ))}
      </div>
    </div>
  );
}

export function EditorMock() {
  const m = useMessages("marketing").editor.mock;
  const ref = useRef<HTMLDivElement>(null);
  const beat = useBeat(ref, 500);
  const spec = useMemo(() => ({ ...makeBatch(42, 1)[0], caption: "lower" as const, accent: "#ffffff", words: ["say it", "back to me", "slow", "the city", "sleeps"] }), []);

  return (
    <div ref={ref} aria-hidden>
      <BrowserWindow url="0db.studio/editor">
        <div className="grid grid-cols-[minmax(0,1fr)_132px] sm:grid-cols-[minmax(0,1fr)_170px]">
          <div className="grid place-items-center bg-card-2 p-4 sm:p-5">
            <FakeVideo spec={spec} beat={beat} className="w-[130px] shadow-lg sm:w-[160px]" />
          </div>
          <div className="space-y-4 border-s border-line/30 p-3 sm:p-4">
            <div>
              <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted rtl:tracking-normal">
                {m.look}
              </p>
              <div className="grid grid-cols-4 gap-1">
                {["#e0533d", "#ff2bd6", "#57c7e3", "#ffd35a"].map((c, i) => (
                  <span
                    key={c}
                    className={`aspect-square rounded-md ${i === 2 ? "ring-2 ring-ink ring-offset-1" : ""}`}
                    style={{ background: `linear-gradient(135deg,#111,${c})` }}
                  />
                ))}
              </div>
            </div>
            <Control label={m.caption} options={m.captionOptions} active={1} />
            <Control label={m.framing} options={m.framingOptions} active={0} />
            <div>
              <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted rtl:tracking-normal">
                {m.wordTiming}
              </p>
              <div className="flex items-center gap-1.5 text-[10px] tabular-nums text-ink" dir="ltr">
                <span className="rounded border border-line/40 bg-card-3 px-1.5 py-0.5">0:14.20</span>
                <span className="text-muted">→</span>
                <span className="rounded border border-line/40 bg-card-3 px-1.5 py-0.5">0:14.78</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-line/30 px-3 pb-4 pt-2 sm:px-4">
          <div className="mb-1.5 ps-12 text-[9px] tabular-nums text-muted">
            <div className="flex justify-between" dir="ltr">
              {["0:00", "0:04", "0:08", "0:12", "0:15"].map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </div>
          <div className="relative space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0 text-[9px] font-medium uppercase tracking-wider text-muted rtl:tracking-normal">
                {m.clips}
              </span>
              <div className="flex h-8 flex-1 gap-[2px]" dir="ltr">
                {CLIPS.map((c, i) => (
                  <span
                    key={i}
                    className={`rounded-[4px] ${c.selected ? "ring-2 ring-ink ring-offset-1" : ""}`}
                    style={{ flexGrow: c.grow, flexBasis: 0, background: c.bg }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0 text-[9px] font-medium uppercase tracking-wider text-muted rtl:tracking-normal">
                {m.words}
              </span>
              <div className="relative h-5 flex-1" dir="ltr">
                {WORDS.map((w) => (
                  <span
                    key={w.w + w.l}
                    className={`absolute top-0 grid h-full place-items-center overflow-hidden rounded-[4px] border text-[9px] font-semibold ${
                      w.active ? "border-ink bg-ink text-white" : "border-line/50 bg-card-3 text-ink"
                    }`}
                    style={{ left: `${w.l}%`, width: `${w.len}%` }}
                  >
                    {w.w}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0 text-[9px] font-medium uppercase tracking-wider text-muted rtl:tracking-normal">
                {m.audio}
              </span>
              <div className="flex h-6 flex-1 items-center gap-[1px]" dir="ltr">
                {WAVE.map((h, i) => (
                  <span key={i} className="flex-1 rounded-full bg-ink/30" style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>
            <div className="pointer-events-none absolute inset-y-[-4px] start-12 end-0" dir="ltr">
              <span
                className="mk-playhead absolute inset-y-0 w-[2px] -translate-x-1/2 rounded-full bg-[#ff4d3d]"
                style={{ "--len": "8s" } as CSSProperties}
              >
                <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-[#ff4d3d]" />
              </span>
            </div>
          </div>
        </div>
      </BrowserWindow>
    </div>
  );
}
