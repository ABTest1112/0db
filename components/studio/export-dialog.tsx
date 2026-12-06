"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StudioEnv } from "@/lib/studio/env";
import type { StudioBatch, StudioVideo } from "@/lib/studio/repo";
import { describeExportError, runExport, type ExportErrorInfo, type LockReason } from "@/lib/studio/export-flow";
import { fmt } from "@/lib/i18n/config";
import { useMessages } from "@/lib/i18n/client";
import { Button, Icon, Modal, Notice, ProgressBar, Spinner } from "./ui";

type StageKey = "waiting" | "starting" | "frames" | "audio" | "finishing" | "recording" | "saving" | "done";

type Item = {
  video: StudioVideo;
  index: number;
  status: "queued" | "working" | "done" | "error";
  progress: number;
  stage: StageKey;
  filename?: string;
};

export type ExporterState = {
  open: boolean;
  items: Item[];
  running: boolean;
  error: ExportErrorInfo | null;
  locked: LockReason | null;
  fallback: boolean;
  savedToAccount: number;
};

const initial: ExporterState = { open: false, items: [], running: false, error: null, locked: null, fallback: false, savedToAccount: 0 };

// Foreground exports with progress and cancel. Locked plans/guests get the locked dialog instead.
export function useExporter(
  env: StudioEnv,
  batch: StudioBatch | null,
  getAudio: () => Promise<AudioBuffer | null>,
  onRemaining?: (n: number | null) => void,
  onExported?: (videoId: string, exportUrl: string | null) => void,
) {
  const [state, setState] = useState<ExporterState>(initial);
  const abort = useRef<AbortController | null>(null);

  const start = useCallback(
    async (videos: StudioVideo[]) => {
      if (!batch || !videos.length) return;
      if (!env.user) {
        setState({ ...initial, locked: "guest" });
        return;
      }
      const items: Item[] = videos.map((v) => ({
        video: v,
        index: Math.max(0, batch.videos.findIndex((x) => x.id === v.id)),
        status: "queued",
        progress: 0,
        stage: "waiting",
      }));
      const ctl = new AbortController();
      abort.current = ctl;
      setState({ ...initial, open: true, items, running: true });
      const audio = await getAudio().catch(() => null);
      const patch = (i: number, p: Partial<Item>) =>
        setState((s) => ({ ...s, items: s.items.map((it, k) => (k === i ? { ...it, ...p } : it)) }));
      for (let i = 0; i < items.length; i++) {
        if (ctl.signal.aborted) break;
        patch(i, { status: "working", stage: "starting" });
        try {
          const out = await runExport({
            batch,
            video: items[i].video,
            index: items[i].index,
            audio,
            signal: ctl.signal,
            onProgress: (p) => patch(i, { progress: p.progress, stage: p.stage }),
          });
          patch(i, { status: "done", progress: 1, stage: "done", filename: out.filename });
          onRemaining?.(out.remaining);
          onExported?.(items[i].video.id, out.exportUrl);
          setState((s) => ({ ...s, fallback: s.fallback || out.fallback, savedToAccount: s.savedToAccount + (out.exportUrl ? 1 : 0) }));
        } catch (err) {
          const e = describeExportError(err);
          if (e.code === "locked") {
            setState({ ...initial, locked: e.reason });
            return;
          }
          patch(i, { status: "error" });
          setState((s) => ({ ...s, error: e }));
          break;
        }
      }
      setState((s) => ({ ...s, running: false }));
    },
    [batch, env.user, getAudio, onRemaining, onExported],
  );

  const cancel = useCallback(() => abort.current?.abort(), []);
  const close = useCallback(() => {
    abort.current?.abort();
    setState(initial);
  }, []);

  return { state, start, cancel, close };
}

