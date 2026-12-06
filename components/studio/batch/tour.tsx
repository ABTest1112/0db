"use client";

import { useEffect, useId, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { PillButton } from "./dialog";

const KEY = "0db.batchTour.v1";
const TARGETS = ["wall", "tile", "lyrics", "regenerate", "export"] as const;

export function shouldShowTour() {
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {}
}

type Rect = { top: number; left: number; width: number; height: number };

// "Getting around your batch": five steps, each spotlighting the control it talks about.
export function BatchTour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useMessages("batch").tour;
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    if (!open) return;
    let raf = 0;
    let last = "";
    const loop = () => {
      const el = document.querySelector(`[data-tour="${TARGETS[step]}"]`);
      const r = el?.getBoundingClientRect();
      const next = r && r.width > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setRect(next);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    document.querySelector(`[data-tour="${TARGETS[step]}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open, step]);

  if (!open || typeof document === "undefined") return null;
  const finish = () => {
    markSeen();
    setStep(0);
    onClose();
  };
  const s = m.steps[step];
  const last = step === TARGETS.length - 1;
  const pad = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(360, vw - 24);
  let cardTop = vh / 2 - 110;
  let cardLeft = vw / 2 - cardW / 2;
  if (rect) {
    const below = rect.top + rect.height + pad + 12;
    cardTop = below + 230 < vh ? below : Math.max(12, rect.top - pad - 12 - 230);
    if (rect.height > vh * 0.55) cardTop = Math.min(vh - 250, Math.max(12, rect.top + 24));
    cardLeft = Math.min(vw - cardW - 12, Math.max(12, rect.left + rect.width / 2 - cardW / 2));
  }

  return createPortal(
    <div className="fixed inset-0 z-[70]" onKeyDown={(e) => e.key === "Escape" && finish()}>
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-[22px] ring-2 ring-white transition-all duration-200"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(10,10,14,0.45)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-black/45" />
      )}
      <div
        role="dialog"
        aria-modal
        aria-labelledby={titleId}
        className="fixed rounded-[22px] bg-card p-5 shadow-2xl"
        style={{ top: cardTop, left: cardLeft, width: cardW }}
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {m.title} · {fmt(m.step, { n: step + 1, total: TARGETS.length })}
        </p>
        <h2 id={titleId} className="mt-2 text-lg font-semibold tracking-tight text-ink">
          {s.title}
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{s.body}</p>
        {step === 1 && (
          <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
            {m.lookFor}{" "}
            <span className="mx-0.5 inline-flex h-5 items-center rounded-full bg-ink px-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-white">
              {m.editChip}
            </span>{" "}
            {m.lookForEnd}
          </p>
        )}
        <div className="mt-4 flex items-center gap-2">
          {!last && (
            <button type="button" onClick={finish} className="text-xs font-semibold uppercase tracking-[0.06em] text-muted hover:text-ink">
              {m.skip}
            </button>
          )}
          <div className="ms-auto flex gap-2">
            {step > 0 && <PillButton onClick={() => setStep(step - 1)}>{m.back}</PillButton>}
            <PillButton variant="black" data-autofocus autoFocus onClick={() => (last ? finish() : setStep(step + 1))}>
              {last ? m.done : m.next}
            </PillButton>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
