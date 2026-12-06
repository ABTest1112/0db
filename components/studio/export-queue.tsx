"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { VideoSpec } from "@/lib/studio/types";
import { downloadBlob, exportFilename, exportVideo } from "@/lib/studio/engine/export";
import {
  checkExportAccess,
  describeExportError,
  logExport,
  saveExport,
  type LockReason,
} from "@/lib/studio/export-flow";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { ExportLockedDialog } from "./export-dialog";
import { cx, Icon, ProgressBar, Spinner } from "./ui";

// Background exports: one render at a time, a toast per job, auto-download when ready.

export type ExportJob = { videoId: string; spec: VideoSpec; title?: string; index?: number };
export type ExportQueueContext = { audioBuffer: AudioBuffer | null; batchId: string; local: boolean };

type ToastStatus = "queued" | "rendering" | "saving" | "ready" | "failed" | "cancelled";
type Toast = {
  id: string;
  n: number;
  status: ToastStatus;
  progress: number;
  url?: string;
  filename?: string;
  fallback?: boolean;
  error?: string;
};
type Info = { id: string; partial: number };
type State = { toasts: Toast[]; infos: Info[]; locked: LockReason | null; checking: boolean; uiOwner: number | null };

type Work = { toastId: string; job: ExportJob; ctx: ExportQueueContext; userId: string; controller: AbortController };

let state: State = { toasts: [], infos: [], locked: null, checking: false, uiOwner: null };
const listeners = new Set<() => void>();
const pending: Work[] = [];
const controllers = new Map<string, AbortController>();
let running = false;
let seq = 0;
let ownerSeq = 0;

