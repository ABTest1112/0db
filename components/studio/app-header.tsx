import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { getSessionUserId } from "@/lib/auth/session";
import { BUILTIN_FONTS } from "@/lib/studio/fonts/builtin";
import { AppNav } from "./app-nav";

async function AccountButton() {
  const signedIn = Boolean(await getSessionUserId().catch(() => null));
  return signedIn ? (
    <Link
      href="/account"
      className="rounded-full border border-line/60 bg-card px-4 py-1.5 text-[13px] font-medium text-ink-2 shadow-sm transition hover:bg-card-3"
    >
      Account
    </Link>
  ) : (
    <Link
      href="/auth/login?redirect=/studio"
      className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-white shadow-sm transition hover:bg-black"
    >
      Log in
    </Link>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-40 h-14 border-b border-line/25 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" aria-label="0dB.studio home" className="text-[24px] leading-none">
              <Logo />
            </Link>
            <Suspense fallback={<span className="h-8 w-48" />}>
              <AppNav />
            </Suspense>
          </div>
          <Suspense fallback={<span className="h-8 w-20 rounded-full bg-card-2" />}>
            <AccountButton />
          </Suspense>
        </div>
      </header>
      {/* Declares the caption fonts so canvases can load them on demand. */}
      <span aria-hidden className="hidden">
        {BUILTIN_FONTS.map((f) => (
          <span key={f.id} className={f.className} />
        ))}
      </span>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
