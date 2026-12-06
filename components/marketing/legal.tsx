import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Eyebrow } from "@/components/marketing/ui";
import { fmt } from "@/lib/i18n/config";
import { getLocale, getMessages } from "@/lib/i18n/server";
import { site } from "@/lib/site";

const UPDATED = "2026-12-04";

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|\{email\}/g;

// Renders the small inline markup used in lib/i18n/messages/legal.ts.
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = m.index;
    if (m[1]) out.push(<strong key={key}>{m[1]}</strong>);
    else if (m[2])
      out.push(
        <Link key={key} href={m[3]}>
          {m[2]}
        </Link>,
      );
    else
      out.push(
        <a key={key} href={`mailto:${site.supportEmail}`} dir="ltr">
          {site.supportEmail}
        </a>,
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function blocks(lines: readonly string[]): ReactNode[] {
  const out: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (!items.length) return;
    out.push(
      <ul key={`ul-${out.length}`}>
        {items.map((li, i) => (
          <li key={i}>{inline(li)}</li>
        ))}
      </ul>,
    );
    items = [];
  };
  for (const line of lines) {
    if (line.startsWith("- ")) {
      items.push(line.slice(2));
      continue;
    }
    flush();
    if (line.startsWith("### ")) out.push(<h3 key={out.length}>{inline(line.slice(4))}</h3>);
    else out.push(<p key={out.length}>{inline(line)}</p>);
  }
  flush();
  return out;
}

export async function LegalPage({ doc }: { doc: "privacy" | "terms" }) {
  const [m, locale] = await Promise.all([getMessages("legal"), getLocale()]);
  const d = m[doc];
  const updated = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${UPDATED}T00:00:00Z`),
  );
  const operator = site.operator ? `${fmt(m.operatorLine, { operator: site.operator })} ` : "";
  return (
    <section className="pb-24 pt-12 sm:pt-20">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        <Eyebrow>{m.eyebrow}</Eyebrow>
        <h1 className="mt-5 text-[44px] font-semibold leading-[0.95] tracking-[-0.045em] text-ink sm:text-6xl rtl:leading-[1.05] rtl:tracking-[-0.01em]">
          {d.title}
        </h1>
        <p className="mt-5 text-sm text-muted">{fmt(m.updated, { date: updated })}</p>
        <div className="mt-10 rounded-[22px] border border-line/40 bg-card p-6 text-[15px] leading-[1.75] text-ink-2 sm:p-10 [&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-[-0.03em] [&_h2]:text-ink rtl:[&_h2]:tracking-normal [&_h3]:mb-2 [&_h3]:mt-7 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink [&_li]:mt-1.5 [&_p]:mt-4 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:ps-5">
          {d.intro.map((p, i) => (
            <p key={i}>{inline(fmt(p, { operator }))}</p>
          ))}
          {d.sections.map((s) => (
            <Fragment key={s.title}>
              <h2>{s.title}</h2>
              {blocks(s.body)}
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
