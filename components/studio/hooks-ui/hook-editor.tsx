"use client";
// Hook editor popover body + "Hook ideas" library modal; shared by the batch page and the editor.
import { useId, useMemo, useState } from "react";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { HOOK_CATEGORIES, HOOK_IDEAS, pickHookIdeas, type HookCategoryId } from "@/lib/studio/hook-ideas";
import { randomSeed } from "@/lib/studio/prng";
import { CloseButton, Dialog, Label, PillButton } from "../batch/dialog";
import { cx } from "../ui";

export const HOOK_MAX = 80;

export type HookEditorProps = {
  value: string;
  onChange: (text: string) => void;
  onRemove: () => void;
  onDone: () => void;
  applyAll?: boolean;
  onApplyAllChange?: (v: boolean) => void;
  onClose?: () => void;
  className?: string;
};

export function HookEditor({ value, onChange, onRemove, onDone, applyAll, onApplyAllChange, onClose, className }: HookEditorProps) {
  const m = useMessages("hooks").editor;
  const locale = useLocale();
  const [seed, setSeed] = useState(randomSeed);
  const [library, setLibrary] = useState(false);
  const ideas = useMemo(() => pickHookIdeas(3, locale, seed), [locale, seed]);
  const inputId = useId();

  return (
    <div className={cx("flex w-full flex-col gap-3", className)}>
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold tracking-tight text-ink">{m.title}</h2>
        <CloseButton onClick={onClose ?? onDone} label={m.close} className="-me-2" />
      </div>
      <div>
        <label htmlFor={inputId} className="sr-only">
          {m.inputLabel}
        </label>
        <input
          id={inputId}
          data-autofocus
          dir="auto"
          value={value}
          maxLength={HOOK_MAX}
          placeholder={m.placeholder}
          onChange={(e) => onChange(e.target.value.slice(0, HOOK_MAX))}
          onKeyDown={(e) => e.key === "Enter" && onDone()}
          className="h-11 w-full rounded-xl border border-line/60 bg-card px-3 text-sm text-ink outline-none placeholder:text-muted focus:border-ink"
        />
        <p className="mt-1 text-end text-[11px] tabular-nums text-muted" aria-live="polite">
          {fmt(m.counter, { n: value.length, max: HOOK_MAX })}
        </p>
      </div>
      <div>
        <Label className="mb-1.5">{m.ideas}</Label>
        <div className="flex flex-col gap-1.5">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              dir="auto"
              onClick={() => onChange(idea.slice(0, HOOK_MAX))}
              className="rounded-xl bg-card-2 px-3 py-2 text-start text-[13px] leading-snug text-ink transition hover:bg-card-3"
            >
              {idea}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-3 text-xs font-medium">
          <button type="button" onClick={() => setSeed(randomSeed())} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink">
            <ShuffleIcon />
            {m.shuffle}
          </button>
          <button type="button" onClick={() => setLibrary(true)} className="text-ink-2 underline-offset-2 hover:text-ink hover:underline">
            {m.all}
          </button>
        </div>
      </div>
      {onApplyAllChange && (
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
          <input type="checkbox" checked={!!applyAll} onChange={(e) => onApplyAllChange(e.target.checked)} className="h-4 w-4 accent-black" />
          {m.useEverywhere}
        </label>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <PillButton onClick={onRemove}>{m.remove}</PillButton>
        <PillButton variant="black" onClick={onDone}>
          {m.done}
        </PillButton>
      </div>
      <HookIdeasModal
        open={library}
        onClose={() => setLibrary(false)}
        onUse={(text) => {
          onChange(text.slice(0, HOOK_MAX));
          setLibrary(false);
        }}
      />
    </div>
  );
}

export function HookIdeasModal({ open, onClose, onUse }: { open: boolean; onClose: () => void; onUse: (text: string) => void }) {
  const m = useMessages("hooks").library;
  const locale = useLocale();
  const [cat, setCat] = useState<HookCategoryId | "all">("all");
  const titleId = useId();
  const sections = useMemo(
    () =>
      HOOK_CATEGORIES.filter((c) => cat === "all" || c.id === cat).map((c) => ({
        ...c,
        ideas: HOOK_IDEAS.filter((h) => h.category === c.id),
      })),
    [cat],
  );

  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} className="flex h-[min(820px,92vh)] max-w-3xl flex-col">
      <div className="flex items-start justify-between gap-4 px-6 pb-3 pt-5">
        <div>
          <h2 id={titleId} className="text-xl font-semibold tracking-tight text-ink">
            {m.title}
          </h2>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-muted">{fmt(m.intro, { n: HOOK_IDEAS.length })}</p>
        </div>
        <CloseButton onClick={onClose} label={m.close} className="-me-2" />
      </div>
      <div role="group" aria-label={m.categories} className="flex flex-wrap gap-1.5 border-b border-line/40 px-6 pb-4">
        {[{ id: "all" as const, en: m.all, he: m.all }, ...HOOK_CATEGORIES].map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={cat === c.id}
            onClick={() => setCat(c.id)}
            className={cx(
              "rounded-full border px-3 py-1 text-xs font-medium transition",
              cat === c.id ? "border-ink bg-ink text-white" : "border-line/50 bg-card text-ink-2 hover:border-line-strong hover:text-ink",
            )}
          >
            {c[locale]}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        {sections.map((s) => (
          <section key={s.id} className="pt-5">
            <div className="flex items-baseline gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{s[locale]}</h3>
              <span className="text-[11px] tabular-nums text-muted">{s.ideas.length}</span>
            </div>
            {(locale === "he" ? s.descHe : s.descEn) && <p className="mt-0.5 text-xs text-muted">{locale === "he" ? s.descHe : s.descEn}</p>}
            <ul className="mt-2 divide-y divide-line/30 rounded-2xl border border-line/40">
              {s.ideas.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-3.5 py-2">
                  <span dir="auto" className="min-w-0 flex-1 text-[13px] text-ink">
                    {h[locale]}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUse(h[locale])}
                    aria-label={fmt(m.useLine, { line: h[locale] })}
                    className="shrink-0 rounded-full border border-line/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink transition hover:bg-ink hover:text-white"
                  >
                    {m.use}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
    </svg>
  );
}
