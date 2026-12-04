"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { navLinks } from "@/lib/site";

export function MobileMenu({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  // Remember which path the menu was opened on so navigating closes it.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const setOpen = (v: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof v === "function" ? v(open) : v;
    setOpenedOn(next ? pathname : null);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenedOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const links = [
    { href: "/", label: "Studio" },
    ...navLinks,
    ...(signedIn
      ? [
          { href: "/studio", label: "My batches" },
          { href: "/manager", label: "Manager" },
          { href: "/fonts", label: "Fonts" },
          { href: "/account", label: "Account" },
        ]
      : [{ href: "/auth/login", label: "Login" }]),
  ];

  return (
    <>
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid size-11 place-items-center rounded-full border border-line/60 text-neutral-600 transition hover:bg-card md:hidden"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          )}
        </svg>
      </button>
      {open && (
        <div className="fixed inset-x-0 top-[var(--app-header-h)] bottom-0 z-50 bg-bg md:hidden">
          <nav className="flex flex-col px-6 pt-6">
            {links.map((l) => (
              <Link
                key={l.href + l.label}
                href={l.href}
                className="border-b border-line/40 py-4 text-2xl font-semibold tracking-tight text-ink"
              >
                {l.label}
              </Link>
            ))}
            {signedIn && (
              <form action="/api/auth/logout" method="post">
                <button className="w-full border-b border-line/40 py-4 text-left text-2xl font-semibold tracking-tight text-muted">
                  Log out
                </button>
              </form>
            )}
          </nav>
        </div>
      )}
    </>
  );
}
