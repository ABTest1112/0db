import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Page not found · 0dB.studio",
};

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
      <Link href="/" aria-label="0dB.studio home" className="mb-14 text-3xl">
        <Logo />
      </Link>
      <p className="text-[34vw] font-semibold leading-[0.8] tracking-[-0.06em] text-ink sm:text-[200px]">404</p>
      <h1 className="mt-8 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
        This page didn&rsquo;t make the cut.
      </h1>
      <p className="mt-3 text-muted">The link may be broken, or the page may have moved.</p>
      <Link
        href="/"
        className="mt-10 inline-flex items-center justify-center rounded-full bg-accent px-6 py-3 text-sm font-medium text-accent-fg transition hover:bg-black active:scale-[0.98]"
      >
        Back to home
      </Link>
    </main>
  );
}
