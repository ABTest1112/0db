"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMessages } from "@/lib/i18n/client";
import type { LibraryBatch, LibraryVideo } from "@/lib/manager/types";
import { Arrow, cx } from "./ui";
import { VideoPoster } from "./video-poster";

export function VideoPicker({
  videos,
  batches,
  selectedId,
  onSelect,
  preferBatchId,
  compact,
}: {
  videos: LibraryVideo[];
  batches: LibraryBatch[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  preferBatchId?: string;
  compact?: boolean;
}) {
  const t = useMessages("manager").picker;
  const [batchId, setBatchId] = useState<string>(preferBatchId ?? "all");
  const shown = useMemo(
    () => (batchId === "all" ? videos : videos.filter((v) => v.batchId === batchId)),
    [videos, batchId],
  );
  const withExports = batches.filter((b) => b.exported > 0);

  if (!videos.length) {
    const firstBatch = batches[0];
    return (
      <div className="rounded-2xl border border-dashed border-line/60 bg-card-3 p-6 text-center">
        <p className="text-sm font-medium text-ink">{t.noneTitle}</p>
        <p className="mt-1 text-sm text-muted">{t.noneBody}</p>
        <Link
          href={firstBatch ? `/batch/${firstBatch.id}` : "/studio"}
          className="mt-3 inline-block text-sm font-medium text-link hover:underline"
        >
          {t.exportFirst} <Arrow />
        </Link>
      </div>
    );
  }

  return (
    <div>
      {withExports.length > 1 && (
        <select
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          className="mb-3 w-full rounded-full border border-line/60 bg-card px-3 py-2 text-sm text-ink"
          aria-label={t.filter}
        >
          <option value="all">{t.all}</option>
          {withExports.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} · {b.songTitle} ({b.exported})
            </option>
          ))}
        </select>
      )}
      <div className={cx("grid gap-2", compact ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-5")}>
        {shown.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => onSelect(v.id)}
            className={cx(
              "rounded-2xl p-0.5 text-start ring-2 transition",
              selectedId === v.id ? "ring-ink" : "ring-transparent hover:ring-line/60",
            )}
            aria-pressed={selectedId === v.id}
          >
            <VideoPoster video={v} />
          </button>
        ))}
      </div>
    </div>
  );
}
