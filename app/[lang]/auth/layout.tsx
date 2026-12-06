import Link from "next/link";
import type { ReactNode } from "react";
import { getMessages } from "@/lib/i18n/server";
import { LanguageSwitcher } from "@/components/language-switcher";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const m = await getMessages("auth");
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      {children}
      <nav className="mt-10 flex items-center gap-5 text-xs font-medium uppercase tracking-[0.12em] text-muted">
        <Link href="/" className="transition-colors hover:text-ink">
          {m.links.home}
        </Link>
        <Link href="/privacy-policy" className="transition-colors hover:text-ink">
          {m.links.privacy}
        </Link>
        <Link href="/terms" className="transition-colors hover:text-ink">
          {m.links.terms}
        </Link>
        <LanguageSwitcher placement="up" />
      </nav>
    </main>
  );
}
