"use client";

import { useRef, useState } from "react";
import type { ClipSource, CutFx, VideoSpec } from "@/lib/studio/types";
import { fmt } from "@/lib/i18n/config";
import { ClipThumb } from "../previews";
import { useElementWidth, useTick } from "../hooks";
import { cx, Icon } from "../ui";
import { EdIcon, IconBtn, Label, Panel, PillBtn } from "./controls";
import { useTimeText } from "./preview";
import { OffsetPreview } from "./footage";
import {
  clipColor,
  clipLabel,
  cycleFootage,
  deleteCut,
  DND_CLIP,
  DND_FX,
  DND_SCENE,
  fmtClock,
  fxLetter,
  moveBoundary,
  placeClip,
  randomSeed,
  reorderCut,
  setClipStart,
  setCutFx,
  shuffleAll,
  shuffleCut,
  snapToBeat,
  specLength,
  splitCut,
} from "./ops";
import { useEd } from "./state";

const OUR_TYPES = [DND_SCENE, DND_CLIP, DND_FX];

export function tickStep(pps: number) {
  for (const s of [0.5, 1, 2, 5, 10, 15, 30]) if (s * pps >= 44) return s;
  return 60;
}

// Split at t and make sure the new piece plays different footage.
export function splitWithFreshFootage(spec: VideoSpec, i: number, t: number, pool: ClipSource[]) {
  let next = splitCut(spec, i, t);
  if (next === spec) return spec;
  const a = next.cuts[i];
  const b = next.cuts[i + 1];
  if (a && b && a.clipId === b.clipId) next = cycleFootage(next, i + 1, pool, 1);
  return next;
}

