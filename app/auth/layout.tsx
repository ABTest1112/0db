import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      {children}
      <nav className="mt-10 flex gap-5 text-xs font-medium uppercase tracking-[0.12em] text-muted">
        <Link href="/" className="transition-colors hover:text-ink">
          Home
        </Link>
        <Link href="/privacy-policy" className="transition-colors hover:text-ink">
          Privacy
        </Link>
        <Link href="/terms" className="transition-colors hover:text-ink">
          Terms
        </Link>
      </nav>
    </main>
  );
}
