"use client";

import Link from "next/link";
import { ProceduralThumb } from "@/components/studio/previews";
import { cx } from "@/components/studio/ui";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import type { ClipSource } from "@/lib/studio/types";
import { pillPrimary, pillSecondary } from "./ui";

export type MakingState =
  | { phase: "steps"; step: number; frac: number; detail?: string | null; clip?: { n: number; total: number; preview: ClipSource | null; src?: string | null } }
  | { phase: "editor"; frac: number; detail?: string | null }
  | { phase: "error"; message: string; upgrade?: boolean; canKeepLocal?: boolean };

const STEP_SHARE = 0.9; // the last 10% belongs to "Loading editor"

export function overallPct(s: MakingState): number {
  if (s.phase === "steps") return Math.round(((s.step + Math.min(1, Math.max(0, s.frac))) / 4) * STEP_SHARE * 100);
  if (s.phase === "editor") return Math.round((STEP_SHARE + (1 - STEP_SHARE) * Math.min(1, s.frac)) * 100);
  return 0;
}

function Ring({ pct }: { pct: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-28">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--regen-ring)" strokeWidth="6" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="text-ink transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <span dir="ltr" className="absolute inset-0 flex items-center justify-center font-mono text-xl font-semibold tabular-nums text-ink">
        {pct}%
      </span>
    </div>
  );
}

export function ProgressOverlay({
  state,
  onClose,
  onRetry,
  onKeepLocal,
}: {
  state: MakingState;
  onClose: () => void;
  onRetry: () => void;
  onKeepLocal: () => void;
}) {
  const m = useMessages("setup").progress;

  if (state.phase === "error") {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center rounded-[28px] bg-card/95 p-6 backdrop-blur-sm" role="alertdialog" aria-live="assertive">
        <div className="max-w-sm text-center">
          <p className="text-lg font-semibold tracking-tight text-ink">{m.errorTitle}</p>
          <p className="mt-2 text-sm text-muted">{state.message}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {state.canKeepLocal && (
              <button type="button" className={pillPrimary} onClick={onKeepLocal}>
                {m.keepLocal}
              </button>
            )}
            {state.upgrade && (
              <Link href="/pricing" className={pillSecondary}>
                {m.seePlans}
              </Link>
            )}
            {state.upgrade && (
              <Link href="/studio" className={pillSecondary}>
                {m.manageSongs}
              </Link>
            )}
            {!state.upgrade && (
              <button type="button" className={state.canKeepLocal ? pillSecondary : pillPrimary} onClick={onRetry}>
                {m.tryAgain}
              </button>
            )}
            <button type="button" className={pillSecondary} onClick={onClose}>
              {m.close}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pct = overallPct(state);
  const title = state.phase === "editor" ? m.loadingEditor : m.steps[state.step];
  const clip = state.phase === "steps" ? state.clip : undefined;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center rounded-[28px] bg-card/95 p-6 backdrop-blur-sm" role="status" aria-live="polite">
      <div className="flex max-w-sm flex-col items-center text-center">
        <Ring pct={pct} />
        <p className="mt-5 text-lg font-semibold tracking-[-0.01em] text-ink">{title}</p>
        {state.phase === "steps" && (
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{fmt(m.stepOf, { n: state.step + 1, total: 4 })}</p>
        )}
        {clip && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line/50 bg-card px-3 py-2">
            <div className="relative h-14 w-8 overflow-hidden rounded-md bg-card-2">
              {clip.preview && <LiveThumb clip={clip.preview} src={clip.src ?? null} />}
            </div>
            <span className="text-sm text-ink-2 tabular-nums">{fmt(m.clipOf, { n: clip.n, total: clip.total })}</span>
          </div>
        )}
        {state.detail && <p className="mt-3 text-xs text-muted">{state.detail}</p>}
        {state.phase === "steps" && <p className={cx("mt-5 text-xs leading-relaxed text-muted")}>{m.headsUp}</p>}
      </div>
    </div>
  );
}

function LiveThumb({ clip, src }: { clip: ClipSource; src: string | null }) {
  if (clip.id.startsWith("proc:")) return <ProceduralThumb clipId={clip.id} className="absolute inset-0" />;
  if (clip.thumbnailUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={clip.thumbnailUrl} alt="" className="absolute inset-0 size-full object-cover" />;
  if (!src) return null;
  return <video src={`${src}#t=0.5`} muted playsInline preload="metadata" className="absolute inset-0 size-full object-cover" />;
}
