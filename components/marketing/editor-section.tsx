import Link from "next/link";
import { EditorMock } from "@/components/marketing/editor-mock";
import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, pillLight } from "@/components/marketing/ui";

export function EditorSection() {
  return (
    <section className="py-20 sm:py-28" aria-labelledby="editor-title">
      <Container>
        <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <Eyebrow>One at a time</Eyebrow>
            <SectionTitle id="editor-title" className="max-w-[11ch]">
              Or take the wheel yourself.
            </SectionTitle>
            <p className="mt-6 max-w-md text-lg leading-snug text-muted">
              Every version opens in the full editor. Move a cut, retime a word, change a look, and what you are
              watching is what exports. Nothing you touch by hand becomes a special case.
            </p>
            <Link href="/#start" className={`${pillLight} mt-8`}>
              Get started
            </Link>
          </Reveal>
          <Reveal delay={120}>
            <EditorMock />
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
