"use client";

import Link from "next/link";
import { useState } from "react";
import { useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { HoverPreview, useFormat, type ExportItem } from "@/components/studio/library";
import { ShellIcon } from "./icons";

export function ExportsList({ items, paid, compact = false }: { items: ExportItem[]; paid: boolean; compact?: boolean }) {
  const m = useMessages("app");
  if (!items.length) {
    return (
      <p className={`text-sm text-muted ${compact ? "" : "rounded-[24px] border border-line/50 bg-card px-6 py-14 text-center"}`}>
        {paid ? m.exports.emptyPaid : m.exports.emptyFree}
      </p>
    );
  }
  return (
    <ul className={compact ? "grid grid-cols-2 gap-3 sm:grid-cols-4" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"}>
      {items.map((e) => (
        <ExportRow key={e.id} e={e} paid={paid} compact={compact} />
      ))}
    </ul>
  );
}

function ExportRow({ e, paid, compact }: { e: ExportItem; paid: boolean; compact: boolean }) {
  const m = useMessages("app");
  const f = useFormat();
  const [hover, setHover] = useState(false);
  const title = e.title || m.common.untitled;
  const expires =
    e.daysLeft <= 0 ? m.exports.expiresToday : e.daysLeft === 1 ? m.exports.expiresOne : fmt(m.exports.expiresIn, { n: e.daysLeft });

  const thumb = (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl bg-[#111215] ${compact ? "aspect-[9/16] w-full" : "aspect-[9/16] w-24"}`}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      {e.spec ? (
        <HoverPreview spec={e.spec} active={hover} />
      ) : (
        <div className="grid h-full place-items-center text-white/40">
          <ShellIcon name="film" className="h-6 w-6" />
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <li>
        <Link href="/exports" className="block">
          {thumb}
          <p className="mt-2 truncate text-sm font-medium text-ink">{title}</p>
          <p className="truncate text-xs text-muted">{expires}</p>
        </Link>
      </li>
    );
  }

  return (
    <li className="flex gap-4 rounded-[22px] border border-line/50 bg-card p-3">
      {thumb}
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <p className="truncate text-sm font-semibold text-ink">{title}</p>
        {e.version !== null && <p className="text-xs text-muted">{fmt(m.exports.version, { n: e.version })}</p>}
        <p className="mt-2 text-xs text-muted">{fmt(m.exports.exported, { date: f.date(e.createdAt) })}</p>
        <p className="text-xs font-medium text-ink-2">{expires}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          {e.url ? (
            <a
              href={e.url}
              download
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-black"
            >
              <ShellIcon name="download" className="h-3.5 w-3.5" />
              {m.common.download}
            </a>
          ) : (
            <span className="text-xs text-muted">{m.exports.noFile}</span>
          )}
          {paid && (
            <Link
              href="/manager"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line/60 bg-card px-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition hover:bg-card-3"
            >
              <ShellIcon name="tiktok" className="h-3.5 w-3.5" />
              {m.common.sendToTikTok}
            </Link>
          )}
          <Link href={`/batch/${e.batchId}`} className="text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
            {m.exports.openProject}
          </Link>
        </div>
      </div>
    </li>
  );
}
