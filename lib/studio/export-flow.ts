"use client";

import type { StudioEnv } from "@/lib/studio/env";
import { api, ApiError, uploadToBlob, type StudioBatch, type StudioVideo } from "@/lib/studio/repo";
import {
  downloadBlob,
  exportFilename,
  exportVideo,
  ExportUnsupportedError,
  type ExportProgress,
  type ExportResult,
} from "@/lib/studio/engine/export";

// Export rules: guests can't export, the free plan has 0 exports, paid plans have a monthly quota.
export type LockReason = "guest" | "plan" | "quota";

export class ExportLockedError extends Error {
  constructor(public reason: LockReason) {
    super(`Exports are locked (${reason})`);
  }
}

export type ExportAccess =
  | { ok: true; remaining: number; limit: number; userId: string }
  | { ok: false; reason: LockReason }
  | { ok: false; reason: "error"; message: string };

// Ask the server whether this account may export now. Nothing is counted yet.
export async function checkExportAccess(videoId: string | null): Promise<ExportAccess> {
  try {
    const d = await api<{ remaining: number; limit: number; userId: string }>("/api/exports", {
      method: "POST",
      json: videoId ? { check: true, videoId } : { check: true },
    });
    if (d.remaining > 0) return { ok: true, remaining: d.remaining, limit: d.limit, userId: d.userId };
    return { ok: false, reason: d.limit > 0 ? "quota" : "plan" };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401 || err.notConfigured) return { ok: false, reason: "guest" };
      if (err.status === 403 || err.data.locked === true) return { ok: false, reason: "plan" };
      if (err.status === 402) return { ok: false, reason: "quota" };
      return { ok: false, reason: "error", message: err.message };
    }
    return { ok: false, reason: "error", message: err instanceof Error ? err.message : "Export failed." };
  }
}

// Count one export against the monthly quota.
export async function logExport(videoId: string | null): Promise<number> {
  try {
    const d = await api<{ remaining: number }>("/api/exports", { method: "POST", json: videoId ? { videoId } : {} });
    return d.remaining;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 402 || err.status === 403)) {
      throw new ExportLockedError(err.status === 402 ? "quota" : "plan");
    }
    throw err;
  }
}

// Store the MP4 with the account (so the Manager can post it) and remember it on the video.
export async function saveExport(userId: string, videoId: string, blob: Blob, filename: string): Promise<string | null> {
  try {
    const uploaded = await uploadToBlob("exports", userId, blob, filename);
    await api(`/api/videos/${encodeURIComponent(videoId)}`, { method: "PATCH", json: { exportUrl: uploaded.url } });
    return uploaded.url;
  } catch (err) {
    console.warn("export upload failed", err);
    return null;
  }
}

export async function fetchRemaining(env: StudioEnv): Promise<number | null> {
  if (!env.user) return 0;
  if (!env.features.db) return null;
  try {
    const d = await api<{ usage: { remaining: number } }>("/api/exports");
    return d.usage.remaining;
  } catch {
    return null;
  }
}

export type RunExportJob = {
  batch: StudioBatch;
  video: StudioVideo;
  index: number;
  audio: AudioBuffer | null;
  signal?: AbortSignal;
  onProgress?: (p: ExportProgress | { progress: number; stage: "saving" }) => void;
};

export type ExportOutcome = { remaining: number | null; fallback: boolean; exportUrl: string | null; filename: string; result: ExportResult };

// Check access → encode → count → download → (account batches) upload so the Manager can post it.
export async function runExport(job: RunExportJob): Promise<ExportOutcome> {
  const videoId = job.batch.local ? null : job.video.id;
  const access = await checkExportAccess(videoId);
  if (!access.ok) {
    if (access.reason === "error") throw new Error(access.message);
    throw new ExportLockedError(access.reason);
  }
  const spec = { ...job.video.spec, title: job.video.spec.title ?? job.batch.song.title };
  const result = await exportVideo({ spec, audioBuffer: job.audio, onProgress: job.onProgress, signal: job.signal });
  const remaining = await logExport(videoId);
  const filename = exportFilename(job.batch.song.title, job.index + 1, result.ext);
  downloadBlob(result.blob, filename);
  let exportUrl: string | null = null;
  if (videoId && result.ext === "mp4") {
    job.onProgress?.({ progress: 1, stage: "saving" });
    exportUrl = await saveExport(access.userId, videoId, result.blob, filename);
  }
  return { remaining, fallback: result.fallback, exportUrl, filename, result };
}

export type ExportErrorInfo =
  | { code: "cancelled" }
  | { code: "locked"; reason: LockReason }
  | { code: "unsupported" }
  | { code: "failed"; message?: string };

export function describeExportError(err: unknown): ExportErrorInfo {
  if (err instanceof DOMException && err.name === "AbortError") return { code: "cancelled" };
  if (err instanceof ExportLockedError) return { code: "locked", reason: err.reason };
  if (err instanceof ExportUnsupportedError) return { code: "unsupported" };
  return { code: "failed", message: err instanceof Error ? err.message : undefined };
}
