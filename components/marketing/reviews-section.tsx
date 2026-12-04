import type { CSSProperties } from "react";
import { Stars } from "@/components/marketing/icons";
import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle } from "@/components/marketing/ui";
import { reviews, type Review } from "@/lib/reviews";
import { site } from "@/lib/site";

function ReviewCard({ r }: { r: Review }) {
  return (
    <figure className="flex w-[300px] shrink-0 flex-col rounded-[20px] border border-line/40 bg-card p-5 shadow-[0_1px_2px_rgba(25,26,30,0.05)] sm:w-[340px]">
      <Stars count={r.stars} />
      <blockquote className="mt-3 flex-1 text-[15px] leading-snug text-ink">“{r.body}”</blockquote>
      <figcaption className="mt-4 flex items-center justify-between text-sm">
        <span className="font-semibold text-ink">{r.name}</span>
        <span className="rounded-full bg-card-2 px-2.5 py-0.5 text-xs font-medium text-muted">{r.plan}</span>
      </figcaption>
    </figure>
  );
}

function Row({ items, reverse, duration }: { items: Review[]; reverse?: boolean; duration: number }) {
  return (
    <div className="mk-marquee-wrap overflow-hidden">
      <div
        className="mk-marquee flex py-2"
        data-reverse={reverse ? "true" : "false"}
        style={{ "--dur": `${duration}s` } as CSSProperties}
      >
        <div className="flex gap-4 pr-4">
          {items.map((r) => (
            <ReviewCard key={r.name} r={r} />
          ))}
        </div>
        <div className="flex gap-4 pr-4" aria-hidden>
          {items.map((r) => (
            <ReviewCard key={`dup-${r.name}`} r={r} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReviewsSection() {
  const rowA = reviews.filter((_, i) => i % 2 === 0);
  const rowB = reviews.filter((_, i) => i % 2 === 1);
  return (
    <section className="py-20 sm:py-28" aria-labelledby="reviews-title">
      <Container>
        <Reveal className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <Eyebrow>Reviews</Eyebrow>
            <SectionTitle id="reviews-title">What artists are saying.</SectionTitle>
          </div>
          <div className="md:text-right">
            <p className="text-4xl font-semibold tracking-[-0.04em] text-ink sm:text-5xl">
              {site.rating.value.toFixed(2)} <span className="text-xl font-medium tracking-tight text-muted">out of 5</span>
            </p>
            <div className="mt-2 flex items-center gap-2 md:justify-end">
              <Stars count={5} />
              <span className="text-sm text-muted">from {site.rating.count} reviews</span>
            </div>
          </div>
        </Reveal>
      </Container>
      <Reveal className="mt-12 space-y-4" delay={120}>
        <Row items={rowA} duration={95} />
        <Row items={rowB} duration={105} reverse />
      </Reveal>
    </section>
  );
}
