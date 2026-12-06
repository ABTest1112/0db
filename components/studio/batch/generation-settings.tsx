"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CAPTION_PRESET_IDS,
  DEFAULT_GENERATION,
  type BatchSettings,
  type CaptionStyleDef,
  type ClipSource,
  type FootageSource,
  type FrameFormat,
  type GenerationSettings,
  type Grade,
  type HookMode,
  type VideoSpec,
} from "@/lib/studio/types";
import type { StudioBatch } from "@/lib/studio/repo";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { clipsForSource, exampleCuts, specDuration } from "@/lib/studio/engine/generate";
import { pickHookIdeas } from "@/lib/studio/hook-ideas";
import { createRng } from "@/lib/studio/prng";
import { listMyFonts, type MyFont } from "@/lib/studio/fonts/client";
import { PresetTile } from "../captions/preset-tile";
import { ClipThumb, FormatIcon, GradeThumb, SpecCanvas } from "../previews";
import { cx, Spinner } from "../ui";
import { CloseButton, Dialog, Label, PillButton } from "./dialog";
import { FootageTab } from "./footage-tab";
import { BIcon } from "./icons";
import { PresetsRow } from "./presets-row";
import type { PresetData } from "./presets";

const GRADES: Grade[] = ["none", "vivid", "punch", "warm", "cool", "bw", "bright", "faded", "subtle"];
const FORMATS: FrameFormat[] = ["portrait", "landscape", "photo", "square"];
const RATIO: Record<FrameFormat, string> = { portrait: "9:16", landscape: "16:9", photo: "3:2", square: "1:1" };
const FONTS_VISIBLE = 6;
const CUT_MIN = 0.5;
const CUT_MAX = 6;

const sameStyle = (a: CaptionStyleDef, b: CaptionStyleDef) => JSON.stringify(a) === JSON.stringify(b);

export function GenerationSettingsModal({
  open,
  onClose,
  batch,
  remote,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  batch: StudioBatch;
  remote: boolean;
  onSave: (settings: BatchSettings) => Promise<void>;
}) {
  if (!open) return null;
  return <Modal onClose={onClose} batch={batch} remote={remote} onSave={onSave} />;
}

