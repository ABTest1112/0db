import Link from "next/link";
import { ArrowIcon } from "@/components/pricing/icons";

const LINKS = [
  { href: "/studio", title: "Studio", body: "Drop a track and build a batch of videos." },
  { href: "/manager", title: "Manager", body: "Schedule posts to your TikTok accounts." },
  { href: "/fonts", title: "Fonts", body: "Upload or draw fonts for your captions." },
];

export function QuickLinks() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="group flex flex-col rounded-[20px] border border-line/50 bg-card p-5 shadow-sm transition hover:-translate-y-px hover:border-line-strong/60 hover:shadow-md"
        >
          <span className="flex items-center justify-between text-sm font-semibold uppercase tracking-[0.14em] text-ink">
            {l.title}
            <ArrowIcon className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
          </span>
          <span className="mt-2 text-sm text-muted">{l.body}</span>
        </Link>
      ))}
    </div>
  );
}
