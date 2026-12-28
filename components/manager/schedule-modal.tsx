"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { formatSlot } from "@/lib/manager/time";
import type { AccountSummary, LibraryBatch, SchedulePreview } from "@/lib/manager/types";
import { ShuffleIcon, SpinnerIcon } from "./icons";
import { Arrow, Avatar, Modal, btn, cx, eyebrow, useApi } from "./ui";
import { VideoPoster } from "./video-poster";

const DAYS = 7;

export function ScheduleModal({
  open,
  onClose,
  accounts,
  batches,
  defaultAccountId,
  onDone,
  notify,
}: {
  open: boolean;
  onClose: () => void;
  accounts: AccountSummary[];
  batches: LibraryBatch[];
  defaultAccountId: string | null;
  onDone: (created: number) => void;
  notify: (title: string, body?: string, tone?: "success" | "error") => void;
}) {
  const m = useMessages("manager");
  const t = m.schedule;
  const locale = useLocale();
  const apiFetch = useApi();
  const [selected, setSelected] = useState<string[]>(defaultAccountId ? [defaultAccountId] : []);
  const [batchId, setBatchId] = useState<string | null>(batches.find((b) => b.exported > 0)?.id ?? null);
  const [previews, setPreviews] = useState<SchedulePreview[] | null>(null);
  const [busy, setBusy] = useState<"preview" | "confirm" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const usable = accounts.filter((a) => !a.needsReconnect);

  function toggle(id: string) {
    setPreviews(null);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function preview(shuffle: boolean) {
    if (!batchId || !selected.length) return;
    setBusy("preview");
    setError(null);
    const out: SchedulePreview[] = [];
    const planned: string[] = [];
    // Sequential so each account gets different videos where the batch has enough.
    for (const accountId of selected) {
      const res = await apiFetch<{ preview: SchedulePreview }>("/api/manager/schedule", {
        method: "POST",
        body: { accountId, batchId, days: DAYS, shuffle, excludeVideoIds: planned, dryRun: true },
      });
      if (!res.ok) {
        setError(res.error);
        setBusy(null);
        return;
      }
      out.push(res.data.preview);
      planned.push(...res.data.preview.items.map((i) => i.video.id));
    }
    setPreviews(out);
    setBusy(null);
  }

  async function confirm() {
    if (!previews) return;
    setBusy("confirm");
    setError(null);
    let created = 0;
    for (const p of previews) {
      if (!p.items.length) continue;
      const res = await apiFetch<{ created: number }>("/api/manager/schedule", {
        method: "POST",
        body: { accountId: p.accountId, videoIds: p.items.map((i) => i.video.id), days: p.items.length },
      });
      if (!res.ok) {
        setError(res.error);
        setBusy(null);
        if (created) onDone(created);
        return;
      }
      created += res.data.created;
    }
    setBusy(null);
    setPreviews(null);
    if (!created) {
      notify(t.nothingTitle, t.nothingBody, "error");
      return;
    }
    onDone(created);
  }

  const batch = batches.find((b) => b.id === batchId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrowText={t.eyebrow}
      title={t.title}
      wide
      footer={
        previews ? (
          <>
            <button type="button" className={btn.ghost} onClick={() => setPreviews(null)} disabled={!!busy}>
              {t.back}
            </button>
            <button type="button" className={btn.secondary} onClick={() => preview(true)} disabled={!!busy}>
              <ShuffleIcon /> {t.shuffle}
            </button>
            <button
              type="button"
              className={btn.primary}
              onClick={confirm}
              disabled={!!busy || previews.every((p) => !p.items.length)}
            >
              {busy === "confirm" && <SpinnerIcon />} {t.confirm}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={btn.ghost} onClick={onClose}>
              {t.cancel}
            </button>
            <button
              type="button"
              className={btn.primary}
              onClick={() => preview(false)}
              disabled={!!busy || !batchId || !selected.length}
            >
              {busy === "preview" && <SpinnerIcon />} {t.preview}
            </button>
          </>
        )
      }
    >
      {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {!previews ? (
        <div className="grid gap-6 md:grid-cols-[1fr_1.3fr]">
          <div>
            <p className={eyebrow}>{t.accounts}</p>
            <ul className="mt-3 space-y-2">
              {usable.map((a) => (
                <li key={a.id}>
                  <label
                    className={cx(
                      "flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition",
                      selected.includes(a.id) ? "border-ink/70 bg-card-3" : "border-line/30 hover:bg-card-3",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(a.id)}
                      onChange={() => toggle(a.id)}
                      className="h-4 w-4 accent-[#191a1e]"
                    />
                    <Avatar url={a.avatarUrl} name={a.displayName || a.username} size={32} />
                    <span className="min-w-0">
                      <span dir="ltr" className="block truncate text-start text-sm font-semibold text-ink">
                        @{a.username}
                      </span>
                      <span className="block text-xs text-muted">
                        {fmt(t.dailyAt, { time: a.postTime, tz: a.timezone.replace(/_/g, " ") })}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
              {!usable.length && <li className="text-sm text-muted">{t.connectFirst}</li>}
            </ul>
          </div>
          <div>
            <p className={eyebrow}>{t.batch}</p>
            <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pe-1">
              {batches.map((b) => (
                <li key={b.id}>
                  {b.exported > 0 ? (
                    <label
                      className={cx(
                        "flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition",
                        batchId === b.id ? "border-ink/70 bg-card-3" : "border-line/30 hover:bg-card-3",
                      )}
                    >
                      <input
                        type="radio"
                        name="batch"
                        checked={batchId === b.id}
                        onChange={() => {
                          setBatchId(b.id);
                          setPreviews(null);
                        }}
                        className="h-4 w-4 accent-[#191a1e]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{b.name}</span>
                        <span className="block truncate text-xs text-muted">{b.songTitle}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        {b.total > b.exported
                          ? fmt(t.exportedOf, { n: b.exported, total: b.total })
                          : fmt(t.exported, { n: b.exported })}
                      </span>
                    </label>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line/50 p-3 opacity-80">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{b.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {fmt(t.noneExported, { song: b.songTitle, total: b.total })}
                        </span>
                      </span>
                      <Link href={`/batch/${b.id}`} className="shrink-0 text-xs font-medium text-link hover:underline">
                        {t.exportFirst} <Arrow />
                      </Link>
                    </div>
                  )}
                </li>
              ))}
              {!batches.length && (
                <li className="rounded-2xl border border-dashed border-line/60 p-5 text-center text-sm text-muted">
                  {t.noBatches}{" "}
                  <Link href="/studio" className="font-medium text-link hover:underline">
                    {t.makeOne}
                  </Link>
                </li>
              )}
            </ul>
            <p className="mt-3 text-xs text-muted">{fmt(t.fillNote, { days: DAYS })}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {previews.map((p) => {
            const account = accounts.find((a) => a.id === p.accountId);
            return (
              <div key={p.accountId}>
                <div className="flex items-center gap-2">
                  <Avatar url={account?.avatarUrl ?? null} name={account?.username ?? "?"} size={24} />
                  <p dir="ltr" className="text-sm font-semibold text-ink">
                    @{account?.username}
                  </p>
                  <span className="text-xs text-muted">{fmt(t.days, { n: p.items.length, total: p.requested })}</span>
                </div>
                {p.items.length ? (
                  <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {p.items.map((item) => (
                      <div key={item.date}>
                        <p className="mb-1 truncate text-[11px] font-medium text-ink-2">
                          {formatSlot(item.slot, locale, m.slot)}
                        </p>
                        <VideoPoster video={item.video} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted">{t.noneLeft}</p>
                )}
                {p.items.length > 0 && p.items.length < p.requested && batch && (
                  <p className="mt-2 text-xs text-muted">
                    {p.items.length === 1 ? t.onlyLeftOne : fmt(t.onlyLeftMany, { n: p.items.length })}{" "}
                    <Link href={`/batch/${batch.id}`} className="font-medium text-link hover:underline">
                      {t.exportMore} <Arrow />
                    </Link>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
