"use client";
// Lyric style tiles: black tiles with a live, animated mini rendering of the style (rAF only while visible).
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { CaptionChoice, CaptionPresetId, CaptionStyleDef, Reveal } from "@/lib/studio/types";
import { CAPTION_PRESET_IDS } from "@/lib/studio/types";
import { CAPTION_PRESETS, resolveCaption } from "@/lib/studio/captions/presets";
import { drawStyleSample } from "@/lib/studio/captions/draw";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { fitCanvas, useInView, useTick } from "../hooks";
import { cx } from "../ui";

const REDUCED = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

// Canvas that loops a caption style over `text`. Also used by the builder preview and font cards.
export function StyleCanvas({
  style,
  text,
  bg = "#000000",
  reveal,
  unit,
  className,
}: {
  style: CaptionStyleDef;
  text: string;
  bg?: string;
  reveal?: Reveal;
  unit?: number; // CSS px for style size 1 (default scales with the tile)
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref);
  const reduced = useReducedMotion();
  const last = useRef(0);
  const ratio = useRef(1);

  const paint = useCallback(
    (now: number) => {
      const c = ref.current;
      if (!c || !c.width) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, c.width, c.height);
      const words = text.trim().split(/\s+/).length;
      const dpr = ratio.current;
      drawStyleSample(ctx, style, {
        W: c.width,
        H: c.height,
        t: reduced ? 0.6 + words * 0.34 : now / 1000,
        text,
        reveal,
        unit: unit ? unit * dpr : undefined,
      });
    },
    [style, text, bg, reveal, unit, reduced],
  );

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ro = new ResizeObserver((entries) => {
      const { w } = fitCanvas(c, 1400);
      ratio.current = w / Math.max(1, entries[0]?.contentRect.width ?? w);
      paint(performance.now());
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, [paint]);

  useEffect(() => {
    if (reduced || !inView) paint(performance.now());
  }, [reduced, inView, paint]);

  useTick(
    (now) => {
      if (now - last.current < 32) return;
      last.current = now;
      paint(now);
    },
    inView && !reduced,
  );

  return <canvas ref={ref} aria-hidden className={cx("block h-full w-full", className)} />;
}

function Check() {
  return (
    <span className="absolute end-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-white text-ink shadow">
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7" />
      </svg>
    </span>
  );
}

const tileClass = (size: "sm" | "md", selected?: boolean, interactive?: boolean, className?: string) =>
  cx(
    "relative block w-full overflow-hidden rounded-[14px] bg-black outline-none transition",
    size === "sm" ? "aspect-[16/11]" : "aspect-[16/10]",
    selected ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : interactive && "hover:ring-2 hover:ring-line-strong focus-visible:ring-2 focus-visible:ring-ink",
    className,
  );

export function PresetTile({
  choice,
  selected,
  onClick,
  size = "md",
  sampleText,
  className,
}: {
  choice: CaptionChoice;
  selected?: boolean;
  onClick?: () => void;
  size?: "sm" | "md";
  sampleText?: string;
  className?: string;
}) {
  const m = useMessages("fonts");
  const meta = "preset" in choice ? CAPTION_PRESETS[choice.preset] : undefined;
  const style = resolveCaption(choice);
  const label = meta?.label ?? m.tiles.custom;
  const body = (
    <>
      <StyleCanvas style={style} text={sampleText ?? label} bg={meta?.tileBg ?? "#000000"} />
      {selected && <Check />}
    </>
  );
  if (!onClick) {
    return (
      <div role="img" aria-label={fmt(m.tiles.style, { name: label })} className={tileClass(size, selected, false, className)}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      aria-label={fmt(m.tiles.style, { name: label })}
      title={label}
      onClick={onClick}
      className={tileClass(size, selected, true, className)}
    >
      {body}
    </button>
  );
}

// The "CUSTOM" tile that opens "Make your own font".
export function CustomTile({ onClick, selected, size = "md", className }: { onClick: () => void; selected?: boolean; size?: "sm" | "md"; className?: string }) {
  const m = useMessages("fonts");
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      title={m.tiles.customHint}
      onClick={onClick}
      className={cx(tileClass(size, selected, true, className), "grid place-items-center")}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
        </svg>
        {m.tiles.custom}
      </span>
      {selected && <Check />}
    </button>
  );
}

type GridBase = { ids?: readonly CaptionPresetId[]; size?: "sm" | "md"; className?: string; sampleText?: string };
type SingleGrid = GridBase & {
  multi?: false;
  value: CaptionChoice | null;
  onChange: (choice: CaptionChoice) => void;
  onCustom?: () => void; // shows the CUSTOM tile at the end
};
type MultiGrid = GridBase & { multi: true; value: CaptionPresetId[]; onChange: (ids: CaptionPresetId[]) => void };

// Grid of preset tiles. Single mode picks one style (+ optional CUSTOM tile); multi mode toggles a set.
export function PresetGrid(props: SingleGrid | MultiGrid) {
  const ids = props.ids ?? CAPTION_PRESET_IDS;
  const size = props.size ?? "md";
  return (
    <div className={cx("grid gap-2.5", props.className ?? "grid-cols-3")}>
      {ids.map((id) => {
        const selected = props.multi ? props.value.includes(id) : !!props.value && "preset" in props.value && props.value.preset === id;
        const onClick = () => {
          if (props.multi) props.onChange(selected ? props.value.filter((x) => x !== id) : [...props.value, id]);
          else props.onChange({ preset: id });
        };
        return <PresetTile key={id} choice={{ preset: id }} selected={selected} onClick={onClick} size={size} sampleText={props.sampleText} />;
      })}
      {!props.multi && props.onCustom && (
        <CustomTile size={size} onClick={props.onCustom} selected={!!props.value && "custom" in props.value} />
      )}
    </div>
  );
}
