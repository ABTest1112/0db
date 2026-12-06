"use client";

import Link from "next/link";
import { fmt } from "@/lib/i18n/config";
import { cx, Icon, Spinner } from "../ui";
import { EdIcon, Pills } from "./controls";
import { useEd, type EditorMode } from "./state";

export type LayoutMode = "classic" | "cinema";
export type SaveStatus = "saved" | "saving" | "error";

export function TopBar({
  layout,
  onLayout,
  wide,
  onHelp,
  status,
  onRetrySave,
}: {
  layout: LayoutMode;
  onLayout: (l: LayoutMode) => void;
  wide: boolean;
  onHelp: () => void;
  status: SaveStatus;
  onRetrySave: () => void;
}) {
  const { m, mode, setMode, batch, spec, live, end } = useEd();
  const title = spec.title ?? fmt(m.top.titleDefault, { song: batch.song.title });

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-4 sm:gap-3">
      <div data-tour="modes" className="flex items-center gap-2">
        <button
          type="button"
          onClick={onHelp}
          aria-label={m.top.walkthrough}
          title={m.top.walkthrough}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line/50 bg-card text-[13px] font-bold text-ink hover:border-line-strong"
        >
          ?
        </button>
        <Pills<EditorMode>
          tabs
          label={m.top.mode}
          value={mode}
          onChange={setMode}
          options={[
            { id: "simple", label: m.top.simple },
            { id: "advanced", label: m.top.advanced },
          ]}
        />
        {wide && (
          <Pills<LayoutMode>
            label={m.top.layout}
            value={layout}
            onChange={onLayout}
            options={[
              { id: "classic", label: <EdIcon name="classic" className="h-3.5 w-3.5" />, title: m.top.classic },
              { id: "cinema", label: <EdIcon name="cinema" className="h-3.5 w-3.5" />, title: m.top.cinema },
            ]}
          />
        )}
      </div>

      <Link
        href={`/batch/${batch.id}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line/50 bg-card px-3.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink hover:border-line-strong"
      >
        <Icon name="back" className="h-3.5 w-3.5 rtl:rotate-180" />
        {m.top.back}
      </Link>

      <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-full border border-line/50 bg-card ps-3.5 pe-1 sm:max-w-md">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{m.top.title}</span>
        <input
          dir="auto"
          value={title}
          maxLength={120}
          onChange={(e) => live({ ...spec, title: e.target.value })}
          onBlur={end}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="h-8 min-w-0 flex-1 bg-transparent text-[13px] font-medium text-ink outline-none"
        />
      </label>

      <div className="ms-auto flex items-center gap-1.5 text-[11px] font-medium text-muted" aria-live="polite">
        {status === "error" ? (
          <button type="button" onClick={onRetrySave} className="text-red-600 underline-offset-2 hover:underline">
            {m.top.saveFailed}
          </button>
        ) : (
          <>
            {status === "saving" ? <Spinner className="h-3 w-3" /> : <Icon name="check" className="h-3.5 w-3.5 text-emerald-600" />}
            <span className={cx(status === "saving" && "text-ink-2")}>{status === "saving" ? m.top.saving : m.top.saved}</span>
          </>
        )}
      </div>
    </div>
  );
}
