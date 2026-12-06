import type { Metadata } from "next";
import Link from "next/link";
import { getMessages } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/messages";
import { PageBody, pillSecondary } from "@/components/app-shell/page-header";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("app")).meta.guide };
}

const ORDER = ["start", "footage", "wall", "version", "editor", "lyrics", "fonts", "export", "manager"] as const;

export default async function GuidePage() {
  const m = (await getMessages("app")).guide;
  return (
    <PageBody>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-12">
        <article className="min-w-0">
          <header className="rounded-[28px] border border-line/50 bg-card p-6 sm:p-10">
            <h1 className="text-4xl font-semibold tracking-[-0.04em] text-ink sm:text-5xl">{m.title}</h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-2">{m.intro}</p>
          </header>

          <nav aria-label={m.toc} className="mt-4 rounded-[20px] border border-line/50 bg-card p-5 lg:hidden">
            <TocList m={m} />
          </nav>

          <div className="mt-4 space-y-4">
            {ORDER.map((id, i) => {
              const s = m.sections[id];
              return (
                <section
                  key={id}
                  id={id}
                  aria-labelledby={`${id}-title`}
                  className="scroll-mt-[calc(var(--app-header-h)+1rem)] rounded-[24px] border border-line/50 bg-card p-6 sm:p-8"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-placeholder tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </p>
                  <h2 id={`${id}-title`} className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-ink">
                    {s.title}
                  </h2>
                  <div className="mt-4 max-w-3xl space-y-3 text-[15px] leading-relaxed text-ink-2">
                    {s.body.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                  {s.points.length > 0 && (
                    <ul className="mt-5 max-w-3xl divide-y divide-line/20 border-y border-line/20">
                      {s.points.map((p) => {
                        const cut = p.indexOf(" — ");
                        return (
                          <li key={p} className="py-3 text-sm leading-relaxed text-ink-2">
                            {cut > 0 ? (
                              <>
                                <span className="font-semibold text-ink">{p.slice(0, cut)}</span>
                                <span className="text-muted"> — </span>
                                {p.slice(cut + 3)}
                              </>
                            ) : (
                              p
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-ink p-6 text-white sm:p-8">
            <div>
              <p className="text-lg font-semibold">{m.stuck}</p>
              <p className="mt-1 text-sm text-white/70">{m.contact}</p>
            </div>
            <Link href="/contact" className={`${pillSecondary} border-transparent`}>
              {m.contactCta}
            </Link>
          </div>
        </article>

        <aside className="hidden lg:block">
          <nav
            aria-label={m.toc}
            className="sticky top-[calc(var(--app-header-h)+0.5rem)] rounded-[20px] border border-line/50 bg-card p-5"
          >
            <TocList m={m} />
          </nav>
        </aside>
      </div>
    </PageBody>
  );
}

function TocList({ m }: { m: Dictionary["app"]["guide"] }) {
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{m.toc}</p>
      <ol className="mt-3 space-y-1">
        {ORDER.map((id, i) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="flex gap-2.5 rounded-lg px-2 py-1.5 text-sm text-ink-2 transition hover:bg-card-3 hover:text-ink"
            >
              <span className="w-5 shrink-0 text-xs leading-5 text-placeholder tabular-nums">{i + 1}</span>
              <span>{m.sections[id].title}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}
