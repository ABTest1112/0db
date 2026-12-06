"use client";

import { useEffect, useRef, useState } from "react";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import type { StudioVideo } from "@/lib/studio/repo";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { ClipThumb, SpecCanvas } from "../previews";
import { PhoneOverlay, type PreviewAs } from "../preview/phone-overlay";
import { cx, RegenIcon } from "../ui";
import { BIcon } from "./icons";

export type TileActions = {
  onToggleSelect: (v: StudioVideo) => void;
  onExport: (v: StudioVideo) => void;
  onHook: (v: StudioVideo, anchor: HTMLElement) => void;
  onEdit: (v: StudioVideo) => void;
  onNewTake: (v: StudioVideo) => void;
};

type TileProps = TileActions & {
  video: StudioVideo;
  n: number;
  player: SegmentPlayer | null;
  previewAs: PreviewAs;
  selected: boolean;
  busy: boolean;
  dimmed?: boolean;
  onHover?: (id: string | null) => void;
  tour?: boolean;
  className?: string;
  maxWidth?: number;
};

export function VersionTile({
  video,
  n,
  player,
  previewAs,
  selected,
  busy,
  dimmed,
  onHover,
  tour,
  className,
  maxWidth = 420,
  onToggleSelect,
  onExport,
  onHook,
  onEdit,
  onNewTake,
}: TileProps) {
  const m = useMessages("batch").wall;
  const ref = useRef<HTMLDivElement>(null);
  const hasHook = !!video.spec.hook?.text;
  const action = "flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-ink shadow-sm transition hover:bg-white";

  return (
    <div
      ref={ref}
      data-tour={tour ? "tile" : undefined}
      data-video-id={video.id}
      onMouseEnter={() => onHover?.(video.id)}
      onMouseLeave={() => onHover?.(null)}
      className={cx("group/tile relative transition-opacity duration-200", dimmed && "opacity-60", className)}
    >
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={fmt(m.select, { n })}
        onClick={() => onToggleSelect(video)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target === e.currentTarget) onToggleSelect(video);
        }}
        dir="ltr"
        className={cx(
          "relative aspect-[9/16] w-full cursor-pointer overflow-hidden rounded-[18px] bg-black outline-none ring-offset-2 ring-offset-card transition focus-visible:ring-2 focus-visible:ring-ink",
          selected && "ring-[3px] ring-ink",
        )}
      >
        <SpecCanvas spec={video.spec} getTime={() => player?.time() ?? 0} isPlaying={() => !!player?.playing} maxWidth={maxWidth} />
        <PhoneOverlay kind={previewAs} compact />
        {busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 text-xs font-medium text-white">
            <RegenIcon spinning className="h-8 w-8 text-white" />
            {m.working}
          </div>
        )}
      </div>

      {/* select checkbox: top-start */}
      <button
        type="button"
        onClick={() => onToggleSelect(video)}
        aria-pressed={selected}
        aria-label={m.selectThis}
        title={m.selectThis}
        className={cx(
          "absolute start-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 transition",
          selected
            ? "border-ink bg-ink text-white"
            : "border-white/90 bg-black/25 text-transparent opacity-0 backdrop-blur-sm focus-visible:opacity-100 group-hover/tile:opacity-100",
        )}
      >
        <BIcon name="check" className="h-3.5 w-3.5" />
      </button>

      {/* hover actions: top-end */}
      <div className="absolute end-2.5 top-2.5 z-10 flex items-center gap-1.5 opacity-0 transition focus-within:opacity-100 group-hover/tile:opacity-100">
        <button type="button" className={action} onClick={() => onExport(video)} title={m.exportTip} aria-label={fmt(m.exportLabel, { n })}>
          <BIcon name="download" />
        </button>
        <button
          type="button"
          className={cx(action, hasHook && "bg-ink text-white hover:bg-black")}
          onClick={() => ref.current && onHook(video, ref.current)}
          title={hasHook ? fmt(m.hookChange, { n }) : m.hookTip}
          aria-label={hasHook ? fmt(m.hookChange, { n }) : fmt(m.hookLabel, { n })}
        >
          <BIcon name="hook" />
        </button>
        <button
          type="button"
          onClick={() => onEdit(video)}
          title={m.editTip}
          aria-label={fmt(m.editLabel, { n })}
          className="flex h-9 items-center rounded-full bg-ink px-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white shadow-sm transition hover:bg-black"
        >
          {m.edit}
        </button>
        <button
          type="button"
          className={action}
          onClick={() => onNewTake(video)}
          disabled={busy}
          title={m.newTakeTip}
          aria-label={fmt(m.newTakeLabel, { n })}
        >
          <BIcon name="regen" />
        </button>
      </div>
    </div>
  );
}

