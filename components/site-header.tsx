import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { MobileMenu } from "@/components/mobile-menu";
import { LanguageSwitcher } from "@/components/language-switcher";
import { navLinks } from "@/lib/site";
import { getSessionUserId } from "@/lib/auth/session";
import { getMessages } from "@/lib/i18n/server";

const pill =
  "rounded-full border border-line/60 bg-card px-4 py-2 text-sm font-medium uppercase tracking-wide text-gray-700 shadow-sm transition hover:bg-card-3";

// Reads the session cookie: render inside <Suspense fallback={<SiteHeaderFallback/>}>.
export async function SiteHeader({ wide = false }: { wide?: boolean }) {
  const signedIn = Boolean(await getSessionUserId());
  const m = await getMessages("common");
  return (
    <HeaderFrame wide={wide}>
      {signedIn ? (
        wide ? (
          <Link href="/account" className={pill}>
            {m.nav.account}
          </Link>
        ) : (
          <Link href="/dashboard" className={pill}>
            {m.nav.studio}
          </Link>
        )
      ) : (
        <Link href="/auth/login" className={pill}>
          {m.nav.login}
        </Link>
      )}
      <MobileMenu signedIn={signedIn} />
    </HeaderFrame>
  );
}

// Static stand-in shown while <SiteHeader/> reads the session cookie.
export function SiteHeaderFallback({ wide = false }: { wide?: boolean }) {
  return (
    <HeaderFrame wide={wide}>
      <span className="h-[38px] w-[78px] rounded-full border border-line/60 bg-card shadow-sm" aria-hidden />
      <span className="size-11 rounded-full border border-line/60 md:hidden" aria-hidden />
    </HeaderFrame>
  );
}

async function HeaderFrame({ wide, children }: { wide: boolean; children: ReactNode }) {
  const m = await getMessages("common");
  return (
    <header className="sticky top-0 z-40 h-[var(--app-header-h)] bg-bg/80 backdrop-blur-md">
      <div
        className={`mx-auto flex h-full items-center justify-between px-4 sm:px-6 ${
          wide ? "max-w-[1600px]" : "max-w-7xl lg:px-8"
        }`}
      >
        <Link href="/" aria-label={m.nav.home} className="text-[30px] leading-none">
          <Logo />
        </Link>
        <div className="flex items-center gap-2 sm:gap-6">
          <nav aria-label={m.nav.main} className="hidden items-center gap-6 md:flex">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-xs font-medium uppercase tracking-[0.12em] text-[#9a9aa2] transition-colors hover:text-ink"
              >
                {m.nav[l.key]}
              </Link>
            ))}
          </nav>
          <LanguageSwitcher className="hidden sm:block" />
          {children}
        </div>
      </div>
    </header>
  );
}
