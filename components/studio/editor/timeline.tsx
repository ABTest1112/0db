"use client";

import { useRef, useState } from "react";
import type { CutFx, VideoSpec } from "@/lib/studio/types";
import { fmt } from "@/lib/i18n/config";
import { ClipThumb } from "../previews";
import { fitCanvas, useElementWidth, useTick } from "../hooks";
import { cx, Icon } from "../ui";
import type { PreviewAs } from "../preview/phone-overlay";
import { EdIcon, IconBtn, PillBtn } from "./controls";
import { PreviewControls, useTimeText, type Fullscreen } from "./preview";
import {
  addCutAt,
  addWord,
  clipColor,
  clipLabel,
  deleteCut,
  deleteWord,
  DND_CLIP,
  DND_FX,
  fmtClock,
  FX,
  fxLetter,
  isRtlText,
  moveBoundary,
  moveWord,
  placeClip,
  randomSeed,
  rulerLabel,
  setCutFx,
  shuffleAll,
  snapToBeat,
  specLength,
  updateWord,
  type SnapMode,
} from "./ops";
import { splitWithFreshFootage } from "./scenes";
import { useEd, type Selection } from "./state";

const fmtLong = (t: number) => fmtClock(t, true);
const CUT_YELLOW = "#f5c518";

export function deleteSelection(spec: VideoSpec, sel: Selection): VideoSpec {
  if (!sel) return spec;
  if (sel.type === "word") return deleteWord(spec, sel.li, sel.wi);
  if (spec.cuts.length < 2) return spec;
  return deleteCut(spec, sel.index);
}

