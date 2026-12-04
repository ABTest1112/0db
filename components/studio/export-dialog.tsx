"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import type { StudioEnv } from "@/lib/studio/env";
import type { StudioBatch, StudioVideo } from "@/lib/studio/repo";
import { describeExportError, runExport } from "@/lib/studio/export-flow";
import { Button, Icon, Modal, Notice, ProgressBar, Spinner } from "./ui";

type Item = { video: StudioVideo; index: number; status: "queued" | "working" | "done" | "error"; progress: number; stage: string };

type State = {
  open: boolean;
  items: Item[];
  running: boolean;
  error: { message: string; upgrade?: boolean; signup?: boolean } | null;
  fallback: boolean;
  savedToAccount: number;
};

const initial: State = { open: false, items: [], running: false, error: null, fallback: false, savedToAccount: 0 };

// Sequential exports with progress, cancel, quota handling.
export function useExporter(
  env: StudioEnv,
  batch: StudioBatch | null,
  getAudio: () => Promise<AudioBuffer | null>,
  onRemaining?: (n: number | null) => void,
  onExported?: (videoId: string, exportUrl: string | null) => void,
) {
  const [state, setState] = useState<State>(initial);
  const abort = useRef<AbortController | null>(null);

  const start = useCallback(
    async (videos: StudioVideo[]) => {
      if (!batch || !videos.length) return;
      const items: Item[] = videos.map((v) => ({
        video: v,
        index: Math.max(0, batch.videos.findIndex((x) => x.id === v.id)),
        status: "queued",
        progress: 0,
        stage: "Waiting",
      }));
      const ctl = new AbortController();
      abort.current = ctl;
      setState({ ...initial, open: true, items, running: true });
      const audio = await getAudio().catch(() => null);
      const patch = (i: number, p: Partial<Item>) =>
        setState((s) => ({ ...s, items: s.items.map((it, k) => (k === i ? { ...it, ...p } : it)) }));
      for (let i = 0; i < items.length; i++) {
        if (ctl.signal.aborted) break;
        patch(i, { status: "working", stage: "Starting" });
        try {
          const out = await runExport({
            env,
            batch,
            video: items[i].video,
            index: items[i].index,
            audio,
            signal: ctl.signal,
            onProgress: (p) => patch(i, { progress: p.progress, stage: p.stage }),
          });
          patch(i, { status: "done", progress: 1, stage: out.filename });
          onRemaining?.(out.remaining);
          onExported?.(items[i].video.id, out.exportUrl);
          setState((s) => ({ ...s, fallback: s.fallback || out.fallback, savedToAccount: s.savedToAccount + (out.exportUrl ? 1 : 0) }));
        } catch (err) {
          const e = describeExportError(err);
          patch(i, { status: "error", stage: e.message });
          setState((s) => ({ ...s, error: e }));
          break;
        }
      }
      setState((s) => ({ ...s, running: false }));
    },
    [batch, env, getAudio, onRemaining, onExported],
  );

  const cancel = useCallback(() => abort.current?.abort(), []);
  const close = useCallback(() => {
    abort.current?.abort();
    setState(initial);
  }, []);

  return { state, start, cancel, close };
}

export function ExportDialog({ state, onCancel, onClose }: { state: State; onCancel: () => void; onClose: () => void }) {
  const done = state.items.filter((i) => i.status === "done").length;
  return (
    <Modal open={state.open} onClose={state.running ? undefined : onClose} title={state.running ? "Exporting" : "Export"}>
      <p className="-mt-1 mb-4 text-sm text-muted">
        {done}/{state.items.length} clean MP4{state.items.length === 1 ? "" : "s"}, 30 fps, full resolution. Keep this tab open.
      </p>
      <ul className="max-h-72 space-y-3 overflow-auto">
        {state.items.map((it) => (
          <li key={it.video.id} className="rounded-2xl bg-card-3 px-4 py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-ink">Video {it.index + 1}</span>
              <span className="flex items-center gap-2 truncate text-xs text-muted">
                {it.status === "working" && <Spinner className="h-3 w-3" />}
                {it.status === "done" && <Icon name="check" className="h-3.5 w-3.5 text-emerald-600" />}
                <span className="truncate">{it.stage}</span>
              </span>
            </div>
            {(it.status === "working" || it.status === "done") && <ProgressBar value={it.progress} className="mt-2" />}
          </li>
        ))}
      </ul>
      {state.fallback && (
        <Notice tone="warn" className="mt-4">
          This browser can&apos;t encode MP4 with WebCodecs, so the video was recorded in real time instead. For the fastest, cleanest
          exports use a recent Chrome or Edge.
        </Notice>
      )}
      {state.savedToAccount > 0 && !state.running && (
        <Notice tone="success" className="mt-4">
          Saved to your account too — ready for the Manager to post.
        </Notice>
      )}
      {state.error && (
        <Notice tone={state.error.upgrade || state.error.signup ? "warn" : "error"} className="mt-4">
          {state.error.message}
          {state.error.upgrade && (
            <Link href="/pricing" className="ml-1 font-medium underline">
              See plans
            </Link>
          )}
          {state.error.signup && (
            <Link href="/auth/signup" className="ml-1 font-medium underline">
              Create a free account
            </Link>
          )}
        </Notice>
      )}
      <div className="mt-5 flex justify-end gap-2">
        {state.running ? (
          <Button onClick={onCancel}>Cancel</Button>
        ) : (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        )}
      </div>
    </Modal>
  );
}
