import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, card } from "@/components/marketing/ui";
import { fmt } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/server";

export async function HowItWorks() {
  const m = (await getMessages("marketing")).how;
  return (
    <section className="py-20 sm:py-28" aria-labelledby="how-title">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <Eyebrow>{m.eyebrow}</Eyebrow>
            <SectionTitle id="how-title" className="max-w-[12ch]">
              {m.title}
            </SectionTitle>
          </Reveal>
          <ol className="space-y-4">
            {m.steps.map((s, i) => (
              <li key={i}>
                <Reveal delay={i * 90}>
                  <div className={`${card} flex gap-5 p-6 sm:gap-7 sm:p-8`}>
                    <span
                      aria-hidden
                      className="grid size-14 shrink-0 place-items-center rounded-full border border-line/50 bg-card-3 text-2xl font-semibold tracking-[-0.04em] text-ink sm:size-16 sm:text-3xl"
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 pt-1">
                      <h3 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl rtl:tracking-normal">
                        <span className="sr-only">{fmt(m.stepSr, { n: i + 1 })}</span>
                        {s.title}
                      </h3>
                      <p className="mt-2 text-[15px] leading-relaxed text-muted sm:text-base">{s.body}</p>
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
