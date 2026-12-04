"use client";

import { useRef, useState } from "react";
import type { VideoSpec } from "@/lib/studio/types";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { moveBoundary, moveWord, snapToBeat, updateWord } from "@/lib/studio/engine/edit";
import { hashString } from "@/lib/studio/prng";
import { formatTime } from "@/lib/studio/audio/analyze";
import { fitCanvas, useElementWidth, useTick } from "../hooks";
import { cx } from "../ui";

export type Selection = { type: "cut"; index: number } | { type: "word"; li: number; wi: number } | null;

type Props = {
  spec: VideoSpec;
  player: SegmentPlayer | null;
  peaks: Float32Array | null;
  peakRate: number;
  zoom: number;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onLive: (spec: VideoSpec) => void;
  onCommit: (spec: VideoSpec, before: VideoSpec) => void;
};

const clipHue = (id: string) => hashString(id) % 360;

export function Timeline({ spec, player, peaks, peakRate, zoom, selection, onSelect, onLive, onCommit }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const viewW = useElementWidth(scroller);
  const D = Math.max(0.1, spec.segment.end - spec.segment.start);
  const width = Math.max(1, viewW * zoom);
  const pps = width / D;
  const wave = useRef<HTMLCanvasElement>(null);
  const playhead = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<{ li: number; wi: number } | null>(null);
  const [snapHint, setSnapHint] = useState<number | null>(null);

  useTick(() => {
    const t = player?.time() ?? 0;
    if (playhead.current) playhead.current.style.transform = `translateX(${t * pps}px)`;
    const c = wave.current;
    if (!c || !peaks) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 8000);
    if (c.dataset.key === `${w}:${h}:${spec.segment.start}:${(spec.beats ?? []).length}`) return;
    c.dataset.key = `${w}:${h}:${spec.segment.start}:${(spec.beats ?? []).length}`;
    ctx.clearRect(0, 0, w, h);
    const mid = h / 2;
    ctx.fillStyle = "#aab0bb";
    for (let x = 0; x < w; x += 2) {
      const t0 = spec.segment.start + (x / w) * D;
      const t1 = spec.segment.start + ((x + 2) / w) * D;
      let m = 0;
      for (let i = Math.floor(t0 * peakRate); i < Math.max(Math.floor(t0 * peakRate) + 1, Math.floor(t1 * peakRate)) && i < peaks.length; i++)
        if (peaks[i] > m) m = peaks[i];
      const bh = Math.max(1, Math.min(1, m * 1.1) * (mid - 2));
      ctx.fillRect(x, mid - bh, 1.5, bh * 2);
    }
    ctx.fillStyle = "rgba(25,26,30,0.55)";
    for (const b of spec.beats ?? []) ctx.fillRect((b / D) * w, 0, 1, h * 0.22);
  });

  const timeAt = (clientX: number) => {
    const rect = scroller.current!.getBoundingClientRect();
    return Math.max(0, Math.min(D, (clientX - rect.left + scroller.current!.scrollLeft) / pps));
  };

  const drag = (e: React.PointerEvent, onMove: (dt: number, ev: PointerEvent) => VideoSpec | null) => {
    e.preventDefault();
    e.stopPropagation();
    const before = spec;
    const x0 = e.clientX;
    let latest: VideoSpec | null = null;
    const move = (ev: PointerEvent) => {
      const next = onMove((ev.clientX - x0) / pps, ev);
      if (next) {
        latest = next;
        onLive(next);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setSnapHint(null);
      if (latest) onCommit(latest, before);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const seekDrag = (e: React.PointerEvent) => {
    player?.seek(timeAt(e.clientX));
    const move = (ev: PointerEvent) => player?.seek(timeAt(ev.clientX));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const step = D / zoom > 40 ? 5 : D / zoom > 12 ? 2 : 1;
  const ticks: number[] = [];
  for (let t = 0; t <= D; t += step) ticks.push(t);

  return (
    <div ref={scroller} className="relative select-none overflow-x-auto overflow-y-hidden rounded-[18px] border border-line/30 bg-card">
      <div className="relative" style={{ width }}>
        {/* Ruler */}
        <div className="relative h-6 cursor-pointer border-b border-line/20" onPointerDown={seekDrag}>
          {ticks.map((t) => (
            <span key={t} className="absolute top-1 text-[10px] tabular-nums text-muted" style={{ left: t * pps + 3 }}>
              <span className="absolute -left-[3px] top-3 h-2 w-px bg-line" />
              {formatTime(t)}
            </span>
          ))}
        </div>
        {/* Audio */}
        <canvas ref={wave} className="block h-12 w-full cursor-pointer" onPointerDown={seekDrag} />
        {/* Clips */}
        <div className="relative h-14 border-t border-line/20">
          {spec.cuts.map((c, i) => {
            const clip = spec.clips?.find((x) => x.id === c.clipId);
            const sel = selection?.type === "cut" && selection.index === i;
            return (
              <button
                key={`${i}-${c.start}`}
                type="button"
                onClick={() => onSelect({ type: "cut", index: i })}
                className={cx(
                  "absolute bottom-1.5 top-1.5 overflow-hidden rounded-lg border text-left text-[10px] font-medium text-white transition",
                  sel ? "border-ink ring-2 ring-ink" : "border-black/10",
                )}
                style={{
                  left: c.start * pps + 1,
                  width: Math.max(4, (c.end - c.start) * pps - 2),
                  background: `linear-gradient(135deg, hsl(${clipHue(c.clipId)} 45% 42%), hsl(${(clipHue(c.clipId) + 40) % 360} 50% 28%))`,
                }}
                title={clip?.name ?? c.clipId}
              >
                <span className="block truncate px-1.5 pt-1">{clip?.name ?? c.clipId.split(":").slice(-2).join(" ")}</span>
                <span className="block px-1.5 tabular-nums opacity-70">{(c.end - c.start).toFixed(2)}s</span>
              </button>
            );
          })}
          {spec.cuts.slice(0, -1).map((c, i) => (
            <div
              key={`h-${i}`}
              role="separator"
              aria-label="Cut point (drag; hold Alt to disable snapping)"
              className="absolute bottom-0 top-0 z-10 w-3 -translate-x-1/2 cursor-ew-resize"
              style={{ left: c.end * pps }}
              onPointerDown={(e) =>
                drag(e, (dt, ev) => {
                  let t = c.end + dt;
                  if (!ev.altKey) t = snapToBeat(spec, t, 10, pps);
                  setSnapHint(t);
                  return moveBoundary(spec, i, t);
                })
              }
            >
              <span className="absolute inset-y-2 left-1/2 w-1 -translate-x-1/2 rounded-full bg-white shadow ring-1 ring-black/20" />
            </div>
          ))}
        </div>
        {/* Lyrics */}
        <div className="relative h-12 border-t border-line/20">
          {spec.lyrics.map((line, li) =>
            line.words.map((w, wi) => {
              const sel = selection?.type === "word" && selection.li === li && selection.wi === wi;
              const isEditing = editing?.li === li && editing.wi === wi;
              return (
                <div
                  key={`${li}-${wi}`}
                  className={cx(
                    "group absolute bottom-2 top-2 flex items-center overflow-hidden rounded-md border text-[11px] font-medium",
                    sel ? "z-10 border-ink bg-ink text-white" : "border-line/40 bg-card-3 text-ink hover:border-line-strong",
                  )}
                  style={{ left: w.start * pps, width: Math.max(10, (w.end - w.start) * pps) }}
                  onPointerDown={(e) => {
                    if (isEditing) return;
                    onSelect({ type: "word", li, wi });
                    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    const edge = e.clientX - rect.left < 6 ? "start" : rect.right - e.clientX < 6 ? "end" : "move";
                    drag(e, (dt) =>
                      edge === "move"
                        ? moveWord(spec, li, wi, w.start + dt)
                        : edge === "start"
                          ? updateWord(spec, li, wi, { start: Math.min(w.end - 0.05, w.start + dt) })
                          : updateWord(spec, li, wi, { end: Math.max(w.start + 0.05, w.end + dt) }),
                    );
                  }}
                  onDoubleClick={() => setEditing({ li, wi })}
                  title="Drag to retime · edges to resize · double-click to edit"
                >
                  <span className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize" />
                  {isEditing ? (
                    <input
                      autoFocus
                      defaultValue={w.text}
                      className="w-full bg-white px-1 text-ink outline-none"
                      onBlur={(e) => {
                        setEditing(null);
                        if (e.target.value !== w.text) onCommit(updateWord(spec, li, wi, { text: e.target.value }), spec);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        if (e.key === "Escape") setEditing(null);
                        e.stopPropagation();
                      }}
                    />
                  ) : (
                    <span className="cursor-grab truncate px-1.5">{w.text}</span>
                  )}
                  <span className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize" />
                </div>
              );
            }),
          )}
          {!spec.lyrics.length && <p className="px-3 pt-3.5 text-xs text-muted">No lyrics on this video. Add words from the side panel.</p>}
        </div>
        {snapHint !== null && <div className="pointer-events-none absolute bottom-0 top-6 w-px bg-link" style={{ left: snapHint * pps }} />}
        <div ref={playhead} className="pointer-events-none absolute bottom-0 left-0 top-0 w-0.5 bg-link">
          <span className="absolute -left-[5px] top-0 h-3 w-3 rounded-full bg-link" />
        </div>
      </div>
    </div>
  );
}
