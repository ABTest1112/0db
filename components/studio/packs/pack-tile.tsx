"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/studio/ui";
import { fitCanvas, useInView, useTick } from "@/components/studio/hooks";
import { drawProcedural } from "@/lib/studio/clips/procedural";
import { resolveClipUrl } from "@/lib/studio/clip-urls";
import type { ClipSource } from "@/lib/studio/types";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";

export type TilePreview =
  | { kind: "video"; url: string; poster?: string }
  | { kind: "proc"; clipId: string }
  | { kind: "clip"; clip: ClipSource }
  | null;

type Props = {
  name: string;
  tagline?: string;
  isNew?: boolean;
  count: number;
  preview: TilePreview;
  selected: boolean;
  blocked: boolean; // max reached and not selected
  fav?: boolean;
  onFav?: () => void;
  onToggle: () => void;
};

function ProcPreview({ clipId, active }: { clipId: string; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const inView = useInView(ref);
  const drawn = useRef(false);
  const last = useRef(0);
  const t0 = useRef(0);
  useTick((now) => {
    const c = ref.current;
    if (!c || !inView) return;
    if (drawn.current && !active) return;
    if (now - last.current < 40) return;
    last.current = now;
    if (!t0.current) t0.current = now;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = fitCanvas(c, 360);
    drawProcedural(ctx, clipId, 4 + (now - t0.current) / 1000, w, h);
    drawn.current = true;
  }, inView);
  return <canvas ref={ref} className="absolute inset-0 size-full" aria-hidden />;
}

function VideoPreview({ url, poster, active }: { url: string; poster?: string; active: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (active) void v.play().catch(() => {});
    else v.pause();
  }, [active]);
  return (
    <video
      ref={ref}
      src={poster ? url : `${url}#t=0.5`}
      poster={poster}
      muted
      loop
      playsInline
      preload={poster ? "none" : "metadata"}
      className="absolute inset-0 size-full object-cover"
      aria-hidden
    />
  );
}

function ClipPreview({ clip, active }: { clip: ClipSource; active: boolean }) {
  const [src, setSrc] = useState<string | null>(clip.url || null);
  useEffect(() => {
    if (clip.url) return;
    let alive = true;
    resolveClipUrl(clip)
      .then((u) => alive && setSrc(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [clip]);
  if (!src) return null;
  return <VideoPreview url={src} poster={clip.thumbnailUrl} active={active} />;
}

export function PackTile(p: Props) {
  const m = useMessages("setup").packs;
  const [hover, setHover] = useState(false);
  return (
    <div
      className={cx(
        "group relative aspect-[3/4] overflow-hidden rounded-[18px] bg-[#16171b] transition duration-200",
        p.selected ? "ring-[3px] ring-ink ring-offset-2 ring-offset-card" : "hover:-translate-y-0.5",
        p.blocked && "opacity-60",
      )}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {p.preview?.kind === "video" && <VideoPreview url={p.preview.url} poster={p.preview.poster} active={hover} />}
      {p.preview?.kind === "proc" && <ProcPreview clipId={p.preview.clipId} active={hover} />}
      {p.preview?.kind === "clip" && <ClipPreview clip={p.preview.clip} active={hover} />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-black/25" />

      <button
        type="button"
        onClick={p.onToggle}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        aria-pressed={p.selected}
        aria-label={`${p.name}${p.tagline ? ` · ${p.tagline}` : ""} · ${fmt(m.clips, { n: p.count })}`}
        className="absolute inset-0 z-10 rounded-[18px] outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
      />

      <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-start justify-between gap-1">
        <div className="flex items-center gap-1">
          {p.onFav && (
            <button
              type="button"
              onClick={p.onFav}
              aria-pressed={p.fav}
              aria-label={p.fav ? m.unfavourite : m.favourite}
              title={p.fav ? m.unfavourite : m.favourite}
              className={cx(
                "pointer-events-auto inline-flex size-7 items-center justify-center rounded-full bg-black/35 backdrop-blur transition hover:bg-black/55",
                p.fav ? "text-amber-300" : "text-white/85",
              )}
            >
              <svg viewBox="0 0 24 24" className="size-4" fill={p.fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
                <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
              </svg>
            </button>
          )}
          {p.isNew && (
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-ink">{m.isNew}</span>
          )}
        </div>
        <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white backdrop-blur">
          {fmt(m.clips, { n: p.count })}
        </span>
      </div>

      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-20 flex items-end justify-between gap-2">
        <div className="min-w-0 text-start">
          <p className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em] text-white">{p.name}</p>
          {p.tagline && <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70">{p.tagline}</p>}
        </div>
        {p.selected && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-ink shadow">
            <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7" />
            </svg>
            {m.added}
          </span>
        )}
      </div>
    </div>
  );
}
