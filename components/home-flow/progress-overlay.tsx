"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ProceduralThumb } from "@/components/studio/previews";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import type { ClipSource } from "@/lib/studio/types";
import { flowCard, pillPrimary, pillSecondary, tinyLabel } from "./ui";

export type ClipPrep = { ready: number; total: number; items: { clip: ClipSource; src: string | null }[] };

export type MakingState =
  | { phase: "steps"; step: number; frac: number; detail?: string | null }
  | { phase: "editor"; frac: number; detail?: string | null }
  | { phase: "error"; message: string; upgrade?: boolean; canKeepLocal?: boolean };

const STEP_SHARE = 0.9; // the last 10% belongs to "Loading editor"

export function overallPct(s: MakingState): number {
  if (s.phase === "steps") return Math.round(((s.step + Math.min(1, Math.max(0, s.frac))) / 4) * STEP_SHARE * 100);
  if (s.phase === "editor") return Math.round((STEP_SHARE + (1 - STEP_SHARE) * Math.min(1, s.frac)) * 100);
  return 0;
}

function Ring({ pct }: { pct: number }) {
  const r = 45;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-24">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--regen-ring)" strokeOpacity="0.45" strokeWidth="5" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="text-ink transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <span dir="ltr" className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums tracking-[-0.01em] text-ink">
        {pct}%
      </span>
    </div>
  );
}

const SHELL = "fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-bg px-4 pb-10 pt-[12vh]";

// Portalled: ancestors of the flow animate with `translate`, which would trap a fixed overlay.
function FullScreen({ children, ...rest }: { children: ReactNode; role: string; "aria-live": "polite" | "assertive" }) {
  return createPortal(
    <div className={SHELL} aria-modal {...rest}>
      {children}
    </div>,
    document.body,
  );
}

export function ProgressOverlay({
  state,
  clips,
  onClose,
  onRetry,
  onKeepLocal,
}: {
  state: MakingState;
  clips?: ClipPrep | null;
  onClose: () => void;
  onRetry: () => void;
  onKeepLocal: () => void;
}) {
  const m = useMessages("setup").progress;
  const late = state.phase === "editor" || (state.phase === "steps" && state.step === 3);
  const [tip, setTip] = useState(0);

  useEffect(() => {
    if (!late) return;
    const t = setInterval(() => setTip((i) => i + 1), 2200);
    return () => clearInterval(t);
  }, [late]);

  if (state.phase === "error") {
    return (
      <FullScreen role="alertdialog" aria-live="assertive">
        <div className={`${flowCard} w-full max-w-[760px] px-6 py-10 text-center`}>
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
      </FullScreen>
    );
  }

  const pct = overallPct(state);
  const done = state.phase === "editor" && state.frac >= 1;
  const step = state.phase === "editor" ? 3 : state.step;
  const detail = state.detail ?? (late ? m.tips[tip % m.tips.length] : null);
  const allReady = !!clips && clips.total > 0 && clips.ready >= clips.total;
  const latest = clips?.items[clips.items.length - 1];

  return (
    <FullScreen role="status" aria-live="polite">
      <div className={`${flowCard} flex w-full max-w-[760px] flex-col items-center px-6 py-8 text-center sm:py-9`}>
        <Ring pct={pct} />
        {done && <p className={`${tinyLabel} mt-4 text-muted`}>{m.batchReady}</p>}
        <p className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-ink">{m.steps[step]}</p>
        <p className="mt-1 text-[13px] text-muted">{fmt(m.stepOf, { n: step + 1, total: 4 })}</p>
        {detail && <p className="mt-5 max-w-md text-[13px] text-ink-2">{detail}</p>}

        {clips && clips.total > 0 && (
          <div className="mt-6 flex flex-col items-center">
            <p className={`${tinyLabel} flex items-center gap-2 text-muted`}>
              {allReady && (
                <span className="flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white" aria-hidden>
                  <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M2.5 6.2 5 8.5l4.5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
              {allReady ? m.clipsReady : m.clipsLoading}
              <span dir="ltr" className="ms-1 font-bold text-ink tabular-nums">
                {fmt(m.clipOf, { n: clips.ready, total: clips.total }).toUpperCase()}
              </span>
            </p>
            {!allReady && (
              <div className="relative mt-4 h-[150px] w-[84px] overflow-hidden rounded-xl bg-[#0c0c10] shadow-md">
                {latest && <LiveThumb key={latest.clip.id} clip={latest.clip} src={latest.src} />}
              </div>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-1">
              {clips.items.map((it) => (
                <div key={it.clip.id} className="relative h-7 w-4 overflow-hidden rounded-[4px] bg-card-2">
                  <LiveThumb clip={it.clip} src={it.src} />
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="mt-6 max-w-sm text-xs leading-relaxed text-muted">{m.headsUp}</p>
      </div>
    </FullScreen>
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
