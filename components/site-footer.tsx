import Link from "next/link";
import { Logo } from "@/components/logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { footerColumns, site } from "@/lib/site";
import { fmt } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/server";

// Static: Cache Components disallows reading the current time during prerender.
const YEAR = 2026;

export async function SiteFooter() {
  const m = await getMessages("common");
  return (
    <footer className="mt-auto border-t border-line/40">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <Link href="/" aria-label={m.nav.home} className="text-2xl">
              <Logo />
            </Link>
            <p className="mt-3 text-sm text-muted">{m.footer.tagline}</p>
          </div>
          <div className="grid grid-cols-2 gap-x-12 gap-y-8 sm:grid-cols-3">
            {footerColumns.map((col) => (
              <nav key={col.key} aria-label={m.footer[col.key]}>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{m.footer[col.key]}</h2>
                <ul className="mt-4 space-y-3">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="text-xs font-medium uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
                      >
                        {l.group === "nav" ? m.nav[l.key] : m.footer[l.key]}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1 text-xs text-muted">
            <p>{fmt(m.footer.rights, { year: YEAR })}</p>
            {site.operator && <p>{site.operator}</p>}
          </div>
          <LanguageSwitcher placement="up" align="start-0 sm:start-auto sm:end-0" className="-ms-2.5 sm:ms-0" />
        </div>
      </div>
    </footer>
  );
}
