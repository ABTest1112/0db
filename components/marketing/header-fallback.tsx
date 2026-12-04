import Link from "next/link";
import { Logo } from "@/components/logo";
import { navLinks } from "@/lib/site";

// Static stand-in shown while <SiteHeader/> reads the session cookie.
export function HeaderFallback() {
  return (
    <header className="sticky top-0 z-40 h-[var(--app-header-h)] bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="0dB.studio home" className="text-[30px] leading-none">
          <Logo />
        </Link>
        <div className="flex items-center gap-2 sm:gap-6">
          <nav className="hidden items-center gap-6 md:flex">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-xs font-medium uppercase tracking-[0.12em] text-[#9a9aa2] transition-colors hover:text-ink"
              >
                {l.label}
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
