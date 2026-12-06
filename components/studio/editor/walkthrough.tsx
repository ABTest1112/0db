"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fmt } from "@/lib/i18n/config";
import { cx, Icon } from "../ui";
import { PillBtn } from "./controls";
import type { EditorMode } from "./state";
import { useEd } from "./state";

type StepKey = "clicks" | "modes" | "preview" | "scenes" | "looks" | "advanced" | "video" | "text" | "tools" | "timeline" | "export" | "keys";

const STEPS: { key: StepKey; target: string | null; mode: EditorMode }[] = [
  { key: "clicks", target: "scenes", mode: "simple" },
  { key: "modes", target: "modes", mode: "simple" },
  { key: "preview", target: "preview", mode: "simple" },
  { key: "scenes", target: "scenes", mode: "simple" },
  { key: "looks", target: "cards", mode: "simple" },
  { key: "advanced", target: "modes", mode: "advanced" },
  { key: "video", target: "video-card", mode: "advanced" },
  { key: "text", target: "text-card", mode: "advanced" },
  { key: "tools", target: "tools", mode: "advanced" },
  { key: "timeline", target: "timeline", mode: "advanced" },
  { key: "export", target: "footer", mode: "advanced" },
  { key: "keys", target: null, mode: "advanced" },
];

const SEEN_KEY = "0db.editor.tour.v1";

export function hasSeenTour() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {}
}

type Rect = { top: number; left: number; width: number; height: number };

function useTargetRect(target: string | null, step: number) {
  const [rect, setRect] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    let raf = 0;
    let tries = 0;
    let el: Element | null = null;
    const measure = () => {
      if (!target) return setRect(null);
      el = document.querySelector(`[data-tour="${target}"]`);
      if (!el) {
        if (tries++ < 30) raf = requestAnimationFrame(measure);
        return;
      }
      if (tries === 0 || tries === 1) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    raf = requestAnimationFrame(() => {
      tries = 1;
      measure();
    });
    const onMove = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [target, step]);
  return target ? rect : null;
}

export function TourPrompt({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  const { m } = useEd();
  const [before, after] = m.tour.promptNotNow.split("{btn}");
  return (
    <div role="dialog" aria-labelledby="ed-tour-prompt" className="fixed bottom-5 start-5 z-50 w-[min(380px,calc(100vw-2.5rem))] rounded-[24px] border border-line/40 bg-card p-5 shadow-2xl">
      <h2 id="ed-tour-prompt" className="text-[17px] font-semibold tracking-tight text-ink">
        {m.tour.promptTitle}
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{m.tour.promptBody}</p>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
        {before}
        <strong className="font-semibold text-ink">{m.tour.promptBtn}</strong>
        {after}
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <PillBtn
          onClick={() => {
            markSeen();
            onSkip();
          }}
        >
          {m.tour.skip}
        </PillBtn>
        <PillBtn
          primary
          onClick={() => {
            markSeen();
            onStart();
          }}
        >
          {m.tour.start}
        </PillBtn>
      </div>
    </div>
  );
}

export function Walkthrough({ step, onStep, onClose }: { step: number; onStep: (n: number) => void; onClose: () => void }) {
  const { m, setMode } = useEd();
  const s = STEPS[step];
  const rect = useTargetRect(s.target, step);
  const total = STEPS.length;
  const last = step === total - 1;

  useEffect(() => {
    setMode(s.mode);
  }, [s.mode, setMode]);

  const go = useCallback((n: number) => onStep(Math.max(0, Math.min(total - 1, n))), [onStep, total]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        if (last) onClose();
        else go(step + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        go(step - 1);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step, last, go, onClose]);

  const W = s.key === "keys" ? 460 : 340;
  const pad = 8;
  let pos: React.CSSProperties = { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
  if (rect && typeof window !== "undefined") {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const below = rect.top + rect.height + 12;
    const left = Math.max(12, Math.min(vw - W - 12, rect.left + rect.width / 2 - W / 2));
    if (below + 240 < vh) pos = { top: below, left };
    else if (rect.top - 12 > 260) pos = { bottom: vh - rect.top + 12, left };
    else pos = { top: Math.max(12, Math.min(vh - 300, rect.top + 12)), left: rect.left + rect.width + W + 24 < vw ? rect.left + rect.width + 12 : left };
  }

  const st = m.tour.steps[s.key];
  const keys = m.tour.steps.keys;
  const rows: [string, string][] = [
    [keys.leftClick, keys.leftClickDo],
    [keys.rightClick, keys.rightClickDo],
    [keys.drag, keys.dragDo],
    [keys.space, keys.spaceDo],
    [keys.arrows, keys.arrowsDo],
    [keys.s, keys.sDo],
    [keys.del, keys.delDo],
    [keys.undo, keys.undoDo],
  ];

  return createPortal(
    <div className="fixed inset-0 z-[60]" aria-live="polite">
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-[22px] ring-2 ring-white transition-all duration-200"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(15,16,20,0.42)",
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(15,16,20,0.42)]" />
      )}
      <div
        role="dialog"
        aria-modal
        aria-labelledby="ed-tour-title"
        className="fixed rounded-[22px] border border-line/40 bg-card p-5 shadow-2xl"
        style={{ ...pos, width: `min(${W}px, calc(100vw - 24px))` }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
            {fmt(m.tour.counter, { n: step + 1, total })}
          </span>
          <button type="button" onClick={onClose} aria-label={m.tour.close} title={m.tour.close} className="text-muted hover:text-ink">
            <Icon name="x" />
          </button>
        </div>
        <h2 id="ed-tour-title" className="text-[16px] font-semibold tracking-tight text-ink">
          {st.title}
        </h2>
        {"body" in st && <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{st.body}</p>}
        {s.key === "clicks" && (
          <ul className="mt-2 space-y-1.5 text-[13px] leading-snug text-ink-2">
            {[m.tour.steps.clicks.b1, m.tour.steps.clicks.b2].map((b, i) => (
              <li key={i} className="flex gap-2">
                <span className={cx("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", i === 0 ? "bg-emerald-500" : "bg-red-500")} />
                {b}
              </li>
            ))}
          </ul>
        )}
        {s.key === "keys" && (
          <table className="mt-3 w-full text-[12.5px]">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k} className="border-t border-line/30 first:border-t-0">
                  <th scope="row" className="py-1.5 pe-3 text-start align-top font-semibold text-ink">
                    {k}
                  </th>
                  <td className="py-1.5 text-ink-2">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-4 flex items-center justify-between gap-2">
          <PillBtn onClick={() => go(step - 1)} disabled={step === 0}>
            {m.tour.back}
          </PillBtn>
          <PillBtn primary onClick={() => (last ? onClose() : go(step + 1))}>
            {last ? m.tour.done : m.tour.next}
          </PillBtn>
        </div>
      </div>
    </div>,
    document.body,
  );
}
