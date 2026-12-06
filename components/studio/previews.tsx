"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ClipSource, FrameFormat, Grade, VideoSpec } from "@/lib/studio/types";
import { AssetManager, proceduralIdOf } from "@/lib/studio/engine/assets";
import { formatRect, renderFrame, type RenderOptions } from "@/lib/studio/engine/render";
import { drawProcedural } from "@/lib/studio/clips/procedural";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { fitCanvas, useInView, useTick } from "./hooks";
import { cx } from "./ui";

type SpecCanvasProps = {
  spec: VideoSpec;
  getTime: () => number;
  isPlaying: () => boolean;
  className?: string;
  maxWidth?: number; // backing-store cap in device px (wall tiles stay low-res)
  fps?: number;
  assets?: AssetManager;
  onFrame?: (t: number) => void;
  override?: RenderOptions["override"];
  captions?: boolean;
  hook?: boolean;
};

// Renders a VideoSpec with the shared renderer on the shared rAF ticker, only while on screen.
export function SpecCanvas({
  spec,
  getTime,
  isPlaying,
  className,
  maxWidth = 540,
  fps = 30,
  assets: external,
  onFrame,
  override,
  captions,
  hook,
}: SpecCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref, "100px");
  const own = useMemo(() => (external ? null : new AssetManager("preview")), [external]);
  const assets = external ?? own!;
  const last = useRef({ at: 0, t: -1, spec: null as VideoSpec | null, override: undefined as unknown, w: 0, h: 0 });

  useEffect(() => {
    assets.register(spec.clips);
  }, [assets, spec.clips]);

  useEffect(() => {
    if (inView) return;
    if (own) own.release();
    else assets.pauseAll();
  }, [inView, own, assets]);

  useEffect(() => () => own?.dispose(), [own]);

  useTick((now) => {
    const c = ref.current;
    if (!c) return;
    const l = last.current;
    if (now - l.at < 1000 / fps - 2) return;
    const playing = isPlaying();
    const t = getTime();
    const { w, h } = fitCanvas(c, maxWidth);
    assets.sync(spec, t, playing);
    // Paused and nothing changed: skip, but refresh now and then for late-decoding video frames.
    const changed = playing || t !== l.t || spec !== l.spec || override !== l.override || w !== l.w || h !== l.h;
    if (!changed && !assets.isLoading(spec, t) && now - l.at < 400) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    renderFrame(ctx, spec, t, assets, w, h, { mode: "preview", override, captions, hook });
    last.current = { at: now, t, spec, override, w, h };
    onFrame?.(t);
  }, inView);

  return <canvas ref={ref} className={cx("block h-full w-full", className)} />;
}

// Grade tiles in one editor share a single manager: one decoder, drawn N times.
let thumbAssets: AssetManager | null = null;
let thumbUsers = 0;
function useThumbAssets(external?: AssetManager) {
  const [shared] = useState(() => (external ? null : (thumbAssets ??= new AssetManager("preview"))));
  useEffect(() => {
    if (!shared) return;
    thumbUsers++;
    return () => {
      thumbUsers--;
      if (thumbUsers <= 0) shared.release();
    };
  }, [shared]);
  return external ?? shared!;
}

function firstFrameTime(spec: VideoSpec) {
  const c = spec.cuts[0];
  return c ? Math.min(c.start + 0.5, (c.start + c.end) / 2) : 0;
}

