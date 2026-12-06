"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { ClipSource, VideoSpec } from "@/lib/studio/types";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { deleteCut, duration, moveBoundary, setClipStart, shuffleCut, splitCut } from "@/lib/studio/engine/edit";
import { randomSeed } from "@/lib/studio/prng";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { ClipThumb } from "../previews";
import { cx } from "../ui";
import { PillButton } from "./dialog";
import { BIcon } from "./icons";
import { clipColor, clock, useClockText } from "./player-hooks";

const fine = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${(Math.max(0, s) % 60).toFixed(1).padStart(4, "0")}`;

export function ScenesStrip({
  spec,
  player,
  pool,
  onLive,
  onEnd,
  onCommit,
}: {
  spec: VideoSpec;
  player: SegmentPlayer | null;
  pool: ClipSource[];
  onLive: (s: VideoSpec) => void;
  onEnd: () => void;
  onCommit: (s: VideoSpec) => void;
}) {
  const m = useMessages("batch").scenes;
  const D = duration(spec);
  const strip = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const order = spec.clips.map((c) => c.id);
  useClockText(player, timeRef, (t) => `${clock(t)} / ${clock(D)}`);

  useEffect(() => {
    if (!player) return;
    let raf = 0;
    const loop = () => {
      if (head.current) head.current.style.left = `${(Math.min(D, player.time()) / D) * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [player, D]);

  const timeAt = (clientX: number) => {
    const r = strip.current!.getBoundingClientRect();
    return Math.max(0, Math.min(D, ((clientX - r.left) / r.width) * D));
  };

  const dragSeam = (i: number, e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const base = spec;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => onLive(moveBoundary(base, i, timeAt(ev.clientX)));
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      onEnd();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const step = D <= 12 ? 1 : D <= 30 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= D + 0.001; t += 1) ticks.push(t);

  return (
    <section className="rounded-[24px] border border-line/50 bg-card p-4" aria-label={m.title}>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{m.title}</h3>
        <p className="min-w-0 flex-1 text-[11.5px] leading-snug text-muted">{m.hint}</p>
        <span ref={timeRef} className="font-mono text-xs tabular-nums text-ink-2" dir="ltr">
          {`${clock(0)} / ${clock(D)}`}
        </span>
      </div>
      <div dir="ltr" className="relative select-none">
        <div
          aria-label={m.ruler}
          role="presentation"
          className="relative mb-1 h-5 cursor-pointer"
          onClick={(e) => {
            if (!strip.current) return;
            player?.seek(timeAt(e.clientX));
          }}
        >
          {ticks.map((t) => (
            <span key={t} className="absolute bottom-0 flex flex-col items-center" style={{ left: `${(t / D) * 100}%` }}>
              {t % step === 0 && <span className="-translate-x-1/2 text-[9.5px] tabular-nums text-muted">{clock(t)}</span>}
              <span className={cx("w-px -translate-x-1/2 bg-line", t % step === 0 ? "h-2" : "h-1")} />
            </span>
          ))}
        </div>
        <div ref={strip} className="relative h-[84px]">
          {spec.cuts.map((c, i) => {
            const clip = spec.clips.find((x) => x.id === c.clipId);
            const color = clipColor(order, c.clipId);
            const left = (c.start / D) * 100;
            const width = ((c.end - c.start) / D) * 100;
            return (
              <div
                key={`${i}:${c.start}`}
                role="button"
                tabIndex={0}
                aria-label={fmt(m.scene, { n: i + 1, start: fine(c.start), end: fine(c.end) })}
                onClick={(e) => onCommit(splitCut(spec, i, timeAt(e.clientX)))}
                onKeyDown={(e) => {
                  if (e.key === "Delete" || e.key === "Backspace") onCommit(deleteCut(spec, i));
                  else if (e.key === "Enter") player?.seek(c.start);
                }}
                className="group/scene absolute inset-y-0 cursor-copy px-px outline-none"
                style={{ left: `${left}%`, width: `${width}%` }}
              >
                <div
                  className="relative h-full overflow-hidden rounded-[10px] border-2 bg-black group-focus-visible/scene:ring-2 group-focus-visible/scene:ring-ink"
                  style={{ borderColor: color }}
                >
                  {clip && <ClipThumb clip={clip} hoverPlay={false} className="pointer-events-none" />}
                  <div className="absolute inset-x-0 top-0 flex justify-center gap-1 p-1 opacity-0 transition group-hover/scene:opacity-100 group-focus-within/scene:opacity-100">
                    <SceneAction label={m.pickStart} onClick={() => setPicking(i)} icon="pin" />
                    <SceneAction label={m.shuffle} onClick={() => onCommit(shuffleCut(spec, i, randomSeed(), pool))} icon="shuffle" />
                    {spec.cuts.length > 1 && <SceneAction label={m.remove} onClick={() => onCommit(deleteCut(spec, i))} icon="x" />}
                  </div>
                </div>
                {picking === i && clip && (
                  <StartPicker
                    clip={clip}
                    offset={c.clipOffset}
                    onChange={(v) => onLive(setClipStart(spec, i, v))}
                    onDone={() => {
                      onEnd();
                      setPicking(null);
                    }}
                  />
                )}
              </div>
            );
          })}
          {spec.cuts.slice(0, -1).map((c, i) => (
            <button
              key={`seam:${i}`}
              type="button"
              aria-label={fmt(m.seam, { a: i + 1, b: i + 2 })}
              title={fmt(m.seam, { a: i + 1, b: i + 2 })}
              onPointerDown={(e) => dragSeam(i, e)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                const d = e.key === "ArrowLeft" ? -0.1 : e.key === "ArrowRight" ? 0.1 : 0;
                if (!d) return;
                e.preventDefault();
                onCommit(moveBoundary(spec, i, c.end + d));
              }}
              className="group/seam absolute inset-y-[-4px] z-10 w-3 -translate-x-1/2 cursor-ew-resize touch-none outline-none"
              style={{ left: `${(c.end / D) * 100}%` }}
            >
              <span className="mx-auto block h-full w-[3px] rounded-full bg-white shadow ring-1 ring-black/20 transition group-hover/seam:w-[5px] group-hover/seam:bg-ink group-focus-visible/seam:bg-ink" />
            </button>
          ))}
          <div ref={head} aria-hidden className="pointer-events-none absolute inset-y-[-8px] z-20 w-0.5 -translate-x-1/2 rounded-full bg-red-500" style={{ left: 0 }} />
        </div>
      </div>
    </section>
  );
}

