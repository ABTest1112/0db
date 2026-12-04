import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, card } from "@/components/marketing/ui";

const steps = [
  {
    title: "Set it up once",
    body: "Pick the part of the track you want and point the batch at a collection of clips. Your lyrics are transcribed and timed for you while you set it up, so nothing is typed by hand.",
  },
  {
    title: "Choose what gets varied",
    body: "Pick the caption styles, looks, and framings the batch is allowed to draw from. Every version lands its own cuts on the beat, so no two come out the same.",
  },
  {
    title: "Keep the ones that land",
    body: "A wall of finished videos comes back, each previewed the way your audience will see it. Edit any one of them, then export the keepers as clean MP4s for Reels, TikTok, and Shorts.",
  },
];

export function HowItWorks() {
  return (
    <section className="py-20 sm:py-28" aria-labelledby="how-title">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <Eyebrow>How it works</Eyebrow>
            <SectionTitle id="how-title" className="max-w-[12ch]">
              From finished track to posted clip.
            </SectionTitle>
          </Reveal>
          <ol className="space-y-4">
            {steps.map((s, i) => (
              <li key={s.title}>
                <Reveal delay={i * 90}>
                  <div className={`${card} flex gap-5 p-6 sm:gap-7 sm:p-8`}>
                    <span
                      aria-hidden
                      className="grid size-14 shrink-0 place-items-center rounded-full border border-line/50 bg-card-3 text-2xl font-semibold tracking-[-0.04em] text-ink sm:size-16 sm:text-3xl"
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 pt-1">
                      <h3 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
                        <span className="sr-only">Step {i + 1}: </span>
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
