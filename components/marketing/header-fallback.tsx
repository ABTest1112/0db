"use client";

import Link from "next/link";
import { Logo } from "@/components/logo";
import { useMessages } from "@/lib/i18n/client";

const links = [
  { href: "/pricing", key: "pricing" },
  { href: "/about", key: "about" },
  { href: "/contact", key: "contact" },
] as const;

// Static stand-in shown while <SiteHeader/> reads the session cookie.
export function HeaderFallback() {
  const nav = useMessages("common").nav;
  return (
    <header className="sticky top-0 z-40 h-[var(--app-header-h)] bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label={nav.home} className="text-[30px] leading-none">
          <Logo />
        </Link>
        <div className="flex items-center gap-2 sm:gap-6">
          <nav className="hidden items-center gap-6 md:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-xs font-medium uppercase tracking-[0.12em] text-[#9a9aa2] transition-colors hover:text-ink rtl:text-[13px] rtl:tracking-normal"
              >
                {nav[l.key]}
              </Link>
            ))}
          </nav>
          <span className="h-[38px] w-[78px] rounded-full border border-line/60 bg-card shadow-sm" aria-hidden />
          <span className="size-11 rounded-full border border-line/60 md:hidden" aria-hidden />
        </div>
      </div>
    </header>
  );
}
