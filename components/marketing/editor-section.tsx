import Link from "next/link";
import { EditorMock } from "@/components/marketing/editor-mock";
import { Reveal } from "@/components/marketing/reveal";
import { Container, Eyebrow, SectionTitle, pillLight } from "@/components/marketing/ui";
import { getMessages } from "@/lib/i18n/server";

export async function EditorSection() {
  const m = (await getMessages("marketing")).editor;
  return (
    <section className="py-20 sm:py-28" aria-labelledby="editor-title">
      <Container>
        <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <Reveal>
            <Eyebrow>{m.eyebrow}</Eyebrow>
            <SectionTitle id="editor-title" className="max-w-[11ch]">
              {m.title}
            </SectionTitle>
            <p className="mt-6 max-w-md text-lg leading-snug text-muted">{m.body}</p>
            <Link href="/#start" className={`${pillLight} mt-8`}>
              {m.cta}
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
