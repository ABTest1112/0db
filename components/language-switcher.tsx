"use client";

import { useEffect, useRef, useState } from "react";
import { switchLocale, useLocale, useMessages } from "@/lib/i18n/client";
import { localeNames, locales, type Locale } from "@/lib/i18n/config";
import { ShellIcon } from "@/components/app-shell/icons";

const SHORT: Record<Locale, string> = { en: "EN", he: "עב" };

export function LanguageSwitcher({
  placement = "down",
  align = "end-0",
  className = "",
}: {
  placement?: "down" | "up";
  align?: string;
  className?: string;
}) {
  const locale = useLocale();
  const m = useMessages("common");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${m.language.change} (${localeNames[locale]})`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#9a9aa2] transition-colors hover:text-ink"
      >
        <ShellIcon name="globe" className="h-4 w-4" />
        <span>{SHORT[locale]}</span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label={m.language.label}
          className={`absolute ${align} z-50 min-w-40 rounded-2xl border border-line/40 bg-card p-1.5 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.3)] ${
            placement === "up" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          {locales.map((l) => (
            <button
              key={l}
              type="button"
              role="menuitemradio"
              aria-checked={l === locale}
              lang={l}
              onClick={() => (l === locale ? setOpen(false) : switchLocale(l))}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-sm text-ink transition hover:bg-card-3"
            >
              <span className="w-6 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{SHORT[l]}</span>
              <span className="flex-1">{localeNames[l]}</span>
              {l === locale && <ShellIcon name="check" className="h-4 w-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
