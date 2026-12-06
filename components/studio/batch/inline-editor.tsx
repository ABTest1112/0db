"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { CAPTION_PRESET_IDS, type CaptionChoice, type CaptionStyleDef, type ClipSource, type FrameFormat, type Grade, type Reveal, type VideoSpec } from "@/lib/studio/types";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import type { StudioBatch, StudioVideo } from "@/lib/studio/repo";
import { cutAt, splitCut } from "@/lib/studio/engine/edit";
import { describeSpec } from "@/lib/studio/engine/generate";
import { defaultTextPosition, resolveCaption } from "@/lib/studio/captions/presets";
import { listMyFonts, saveMyFont, type MyFont } from "@/lib/studio/fonts/client";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { CustomTile, PresetTile } from "../captions/preset-tile";
import { LyricColorSwatches, StyleBuilder } from "../captions/style-builder";
import { ClipThumb, FormatIcon, GradeThumb, SpecCanvas } from "../previews";
import { PhoneOverlay, type PreviewAs } from "../preview/phone-overlay";
import { cx, Spinner } from "../ui";
import { Label, PillButton } from "./dialog";
import { BIcon } from "./icons";
import { isTypingTarget, usePlayerState } from "./player-hooks";
import { ScenesStrip } from "./scenes";

const GRADES: Grade[] = ["none", "vivid", "punch", "warm", "cool", "bw", "bright", "faded", "subtle"];
const FORMATS: FrameFormat[] = ["portrait", "landscape", "photo", "square"];
const sameStyle = (a: CaptionStyleDef, b: CaptionStyleDef) => JSON.stringify(a) === JSON.stringify(b);

function revealFor(choice: CaptionChoice): Reveal {
  const appear = resolveCaption(choice).appear;
  return appear === "word" ? "single" : appear === "build" ? "word" : "line";
}

type Hist = { past: VideoSpec[]; future: VideoSpec[]; base: VideoSpec | null; original: VideoSpec };
export type SaveState = "idle" | "saving" | "saved" | "error";

