import Link from "next/link";
import { Logo } from "@/components/logo";
import { footerLinks, site } from "@/lib/site";

export function SiteFooter() {
  // Static: Cache Components disallows reading the current time during prerender.
  const year = 2026;
  return (
    <footer className="mt-auto border-t border-line/40">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <Link href="/" aria-label="0dB.studio home" className="text-2xl">
              <Logo />
            </Link>
            <p className="mt-3 text-sm text-muted">{site.tagline}</p>
          </div>
          <nav className="grid grid-cols-2 gap-x-12 gap-y-3 sm:grid-cols-3">
            {footerLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-xs font-medium uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="mt-12 space-y-1 text-xs text-muted">
          <p>
            © {year} {site.name}. All rights reserved.
          </p>
          {site.operator && <p>{site.operator}</p>}
        </div>
      </div>
    </footer>
  );
}