export function Timeline({
  previewAs,
  onPreviewAs,
  maximized,
  onMaximize,
  fs,
  snap,
  onSnap,
}: {
  previewAs: PreviewAs;
  onPreviewAs: (p: PreviewAs) => void;
  maximized: boolean;
  onMaximize: () => void;
  fs: Fullscreen;
  snap: SnapMode;
  onSnap: (s: SnapMode) => void;
}) {
  const { m, spec, commit, live, end, player, pool, peaks, selection, setSelection, undo, redo, canUndo, canRedo, openLyrics } = useEd();
  const [zoom, setZoom] = useState(1);
  const [editing, setEditing] = useState<{ li: number; wi: number } | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [fxAt, setFxAt] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const wave = useRef<HTMLCanvasElement>(null);
  const playhead = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const viewW = useElementWidth(scroller);
  const D = specLength(spec);
  const width = Math.max(1, viewW * zoom);
  const pps = width / D;

  useTimeText(player, timeRef, fmtLong);

  useTick(() => {
    if (playhead.current) playhead.current.style.transform = `translateX(${player.time() * pps}px)`;
    const c = wave.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 12000);
    const key = `${w}:${h}:${spec.segment.start}:${spec.segment.end}:${peaks ? peaks.data.length : 0}:${spec.beats?.length ?? 0}`;
    if (c.dataset.key === key) return;
    c.dataset.key = key;
    ctx.clearRect(0, 0, w, h);
    const mid = h / 2;
    if (peaks) {
      ctx.fillStyle = "#b7bcc6";
      const bar = Math.max(1, Math.round(w / Math.max(1, width) * 2));
      for (let x = 0; x < w; x += bar + 1) {
        const t0 = spec.segment.start + (x / w) * D;
        const t1 = spec.segment.start + ((x + bar + 1) / w) * D;
        const i0 = Math.floor(t0 * peaks.rate);
        const i1 = Math.max(i0 + 1, Math.floor(t1 * peaks.rate));
        let pk = 0;
        for (let i = i0; i < i1 && i < peaks.data.length; i++) if (peaks.data[i] > pk) pk = peaks.data[i];
        const bh = Math.max(1, Math.min(1, pk * 1.1) * (mid - 3));
        ctx.fillRect(x, mid - bh, bar, bh * 2);
      }
    }
    ctx.fillStyle = "rgba(25,26,30,0.35)";
    for (const b of spec.beats ?? []) ctx.fillRect((b / D) * w, h - h * 0.16, Math.max(1, w / Math.max(1, width)), h * 0.16);
  });

  const timeAt = (clientX: number) => {
    const el = scroller.current!;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(D, (clientX - rect.left + el.scrollLeft) / pps));
  };
  const snapT = (s: VideoSpec, t: number, alt: boolean) => (snap === "off" || alt ? t : snapToBeat(s, t, 8, pps, snap));

  // Pointer drag with a small threshold so plain clicks never land in the undo history.
  const drag = (e: React.PointerEvent, onMove: (ev: PointerEvent, dx: number) => VideoSpec | null) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3) return;
      moved = true;
      const next = onMove(ev, ev.clientX - x0);
      if (next) live(next);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (moved) end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const scrub = (e: React.PointerEvent) => {
    e.preventDefault();
    player.seek(timeAt(e.clientX));
    const move = (ev: PointerEvent) => player.seek(timeAt(ev.clientX));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const splitAtPlayhead = () => {
    const t = player.time();
    const i = spec.cuts.findIndex((c) => t > c.start && t < c.end);
    if (i >= 0) commit(splitWithFreshFootage(spec, i, t, pool));
  };

  const removeMarker = (i: number) => {
    commit(deleteCut(spec, i));
    setSelection(null);
  };

  // Right-click on a cut that carries an effect removes the effect; otherwise the cut itself.
  const unmark = (i: number) => {
    if (spec.cuts[i]?.fx) commit(setCutFx(spec, i, null));
    else removeMarker(i);
  };

  const nearestCut = (t: number) => {
    let best = 0;
    spec.cuts.forEach((c, i) => {
      if (Math.abs(c.start - t) < Math.abs(spec.cuts[best].start - t)) best = i;
    });
    return best;
  };

  const ticks: number[] = [];
  for (let t = 0; t <= Math.floor(D + 1e-6); t += 1) ticks.push(t);
  const labelEvery = pps >= 52 ? 1 : pps >= 26 ? 2 : pps >= 12 ? 5 : 10;

  return (
    <section id="ed-timeline" aria-label={m.timeline.label} className="rounded-[22px] border border-line/40 bg-card p-3">
      <div data-tour="tools" className="mb-2.5 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-card-2 px-3 py-1 font-mono text-[12px] tabular-nums text-ink" dir="ltr">
          <span ref={timeRef}>0:00.00</span>
          <span className="text-muted"> / {fmtLong(D)}</span>
        </span>
        <label className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
          {m.timeline.snap}
          <select
            value={snap}
            onChange={(e) => onSnap(e.target.value as SnapMode)}
            className="h-7 rounded-full border border-line/50 bg-card px-2 text-[11px] font-medium normal-case tracking-normal text-ink"
          >
            {(["off", "cuts", "beats"] as const).map((s) => (
              <option key={s} value={s}>
                {m.timeline.snapModes[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
          {m.timeline.zoom}
          <input type="range" dir="ltr" min={1} max={12} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24 accent-[#191a1e]" />
        </label>
        <div className="flex items-center gap-1">
          <IconBtn label={m.timeline.split} onClick={splitAtPlayhead} className="h-7 w-7">
            <EdIcon name="split" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn
            label={m.timeline.delete}
            disabled={!selection}
            onClick={() => {
              commit(deleteSelection(spec, selection));
              setSelection(null);
            }}
            className="h-7 w-7"
          >
            <Icon name="trash" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label={m.timeline.undo} onClick={undo} disabled={!canUndo} className="h-7 w-7">
            <Icon name="undo" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label={m.timeline.redo} onClick={redo} disabled={!canRedo} className="h-7 w-7">
            <Icon name="redo" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label={m.timeline.reshuffle} onClick={() => commit(shuffleAll(spec, randomSeed(), pool))} className="h-7 w-7">
            <EdIcon name="shuffle" className="h-3.5 w-3.5" />
          </IconBtn>
        </div>
        <div className="ms-auto">
          <PreviewControls previewAs={previewAs} onPreviewAs={onPreviewAs} maximized={maximized} onMaximize={onMaximize} fs={fs} />
        </div>
      </div>

      <div data-tour="timeline" dir="ltr" className="flex select-none overflow-hidden rounded-2xl border border-line/30">
        {/* Lane labels */}
        <div className="w-[84px] shrink-0 border-r border-line/25 bg-card-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          <div className="h-6 border-b border-line/20" />
          <div className="flex h-16 items-center px-2.5">{m.timeline.lanes.video}</div>
          <div id="ed-cuts-label" className="flex h-14 items-center gap-1 border-t border-line/20 px-2.5">
            {m.timeline.lanes.cuts}
            <EdIcon name="pencil" className="h-3 w-3" />
          </div>
          <button
            type="button"
            onClick={openLyrics}
            title={m.timeline.editLyrics}
            className="flex h-12 w-full items-center gap-1 border-t border-line/20 px-2.5 uppercase hover:text-ink"
          >
            {m.timeline.lanes.lyrics}
            <EdIcon name="pencil" className="h-3 w-3" />
          </button>
        </div>

        <div ref={scroller} className="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="relative" style={{ width }}>
            {/* Ruler */}
            <div className="relative h-6 cursor-pointer border-b border-line/20 bg-card" onPointerDown={scrub} title={m.timeline.ruler}>
              {ticks.map((t) => (
                <span key={t} className="absolute bottom-0 h-2 w-px bg-line" style={{ left: t * pps }}>
                  {t % labelEvery === 0 && t > 0 && (
                    <span className="absolute bottom-2 left-1 whitespace-nowrap font-mono text-[9.5px] tabular-nums text-muted">
                      {rulerLabel(t, t === Math.floor(D + 1e-6))}
                    </span>
                  )}
                </span>
              ))}
            </div>

            {/* VIDEO lane */}
            <div className="relative h-16">
              {spec.cuts.map((c, i) => {
                const clip = spec.clips.find((x) => x.id === c.clipId) ?? pool.find((x) => x.id === c.clipId);
                const name = clipLabel(clip, Math.max(0, pool.findIndex((p) => p.id === c.clipId)), m.footage.clipFallback);
                const sel = selection?.type === "cut" && selection.index === i;
                const fxName = c.fx ? m.fx.names[c.fx] : "";
                return (
                  <button
                    key={`${i}:${c.clipId}:${c.start}`}
                    type="button"
                    title={fmt(m.timeline.clipTitle, { name })}
                    onClick={() => setSelection({ type: "cut", index: i })}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (c.fx) commit(setCutFx(spec, i, null));
                    }}
                    onDragOver={(e) => {
                      if (!e.dataTransfer.types.includes(DND_CLIP) && !e.dataTransfer.types.includes(DND_FX)) return;
                      e.preventDefault();
                      if (dropAt !== i) setDropAt(i);
                    }}
                    onDragLeave={() => setDropAt((d) => (d === i ? null : d))}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDropAt(null);
                      const clipId = e.dataTransfer.getData(DND_CLIP);
                      const fx = e.dataTransfer.getData(DND_FX) as CutFx | "";
                      if (clipId) {
                        const dropped = pool.find((p) => p.id === clipId);
                        if (dropped) commit(placeClip(spec, i, dropped));
                      } else if (fx && FX.some((f) => f.id === fx)) commit(setCutFx(spec, i, fx));
                      setSelection({ type: "cut", index: i });
                    }}
                    className={cx(
                      "absolute bottom-1.5 top-1.5 overflow-hidden rounded-lg border-2 bg-black text-start",
                      sel && "ring-2 ring-ink ring-offset-1",
                      dropAt === i && "ring-2 ring-link",
                    )}
                    style={{ left: c.start * pps + 1, width: Math.max(4, (c.end - c.start) * pps - 2), borderColor: clipColor(pool, c.clipId) }}
                  >
                    {clip && <ClipThumb clip={clip} hoverPlay={false} className="pointer-events-none absolute inset-0" />}
                    {c.fx && (
                      <span
                        title={fmt(m.timeline.fxBadge, { name: fxName })}
                        className="absolute left-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#ffd23f] text-[9px] font-bold text-ink shadow"
                      >
                        {fxLetter(c.fx)}
                      </span>
                    )}
                    {(c.end - c.start) * pps > 70 && (
                      <span className="absolute inset-x-1 bottom-0.5 truncate text-[9.5px] font-medium text-white drop-shadow" dir="auto">
                        {name}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* CUTS lane */}
            <div
              className="relative h-14 cursor-copy border-t border-line/20 bg-card-3/60"
              title={m.timeline.cutsHint}
              onPointerDown={(e) => {
                if (e.button !== 0 || e.ctrlKey || e.metaKey) return;
                const t = snapT(spec, timeAt(e.clientX), e.altKey);
                const next = addCutAt(spec, t);
                if (next === spec) return;
                commit(next);
                const idx = next.cuts.findIndex((c) => Math.abs(c.start - t) < 1e-3);
                setSelection(idx > 0 ? { type: "marker", index: idx } : null);
              }}
              onContextMenu={(e) => e.preventDefault()}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DND_FX)) return;
                e.preventDefault();
                const i = nearestCut(timeAt(e.clientX));
                if (fxAt !== i) setFxAt(i);
              }}
              onDragLeave={() => setFxAt(null)}
              onDrop={(e) => {
                const fx = e.dataTransfer.getData(DND_FX) as CutFx | "";
                setFxAt(null);
                if (!fx || !FX.some((f) => f.id === fx)) return;
                e.preventDefault();
                const i = nearestCut(timeAt(e.clientX));
                commit(setCutFx(spec, i, fx));
                if (i > 0) setSelection({ type: "marker", index: i });
              }}
            >
              <canvas ref={wave} className="pointer-events-none absolute inset-0 h-full w-full" />
              {spec.cuts[0]?.fx && (
                <FxBadge letter={fxLetter(spec.cuts[0].fx)} title={fmt(m.timeline.fxBadge, { name: m.fx.names[spec.cuts[0].fx] })} left={0} onRemove={() => unmark(0)} />
              )}
              {fxAt === 0 && <span className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-link" />}
              {spec.cuts.slice(1).map((c, k) => {
                const i = k + 1;
                const sel = selection?.type === "marker" && selection.index === i;
                return (
                  <div
                    key={`mk-${i}`}
                    role="slider"
                    aria-valuenow={Math.round(c.start * 100) / 100}
                    aria-label={fmt(m.timeline.cutMarker, { time: fmtLong(c.start) })}
                    title={fmt(m.timeline.cutMarker, { time: fmtLong(c.start) })}
                    tabIndex={-1}
                    className="absolute inset-y-0 z-10 w-3 -translate-x-1/2 cursor-ew-resize"
                    style={{ left: c.start * pps }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      unmark(i);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (e.button !== 0) return;
                      if (e.ctrlKey || e.metaKey) {
                        e.preventDefault();
                        unmark(i);
                        return;
                      }
                      setSelection({ type: "marker", index: i });
                      const before = spec;
                      drag(e, (ev) => moveBoundary(before, i - 1, snapT(before, timeAt(ev.clientX), ev.altKey)));
                    }}
                  >
                    <span
                      className={cx("absolute inset-y-0 left-1/2 -translate-x-1/2", fxAt === i ? "w-1 bg-link" : "w-[2px]")}
                      style={fxAt === i ? undefined : { background: CUT_YELLOW }}
                    />
                    {c.fx ? (
                      <span
                        title={fmt(m.timeline.fxBadge, { name: m.fx.names[c.fx] })}
                        className={cx(
                          "absolute left-1/2 top-0.5 inline-flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full border border-black/20 text-[9px] font-bold text-ink shadow",
                          sel && "ring-2 ring-ink",
                        )}
                        style={{ background: CUT_YELLOW }}
                      >
                        {fxLetter(c.fx)}
                      </span>
                    ) : (
                      <span
                        className={cx("absolute left-1/2 top-1 -translate-x-1/2 rounded-full border border-black/20", sel ? "h-3.5 w-3.5" : "h-2.5 w-2.5")}
                        style={{ background: CUT_YELLOW }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* LYRICS lane */}
            <div
              className="relative h-12 cursor-text border-t border-line/20"
              title={m.timeline.lyricsHint}
              onPointerDown={(e) => {
                if (e.button !== 0 || e.ctrlKey || e.metaKey || e.target !== e.currentTarget) return;
                const res = addWord(spec, timeAt(e.clientX), m.timeline.newWord);
                commit(res.spec);
                setSelection({ type: "word", li: res.li, wi: res.wi });
                setEditing({ li: res.li, wi: res.wi });
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              {spec.lyrics.map((line, li) =>
                line.words.map((w, wi) => {
                  const sel = selection?.type === "word" && selection.li === li && selection.wi === wi;
                  const isEditing = editing?.li === li && editing.wi === wi;
                  return (
                    <div
                      key={`${li}-${wi}`}
                      title={m.timeline.wordTitle}
                      className={cx(
                        "absolute bottom-2 top-2 flex items-center overflow-hidden rounded-md border text-[11px] font-medium",
                        sel ? "z-10 border-ink bg-ink text-white" : "border-line/40 bg-[#fff4d6] text-ink hover:border-line-strong",
                      )}
                      style={{ left: w.start * pps, width: Math.max(12, (w.end - w.start) * pps) }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        commit(deleteWord(spec, li, wi));
                        setSelection(null);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (isEditing || e.button !== 0) return;
                        if (e.ctrlKey || e.metaKey) {
                          e.preventDefault();
                          commit(deleteWord(spec, li, wi));
                          setSelection(null);
                          return;
                        }
                        setSelection({ type: "word", li, wi });
                        const rect = e.currentTarget.getBoundingClientRect();
                        const edge = e.clientX - rect.left < 6 ? "start" : rect.right - e.clientX < 6 ? "end" : "move";
                        const before = spec;
                        drag(e, (_ev, dx) => {
                          const dt = dx / pps;
                          if (edge === "move") return moveWord(before, li, wi, w.start + dt);
                          if (edge === "start") return updateWord(before, li, wi, { start: Math.min(w.end - 0.05, w.start + dt) });
                          return updateWord(before, li, wi, { end: Math.max(w.start + 0.05, w.end + dt) });
                        });
                      }}
                      onDoubleClick={() => setEditing({ li, wi })}
                    >
                      <span className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize" />
                      {isEditing ? (
                        <input
                          autoFocus
                          dir="auto"
                          defaultValue={w.text}
                          onFocus={(e) => e.target.select()}
                          className="h-full w-full min-w-[60px] bg-white px-1 text-ink outline-none"
                          onBlur={(e) => {
                            setEditing(null);
                            const text = e.target.value;
                            if (text === w.text) return;
                            const next = updateWord(spec, li, wi, { text });
                            commit(isRtlText(text) && !next.rtl ? { ...next, rtl: true } : next);
                          }}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setEditing(null);
                          }}
                        />
                      ) : (
                        <span className="cursor-grab truncate px-1.5" dir="auto">
                          {w.text}
                        </span>
                      )}
                      <span className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize" />
                    </div>
                  );
                }),
              )}
            </div>

            <div ref={playhead} className="pointer-events-none absolute bottom-0 left-0 top-0 z-20 w-0.5 bg-link">
              <span className="absolute -left-[4px] top-0 h-2.5 w-2.5 rounded-full bg-link" />
            </div>
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] text-muted">{m.timeline.lyricsHint}</p>
        <PillBtn onClick={openLyrics}>{m.timeline.editLyrics}</PillBtn>
      </div>
    </section>
  );
}

function FxBadge({ letter, title, left, onRemove }: { letter: string; title: string; left: number; onRemove: () => void }) {
  return (
    <span
      title={title}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onRemove();
      }}
      className="absolute top-0.5 z-10 inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/20 text-[9px] font-bold text-ink shadow"
      style={{ left: left + 2, background: CUT_YELLOW }}
    >
      {letter}
    </span>
  );
}
