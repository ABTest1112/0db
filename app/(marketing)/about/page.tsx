import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/marketing/icons";
import { Eyebrow } from "@/components/marketing/ui";
import { site } from "@/lib/site";

const pill =
  "inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] transition active:scale-[0.98]";
const dark = `${pill} bg-accent text-accent-fg hover:bg-black`;
const light = `${pill} border border-line/60 bg-card text-ink shadow-sm hover:bg-card-3`;

export const metadata: Metadata = {
  title: `About · ${site.name}`,
  description: "0dB.studio turns a finished track into a week of captioned, beat-cut videos for independent artists.",
};

export default function AboutPage() {
  return (
    <section className="pb-24 pt-12 sm:pt-20">
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
        <Eyebrow className="mk-rise">About</Eyebrow>
        <h1 className="mk-rise mt-5 text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] text-ink text-balance sm:text-7xl">
          Upload the song, pick footage, post the result.
        </h1>
        <div className="mk-rise mt-10 max-w-2xl space-y-5 text-lg leading-relaxed text-muted" style={{ animationDelay: "120ms" }}>
          <p>
            {site.name} is built for independent artists who would rather be making the next record than editing
            promo for the last one. You bring a finished track; the studio turns it into a batch of short, captioned
            videos that cut on the beat and are ready for Reels, TikTok, and Shorts.
          </p>
          <p>
            Lyrics are transcribed and timed straight from the song, footage is matched to the music, and every
            version comes out a little different, so one upload is enough for a week of posts. Keep the ones that land,
            tweak anything in the full editor, and let Manager send them out one day at a time.
          </p>
          <p>
            We are a small team that cares about one thing: making it easier to put your music in front of people.
            If something gets in the way of that, we want to hear about it.
          </p>
        </div>
        <div className="mk-rise mt-12 flex flex-wrap gap-3" style={{ animationDelay: "220ms" }}>
          <Link href="/#tools" className={dark}>
            Explore the studio <ArrowRightIcon className="size-3.5" />
          </Link>
          <Link href="/contact" className={light}>
            Get in touch
          </Link>
          <a
            href={site.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className={light}
          >
            Instagram
          </a>
        </div>
      </div>
    </section>
  );
}