function SceneAction({ label, onClick, icon }: { label: string; onClick: () => void; icon: "pin" | "shuffle" | "x" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/95 text-ink shadow-sm hover:bg-white"
    >
      <BIcon name={icon} className="h-3 w-3" />
    </button>
  );
}

function StartPicker({ clip, offset, onChange, onDone }: { clip: ClipSource; offset: number; onChange: (v: number) => void; onDone: () => void }) {
  const m = useMessages("batch").scenes;
  const ref = useRef<HTMLDivElement>(null);
  const max = clip.durationSec > 0 ? Math.max(0.1, clip.durationSec - 0.1) : 300;
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && done.current();
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={m.startTitle}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || e.key === "Enter") onDone();
      }}
      className="absolute bottom-full left-1/2 z-30 mb-2 w-60 -translate-x-1/2 cursor-default rounded-2xl border border-line/50 bg-card p-3 shadow-xl"
    >
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">{m.startTitle}</p>
      <input
        type="range"
        autoFocus
        min={0}
        max={max}
        step={0.05}
        value={Math.min(max, offset)}
        aria-label={m.startTitle}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-black"
      />
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[11px] tabular-nums text-muted">{fmt(m.startAt, { t: fine(offset), d: fine(max) })}</span>
        <PillButton variant="black" className="h-7 px-3 text-[10px]" onClick={onDone}>
          {m.done}
        </PillButton>
      </div>
    </div>
  );
}
