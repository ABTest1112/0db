import type { ReactNode } from "react";
import {
  BeatIllustration,
  GlyphIllustration,
  LyricIllustration,
} from "@/components/marketing/feature-illustrations";
import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, card } from "@/components/marketing/ui";
import { getMessages } from "@/lib/i18n/server";

const art: ReactNode[] = [<BeatIllustration key="beat" />, <LyricIllustration key="lyric" />, <GlyphIllustration key="glyph" />];

export async function FeaturesSection() {
  const m = (await getMessages("marketing")).features;
  return (
    <section id="tools" className="scroll-mt-20 py-20 sm:py-28" aria-labelledby="tools-title">
      <Container>
        <Reveal>
          <Eyebrow>{m.eyebrow}</Eyebrow>
          <SectionTitle id="tools-title" className="max-w-[14ch]">
            {m.title}
          </SectionTitle>
        </Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {m.items.map((f, i) => (
            <Reveal key={i} delay={i * 100} className="h-full">
              <article className={`${card} flex h-full flex-col p-2.5`}>
                <div className="h-52 overflow-hidden rounded-[16px] bg-card-2">{art[i]}</div>
                <div className="px-3.5 pb-4 pt-5">
                  <h3 className="text-xl font-semibold tracking-[-0.02em] text-ink rtl:tracking-normal">{f.title}</h3>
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