export function InlineEditor({
  batch,
  videoId,
  player,
  previewAs,
  compare,
  selected,
  saveState,
  onToggleSelect,
  onSwitch,
  onBack,
  onSpec,
  onExport,
  onOpenLyrics,
  onHook,
}: {
  batch: StudioBatch;
  videoId: string;
  player: SegmentPlayer | null;
  previewAs: PreviewAs;
  compare: boolean;
  selected: Set<string>;
  saveState: SaveState;
  onToggleSelect: (v: StudioVideo) => void;
  onSwitch: (id: string) => void;
  onBack: () => void;
  onSpec: (id: string, spec: VideoSpec) => void;
  onExport: (v: StudioVideo) => void;
  onOpenLyrics: () => void;
  onHook: (v: StudioVideo, anchor: HTMLElement) => void;
}) {
  const m = useMessages("batch").inline;
  const index = Math.max(0, batch.videos.findIndex((v) => v.id === videoId));
  const video = batch.videos[index];
  const spec = video.spec;
  const [hist, setHist] = useState<Record<string, Hist>>({});
  const [custom, setCustom] = useState(false);
  const [mine, setMine] = useState<(MyFont & { style: CaptionStyleDef })[]>([]);
  const phone = useRef<HTMLDivElement>(null);
  const h: Hist = hist[videoId] ?? { past: [], future: [], base: null, original: spec };
  const pool = batch.settings.clips;

  useEffect(() => {
    let alive = true;
    listMyFonts().then(
      (list) => alive && setMine(list.filter((f): f is MyFont & { style: CaptionStyleDef } => !!f.style)),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);

  const patch = useCallback(
    (fn: (cur: Hist) => Hist) => setHist((all) => ({ ...all, [videoId]: fn(all[videoId] ?? { past: [], future: [], base: null, original: spec }) })),
    [videoId, spec],
  );

  const commit = useCallback(
    (next: VideoSpec) => {
      if (next === spec) return;
      patch((cur) => ({ ...cur, past: [...cur.past, cur.base ?? spec].slice(-100), future: [], base: null }));
      onSpec(videoId, next);
    },
    [patch, spec, onSpec, videoId],
  );
  const live = useCallback(
    (next: VideoSpec) => {
      patch((cur) => (cur.base ? cur : { ...cur, base: spec }));
      onSpec(videoId, next);
    },
    [patch, spec, onSpec, videoId],
  );
  const end = useCallback(
    () => patch((cur) => (cur.base ? { ...cur, past: [...cur.past, cur.base].slice(-100), future: [], base: null } : cur)),
    [patch],
  );
  const undo = useCallback(() => {
    if (!h.past.length) return;
    const prev = h.past[h.past.length - 1];
    patch((cur) => ({ ...cur, past: cur.past.slice(0, -1), future: [spec, ...cur.future], base: null }));
    onSpec(videoId, prev);
  }, [h.past, patch, spec, onSpec, videoId]);
  const redo = useCallback(() => {
    if (!h.future.length) return;
    const next = h.future[0];
    patch((cur) => ({ ...cur, past: [...cur.past, spec], future: cur.future.slice(1), base: null }));
    onSpec(videoId, next);
  }, [h.future, patch, spec, onSpec, videoId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || document.querySelector("[aria-modal=true],[aria-modal]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (!mod && !e.altKey && e.key.toLowerCase() === "s" && player) {
        const t = player.time();
        const i = cutAt(spec, t);
        if (i >= 0) {
          e.preventDefault();
          commit(splitCut(spec, i, t));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, commit, spec, player]);

  const setCaption = (caption: CaptionChoice) =>
    commit({ ...spec, caption, reveal: revealFor(caption), textPosition: defaultTextPosition(caption) });

  const go = (d: number) => onSwitch(batch.videos[(index + d + batch.videos.length) % batch.videos.length].id);

  return (
    <div className="flex flex-col gap-4">
      <VersionStrip batch={batch} activeId={videoId} selected={selected} onSwitch={onSwitch} onToggleSelect={onToggleSelect} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="flex flex-col rounded-[24px] border border-line/50 bg-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-line/40 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold tracking-tight text-ink">{fmt(m.editing, { n: index + 1 })}</h2>
                <p className="text-xs text-muted">
                  {m.only}
                  {saveState !== "idle" && (
                    <span className={cx("ms-2", saveState === "error" && "text-red-600")} role="status">
                      · {saveState === "saving" ? m.saving : saveState === "saved" ? m.saved : null}
                    </span>
                  )}
                </p>
              </div>
              <PillButton onClick={onBack}>
                <BIcon name="chevronLeft" flip className="h-3.5 w-3.5" />
                {m.back}
              </PillButton>
              <div className="flex items-center gap-1">
                <RoundBtn label={m.prev} onClick={() => go(-1)}>
                  <BIcon name="chevronLeft" flip />
                </RoundBtn>
                <span className="min-w-14 text-center text-xs font-medium tabular-nums text-ink-2">
                  {fmt(m.ofN, { n: index + 1, total: batch.videos.length })}
                </span>
                <RoundBtn label={m.next} onClick={() => go(1)}>
                  <BIcon name="chevronRight" flip />
                </RoundBtn>
              </div>
            </div>

            {custom ? (
              <div className="p-5">
                <StyleBuilder
                  initial={resolveCaption(spec.caption)}
                  sampleText={spec.lyrics[0]?.text}
                  onUse={(style) => {
                    setCaption({ custom: style });
                    setCustom(false);
                  }}
                  onSave={async (style, name) => {
                    const f = await saveMyFont(name, style);
                    setMine((l) => [{ ...f, style }, ...l.filter((x) => x.id !== f.id)]);
                  }}
                  onCancel={() => setCustom(false)}
                />
              </div>
            ) : (
              <div className="flex flex-col gap-6 px-5 py-5">
                <div>
                  <Label className="mb-2">{m.lyricStyle}</Label>
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                    {CAPTION_PRESET_IDS.map((id) => (
                      <PresetTile
                        key={id}
                        choice={{ preset: id }}
                        size="sm"
                        className="w-[112px] shrink-0"
                        selected={"preset" in spec.caption && spec.caption.preset === id}
                        onClick={() => setCaption({ preset: id })}
                      />
                    ))}
                    {mine.map((f) => (
                      <PresetTile
                        key={f.id}
                        choice={{ custom: f.style, savedFontId: f.id }}
                        size="sm"
                        sampleText={f.name}
                        className="w-[112px] shrink-0"
                        selected={"custom" in spec.caption && sameStyle(spec.caption.custom, f.style)}
                        onClick={() => setCaption({ custom: f.style, savedFontId: f.id })}
                      />
                    ))}
                    <CustomTile
                      size="sm"
                      className="w-[112px] shrink-0"
                      selected={"custom" in spec.caption && !mine.some((f) => "custom" in spec.caption && sameStyle(spec.caption.custom, f.style))}
                      onClick={() => setCustom(true)}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-baseline gap-2">
                    <Label>{m.lyricColor}</Label>
                    <span className="text-[11px] text-muted">{m.colorHint}</span>
                  </div>
                  <LyricColorSwatches value={spec.lyricColor} onChange={(lyricColor) => commit({ ...spec, lyricColor })} />
                </div>

                <div>
                  <Label className="mb-2">{m.framing}</Label>
                  <FramingTiles value={spec.format} onChange={(format) => commit({ ...spec, format })} />
                </div>

                <div>
                  <Label className="mb-2">{m.grade}</Label>
                  <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                    {GRADES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={spec.grade === g}
                        onClick={() => commit({ ...spec, grade: g })}
                        className={cx("rounded-xl p-1 transition", spec.grade === g ? "bg-card-3 ring-2 ring-ink" : "hover:bg-card-2")}
                      >
                        <GradeThumb spec={spec} grade={g} getTime={() => player?.time() ?? 0} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line/40 px-5 py-3">
              <RoundBtn label={m.undo} onClick={undo} disabled={!h.past.length}>
                <BIcon name="undo" flip />
              </RoundBtn>
              <RoundBtn label={m.redo} onClick={redo} disabled={!h.future.length}>
                <BIcon name="redo" flip />
              </RoundBtn>
              <PillButton onClick={() => phone.current && onHook(video, phone.current)}>
                {spec.hook?.text ? m.editHook : m.addHook}
                {spec.hook?.text && <BIcon name="check" className="h-3.5 w-3.5" />}
              </PillButton>
              <PillButton onClick={onOpenLyrics}>{m.editLyrics}</PillButton>
              <Link
                href={`/editor/${encodeURIComponent(video.id)}`}
                className="inline-flex h-9 items-center rounded-full border border-line/60 px-4 text-xs font-semibold uppercase tracking-[0.06em] text-ink transition hover:bg-card-3"
              >
                {m.editInEditor}
              </Link>
              <PillButton variant="black" className="ms-auto" onClick={() => onExport(video)}>
                <BIcon name="download" className="h-3.5 w-3.5" />
                {m.exportThis}
              </PillButton>
            </div>
          </section>

          <ScenesStrip spec={spec} player={player} pool={pool} onLive={live} onEnd={end} onCommit={commit} />
        </div>

        <PreviewColumn
          spec={spec}
          before={compare ? h.original : null}
          n={index + 1}
          player={player}
          previewAs={previewAs}
          phoneRef={phone}
        />
      </div>
    </div>
  );
}

function RoundBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line/50 bg-card text-ink transition hover:bg-card-3 disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function FramingTiles({ value, onChange }: { value: FrameFormat; onChange: (f: FrameFormat) => void }) {
  const m = useMessages("batch").settings.framing;
  return (
    <div className="grid grid-cols-4 gap-2">
      {FORMATS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={value === f}
          onClick={() => onChange(f)}
          className={cx(
            "flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 transition",
            value === f ? "border-ink bg-card-3 ring-1 ring-ink" : "border-line/50 hover:border-line-strong",
          )}
        >
          <FormatIcon format={f} className="h-9 text-ink" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-2">{m.names[f]}</span>
        </button>
      ))}
    </div>
  );
}

function firstClip(spec: VideoSpec): ClipSource | undefined {
  return spec.clips.find((c) => c.id === spec.cuts[0]?.clipId) ?? spec.clips[0];
}

function VersionStrip({
  batch,
  activeId,
  selected,
  onSwitch,
  onToggleSelect,
}: {
  batch: StudioBatch;
  activeId: string;
  selected: Set<string>;
  onSwitch: (id: string) => void;
  onToggleSelect: (v: StudioVideo) => void;
}) {
  const m = useMessages("batch");
  const locale = useLocale();
  const active = useRef<HTMLDivElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [activeId]);

  return (
    <div role="list" aria-label={m.inline.strip} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {batch.videos.map((v, i) => {
        const d = describeSpec(v.spec, locale);
        const style = "custom" in v.spec.caption ? m.inline.customStyle : d.style;
        const on = v.id === activeId;
        const sel = selected.has(v.id);
        const clip = firstClip(v.spec);
        return (
          <div
            key={v.id}
            ref={on ? active : undefined}
            role="listitem"
            className={cx(
              "flex w-[236px] shrink-0 items-center gap-2 rounded-2xl border p-2 transition",
              on ? "border-ink bg-card shadow-sm" : "border-line/50 bg-card/70 hover:bg-card",
            )}
          >
            <button type="button" onClick={() => onSwitch(v.id)} aria-current={on} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
              <span className="block aspect-[9/16] w-9 shrink-0 overflow-hidden rounded-md bg-black">{clip && <ClipThumb clip={clip} hoverPlay={false} />}</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-ink">{fmt(m.versionN, { n: i + 1 })}</span>
                <span className="block truncate text-[11px] text-muted">
                  {fmt(m.inline.meta, {
                    cuts: d.cuts === 1 ? m.inline.cutsOne : fmt(m.inline.cuts, { n: d.cuts }),
                    pacing: d.pacing,
                    style,
                    format: d.format,
                  })}
                </span>
              </span>
            </button>
            <button
              type="button"
              aria-pressed={sel}
              aria-label={fmt(m.wall.select, { n: i + 1 })}
              title={m.wall.selectThis}
              onClick={() => onToggleSelect(v)}
              className={cx(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition",
                sel ? "border-ink bg-ink text-white" : "border-line text-transparent hover:border-ink",
              )}
            >
              <BIcon name="check" className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function PreviewColumn({
  spec,
  before,
  n,
  player,
  previewAs,
  phoneRef,
}: {
  spec: VideoSpec;
  before: VideoSpec | null;
  n: number;
  player: SegmentPlayer | null;
  previewAs: PreviewAs;
  phoneRef: RefObject<HTMLDivElement | null>;
}) {
  const m = useMessages("batch").inline;
  const { playing } = usePlayerState(player);
  const H = before ? "min(60dvh, 620px)" : "min(72dvh, 760px)";
  const jump = (dir: -1 | 1) => {
    if (!player) return;
    const t = player.time();
    const i = Math.max(0, cutAt(spec, t));
    const c = spec.cuts[i];
    if (dir < 0) player.seek(c && t - c.start > 0.4 ? c.start : (spec.cuts[i - 1]?.start ?? 0));
    else player.seek(spec.cuts[i + 1]?.start ?? 0);
  };

  const phone = (s: VideoSpec, label: string | null, ref?: RefObject<HTMLDivElement | null>) => (
    <figure className="flex flex-col items-center gap-2">
      {label && <figcaption className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</figcaption>}
      <div
        ref={ref}
        dir="ltr"
        role="img"
        aria-label={fmt(m.preview, { n })}
        className="relative aspect-[9/16] overflow-hidden rounded-[28px] bg-black shadow-[0_20px_50px_-20px_rgba(0,0,0,0.45)]"
        style={{ width: `min(100%, calc(${H} * 0.5625))` }}
      >
        <SpecCanvas spec={s} getTime={() => player?.time() ?? 0} isPlaying={() => !!player?.playing} maxWidth={720} />
        <PhoneOverlay kind={previewAs} />
      </div>
    </figure>
  );

  return (
    <div className="flex flex-col items-center gap-3 lg:sticky lg:top-4 lg:self-start">
      <div className="flex gap-3">
        {before && phone(before, m.before)}
        {phone(spec, before ? m.after : null, phoneRef)}
      </div>
      <div className="flex items-center gap-2" dir="ltr">
        <RoundBtn label={m.prevScene} onClick={() => jump(-1)}>
          <BIcon name="toStart" />
        </RoundBtn>
        <button
          type="button"
          onClick={() => player?.toggle()}
          aria-label={playing ? m.pause : m.play}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white shadow-sm hover:bg-black"
        >
          {player ? <BIcon name={playing ? "pause" : "play"} /> : <Spinner />}
        </button>
        <RoundBtn label={m.nextScene} onClick={() => jump(1)}>
          <BIcon name="toEnd" />
        </RoundBtn>
      </div>
    </div>
  );
}
