import Link from "next/link";
import { ArrowIcon } from "@/components/pricing/icons";
import { getMessages } from "@/lib/i18n/server";

const LINKS = [
  { href: "/dashboard", key: "studio" },
  { href: "/manager", key: "manager" },
  { href: "/fonts", key: "fonts" },
] as const;

export async function QuickLinks() {
  const m = (await getMessages("account")).links;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="group flex flex-col rounded-[20px] border border-line/50 bg-card p-5 shadow-sm transition hover:-translate-y-px hover:border-line-strong/60 hover:shadow-md"
        >
          <span className="flex items-center justify-between text-sm font-semibold uppercase tracking-[0.14em] text-ink">
            {m[l.key].title}
            <ArrowIcon className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
          </span>
          <span className="mt-2 text-sm text-muted">{m[l.key].body}</span>
        </Link>
      ))}
    </div>
  );
}