type ViewProps = TileActions & {
  videos: StudioVideo[];
  player: SegmentPlayer | null;
  previewAs: PreviewAs;
  selected: Set<string>;
  busy: Set<string>;
};

export function WallView({ videos, player, previewAs, selected, busy, ...actions }: ViewProps) {
  const m = useMessages("batch").wall;
  const scroller = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const check = () => setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 48);
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", check);
      ro.disconnect();
    };
  }, [videos.length]);

  return (
    <div data-tour="wall" className="relative rounded-[28px] border border-line/50 bg-card">
      <div
        ref={scroller}
        role="list"
        aria-label={m.label}
        className="grid max-h-[calc(100dvh-210px)] min-h-[420px] grid-cols-1 gap-3 overflow-y-auto p-3 min-[440px]:grid-cols-2 sm:gap-4 sm:p-4 lg:grid-cols-3 xl:grid-cols-4"
      >
        {videos.map((v, i) => (
          <div role="listitem" key={v.id}>
            <VersionTile
              video={v}
              n={i + 1}
              player={player}
              previewAs={previewAs}
              selected={selected.has(v.id)}
              busy={busy.has(v.id)}
              dimmed={hover !== null && hover !== v.id}
              onHover={setHover}
              tour={i === 0}
              {...actions}
            />
          </div>
        ))}
      </div>
      {more && (
        <button
          type="button"
          onClick={() => scroller.current?.scrollBy({ top: scroller.current.clientHeight * 0.8, behavior: "smooth" })}
          className="absolute bottom-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink/90 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur transition hover:bg-ink"
        >
          <BIcon name="chevronDown" className="h-3.5 w-3.5" />
          {m.scrollHint}
          <BIcon name="chevronDown" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function OneView({
  videos,
  player,
  previewAs,
  selected,
  busy,
  index,
  onIndex,
  ...actions
}: ViewProps & { index: number; onIndex: (i: number) => void }) {
  const m = useMessages("batch").wall;
  const i = Math.min(index, Math.max(0, videos.length - 1));
  const v = videos[i];
  if (!v) return null;
  const go = (d: number) => onIndex((i + d + videos.length) % videos.length);
  const arrow = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line/50 bg-card text-ink shadow-sm transition hover:bg-card-3";

  return (
    <div data-tour="wall" className="flex flex-col items-center gap-4 rounded-[28px] border border-line/50 bg-card px-3 py-5 sm:px-6">
      <div className="flex w-full items-center justify-center gap-3 sm:gap-6">
        <button type="button" onClick={() => go(-1)} aria-label={m.prev} title={m.prev} className={arrow}>
          <BIcon name="chevronLeft" flip />
        </button>
        <div style={{ width: "min(100%, calc(min(68dvh, 720px) * 0.5625))" }} className="min-w-0">
          <VersionTile
            key={v.id}
            video={v}
            n={i + 1}
            player={player}
            previewAs={previewAs}
            selected={selected.has(v.id)}
            busy={busy.has(v.id)}
            tour
            maxWidth={720}
            {...actions}
          />
        </div>
        <button type="button" onClick={() => go(1)} aria-label={m.next} title={m.next} className={arrow}>
          <BIcon name="chevronRight" flip />
        </button>
      </div>
      <p className="text-xs font-medium tabular-nums text-muted" aria-live="polite">
        {fmt(m.ofN, { n: i + 1, total: videos.length })}
      </p>
      <div role="list" aria-label={m.thumbs} className="flex max-w-full gap-2 overflow-x-auto px-1 pb-1" dir="ltr">
        {videos.map((x, k) => {
          const first = x.spec.clips.find((c) => c.id === x.spec.cuts[0]?.clipId) ?? x.spec.clips[0];
          return (
            <button
              key={x.id}
              type="button"
              role="listitem"
              onClick={() => onIndex(k)}
              aria-current={k === i}
              aria-label={fmt(m.select, { n: k + 1 })}
              className={cx(
                "relative aspect-[9/16] w-12 shrink-0 overflow-hidden rounded-lg bg-black ring-offset-2 ring-offset-card transition",
                k === i ? "ring-2 ring-ink" : "opacity-70 hover:opacity-100",
              )}
            >
              {first && <ClipThumb clip={first} />}
              <span className="absolute bottom-0.5 start-1 text-[10px] font-semibold text-white drop-shadow">{k + 1}</span>
              {selected.has(x.id) && <span className="absolute end-1 top-1 h-2.5 w-2.5 rounded-full border border-white bg-ink" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