// LOOK / COLOR GRADE tile: the current frame of this video with `grade` applied, label underneath.
export function GradeThumb({
  spec,
  grade,
  t,
  getTime,
  isPlaying,
  className,
  showLabel = true,
  assets: external,
}: {
  spec: VideoSpec;
  grade: Grade;
  t?: number;
  getTime?: () => number;
  isPlaying?: () => boolean;
  className?: string;
  showLabel?: boolean;
  assets?: AssetManager;
}) {
  const m = useMessages("engine");
  const assets = useThumbAssets(external);
  const override = useMemo(() => ({ grade }), [grade]);
  const fixed = t ?? firstFrameTime(spec);
  return (
    <span className={cx("flex flex-col items-center gap-1.5", className)}>
      <span className="block aspect-[9/16] w-full overflow-hidden rounded-[10px] bg-black">
        <SpecCanvas
          spec={spec}
          assets={assets}
          override={override}
          captions={false}
          hook={false}
          maxWidth={160}
          fps={12}
          getTime={getTime ?? (() => fixed)}
          isPlaying={isPlaying ?? (() => false)}
        />
      </span>
      {showLabel && (
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">{m.grades[grade]}</span>
      )}
    </span>
  );
}

// FORMAT / FRAMING tile icon: a phone outline with the footage band.
export function FormatIcon({ format, className }: { format: FrameFormat; className?: string }) {
  const m = useMessages("engine");
  const inner = { x: 3, y: 3, w: 30, h: 58 };
  const band = formatRect(format, inner.w, inner.h);
  return (
    <svg
      viewBox="0 0 36 64"
      className={cx("h-10 w-auto", className)}
      role="img"
      aria-label={fmt(m.previews.formatIcon, { format: m.formats[format] })}
    >
      <rect x="1" y="1" width="34" height="62" rx="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x={inner.x} y={inner.y} width={inner.w} height={inner.h} rx="4" fill="currentColor" opacity="0.12" />
      <rect
        x={inner.x + band.x}
        y={inner.y + band.y}
        width={band.w}
        height={band.h}
        rx={format === "portrait" ? 4 : 1.5}
        fill="currentColor"
        opacity="0.85"
      />
    </svg>
  );
}

export function ProceduralThumb({ clipId, className }: { clipId: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref);
  const last = useRef(0);
  useTick((now) => {
    const c = ref.current;
    if (!c || now - last.current < 80) return;
    last.current = now;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 240);
    drawProcedural(ctx, clipId, 5 + now / 1000, w, h);
  }, inView);
  return <canvas ref={ref} className={cx("block h-full w-full", className)} />;
}

function LocalClipVideo({ clip, className, hoverPlay }: { clip: ClipSource; className?: string; hoverPlay: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    resolveClipUrl(clip).then(
      (u) => alive && setUrl(u),
      () => alive && setUrl(null),
    );
    return () => {
      alive = false;
    };
  }, [clip]);
  if (!url) return <span className={cx("block h-full w-full bg-black/80", className)} />;
  return <ClipVideo src={url} poster={clip.thumbnailUrl} className={className} hoverPlay={hoverPlay} />;
}

function ClipVideo({ src, poster, className, hoverPlay }: { src: string; poster?: string; className?: string; hoverPlay: boolean }) {
  return (
    <video
      src={src.startsWith("blob:") || src.includes("#") ? src : `${src}#t=0.1`}
      poster={poster}
      muted
      playsInline
      loop
      preload="metadata"
      className={cx("block h-full w-full bg-black object-cover", className)}
      onMouseEnter={hoverPlay ? (e) => void e.currentTarget.play().catch(() => {}) : undefined}
      onMouseLeave={hoverPlay ? (e) => e.currentTarget.pause() : undefined}
    />
  );
}

// Footage thumbnail: procedural canvas, poster image, or the clip's first frame (plays on hover).
export function ClipThumb({ clip, className, hoverPlay = true }: { clip: ClipSource; className?: string; hoverPlay?: boolean }) {
  const proc = proceduralIdOf(clip.id, clip);
  if (proc) return <ProceduralThumb clipId={proc} className={className} />;
  if (clip.id.startsWith("local:")) return <LocalClipVideo clip={clip} className={className} hoverPlay={hoverPlay} />;
  return <ClipVideo src={clip.url} poster={clip.thumbnailUrl} className={className} hoverPlay={hoverPlay} />;
}