function Modal({ onClose, batch, remote, onSave }: { onClose: () => void; batch: StudioBatch; remote: boolean; onSave: (s: BatchSettings) => Promise<void> }) {
  const m = useMessages("batch").settings;
  const titleId = useId();
  const [draft, setDraft] = useState<BatchSettings>(() => ({
    ...batch.settings,
    footage:
      batch.settings.footage.length || !batch.settings.clips.length
        ? batch.settings.footage
        : [{ type: "own", clipIds: batch.settings.clips.map((c) => c.id) }],
    generation: { ...DEFAULT_GENERATION, ...batch.settings.generation },
  }));
  const [tab, setTab] = useState<"variations" | "footage">("variations");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gen = draft.generation;
  const setGen = (patch: Partial<GenerationSettings>) => setDraft((d) => ({ ...d, generation: { ...d.generation, ...patch } }));
  const sample = batch.videos[0]?.spec ?? null;

  const applyPreset = (data: PresetData) =>
    setDraft((d) => ({
      ...d,
      ...(data.settings ? { generation: { ...DEFAULT_GENERATION, ...data.settings } } : {}),
      ...(data.footage ? { footage: data.footage, clips: mergeClips(d.clips, data.clips ?? []) } : {}),
    }));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      onClose();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : m.saveError);
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy={titleId} className="flex h-[min(920px,94dvh)] max-w-[1120px] flex-col">
      <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-7">
        <div>
          <h2 id={titleId} className="text-xl font-semibold tracking-tight text-ink">
            {m.title}
          </h2>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">{m.sub}</p>
        </div>
        <CloseButton onClick={onClose} label={m.close} className="-me-2" />
      </div>

      <div role="tablist" className="mt-4 flex gap-1 border-b border-line/40 px-5 sm:px-7">
        {(["variations", "footage"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx(
              "-mb-px border-b-2 px-3 pb-2.5 text-xs font-semibold uppercase tracking-[0.1em] transition",
              tab === t ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {m.tabs[t]}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
        {tab === "variations" ? (
          <div className="flex flex-col gap-7">
            <PresetsRow
              kind="variations"
              remote={remote}
              getData={() => ({ settings: draft.generation })}
              onApply={applyPreset}
            />
            <FontSection gen={gen} setGen={setGen} />
            <GradeSection gen={gen} setGen={setGen} sample={sample} />
            <FramingSection gen={gen} setGen={setGen} />
            <HookSection gen={gen} setGen={setGen} />
            <CutsSection gen={gen} setGen={setGen} batch={batch} draft={draft} />
          </div>
        ) : (
          <FootageTab draft={draft} setDraft={setDraft} remote={remote} onApplyPreset={applyPreset} />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/40 px-5 py-4 sm:px-7">
        {error && (
          <p role="alert" className="me-auto text-xs text-red-600">
            {error}
          </p>
        )}
        <PillButton onClick={onClose}>{m.cancel}</PillButton>
        <PillButton variant="black" onClick={() => void save()} disabled={saving || (!draft.footage.length && !draft.clips.length)}>
          {saving && <Spinner className="h-3 w-3" />}
          {m.save}
        </PillButton>
      </div>
    </Dialog>
  );
}

function mergeClips(a: ClipSource[], b: ClipSource[]) {
  const ids = new Set(a.map((c) => c.id));
  return [...a, ...b.filter((c) => !ids.has(c.id))];
}

type SectionProps = { gen: GenerationSettings; setGen: (p: Partial<GenerationSettings>) => void };

function Section({
  title,
  summary,
  all,
  none,
  onAll,
  onNone,
  children,
}: {
  title: string;
  summary: string;
  all: boolean;
  none: boolean;
  onAll: () => void;
  onNone: () => void;
  children: ReactNode;
}) {
  const m = useMessages("batch").settings;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{title}</h3>
        <p className="min-w-0 flex-1 text-xs text-muted">{summary}</p>
        <div role="group" aria-label={title} className="inline-flex rounded-full border border-line/50 bg-card-2 p-0.5">
          {(
            [
              [m.all, all, onAll],
              [m.none, none, onNone],
            ] as const
          ).map(([label, on, fn]) => (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={fn}
              className={cx(
                "h-6 rounded-full px-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition",
                on ? "bg-ink text-white" : "text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {children}
    </section>
  );
}

function FontSection({ gen, setGen }: SectionProps) {
  const m = useMessages("batch").settings.font;
  const [expanded, setExpanded] = useState(false);
  const [mine, setMine] = useState<(MyFont & { style: CaptionStyleDef })[]>([]);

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

  const total = CAPTION_PRESET_IDS.length + mine.length;
  const customOn = (s: CaptionStyleDef) => gen.customStyles.some((x) => sameStyle(x, s));
  const n = gen.presets.length + mine.filter((f) => customOn(f.style)).length;
  const summary = n === total ? fmt(m.summaryAll, { total }) : n === 0 ? m.summaryNone : fmt(m.summary, { n, total });
  const hidden = CAPTION_PRESET_IDS.slice(FONTS_VISIBLE);
  const shown = expanded ? CAPTION_PRESET_IDS : CAPTION_PRESET_IDS.slice(0, FONTS_VISIBLE);
  const dashed =
    "flex aspect-[16/11] w-full flex-col items-center justify-center gap-1 rounded-[14px] border-2 border-dashed border-line px-2 text-center transition hover:border-ink";

  return (
    <Section
      title={m.title}
      summary={summary}
      all={n === total}
      none={n === 0}
      onAll={() => setGen({ presets: [...CAPTION_PRESET_IDS], customStyles: mine.map((f) => f.style) })}
      onNone={() => setGen({ presets: [], customStyles: [] })}
    >
      <div className="grid grid-cols-2 gap-2.5 min-[480px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
        {shown.map((id) => {
          const on = gen.presets.includes(id);
          return (
            <PresetTile
              key={id}
              choice={{ preset: id }}
              size="sm"
              selected={on}
              onClick={() => setGen({ presets: on ? gen.presets.filter((p) => p !== id) : [...gen.presets, id] })}
            />
          );
        })}
        {expanded &&
          mine.map((f) => {
            const on = customOn(f.style);
            return (
              <div key={f.id} className="flex flex-col gap-1">
                <PresetTile
                  choice={{ custom: f.style, savedFontId: f.id }}
                  size="sm"
                  sampleText={f.name}
                  selected={on}
                  onClick={() =>
                    setGen({ customStyles: on ? gen.customStyles.filter((s) => !sameStyle(s, f.style)) : [...gen.customStyles, f.style] })
                  }
                />
              </div>
            );
          })}
        {!expanded ? (
          <button type="button" onClick={() => setExpanded(true)} className={dashed}>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{fmt(m.more, { total })}</span>
            <span className="text-[10.5px] leading-tight text-muted">
              {fmt(m.moreSub, {
                more: hidden.length + mine.length,
                picked: hidden.filter((id) => gen.presets.includes(id)).length + mine.filter((f) => customOn(f.style)).length,
              })}
            </span>
          </button>
        ) : (
          <button type="button" onClick={() => setExpanded(false)} className={dashed}>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{m.fewer}</span>
          </button>
        )}
      </div>
      {expanded && mine.length > 0 && <p className="mt-2 text-[11px] text-muted">{m.mine}</p>}
    </Section>
  );
}

function GradeSection({ gen, setGen, sample }: SectionProps & { sample: VideoSpec | null }) {
  const m = useMessages("batch").settings.grade;
  const n = gen.grades.length;
  return (
    <Section
      title={m.title}
      summary={n ? fmt(m.some, { n }) : m.none}
      all={n === GRADES.length}
      none={n === 0}
      onAll={() => setGen({ grades: [...GRADES] })}
      onNone={() => setGen({ grades: [] })}
    >
      <div className="grid grid-cols-3 gap-2.5 min-[480px]:grid-cols-5 lg:grid-cols-9">
        {GRADES.map((g) => {
          const on = gen.grades.includes(g);
          return (
            <button
              key={g}
              type="button"
              aria-pressed={on}
              onClick={() => setGen({ grades: on ? gen.grades.filter((x) => x !== g) : [...gen.grades, g] })}
              className={cx("rounded-2xl p-1.5 transition", on ? "bg-card-3 ring-2 ring-ink" : "hover:bg-card-2")}
            >
              {sample ? (
                <GradeThumb spec={sample} grade={g} />
              ) : (
                <span className="block aspect-[9/16] rounded-[10px] bg-black" />
              )}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function FramingSection({ gen, setGen }: SectionProps) {
  const m = useMessages("batch").settings.framing;
  const n = gen.formats.length;
  const summary = n === 4 ? m.all : n === 1 ? m.one : n === 0 ? m.none : fmt(m.some, { n });
  return (
    <Section
      title={m.title}
      summary={summary}
      all={n === 4}
      none={n === 0}
      onAll={() => setGen({ formats: [...FORMATS] })}
      onNone={() => setGen({ formats: [] })}
    >
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {FORMATS.map((f) => {
          const on = gen.formats.includes(f);
          return (
            <button
              key={f}
              type="button"
              aria-pressed={on}
              onClick={() => setGen({ formats: on ? gen.formats.filter((x) => x !== f) : [...gen.formats, f] })}
              className={cx(
                "flex items-center gap-3 rounded-2xl border px-4 py-3 text-start transition",
                on ? "border-ink bg-card-3 ring-1 ring-ink" : "border-line/50 hover:border-line-strong",
              )}
            >
              <FormatIcon format={f} className="h-11 text-ink" />
              <span>
                <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">{m.names[f]}</span>
                <span className="block text-xs tabular-nums text-muted" dir="ltr">
                  {RATIO[f]}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function HookSection({ gen, setGen }: SectionProps) {
  const m = useMessages("batch").settings.hook;
  const locale = useLocale();
  const ideas = useMemo(() => pickHookIdeas(8, locale, 11), [locale]);
  const [k, setK] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setK((x) => x + 1), 2200);
    return () => clearInterval(id);
  }, []);
  const mode = gen.hookMode;
  const noHook = mode !== "all";
  const addOn = mode !== "none";
  const set = (hookMode: HookMode) => setGen({ hookMode });
  const summary = mode === "none" ? m.none : mode === "all" ? m.all : m.some;

  return (
    <Section title={m.title} summary={summary} all={mode === "all"} none={mode === "none"} onAll={() => set("all")} onNone={() => set("none")}>
      <div className="grid grid-cols-2 gap-2.5 sm:max-w-md">
        <button
          type="button"
          aria-pressed={noHook}
          onClick={() => set(noHook ? (addOn ? "all" : "none") : "some")}
          className={cx(
            "flex aspect-[16/11] items-center justify-center rounded-[14px] bg-black text-[12px] font-semibold uppercase tracking-[0.12em] text-white transition",
            noHook ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : "opacity-70 hover:opacity-100",
          )}
        >
          {m.noHook}
        </button>
        <button
          type="button"
          aria-pressed={addOn}
          onClick={() => set(addOn ? (noHook ? "none" : "all") : "some")}
          className={cx(
            "flex aspect-[16/11] flex-col justify-between overflow-hidden rounded-[14px] bg-[#1c1d22] p-2.5 text-start transition",
            addOn ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : "opacity-70 hover:opacity-100",
          )}
        >
          <span key={k} dir="auto" className="line-clamp-3 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold leading-snug text-black">
            {ideas[k % ideas.length]}
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white">{m.addHooks}</span>
        </button>
      </div>
    </Section>
  );
}

function CutsSection({ gen, setGen, batch, draft }: SectionProps & { batch: StudioBatch; draft: BatchSettings }) {
  const m = useMessages("batch").settings.cuts;
  const base = batch.videos[0]?.spec ?? null;
  const [seed, setSeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const clockRef = useRef({ t0: 0, offset: 0, playing: true });
  const D = base ? specDuration(base) : Math.max(0.5, draft.segment.end - draft.segment.start);
  const every = Math.min(CUT_MAX, Math.max(CUT_MIN, gen.cutEvery || 2));

  const example = useMemo(() => {
    const bounds = exampleCuts(D, every, draft.analysis);
    const pool = draft.footage.length ? clipsForSource(draft, draft.footage[0]) : draft.clips;
    const clips = pool.length ? pool : (base?.clips ?? []);
    const rng = createRng(seed);
    const order = rng.shuffle(clips);
    const cuts = bounds.slice(0, -1).map((start, i) => {
      const clip = order[i % Math.max(1, order.length)];
      const len = bounds[i + 1] - start;
      const room = clip?.durationSec ? Math.max(0, clip.durationSec - len - 0.05) : 0;
      return { start, end: bounds[i + 1], clipId: clip?.id ?? "", clipOffset: Math.round(rng.next() * room * 100) / 100 };
    });
    const used = new Set(cuts.map((c) => c.clipId));
    const spec: VideoSpec | null = base ? { ...base, cuts, clips: clips.filter((c) => used.has(c.id)), hook: null } : null;
    return { cuts, spec, clips };
  }, [D, every, draft, base, seed]);

  const getTime = () => {
    const c = clockRef.current;
    if (!c.t0) c.t0 = performance.now();
    return c.playing ? (c.offset + (performance.now() - c.t0) / 1000) % D : c.offset;
  };
  const toggle = () => {
    const c = clockRef.current;
    if (c.playing) {
      c.offset = getTime();
      c.playing = false;
    } else {
      c.t0 = performance.now();
      c.playing = true;
    }
    setPlaying(c.playing);
  };

  const count = example.cuts.length;
  const sliderValue = CUT_MAX + CUT_MIN - every;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{m.title}</h3>
        <p className="text-xs text-muted">{fmt(m.summary, { s: every.toFixed(1) })}</p>
      </div>
      <div className="grid gap-5 rounded-[22px] border border-line/50 p-4 sm:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center gap-2">
          <Label className="self-start">{m.example}</Label>
          <div className="relative aspect-[9/16] w-[132px] overflow-hidden rounded-[14px] bg-black" dir="ltr">
            {example.spec && (
              <SpecCanvas spec={example.spec} getTime={getTime} isPlaying={() => clockRef.current.playing} maxWidth={280} fps={24} />
            )}
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? m.pause : m.play}
              title={playing ? m.pause : m.play}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-white hover:bg-black"
            >
              <BIcon name={playing ? "pause" : "play"} className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSeed((s) => s + 1)}
              aria-label={m.shuffle}
              title={m.shuffle}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line/60 text-ink hover:bg-card-2"
            >
              <BIcon name="shuffle" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-4">
          <div>
            <p className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{count === 1 ? m.countOne : fmt(m.count, { n: count })}</p>
            <p className="mt-0.5 text-sm text-muted tabular-nums">{fmt(m.every, { s: every.toFixed(1) })}</p>
          </div>
          <div className="flex items-center gap-3">
            <span title={m.fewer} className="text-muted">
              <BIcon name="fewerCuts" className="h-5 w-5" />
              <span className="sr-only">{m.fewer}</span>
            </span>
            <input
              type="range"
              min={CUT_MIN}
              max={CUT_MAX}
              step={0.1}
              value={sliderValue}
              aria-label={m.slider}
              aria-valuetext={fmt(m.every, { s: every.toFixed(1) })}
              onChange={(e) => setGen({ cutEvery: Math.round((CUT_MAX + CUT_MIN - Number(e.target.value)) * 10) / 10 })}
              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-black"
            />
            <span title={m.more} className="text-muted">
              <BIcon name="moreCuts" className="h-5 w-5" />
              <span className="sr-only">{m.more}</span>
            </span>
          </div>
          <div role="img" aria-label={m.strip} dir="ltr" className="flex h-16 w-full gap-0.5 overflow-hidden rounded-xl bg-card-2">
            {example.cuts.map((c, i) => {
              const clip = example.clips.find((x) => x.id === c.clipId);
              return (
                <span key={i} className="relative h-full min-w-[3px] overflow-hidden bg-black" style={{ flexGrow: c.end - c.start, flexBasis: 0 }}>
                  {clip && <ClipThumb clip={clip} hoverPlay={false} />}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
