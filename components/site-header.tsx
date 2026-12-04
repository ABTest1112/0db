import Link from "next/link";
import { Logo } from "@/components/logo";
import { MobileMenu } from "@/components/mobile-menu";
import { navLinks } from "@/lib/site";
import { getSessionUserId } from "@/lib/auth/session";

export async function SiteHeader() {
  const signedIn = Boolean(await getSessionUserId());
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
          {signedIn ? (
            <Link
              href="/studio"
              className="rounded-full border border-line/60 bg-card px-4 py-2 text-sm font-medium uppercase tracking-wide text-gray-700 shadow-sm transition hover:bg-card-3"
            >
              Studio
            </Link>
          ) : (
            <Link
              href="/auth/login"
              className="rounded-full border border-line/60 bg-card px-4 py-2 text-sm font-medium uppercase tracking-wide text-gray-700 shadow-sm transition hover:bg-card-3"
            >
              Login
            </Link>
          )}
          <MobileMenu signedIn={signedIn} />
        </div>
      </div>
    </header>
  );
}
