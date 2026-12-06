"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { switchLocale, useLocale, useMessages } from "@/lib/i18n/client";
import { localeNames, locales } from "@/lib/i18n/config";
import { navLinks } from "@/lib/site";

export function MobileMenu({ signedIn }: { signedIn: boolean }) {
  const m = useMessages("common");
  const locale = useLocale();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const links = [
    { href: "/", label: m.nav.studio },
    ...navLinks.map((l) => ({ href: l.href, label: m.nav[l.key] })),
    ...(signedIn
      ? [
          { href: "/dashboard", label: m.nav.dashboard },
          { href: "/projects", label: m.nav.projects },
          { href: "/manager", label: m.nav.manager },
          { href: "/fonts", label: m.nav.fonts },
          { href: "/account", label: m.nav.account },
        ]
      : [{ href: "/auth/login", label: m.nav.login }]),
  ];

  return (
    <>
      <button
        type="button"
        aria-label={open ? m.nav.closeMenu : m.nav.menu}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid size-11 place-items-center rounded-full border border-line/60 text-neutral-600 transition hover:bg-card md:hidden"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          )}
        </svg>
      </button>
      {open && (
        <div className="fixed inset-x-0 top-[var(--app-header-h)] bottom-0 z-50 overflow-y-auto bg-bg md:hidden">
          <nav className="flex flex-col px-6 pt-6 pb-10">
            {links.map((l) => (
              <Link
                key={l.href + l.label}
                href={l.href}
                onClick={() => setOpen(false)}
                className="border-b border-line/40 py-4 text-2xl font-semibold tracking-tight text-ink"
              >
                {l.label}
              </Link>
            ))}
            {signedIn && (
              <form action="/api/auth/logout" method="post">
                <button className="w-full border-b border-line/40 py-4 text-start text-2xl font-semibold tracking-tight text-muted">
                  {m.nav.logout}
                </button>
              </form>
            )}
            <div className="mt-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{m.language.label}</p>
              <div className="mt-3 inline-flex rounded-full border border-line/50 bg-card p-1">
                {locales.map((l) => (
                  <button
                    key={l}
                    type="button"
                    lang={l}
                    aria-pressed={l === locale}
                    onClick={() => l !== locale && switchLocale(l)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                      l === locale ? "bg-ink text-white" : "text-muted hover:text-ink"
                    }`}
                  >
                    {localeNames[l]}
                  </button>
                ))}
              </div>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
