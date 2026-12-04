"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const LINKS = [
  { href: "/studio", label: "Studio", match: ["/studio", "/batch", "/editor"] },
  { href: "/manager", label: "Manager", match: ["/manager"] },
  { href: "/fonts", label: "Fonts", match: ["/fonts"] },
];

export function AppNav() {
  const path = usePathname() ?? "";
  return (
    <nav className="flex items-center gap-1">
      {LINKS.map((l) => {
        const active = l.match.some((m) => path === m || path.startsWith(`${m}/`));
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cx(
              "rounded-full px-3 py-1.5 text-[13px] font-medium transition",
              active ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
