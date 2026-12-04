"use client";

import type { StudioEnv } from "@/lib/studio/env";
import { api, ApiError, setExportUrl, uploadToBlob, type StudioBatch, type StudioVideo } from "@/lib/studio/repo";
import { downloadBlob, exportFilename, exportVideo, type ExportProgress } from "@/lib/studio/engine/export";

export const GUEST_EXPORT_LIMIT = 3;
const GUEST_KEY = "0db-guest-exports";

export class GuestLimitError extends Error {
  constructor() {
    super(`Guests can export ${GUEST_EXPORT_LIMIT} videos. Create a free account to keep exporting.`);
  }
}

export function guestExportsUsed(): number {
  try {
    return Number(localStorage.getItem(GUEST_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

export async function fetchRemaining(env: StudioEnv): Promise<number | null> {
  if (!env.user) return Math.max(0, GUEST_EXPORT_LIMIT - guestExportsUsed());
  if (!env.features.db) return null;
  try {
    const d = await api<{ usage: { remaining: number } }>("/api/exports");
    return d.usage.remaining;
  } catch {
    return null;
  }
}

// Fail fast before spending time encoding.
async function precheck(env: StudioEnv) {
  if (env.user && env.features.db) {
    const d = await api<{ usage: { remaining: number; limit: number } }>("/api/exports");
    if (d.usage.remaining <= 0) {
      throw new ApiError(`You've used all ${d.usage.limit} exports this month. Upgrade for more.`, 402, { upgrade: true });
    }
    return;
  }
  if (guestExportsUsed() >= GUEST_EXPORT_LIMIT) throw new GuestLimitError();
}

async function reserve(env: StudioEnv, batch: StudioBatch, videoId: string): Promise<number | null> {
  if (env.user && env.features.db) {
    const d = await api<{ remaining: number }>("/api/exports", {
      method: "POST",
      json: batch.local ? {} : { videoId },
    });
    return d.remaining;
  }
  const used = guestExportsUsed();
  if (used >= GUEST_EXPORT_LIMIT) throw new GuestLimitError();
  try {
    localStorage.setItem(GUEST_KEY, String(used + 1));
  } catch {}
  return GUEST_EXPORT_LIMIT - used - 1;
}

export type ExportJob = {
  env: StudioEnv;
  batch: StudioBatch;
  video: StudioVideo;
  index: number;
  audio: AudioBuffer | null;
  signal?: AbortSignal;
  onProgress?: (p: ExportProgress) => void;
};

export type ExportOutcome = { remaining: number | null; fallback: boolean; exportUrl: string | null; filename: string };

// Quota check → encode → count the export → download → (signed in) upload to Blob so the Manager can post it.
export async function runExport(job: ExportJob): Promise<ExportOutcome> {
  await precheck(job.env);
  const spec = { ...job.video.spec, title: job.video.spec.title ?? job.batch.song.title };
  const result = await exportVideo({ spec, audio: job.audio, onProgress: job.onProgress, signal: job.signal });
  const remaining = await reserve(job.env, job.batch, job.video.id);
  const filename = exportFilename(job.batch.song.title, job.index + 1, result.ext);
  downloadBlob(result.blob, filename);
  let exportUrl: string | null = null;
  if (!job.batch.local && job.env.canSave && job.env.user && result.ext === "mp4") {
    try {
      job.onProgress?.({ progress: 1, stage: "Saving to your account" });
      const blob = await uploadToBlob("exports", job.env.user.id, result.blob, filename);
      exportUrl = blob.url;
      await setExportUrl(job.batch, job.video.id, exportUrl);
    } catch (err) {
      console.warn("export upload failed", err);
    }
  }
  return { remaining, fallback: result.fallback, exportUrl, filename };
}

export function describeExportError(err: unknown): { message: string; upgrade?: boolean; signup?: boolean } {
  if (err instanceof DOMException && err.name === "AbortError") return { message: "Export cancelled." };
  if (err instanceof GuestLimitError) return { message: err.message, signup: true };
  if (err instanceof ApiError) return { message: err.message, upgrade: err.upgrade };
  return { message: err instanceof Error ? err.message : "Export failed." };
}
