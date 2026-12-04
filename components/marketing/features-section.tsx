import type { ReactNode } from "react";
import {
  BeatIllustration,
  GlyphIllustration,
  LyricIllustration,
} from "@/components/marketing/feature-illustrations";
import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, card } from "@/components/marketing/ui";

const features: { title: string; body: string; art: ReactNode }[] = [
  {
    title: "Cuts that hit the beat",
    body: "Automatic beat detection with smart, steady, or energy-driven pacing, so every cut lands on the music.",
    art: <BeatIllustration />,
  },
  {
    title: "Lyric captions, written for you",
    body: "Your words are transcribed and timed automatically, straight from the song. No typing, no lining anything up by hand.",
    art: <LyricIllustration />,
  },
  {
    title: "Fonts you make yourself",
    body: "Make a caption font of your own on a computer, then use it on any video or batch.",
    art: <GlyphIllustration />,
  },
];

export function FeaturesSection() {
  return (
    <section id="tools" className="scroll-mt-20 py-20 sm:py-28" aria-labelledby="tools-title">
      <Container>
        <Reveal>
          <Eyebrow>What’s inside</Eyebrow>
          <SectionTitle id="tools-title" className="max-w-[14ch]">
            One studio, everything included.
          </SectionTitle>
        </Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {features.map((f, i) => (
            <Reveal key={f.title} delay={i * 100} className="h-full">
              <article className={`${card} flex h-full flex-col p-2.5`}>
                <div className="h-52 overflow-hidden rounded-[16px] bg-card-2">{f.art}</div>
                <div className="px-3.5 pb-4 pt-5">
                  <h3 className="text-xl font-semibold tracking-[-0.02em] text-ink">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.body}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