function set(fn: (s: State) => State) {
  state = fn(state);
  for (const l of listeners) l();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const getState = () => state;
const getServerState = () => state;

function patchToast(id: string, p: Partial<Toast>) {
  set((s) => ({ ...s, toasts: s.toasts.map((t) => (t.id === id ? { ...t, ...p } : t)) }));
}

const MAX_TOASTS = 6;
function addToast(t: Toast) {
  set((s) => {
    let toasts = [...s.toasts, t];
    // Drop the oldest finished toasts beyond the cap.
    while (toasts.length > MAX_TOASTS) {
      const i = toasts.findIndex((x) => x.status === "ready" || x.status === "failed" || x.status === "cancelled");
      if (i < 0) break;
      if (toasts[i].url) URL.revokeObjectURL(toasts[i].url!);
      toasts = toasts.filter((_, k) => k !== i);
    }
    return { ...s, toasts };
  });
}

function dismiss(id: string) {
  const t = state.toasts.find((x) => x.id === id);
  if (t?.url) URL.revokeObjectURL(t.url);
  set((s) => ({ ...s, toasts: s.toasts.filter((x) => x.id !== id) }));
}

function cancel(id: string) {
  controllers.get(id)?.abort();
  const i = pending.findIndex((w) => w.toastId === id);
  if (i >= 0) {
    pending.splice(i, 1);
    controllers.delete(id);
    patchToast(id, { status: "cancelled" });
  }
}

async function runOne(w: Work, n: number) {
  const { signal } = w.controller;
  if (signal.aborted) return patchToast(w.toastId, { status: "cancelled" });
  patchToast(w.toastId, { status: "rendering", progress: 0 });
  try {
    const spec = { ...w.job.spec, title: w.job.title ?? w.job.spec.title };
    let lastEmit = 0;
    const result = await exportVideo({
      spec,
      audioBuffer: w.ctx.audioBuffer,
      signal,
      onProgress: (p) => {
        const now = performance.now();
        if (now - lastEmit < 150 && p.progress < 1) return;
        lastEmit = now;
        patchToast(w.toastId, { progress: p.progress });
      },
    });
    const videoId = w.ctx.local ? null : w.job.videoId;
    await logExport(videoId);
    const filename = exportFilename(spec.title, n, result.ext);
    downloadBlob(result.blob, filename);
    if (videoId && result.ext === "mp4") {
      patchToast(w.toastId, { status: "saving", progress: 1 });
      await saveExport(w.userId, videoId, result.blob, filename);
    }
    patchToast(w.toastId, {
      status: "ready",
      progress: 1,
      url: URL.createObjectURL(result.blob),
      filename,
      fallback: result.fallback,
    });
  } catch (err) {
    const e = describeExportError(err);
    if (e.code === "cancelled") patchToast(w.toastId, { status: "cancelled" });
    else if (e.code === "locked") {
      patchToast(w.toastId, { status: "failed" });
      set((s) => ({ ...s, locked: e.reason }));
    } else patchToast(w.toastId, { status: "failed", error: e.code === "failed" ? e.message : undefined });
  } finally {
    controllers.delete(w.toastId);
  }
}

async function pump() {
  if (running) return;
  running = true;
  try {
    while (pending.length) {
      const w = pending.shift()!;
      const n = state.toasts.find((t) => t.id === w.toastId)?.n ?? 1;
      await runOne(w, n);
    }
  } finally {
    running = false;
  }
}

// Resolves false when exports are locked (free plan, quota, guest) and the locked dialog was shown instead.
async function enqueue(jobs: ExportJob[], ctx: ExportQueueContext): Promise<boolean> {
  if (!jobs.length) return false;
  set((s) => ({ ...s, checking: true }));
  const access = await checkExportAccess(ctx.local ? null : jobs[0].videoId);
  set((s) => ({ ...s, checking: false }));
  if (!access.ok) {
    if (access.reason === "error") {
      addToast({ id: `x${++seq}`, n: (jobs[0].index ?? 0) + 1, status: "failed", progress: 0, error: access.message });
    } else {
      set((s) => ({ ...s, locked: access.reason as LockReason }));
    }
    return false;
  }
  let list = jobs;
  if (access.remaining < jobs.length) {
    list = jobs.slice(0, access.remaining);
    set((s) => ({ ...s, infos: [...s.infos, { id: `i${++seq}`, partial: access.remaining }] }));
  }
  list.forEach((job, k) => {
    const toastId = `e${++seq}`;
    const controller = new AbortController();
    controllers.set(toastId, controller);
    addToast({ id: toastId, n: (job.index ?? k) + 1, status: "queued", progress: 0 });
    pending.push({ toastId, job, ctx, userId: access.userId, controller });
  });
  void pump();
  return true;
}

const ACTIVE: ToastStatus[] = ["queued", "rendering", "saving"];

export function useExportQueue() {
  const s = useSyncExternalStore(subscribe, getState, getServerState);
  return { enqueue, active: s.toasts.filter((t) => ACTIVE.includes(t.status)).length };
}

// Mount once near the root of the studio; extra instances render nothing.
export function ExportQueueProvider({ children }: { children: ReactNode }) {
  const [owner] = useState(() => ++ownerSeq);
  const s = useSyncExternalStore(subscribe, getState, getServerState);
  useEffect(() => {
    if (state.uiOwner == null) set((x) => ({ ...x, uiOwner: owner }));
    return () => {
      if (state.uiOwner === owner) set((x) => ({ ...x, uiOwner: null }));
    };
  }, [owner]);
  const mine = s.uiOwner === owner;
  return (
    <>
      {children}
      {mine && <QueueUI state={s} />}
    </>
  );
}

function QueueUI({ state: s }: { state: State }) {
  const m = useMessages("engine");
  const q = m.queue;
  const text = (t: Toast) =>
    fmt(
      t.status === "queued"
        ? q.queued
        : t.status === "rendering"
          ? q.rendering
          : t.status === "saving"
            ? q.saving
            : t.status === "ready"
              ? q.ready
              : t.status === "failed"
                ? q.failed
                : q.cancelled,
      { n: t.n },
    );
  return (
    <>
      <div
        role="region"
        aria-label={q.region}
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-[min(340px,calc(100vw-2rem))] flex-col gap-2"
      >
        {s.checking && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-[18px] border border-line/50 bg-card px-4 py-3 text-sm text-ink shadow-lg">
            <Spinner className="h-3.5 w-3.5" />
            {q.checking}
          </div>
        )}
        {s.infos.map((info) => (
          <div
            key={info.id}
            className="pointer-events-auto flex items-start gap-3 rounded-[18px] border border-line/50 bg-card px-4 py-3 text-sm text-ink shadow-lg"
          >
            <p className="flex-1 leading-snug">{fmt(q.partial, { n: info.partial })}</p>
            <button
              type="button"
              aria-label={q.dismiss}
              onClick={() => set((x) => ({ ...x, infos: x.infos.filter((i) => i.id !== info.id) }))}
              className="rounded-full p-1 text-muted hover:bg-black/5 hover:text-ink"
            >
              <Icon name="x" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {s.toasts.map((t) => {
          const busy = ACTIVE.includes(t.status);
          return (
            <div key={t.id} className="pointer-events-auto rounded-[18px] border border-line/50 bg-card px-4 py-3 text-sm text-ink shadow-lg">
              <div className="flex items-center gap-2.5">
                {busy ? (
                  <Spinner className="h-3.5 w-3.5 shrink-0" />
                ) : t.status === "ready" ? (
                  <Icon name="check" className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Icon name="x" className="h-4 w-4 shrink-0 text-red-600" />
                )}
                <span className="min-w-0 flex-1 truncate font-medium">{text(t)}</span>
                {t.status === "rendering" && (
                  <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{Math.round(t.progress * 100)}%</span>
                )}
                {t.status === "ready" && t.url && (
                  <a
                    href={t.url}
                    download={t.filename}
                    className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-white hover:bg-black"
                  >
                    <Icon name="download" className="h-3.5 w-3.5" />
                    {q.download}
                  </a>
                )}
                {busy ? (
                  <button
                    type="button"
                    onClick={() => cancel(t.id)}
                    className="shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted hover:bg-black/5 hover:text-ink"
                  >
                    {q.cancel}
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={q.dismiss}
                    onClick={() => dismiss(t.id)}
                    className="shrink-0 rounded-full p-1 text-muted hover:bg-black/5 hover:text-ink"
                  >
                    <Icon name="x" className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {(t.status === "rendering" || t.status === "saving") && (
                <ProgressBar value={t.progress} className={cx("mt-2.5", t.status === "saving" && "opacity-60")} />
              )}
              {t.status === "ready" && t.fallback && <p className="mt-1.5 text-xs text-muted">{q.fallback}</p>}
              {t.status === "failed" && (
                <p className="mt-1.5 text-xs text-muted" dir="auto">
                  {t.error ?? m.errors.failed}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <ExportLockedDialog open={!!s.locked} reason={s.locked ?? "plan"} onClose={() => set((x) => ({ ...x, locked: null }))} />
    </>
  );
}
