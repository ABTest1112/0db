"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BrowserWindow } from "@/components/marketing/browser-window";
import { FakeVideo, makeBatch, useBeat } from "@/components/marketing/fake-video";
import { RefreshIcon } from "@/components/marketing/icons";
import { useMessages } from "@/lib/i18n/client";

function useRegenerate(initialSeed: number) {
  const [seed, setSeed] = useState(initialSeed);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function regenerate() {
    if (busy) return;
    setBusy(true);
    timer.current = setTimeout(() => {
      setSeed(Math.floor(Math.random() * 1_000_000_000));
      timer.current = setTimeout(() => setBusy(false), 260);
    }, 700);
  }
  return { seed, busy, regenerate };
}

function RegenerateButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const m = useMessages("setup").heroBatch;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-busy={busy}
      className="relative inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white shadow-sm transition hover:bg-black active:scale-[0.97] rtl:tracking-normal"
    >
      {busy && (
        <span
          aria-hidden
          className="mk-spin pointer-events-none absolute -inset-[3px] rounded-full border-2 border-[var(--regen-ring)] border-t-ink"
        />
      )}
      <RefreshIcon className={`size-3.5 ${busy ? "mk-spin" : ""}`} />
      {m.regenerate}
    </button>
  );
}

export function HeroBatchWindow() {
  const m = useMessages("setup").heroBatch;
  const ref = useRef<HTMLDivElement>(null);
  const beat = useBeat(ref, 500);
  const { seed, busy, regenerate } = useRegenerate(7);
  const tiles = useMemo(() => makeBatch(seed, 8), [seed]);

  return (
    <div ref={ref}>
      <BrowserWindow url="0db.studio/batch">
        <div className="p-4">
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight text-ink">{m.title}</p>
              <p className="text-[11px] text-muted">{m.meta}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-2 xl:inline rtl:tracking-normal">
                {m.editLyrics}
              </span>
              <RegenerateButton busy={busy} onClick={regenerate} />
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted rtl:tracking-normal">{m.export}</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2" aria-label={m.aria} role="img">
            {tiles.map((t) => (
              <FakeVideo key={t.id} spec={t} beat={beat} shimmer={busy} className="transition-transform duration-300 hover:scale-[1.03]" />
            ))}
          </div>
        </div>
      </BrowserWindow>
    </div>
  );
}

export function HeroBatchStrip() {
  const m = useMessages("setup").heroBatch;
  const ref = useRef<HTMLDivElement>(null);
  const beat = useBeat(ref, 500);
  const { seed, busy, regenerate } = useRegenerate(11);
  const tiles = useMemo(() => makeBatch(seed, 6), [seed]);

  return (
    <div ref={ref}>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted rtl:tracking-normal">{m.title}</p>
        <RegenerateButton busy={busy} onClick={regenerate} />
      </div>
      <div
        className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6"
        aria-label={m.aria}
        role="img"
      >
        {tiles.map((t) => (
          <FakeVideo key={t.id} spec={t} beat={beat} shimmer={busy} className="w-[38vw] max-w-[170px] shrink-0 snap-start" />
        ))}
      </div>
    </div>
  );
}
