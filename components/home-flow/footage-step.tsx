"use client";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import { PackBrowser } from "@/components/studio/packs/pack-browser";
import { cx } from "@/components/studio/ui";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import type { ClipSource } from "@/lib/studio/types";
import { ArrowEnd, CheckCircle, Film, Grid } from "./icons";
import { OwnFootage } from "./own-footage";
import { flowCard, pillPrimary } from "./ui";

export type FootageView = "choose" | "own" | "packs";

type Props = {
  view: FootageView;
  onView: (v: FootageView) => void;
  remote: boolean;
  userId: string | null;
  ownClips: ClipSource[];
  setOwnClips: Dispatch<SetStateAction<ClipSource[]>>;
  packIds: string[];
  onTogglePack: (id: string) => void;
  clipCount: number;
  onMake: () => void;
  busy: boolean;
  overlay?: ReactNode;
};

export function FootageStep(p: Props) {
  const m = useMessages("setup").footage;
  const ready = p.ownClips.length > 0 || p.packIds.length > 0;
  const sets = p.packIds.length + (p.ownClips.length ? 1 : 0);
  const summary = !p.packIds.length
    ? fmt(m.ownSummary, { n: p.ownClips.length })
    : sets === 1
      ? m.summaryOne
      : fmt(m.summary, { n: sets });

  return (
    <div className={cx(flowCard, "overflow-hidden")}>
      <div className="p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <CheckCircle className={cx("mt-0.5 size-6 shrink-0 transition", !ready && "opacity-30 grayscale")} />
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
              {m.title}
              {p.clipCount > 0 && <span className="ms-1.5 font-normal text-muted">{fmt(m.count, { n: p.clipCount })}</span>}
            </h2>
            {p.view !== "packs" && <p className="mt-1 text-sm text-muted">{m.sub}</p>}
          </div>
        </div>

        <div className="mt-5">
          {p.view === "choose" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <OptionButton
                icon={<Film className="size-5" />}
                title={m.own}
                badge={m.recommended}
                body={m.ownBody}
                active={p.ownClips.length > 0}
                onClick={() => p.onView("own")}
              />
              <OptionButton
                icon={<Grid className="size-5" />}
                title={m.packs}
                body={m.packsBody}
                active={p.packIds.length > 0}
                onClick={() => p.onView("packs")}
              />
            </div>
          )}
          {p.view === "own" && (
            <OwnFootage
              remote={p.remote}
              userId={p.userId}
              clips={p.ownClips}
              setClips={p.setOwnClips}
              onToPacks={() => p.onView("packs")}
            />
          )}
          {p.view === "packs" && (
            <PackBrowser selected={p.packIds} onToggle={p.onTogglePack} onBack={() => p.onView("own")} remote={p.remote} />
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse items-stretch gap-3 border-t border-line/40 bg-card-3/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <p className="text-xs text-muted" aria-live="polite">
          {ready ? summary : m.needClip}
        </p>
        <button type="button" className={pillPrimary} disabled={!ready || p.busy} onClick={p.onMake}>
          {m.make}
          <ArrowEnd className="size-4 rtl:-scale-x-100" />
        </button>
      </div>
      {p.overlay}
    </div>
  );
}

function OptionButton({
  icon,
  title,
  badge,
  body,
  active,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  badge?: string;
  body: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "group flex h-full flex-col items-start gap-3 rounded-[20px] border p-5 text-start transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-28px_rgba(25,26,30,0.45)] active:scale-[0.99]",
        active ? "border-ink bg-card ring-1 ring-ink" : "border-line/60 bg-card hover:border-line-strong",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-card-2 text-ink">{icon}</span>
        {badge && (
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-800">{badge}</span>
        )}
      </span>
      <span className="text-base font-semibold tracking-[-0.01em] text-ink">{title}</span>
      <span className="text-sm leading-snug text-muted">{body}</span>
    </button>
  );
}
