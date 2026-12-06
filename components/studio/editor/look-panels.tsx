"use client";

import type { ColorAdjust, CutFx, FrameFormat, Grade } from "@/lib/studio/types";
import { DEFAULT_COLOR } from "@/lib/studio/types";
import { fmt } from "@/lib/i18n/config";
import { FormatIcon, GradeThumb } from "../previews";
import { cx } from "../ui";
import { Label, PillBtn, SliderRow } from "./controls";
import { clearFx, DND_FX, FX, randomizeFx, randomSeed } from "./ops";
import { useEd } from "./state";

const FORMATS: FrameFormat[] = ["portrait", "landscape", "photo", "square"];
const GRADES: Grade[] = ["none", "vivid", "punch", "warm", "cool", "bw", "bright", "faded", "subtle"];

export function FormatTiles() {
  const { m, spec, commit } = useEd();
  return (
    <div className="grid grid-cols-4 gap-2">
      {FORMATS.map((f) => {
        const on = spec.format === f;
        return (
          <button
            key={f}
            type="button"
            aria-pressed={on}
            onClick={() => commit({ ...spec, format: f })}
            className={cx(
              "flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 transition",
              on ? "border-ink bg-card-3" : "border-line/40 hover:border-line-strong",
            )}
          >
            <FormatIcon format={f} className="h-9 w-6" />
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-ink-2">{m.video.formats[f]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function GradeGrid() {
  const { spec, commit, player } = useEd();
  return (
    <div className="grid grid-cols-3 gap-2">
      {GRADES.map((g) => {
        const on = spec.grade === g;
        return (
          <button
            key={g}
            type="button"
            aria-pressed={on}
            onClick={() => commit({ ...spec, grade: g })}
            className={cx("rounded-2xl border p-1.5 transition", on ? "border-ink ring-1 ring-ink" : "border-line/40 hover:border-line-strong")}
          >
            <GradeThumb spec={spec} grade={g} getTime={() => player.time()} className="mx-auto max-w-[96px]" />
          </button>
        );
      })}
    </div>
  );
}

export function FramePanel() {
  const { m, spec, live, end } = useEd();
  return (
    <div className="space-y-4">
      <div>
        <Label>{m.video.format}</Label>
        <FormatTiles />
      </div>
      <div>
        <SliderRow
          label={m.frame.zoom}
          value={spec.zoom}
          min={0.5}
          max={2}
          step={0.01}
          reset={1}
          display={`${spec.zoom.toFixed(2)}×`}
          onChange={(zoom) => live({ ...spec, zoom })}
          onCommit={end}
        />
        <p className="mt-1.5 text-[11.5px] leading-snug text-muted">{m.frame.zoomHint}</p>
      </div>
    </div>
  );
}

type SliderKey = Exclude<keyof ColorAdjust, "effects">;
const SLIDERS: { k: SliderKey; min: number; max: number; step: number }[] = [
  { k: "exposure", min: -1, max: 1, step: 0.01 },
  { k: "contrast", min: -1, max: 1, step: 0.01 },
  { k: "saturation", min: -1, max: 1, step: 0.01 },
  { k: "hue", min: -180, max: 180, step: 1 },
  { k: "warmth", min: -1, max: 1, step: 0.01 },
  { k: "fade", min: 0, max: 1, step: 0.01 },
  { k: "grain", min: 0, max: 1, step: 0.01 },
];
const EFFECTS: (keyof ColorAdjust["effects"])[] = ["lightLeak", "duotone", "vhs", "rgbSplit", "sharpen"];

export function ColorPanel() {
  const { m, spec, live, end, commit } = useEd();
  const color = spec.color ?? DEFAULT_COLOR;
  return (
    <div className="space-y-4">
      <GradeGrid />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SLIDERS.map(({ k, min, max, step }) => (
          <SliderRow
            key={k}
            label={m.color.sliders[k]}
            value={color[k]}
            min={min}
            max={max}
            step={step}
            reset={0}
            resetHint={m.color.resetHint}
            display={k === "hue" ? `${Math.round(color[k])}°` : color[k].toFixed(2)}
            onChange={(v) => live({ ...spec, color: { ...color, [k]: v } })}
            onCommit={end}
          />
        ))}
      </div>
      <div>
        <Label>{m.color.effects}</Label>
        <div className="flex flex-wrap gap-1.5">
          {EFFECTS.map((e) => {
            const on = color.effects[e];
            return (
              <button
                key={e}
                type="button"
                aria-pressed={on}
                onClick={() => commit({ ...spec, color: { ...color, effects: { ...color.effects, [e]: !on } } })}
                className={cx(
                  "rounded-full border px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] transition",
                  on ? "border-ink bg-ink text-white" : "border-line/50 text-ink-2 hover:border-line-strong",
                )}
              >
                {m.color.effectNames[e]}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function FxChip({ fx, letter, name, title }: { fx: CutFx; letter: string; name: string; title: string }) {
  return (
    <span
      draggable
      title={title}
      onDragStart={(e) => {
        e.dataTransfer.setData(DND_FX, fx);
        e.dataTransfer.effectAllowed = "copy";
      }}
      className="inline-flex cursor-grab select-none items-center gap-1.5 rounded-full border border-line/50 bg-card py-1 pe-3 ps-1 text-[11px] font-semibold text-ink shadow-sm active:cursor-grabbing"
    >
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#ffd23f] text-[10px] font-bold text-ink">{letter}</span>
      {name}
    </span>
  );
}

export function FxPanel() {
  const { m, spec, commit } = useEd();
  return (
    <div className="space-y-4">
      <div>
        <Label>{m.fx.cutFx}</Label>
        <div className="flex flex-wrap gap-1.5">
          {FX.map((f) => (
            <FxChip key={f.id} fx={f.id} letter={f.letter} name={m.fx.names[f.id]} title={fmt(m.fx.dragTitle, { name: m.fx.names[f.id] })} />
          ))}
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-muted">{m.fx.note}</p>
      </div>
      <div>
        <Label>{m.fx.library}</Label>
        <div className="flex flex-wrap gap-2">
          <PillBtn onClick={() => commit(randomizeFx(spec, randomSeed()))}>{m.fx.randomize}</PillBtn>
          <PillBtn onClick={() => commit(clearFx(spec))} disabled={!spec.cuts.some((c) => c.fx)}>
            {m.fx.clearAll}
          </PillBtn>
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-muted">{m.fx.libraryHint}</p>
      </div>
    </div>
  );
}
