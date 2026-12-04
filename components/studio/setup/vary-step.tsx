"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { BatchSettings, CaptionStyle, Framing, Look, VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { CAPTION_STYLES, FRAMINGS, LOOKS, PACINGS } from "@/lib/studio/engine/generate";
import { BUILTIN_FONTS } from "@/lib/studio/fonts/builtin";
import { fontRegistry, type CustomFontRecord } from "@/lib/studio/fonts/registry";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { CaptionStyleThumb, LookThumb, SpecCanvas } from "../previews";
import { Button, Card, Chip, cx, Eyebrow, Icon, RegenIcon, Segmented, Toggle } from "../ui";

export type VaryState = Pick<BatchSettings, "captionStyles" | "looks" | "framings" | "fonts" | "pacing" | "count" | "aspect" | "showLyrics">;

function toggle<T>(list: T[], v: T): T[] {
  if (list.includes(v)) return list.length > 1 ? list.filter((x) => x !== v) : list;
  return [...list, v];
}

function Section({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-b border-line/20 py-5 first:pt-0 last:border-0 last:pb-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <Eyebrow>{title}</Eyebrow>
          {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

export function VaryStep({
  env,
  value,
  onChange,
  sample,
  onShuffle,
  player,
  playing,
  onGenerate,
  generating,
}: {
  env: StudioEnv;
  value: VaryState;
  onChange: (v: VaryState) => void;
  sample: VideoSpec | null;
  onShuffle: () => void;
  player: SegmentPlayer | null;
  playing: boolean;
  onGenerate: () => void;
  generating: boolean;
}) {
  const [custom, setCustom] = useState<CustomFontRecord[]>([]);
  useEffect(() => {
    if (!env.user) return;
    let alive = true;
    fontRegistry.loadUserFonts().then((f) => alive && setCustom(f));
    return () => {
      alive = false;
    };
  }, [env.user]);

  const set = <K extends keyof VaryState>(k: K, v: VaryState[K]) => onChange({ ...value, [k]: v });
  const all = <T,>(k: "captionStyles" | "looks" | "framings" | "fonts", ids: T[]) =>
    set(k, ((value[k] as unknown[]).length === ids.length ? [ids[0]] : ids) as never);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card className="p-5 sm:p-6">
        <div className="mb-5">
          <Eyebrow>Choose what gets varied</Eyebrow>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">Every video mixes these differently</h2>
        </div>

        <Section
          title="Caption styles"
          action={
            <button className="text-xs font-medium text-muted hover:text-ink" onClick={() => all("captionStyles", CAPTION_STYLES.map((s) => s.id))}>
              {value.captionStyles.length === CAPTION_STYLES.length ? "Clear" : "All"}
            </button>
          }
        >
          <div className="flex flex-wrap gap-2">
            {CAPTION_STYLES.map((s) => (
              <Chip
                key={s.id}
                active={value.captionStyles.includes(s.id)}
                onClick={() => set("captionStyles", toggle<CaptionStyle>(value.captionStyles, s.id))}
                className="pl-1.5"
              >
                <CaptionStyleThumb style={s.id} font={value.fonts[0] ?? "Inter"} />
                {s.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section
          title="Looks"
          action={
            <button className="text-xs font-medium text-muted hover:text-ink" onClick={() => all("looks", LOOKS.map((s) => s.id))}>
              {value.looks.length === LOOKS.length ? "Clear" : "All"}
            </button>
          }
        >
          <div className="flex flex-wrap gap-2">
            {LOOKS.map((l) => (
              <Chip key={l.id} active={value.looks.includes(l.id)} onClick={() => set("looks", toggle<Look>(value.looks, l.id))} className="pl-1.5">
                <LookThumb look={l.id} />
                {l.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Framing">
          <div className="flex flex-wrap gap-2">
            {FRAMINGS.map((f) => (
              <Chip key={f.id} active={value.framings.includes(f.id)} onClick={() => set("framings", toggle<Framing>(value.framings, f.id))}>
                {f.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Fonts" hint={env.user ? undefined : "Sign in to use fonts you make yourself."}>
          <div className="flex flex-wrap gap-2">
            {BUILTIN_FONTS.map((f) => (
              <Chip key={f.id} active={value.fonts.includes(f.id)} onClick={() => set("fonts", toggle(value.fonts, f.id))}>
                <span className={cx(f.className, "text-[14px] leading-none")}>{f.label}</span>
              </Chip>
            ))}
            {custom.map((f) => {
              const id = `custom:${f.id}`;
              return (
                <Chip key={id} active={value.fonts.includes(id)} onClick={() => set("fonts", toggle(value.fonts, id))}>
                  ✎ {f.name}
                </Chip>
              );
            })}
          </div>
        </Section>

        <Section title="Pacing" hint={PACINGS.find((p) => p.id === value.pacing)?.hint}>
          <Segmented value={value.pacing} onChange={(p) => set("pacing", p)} options={PACINGS.map((p) => ({ id: p.id, label: p.label }))} />
        </Section>

        <Section title="Format">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              value={value.aspect}
              onChange={(a) => set("aspect", a)}
              options={[
                { id: "9:16", label: "9:16" },
                { id: "4:5", label: "4:5" },
                { id: "1:1", label: "1:1" },
              ]}
            />
            <Segmented
              value={value.count}
              onChange={(c) => set("count", c)}
              options={[6, 12, 24].map((n) => ({ id: n, label: `${n} videos` }))}
            />
            <Toggle checked={value.showLyrics} onChange={(v) => set("showLyrics", v)} label="Lyrics" />
          </div>
        </Section>
      </Card>

      <div className="lg:sticky lg:top-20 lg:self-start">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <Eyebrow>Sample</Eyebrow>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => player?.toggle()} aria-label={playing ? "Pause" : "Play"}>
                <Icon name={playing ? "pause" : "play"} />
              </Button>
              <Button size="sm" variant="ghost" onClick={onShuffle} aria-label="Another sample">
                <RegenIcon />
              </Button>
            </div>
          </div>
          <div
            className={cx(
              "mx-auto overflow-hidden rounded-2xl bg-black",
              value.aspect === "9:16" ? "aspect-[9/16] w-[220px]" : value.aspect === "4:5" ? "aspect-[4/5] w-[260px]" : "aspect-square w-[260px]",
            )}
          >
            {sample && (
              <SpecCanvas
                spec={sample}
                getTime={() => player?.time() ?? 0}
                isPlaying={() => !!player?.playing}
                maxWidth={440}
              />
            )}
          </div>
          <p className="mt-3 text-center text-xs text-muted">One of {value.count}. The batch plays them all side by side.</p>
        </Card>
        <Button variant="primary" size="lg" className="mt-4 w-full" onClick={onGenerate} disabled={generating}>
          {generating ? <RegenIcon spinning className="h-5 w-5" /> : null}
          {generating ? "Building your batch…" : `Generate ${value.count} videos`}
        </Button>
      </div>
    </div>
  );
}
