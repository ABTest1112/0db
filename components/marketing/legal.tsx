import type { ReactNode } from "react";
import { Eyebrow } from "@/components/marketing/ui";

export function LegalPage({
  eyebrow,
  title,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <section className="pb-24 pt-12 sm:pt-20">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-5 text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] text-ink sm:text-6xl">
          {title}
        </h1>
        <p className="mt-5 text-sm text-muted">Last updated: {updated}</p>
        <div className="mt-10 rounded-[22px] border border-line/40 bg-card p-6 text-[15px] leading-[1.75] text-ink-2 sm:p-10 [&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-[-0.03em] [&_h2]:text-ink [&_h2:first-child]:mt-0 [&_h3]:mb-2 [&_h3]:mt-7 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink [&_li]:mt-1.5 [&_p]:mt-4 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
      </div>
    </section>
  );
}