export function ExportDialog({ state, onCancel, onClose }: { state: ExporterState; onCancel: () => void; onClose: () => void }) {
  const m = useMessages("engine");
  const done = state.items.filter((i) => i.status === "done").length;
  const errorText =
    state.error?.code === "cancelled"
      ? m.errors.cancelled
      : state.error?.code === "unsupported"
        ? m.errors.noBrowser
        : state.error?.code === "failed"
          ? (state.error.message ?? m.errors.failed)
          : null;
  return (
    <>
      <Modal
        open={state.open}
        onClose={state.running ? undefined : onClose}
        title={state.running ? m.exportDialog.exporting : m.exportDialog.export}
      >
        <p className="-mt-1 mb-4 text-sm text-muted">{fmt(m.exportDialog.summary, { done, total: state.items.length })}</p>
        <ul className="max-h-72 space-y-3 overflow-auto">
          {state.items.map((it) => (
            <li key={it.video.id} className="rounded-2xl bg-card-3 px-4 py-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-ink">{fmt(m.exportDialog.version, { n: it.index + 1 })}</span>
                <span className="flex items-center gap-2 truncate text-xs text-muted">
                  {it.status === "working" && <Spinner className="h-3 w-3" />}
                  {it.status === "done" && <Icon name="check" className="h-3.5 w-3.5 text-emerald-600" />}
                  <span className="truncate" dir="auto">
                    {it.status === "done" && it.filename ? it.filename : m.stages[it.stage]}
                  </span>
                </span>
              </div>
              {(it.status === "working" || it.status === "done") && <ProgressBar value={it.progress} className="mt-2" />}
            </li>
          ))}
        </ul>
        {state.fallback && (
          <Notice tone="warn" className="mt-4">
            {m.exportDialog.fallback}
          </Notice>
        )}
        {state.savedToAccount > 0 && !state.running && (
          <Notice tone="success" className="mt-4">
            {m.exportDialog.saved}
          </Notice>
        )}
        {errorText && (
          <Notice tone={state.error?.code === "cancelled" ? "info" : "error"} className="mt-4">
            {errorText}
          </Notice>
        )}
        <div className="mt-5 flex justify-end gap-2">
          {state.running ? (
            <Button onClick={onCancel}>{m.exportDialog.cancel}</Button>
          ) : (
            <Button variant="primary" onClick={onClose}>
              {m.exportDialog.done}
            </Button>
          )}
        </div>
      </Modal>
      <ExportLockedDialog open={!!state.locked} reason={state.locked ?? "plan"} onClose={onClose} />
    </>
  );
}

function LockIcon() {
  return (
    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-card-3 text-ink">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
        <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      </svg>
    </span>
  );
}

// Shown instead of exporting: free plan (0 exports), quota used up, or not signed in.
export function ExportLockedDialog({ open, onClose, reason = "plan" }: { open: boolean; onClose: () => void; reason?: LockReason }) {
  const m = useMessages("engine");
  const router = useRouter();
  const l = m.locked;
  const title = reason === "guest" ? l.guestTitle : reason === "quota" ? l.quotaTitle : l.title;
  const body = reason === "guest" ? l.guestBody : reason === "quota" ? l.quotaBody : l.body;
  const pill = "uppercase tracking-[0.08em]";
  const signIn = () => {
    const here = `${window.location.pathname}${window.location.search}`;
    onClose();
    router.push(`/auth/login?redirect=${encodeURIComponent(here)}`);
  };
  return (
    <Modal open={open} onClose={onClose} className="max-w-[440px] text-center">
      <div className="flex flex-col items-center">
        <LockIcon />
        <h2 className="mt-4 text-lg font-semibold tracking-tight text-ink">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
        <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row-reverse sm:justify-center">
          {reason === "guest" ? (
            <Button variant="primary" className={pill} onClick={signIn}>
              {l.signIn}
            </Button>
          ) : (
            <Link
              href="/pricing"
              onClick={onClose}
              className={`inline-flex h-10 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-white shadow-sm hover:bg-black ${pill}`}
            >
              {l.seePlans}
            </Link>
          )}
          <Button className={pill} onClick={onClose}>
            {l.keepEditing}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
