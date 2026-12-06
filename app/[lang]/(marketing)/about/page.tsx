import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/marketing/icons";
import { Eyebrow } from "@/components/marketing/ui";
import { getMessages } from "@/lib/i18n/server";
import { site } from "@/lib/site";

const pill =
  "inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] transition active:scale-[0.98] rtl:text-[13px] rtl:tracking-normal";
const dark = `${pill} bg-accent text-accent-fg hover:bg-black`;
const light = `${pill} border border-line/60 bg-card text-ink shadow-sm hover:bg-card-3`;

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages("marketing")).about;
  return { title: m.metaTitle, description: m.metaDescription };
}

export default async function AboutPage() {
  const m = (await getMessages("marketing")).about;
  return (
    <section className="pb-24 pt-12 sm:pt-20">
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
        <Eyebrow className="mk-rise">{m.eyebrow}</Eyebrow>
        <h1 className="mk-rise mt-5 text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] text-ink text-balance sm:text-7xl rtl:leading-[1.05] rtl:tracking-[-0.01em]">
          {m.title}
        </h1>
        <div className="mk-rise mt-10 max-w-2xl space-y-5 text-lg leading-relaxed text-muted" style={{ animationDelay: "120ms" }}>
          {m.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="mk-rise mt-12 flex flex-wrap gap-3" style={{ animationDelay: "220ms" }}>
          <Link href="/#tools" className={dark}>
            {m.explore} <ArrowRightIcon className="size-3.5 rtl:-scale-x-100" />
          </Link>
          <Link href="/contact" className={light}>
            {m.contact}
          </Link>
          <a href={site.instagram} target="_blank" rel="noopener noreferrer" className={light}>
            {m.instagram}
          </a>
        </div>
      </div>
    </section>
  );
}
