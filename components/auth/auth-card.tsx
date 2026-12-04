import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="w-full max-w-[420px]">
      <div className="mb-8 flex justify-center">
        <Link href="/" aria-label="0dB.studio home" className="text-[38px] leading-none">
          <Logo />
        </Link>
      </div>
      <div className="rounded-[24px] border border-line/40 bg-card p-6 shadow-[0_1px_2px_rgba(25,26,30,0.05),0_24px_60px_-30px_rgba(25,26,30,0.35)] sm:p-8">
        <h1 className="text-center text-3xl font-semibold tracking-[-0.04em] text-ink">{title}</h1>
        {subtitle && <p className="mt-2 text-center text-[15px] text-muted">{subtitle}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}