export function Scenes({ onManageFootage }: { onManageFootage: () => void }) {
  const { m, spec, commit, live, end, player, pool, undo, redo, canUndo, canRedo, openLyrics, focusCuts } = useEd();
  const [zoom, setZoom] = useState(1);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const playhead = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const viewW = useElementWidth(scroller);
  const D = specLength(spec);
  const width = Math.max(1, viewW * zoom);
  const pps = width / D;
  const step = tickStep(pps);

  useTimeText(player, timeRef, fmtClock);
  useTick(() => {
    if (playhead.current) playhead.current.style.transform = `translateX(${player.time() * pps}px)`;
  });

  const timeAt = (clientX: number) => {
    const el = scroller.current!;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(D, (clientX - rect.left + el.scrollLeft) / pps));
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

  const dragSeam = (e: React.PointerEvent, i: number) => {
    e.preventDefault();
    e.stopPropagation();
    const before = spec;
    const move = (ev: PointerEvent) => {
      const raw = timeAt(ev.clientX);
      const t = ev.altKey ? raw : snapToBeat(before, raw, 8, pps, "beats");
      live(moveBoundary(before, i, t));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onDrop = (e: React.DragEvent, i: number) => {
    e.preventDefault();
    setDropAt(null);
    const scene = e.dataTransfer.getData(DND_SCENE);
    const clipId = e.dataTransfer.getData(DND_CLIP);
    const fx = e.dataTransfer.getData(DND_FX) as CutFx | "";
    if (scene !== "") {
      const from = Number(scene);
      if (from !== i) commit(reorderCut(spec, from, i));
    } else if (clipId) {
      const clip = pool.find((c) => c.id === clipId);
      if (clip) commit(placeClip(spec, i, clip));
    } else if (fx) commit(setCutFx(spec, i, fx));
  };

  const ticks: number[] = [];
  for (let t = 0; t <= D + 1e-6; t += step) ticks.push(t);
  const picked = picking !== null ? spec.cuts[picking] : null;
  const pickedClip = picked ? spec.clips.find((c) => c.id === picked.clipId) ?? pool.find((c) => c.id === picked.clipId) : undefined;

  return (
    <Panel tour="scenes" className="p-3.5">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <Label className="mb-0 me-1">{m.scenes.title}</Label>
        <PillBtn onClick={focusCuts}>{m.scenes.editCuts}</PillBtn>
        <PillBtn onClick={openLyrics}>{m.scenes.editLyrics}</PillBtn>
        <PillBtn onClick={() => commit(shuffleAll(spec, randomSeed(), pool))}>
          <EdIcon name="shuffle" className="h-3.5 w-3.5" />
          {m.scenes.shuffleAll}
        </PillBtn>
        <span className="mx-1 font-mono text-[12px] tabular-nums text-ink" dir="ltr">
          <span ref={timeRef}>0:00</span>
          <span className="text-muted"> / {fmtClock(D)}</span>
        </span>
        <div className="flex items-center gap-1">
          <IconBtn label={m.scenes.zoomOut} onClick={() => setZoom((z) => Math.max(1, z / 1.5))} disabled={zoom <= 1} className="h-7 w-7">
            <EdIcon name="zoomOut" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label={m.scenes.zoomIn} onClick={() => setZoom((z) => Math.min(8, z * 1.5))} disabled={zoom >= 8} className="h-7 w-7">
            <EdIcon name="zoomIn" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label={m.scenes.undo} onClick={undo} disabled={!canUndo} className="h-7 w-7">
            <Icon name="undo" className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label={m.scenes.redo} onClick={redo} disabled={!canRedo} className="h-7 w-7">
            <Icon name="redo" className="h-3.5 w-3.5" />
          </IconBtn>
        </div>
        <PillBtn onClick={onManageFootage} className="ms-auto">
          <EdIcon name="film" className="h-3.5 w-3.5" />
          {m.scenes.manageFootage}
        </PillBtn>
      </div>
      <p className="mb-2 text-[11.5px] text-muted">{m.scenes.hint}</p>

      <div ref={scroller} dir="ltr" className="relative select-none overflow-x-auto overflow-y-hidden pb-1">
        <div className="relative" style={{ width }}>
          {/* Ruler */}
          <div className="relative h-5 cursor-pointer" onPointerDown={scrub}>
            {ticks.map((t, k) => (
              <span key={k} className="absolute top-0 text-[9.5px] tabular-nums text-muted" style={{ left: t * pps }}>
                <span className="absolute bottom-[-6px] left-0 h-1.5 w-px bg-line" />
                <span className="ps-1">{fmtClock(t)}</span>
              </span>
            ))}
          </div>

          {/* Scenes */}
          <div className="relative mt-1 h-[84px]">
            {spec.cuts.map((c, i) => {
              const clip = spec.clips.find((x) => x.id === c.clipId) ?? pool.find((x) => x.id === c.clipId);
              const color = clipColor(pool, c.clipId);
              const w = Math.max(6, (c.end - c.start) * pps - 3);
              return (
                <div
                  key={`${i}:${c.clipId}:${c.start}`}
                  role="button"
                  tabIndex={0}
                  aria-label={fmt(m.scenes.scene, { n: i + 1 })}
                  title={clipLabel(clip, pool.findIndex((p) => p.id === c.clipId), m.footage.clipFallback)}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DND_SCENE, String(i));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!OUR_TYPES.some((t) => e.dataTransfer.types.includes(t))) return;
                    e.preventDefault();
                    if (dropAt !== i) setDropAt(i);
                  }}
                  onDragLeave={() => setDropAt((d) => (d === i ? null : d))}
                  onDrop={(e) => onDrop(e, i)}
                  onClick={(e) => commit(splitWithFreshFootage(spec, i, timeAt(e.clientX), pool))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commit(splitWithFreshFootage(spec, i, (c.start + c.end) / 2, pool));
                  }}
                  className={cx(
                    "group absolute top-0 h-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] bg-black transition-shadow",
                    dropAt === i && "ring-2 ring-ink ring-offset-1",
                  )}
                  style={{ left: c.start * pps + 1.5, width: w, borderColor: color }}
                >
                  {clip && <ClipThumb clip={clip} hoverPlay={false} className="pointer-events-none" />}
                  {c.fx && (
                    <span className="absolute left-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#ffd23f] text-[9px] font-bold text-ink">
                      {fxLetter(c.fx)}
                    </span>
                  )}
                  {w > 54 && (
                    <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                      <SceneBtn label={m.scenes.shuffle} onClick={() => commit(shuffleCut(spec, i, randomSeed(), pool))}>
                        <EdIcon name="shuffle" className="h-3 w-3" />
                      </SceneBtn>
                      <SceneBtn label={m.scenes.pickStart} onClick={() => setPicking(picking === i ? null : i)}>
                        <EdIcon name="toStart" className="h-3 w-3" />
                      </SceneBtn>
                      {spec.cuts.length > 1 && (
                        <SceneBtn label={m.scenes.remove} onClick={() => commit(deleteCut(spec, i))}>
                          <Icon name="x" className="h-3 w-3" />
                        </SceneBtn>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {spec.cuts.slice(0, -1).map((c, i) => (
              <div
                key={`seam-${i}`}
                role="separator"
                aria-label={m.scenes.seam}
                title={m.scenes.seam}
                onPointerDown={(e) => dragSeam(e, i)}
                className="absolute inset-y-2 z-10 w-3 -translate-x-1/2 cursor-ew-resize"
                style={{ left: c.end * pps }}
              >
                <span className="absolute inset-y-3 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-white shadow ring-1 ring-black/25" />
              </div>
            ))}
          </div>

          {/* Lyric lane */}
          <div className="relative mt-1.5 h-2 rounded-full bg-card-2" title={m.scenes.lyricLane}>
            {spec.lyricsOn &&
              spec.lyrics.map((l, k) => (
                <span
                  key={k}
                  className="absolute inset-y-0 rounded-full bg-[#ffb020]"
                  style={{ left: l.start * pps, width: Math.max(3, (l.end - l.start) * pps) }}
                  title={l.text}
                />
              ))}
          </div>

          <div ref={playhead} className="pointer-events-none absolute bottom-0 left-0 top-0 z-20 w-0.5 bg-link">
            <span className="absolute -left-[4px] top-0 h-2.5 w-2.5 rounded-full bg-link" />
          </div>
        </div>
      </div>

      {picked && picking !== null && pickedClip && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-card-3 p-2.5">
          <span className="block h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-black" style={{ boxShadow: `0 0 0 2px ${clipColor(pool, picked.clipId)}` }}>
            <OffsetPreview clip={pickedClip} time={picked.clipOffset} />
          </span>
          <label className="min-w-[180px] flex-1">
            <span className="mb-1 flex justify-between text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
              {fmt(m.scenes.scene, { n: picking + 1 })}
              <span className="font-mono normal-case tracking-normal text-ink">{fmt(m.scenes.startAt, { time: fmtClock(picked.clipOffset, true) })}</span>
            </span>
            <input
              type="range"
              dir="ltr"
              min={0}
              max={Math.max(0, pickedClip.durationSec - (picked.end - picked.start))}
              step={0.05}
              value={picked.clipOffset}
              onChange={(e) => live(setClipStart(spec, picking, Number(e.target.value)))}
              onPointerUp={end}
              onKeyUp={end}
              className="w-full accent-[#191a1e]"
            />
          </label>
          <PillBtn
            primary
            onClick={() => {
              end();
              setPicking(null);
            }}
          >
            {m.scenes.done}
          </PillBtn>
        </div>
      )}
    </Panel>
  );
}

function SceneBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      draggable={false}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-ink shadow hover:bg-white"
    >
      {children}
    </button>
  );
}
