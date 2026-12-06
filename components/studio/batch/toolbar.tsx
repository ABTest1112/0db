"use client";

import type { ReactNode } from "react";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import type { PreviewAs } from "../preview/phone-overlay";
import { cx, RegenIcon } from "../ui";
import { BIcon } from "./icons";
import { usePlayerState } from "./player-hooks";

export type ViewMode = "wall" | "one";

function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex items-center gap-0.5 rounded-full border border-line/50 bg-card p-1 shadow-[0_1px_0_rgba(0,0,0,0.02)]", className)}>{children}</div>;
}

function Seg({
  label,
  title,
  active,
  onClick,
  disabled,
  children,
  className,
  tour,
}: {
  label: string;
  title?: string;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  tour?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title ?? label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      data-tour={tour}
      className={cx(
        "inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition disabled:cursor-not-allowed disabled:opacity-40",
        active ? "bg-ink text-white" : "text-ink hover:bg-black/5",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function BatchToolbar({
  player,
  audible,
  onUnlock,
  view,
  onView,
  regenerating,
  onRegenerate,
  onSettings,
  onEditLyrics,
  previewAs,
  onPreviewAs,
  inline,
  compare,
  onCompare,
  selectedCount,
  total,
  onSelectAll,
  onClear,
  onExport,
}: {
  player: SegmentPlayer | null;
  audible: boolean;
  onUnlock: () => void;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  regenerating: boolean;
  onRegenerate: () => void;
  onSettings: () => void;
  onEditLyrics: () => void;
  previewAs: PreviewAs;
  onPreviewAs: (p: PreviewAs) => void;
  inline: boolean;
  compare: boolean;
  onCompare: () => void;
  selectedCount: number;
  total: number;
  onSelectAll: () => void;
  onClear: () => void;
  onExport: () => void;
}) {
  const m = useMessages("batch").toolbar;
  const { playing, muted } = usePlayerState(player);
  const silent = muted || !audible;

  return (
    <div role="toolbar" aria-label={m.label} className="flex flex-wrap items-center gap-2">
      <Group>
        <Seg label={m.wall} title={m.wallTip} active={!inline && view === "wall"} onClick={() => onView("wall")}>
          <BIcon name="wall" />
        </Seg>
        <Seg label={m.one} title={m.oneTip} active={!inline && view === "one"} onClick={() => onView("one")}>
          <BIcon name="one" />
        </Seg>
      </Group>

      <Group>
        <Seg label={m.restart} onClick={() => player?.seek(0)}>
          <BIcon name="toStart" />
        </Seg>
        <Seg label={playing ? m.pause : m.play} title={m.playTip} onClick={() => player?.toggle()}>
          <BIcon name={playing ? "pause" : "play"} />
        </Seg>
        <Seg
          label={silent ? m.unmute : m.mute}
          onClick={() => {
            if (!audible) {
              onUnlock();
              player?.setMuted(false);
            } else player?.setMuted(!muted);
          }}
        >
          <BIcon name={silent ? "mute" : "volume"} />
        </Seg>
      </Group>

      <Group>
        <button
          type="button"
          onClick={onRegenerate}
          disabled={regenerating}
          title={m.regenerateTip}
          data-tour="regenerate"
          className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition hover:bg-black disabled:cursor-wait"
        >
          {regenerating ? <RegenIcon spinning className="[--regen-ring:rgba(255,255,255,0.25)]" /> : <BIcon name="regen" />}
          {m.regenerate}
        </button>
        <Seg label={m.settings} title={m.settingsTip} onClick={onSettings}>
          <BIcon name="gear" />
        </Seg>
      </Group>

      <Group>
        <Seg label={m.editLyrics} title={m.editLyricsTip} onClick={onEditLyrics} className="px-3.5" tour="lyrics">
          <BIcon name="pencil" />
          <span>{m.editLyrics}</span>
        </Seg>
      </Group>

      <Group className="ps-3">
        <span className="me-1 hidden text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted sm:inline">{m.previewAs}</span>
        <Seg
          label={previewAs === "tiktok" ? m.hideTiktok : m.tiktok}
          active={previewAs === "tiktok"}
          onClick={() => onPreviewAs(previewAs === "tiktok" ? "none" : "tiktok")}
        >
          <BIcon name="tiktok" />
        </Seg>
        <Seg
          label={previewAs === "instagram" ? m.hideInstagram : m.instagram}
          active={previewAs === "instagram"}
          onClick={() => onPreviewAs(previewAs === "instagram" ? "none" : "instagram")}
        >
          <BIcon name="instagram" />
        </Seg>
        {inline && (
          <Seg label={compare ? m.hideCompare : m.compare} active={compare} onClick={onCompare}>
            <BIcon name="compare" />
          </Seg>
        )}
      </Group>

      <div className="ms-auto flex items-center gap-2">
        <Group>
          <Seg label={m.selectAll} onClick={onSelectAll} disabled={!total || selectedCount === total}>
            <BIcon name="checkAll" />
          </Seg>
          <Seg label={m.clear} onClick={onClear} disabled={!selectedCount}>
            <BIcon name="x" />
          </Seg>
        </Group>
        <span title={selectedCount ? undefined : m.exportDisabled} data-tour="export">
          <button
            type="button"
            onClick={onExport}
            disabled={!selectedCount}
            aria-label={selectedCount ? fmt(m.exportCount, { n: selectedCount }) : m.export}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-xs font-semibold uppercase tracking-[0.08em] text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-35"
          >
            <BIcon name="download" />
            {m.export}
            {selectedCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] tabular-nums text-ink">{selectedCount}</span>
            )}
          </button>
        </span>
      </div>
    </div>
  );
}
