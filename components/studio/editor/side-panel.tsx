"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { CaptionStyle, ClipSource, Framing, Look, VideoSpec } from "@/lib/studio/types";
import { ACCENT_COLORS, CAPTION_STYLES, DEFAULT_CAPTION_Y, FRAMINGS, LOOKS, TEXT_COLORS } from "@/lib/studio/engine/generate";
import { addWord, deleteCut, deleteWord, setCut, splitCut, updateWord } from "@/lib/studio/engine/edit";
import { isProcedural } from "@/lib/studio/clips/collections";
import { BUILTIN_FONTS } from "@/lib/studio/fonts/builtin";
import { fontRegistry, type CustomFontRecord } from "@/lib/studio/fonts/registry";
import { CaptionStyleThumb, ProceduralThumb } from "../previews";
import { Button, Chip, cx, Eyebrow, Icon } from "../ui";
import type { Selection } from "./timeline";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line/20 px-5 py-4 last:border-0">
      <Eyebrow className="mb-2.5">{title}</Eyebrow>
      {children}
    </section>
  );
}

type Props = {
  spec: VideoSpec;
  clipPool: ClipSource[];
  selection: Selection;
  onSelect: (s: Selection) => void;
  getTime: () => number;
  signedIn: boolean;
  onCommit: (next: VideoSpec) => void;
  onLive: (next: VideoSpec) => void;
  onLiveEnd: () => void;
};

