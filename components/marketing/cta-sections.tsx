import { DropZone } from "@/components/marketing/drop-zone";
import { AppleIcon } from "@/components/marketing/icons";
import { Reveal } from "@/components/marketing/reveal";
import { Container, SectionTitle } from "@/components/marketing/ui";
import { site } from "@/lib/site";

export function FinalCta() {
  return (
    <section className="py-20 sm:py-28" aria-labelledby="cta-title">
      <Container>
        <Reveal className="mx-auto max-w-3xl text-center">
          <SectionTitle id="cta-title" className="mx-auto max-w-[14ch] sm:text-7xl">
            Your audience is one song away.
          </SectionTitle>
          <div className="mx-auto mt-10 max-w-2xl">
            <DropZone variant="cta" id="start-bottom" />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

export function AppStoreSection() {
  if (!site.appStore) return null;
  return (
    <section className="pb-24 pt-4" aria-labelledby="iphone-title">
      <Container>
        <Reveal className="flex flex-col items-center gap-6 rounded-[28px] border border-line/40 bg-card px-6 py-12 text-center sm:py-16">
          <div>
            <h2 id="iphone-title" className="text-4xl font-semibold tracking-[-0.04em] text-ink sm:text-5xl">
              Also on iPhone.
            </h2>
            <p className="mt-3 text-lg text-muted">One account works on the website and the app.</p>
          </div>
          <a
            href={site.appStore}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 rounded-xl bg-black px-5 py-2.5 text-white transition hover:bg-ink active:scale-[0.98]"
          >
            <AppleIcon className="size-7" />
            <span className="text-left leading-none">
              <span className="block text-[10px] font-medium">Download on the</span>
              <span className="block text-xl font-semibold tracking-tight">App Store</span>
            </span>
          </a>
        </Reveal>
      </Container>
    </section>
  );
}