export function SidePanel({ spec, clipPool, selection, onSelect, getTime, signedIn, onCommit, onLive, onLiveEnd }: Props) {
  const [custom, setCustom] = useState<CustomFontRecord[]>(() => fontRegistry.customFonts());
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    fontRegistry.loadUserFonts().then((f) => alive && setCustom(f));
    return () => {
      alive = false;
    };
  }, [signedIn]);

  const cut = selection?.type === "cut" ? spec.cuts[selection.index] : null;
  const word = selection?.type === "word" ? spec.lyrics[selection.li]?.words[selection.wi] : null;
  const D = spec.segment.end - spec.segment.start;

  const slider = (label: string, value: number, min: number, max: number, stepV: number, apply: (v: number) => VideoSpec, fmt: (v: number) => string) => (
    <label className="block">
      <span className="flex justify-between text-xs text-muted">
        {label} <span className="tabular-nums text-ink-2">{fmt(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={stepV}
        value={value}
        onChange={(e) => onLive(apply(Number(e.target.value)))}
        onPointerUp={onLiveEnd}
        onKeyUp={onLiveEnd}
        className="mt-1.5 w-full accent-[#191a1e]"
      />
    </label>
  );

  return (
    <div className="divide-y divide-line/0">
      {cut && selection?.type === "cut" && (
        <Section title={`Cut ${selection.index + 1} · ${(cut.end - cut.start).toFixed(2)}s`}>
          <div className="grid max-h-56 grid-cols-4 gap-1.5 overflow-auto pr-1">
            {clipPool.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.name ?? c.id}
                onClick={() => onCommit(setCut(spec, selection.index, { clipId: c.id, clipOffset: 0 }, c))}
                className={cx("relative aspect-[9/16] overflow-hidden rounded-lg bg-card-2", c.id === cut.clipId && "ring-2 ring-ink ring-offset-1")}
              >
                {isProcedural(c.id) ? (
                  <ProceduralThumb clipId={c.id} />
                ) : c.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-full items-center justify-center p-1 text-[9px] text-muted">{c.name ?? "Clip"}</span>
                )}
              </button>
            ))}
          </div>
          <div className="mt-3">
            {(() => {
              const clip = clipPool.find((c) => c.id === cut.clipId) ?? spec.clips?.find((c) => c.id === cut.clipId);
              const max = clip && !isProcedural(clip.id) ? Math.max(0.1, (clip.durationSec || 10) - 0.1) : 300;
              return slider("Clip offset", Math.min(cut.clipOffset, max), 0, max, 0.05, (v) => setCut(spec, selection.index, { clipOffset: v }), (v) => `${v.toFixed(2)}s`);
            })()}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onCommit(splitCut(spec, selection.index, getTime()))}>
              <Icon name="scissors" /> Split at playhead
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={spec.cuts.length < 2}
              onClick={() => {
                onCommit(deleteCut(spec, selection.index));
                onSelect(null);
              }}
            >
              Remove cut
            </Button>
          </div>
        </Section>
      )}

      {word && selection?.type === "word" && (
        <Section title="Word">
          <input
            key={`${selection.li}-${selection.wi}-${word.text}`}
            defaultValue={word.text}
            onBlur={(e) => e.target.value !== word.text && onCommit(updateWord(spec, selection.li, selection.wi, { text: e.target.value }))}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="w-full rounded-xl border border-line/40 bg-card-3 px-3 py-2 text-sm outline-none focus:border-line"
          />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(["start", "end"] as const).map((k) => (
              <label key={k} className="text-xs text-muted">
                {k === "start" ? "Start" : "End"}
                <input
                  type="number"
                  step={0.01}
                  key={`${k}-${word[k]}`}
                  defaultValue={word[k].toFixed(2)}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && Math.abs(v - word[k]) > 0.001) onCommit(updateWord(spec, selection.li, selection.wi, { [k]: v }));
                  }}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="mt-1 w-full rounded-xl bg-card-3 px-3 py-2 text-sm tabular-nums text-ink outline-none"
                />
              </label>
            ))}
          </div>
          <Button
            size="sm"
            variant="danger"
            className="mt-3"
            onClick={() => {
              onCommit(deleteWord(spec, selection.li, selection.wi));
              onSelect(null);
            }}
          >
            Delete word
          </Button>
        </Section>
      )}

      <Section title="Caption style">
        <div className="flex flex-wrap gap-1.5">
          {CAPTION_STYLES.map((s) => (
            <Chip
              key={s.id}
              active={spec.captionStyle === s.id}
              className="pl-1.5"
              onClick={() =>
                onCommit({
                  ...spec,
                  captionStyle: s.id as CaptionStyle,
                  captionY: Math.abs(spec.captionY - DEFAULT_CAPTION_Y[spec.captionStyle]) < 0.06 ? DEFAULT_CAPTION_Y[s.id] : spec.captionY,
                })
              }
            >
              <CaptionStyleThumb style={s.id} font={spec.font} />
              {s.label}
            </Chip>
          ))}
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="mt-2"
          onClick={() => {
            const r = addWord(spec, getTime());
            onCommit(r.spec);
            onSelect({ type: "word", li: r.li, wi: r.wi });
          }}
        >
          <Icon name="plus" /> Add word at playhead
        </Button>
      </Section>

      <Section title="Font">
        <div className="flex flex-wrap gap-1.5">
          {BUILTIN_FONTS.map((f) => (
            <Chip key={f.id} active={spec.font === f.id} onClick={() => onCommit({ ...spec, font: f.id })}>
              <span className={cx(f.className, "text-[14px] leading-none")}>{f.label}</span>
            </Chip>
          ))}
          {custom.map((f) => (
            <Chip
              key={f.id}
              active={spec.font === `custom:${f.id}`}
              onClick={() => void fontRegistry.ensure([`custom:${f.id}`]).then(() => onCommit({ ...spec, font: `custom:${f.id}` }))}
            >
              ✎ {f.name}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Colors">
        <div className="space-y-3">
          {(
            [
              ["Text", "textColor", TEXT_COLORS],
              ["Accent", "accentColor", ACCENT_COLORS],
            ] as const
          ).map(([label, key, swatches]) => (
            <div key={key} className="flex items-center gap-2">
              <span className="w-12 text-xs text-muted">{label}</span>
              <input
                type="color"
                value={spec[key]}
                onChange={(e) => onLive({ ...spec, [key]: e.target.value })}
                onBlur={onLiveEnd}
                className="h-7 w-9 cursor-pointer rounded-md border border-line/40 bg-transparent"
              />
              <div className="flex flex-wrap gap-1">
                {[...new Set(swatches)].slice(0, 7).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    onClick={() => onCommit({ ...spec, [key]: c })}
                    className={cx("h-5 w-5 rounded-full border border-black/10", spec[key].toLowerCase() === c && "ring-2 ring-ink ring-offset-1")}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Caption placement">
        <div className="space-y-3">
          {slider("Position", spec.captionY, 0.12, 0.88, 0.01, (v) => ({ ...spec, captionY: v }), (v) => `${Math.round(v * 100)}%`)}
          {slider("Size", spec.captionScale, 0.5, 1.8, 0.01, (v) => ({ ...spec, captionScale: v }), (v) => `${Math.round(v * 100)}%`)}
        </div>
      </Section>

      <Section title="Look">
        <div className="flex flex-wrap gap-1.5">
          {LOOKS.map((l) => (
            <Chip key={l.id} active={spec.look === l.id} onClick={() => onCommit({ ...spec, look: l.id as Look })}>
              {l.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Framing">
        <div className="flex flex-wrap gap-1.5">
          {FRAMINGS.map((f) => (
            <Chip
              key={f.id}
              active={spec.framing === f.id}
              onClick={() => {
                const next: VideoSpec = { ...spec, framing: f.id as Framing };
                // Split needs a second clip: borrow one from the pool.
                if (f.id === "split" && (spec.clips?.length ?? 0) < 2) {
                  const extra = clipPool.find((c) => !spec.clips?.some((x) => x.id === c.id));
                  if (extra) next.clips = [...(spec.clips ?? []), extra];
                }
                onCommit(next);
              }}
            >
              {f.label}
            </Chip>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted">Duration {D.toFixed(1)}s · {spec.cuts.length} cuts · seed {spec.seed}</p>
      </Section>
    </div>
  );
}
