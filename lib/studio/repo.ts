"use client";

import { upload } from "@vercel/blob/client";
import type { LyricLine } from "@/lib/db/schema";
import type { BatchSettings, VideoSpec } from "@/lib/studio/types";
import { localStore, type LocalBatch } from "@/lib/studio/local-store";
import { decodeAudio, fetchAudio } from "@/lib/studio/audio/analyze";
import { randomId } from "@/lib/studio/prng";

// Client data layer: one shape for batches whether they live in the account or on this device.

export type StudioVideo = { id: string; spec: VideoSpec; exportUrl: string | null };
export type StudioSong = {
  id: string;
  title: string;
  audioUrl: string | null;
  durationSec: number;
  bpm: number | null;
  beats: number[];
  lyrics: LyricLine[];
};
export type StudioBatch = {
  id: string; // route id: uuid or "local-<id>"
  local: boolean;
  name: string;
  createdAt: string;
  settings: BatchSettings;
  song: StudioSong;
  videos: StudioVideo[];
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
  get upgrade() {
    return this.data.upgrade === true;
  }
  get notConfigured() {
    return this.data.notConfigured === true;
  }
}

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    credentials: "same-origin",
    ...rest,
    headers: json !== undefined ? { "content-type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg =
      typeof data.error === "string"
        ? data.error
        : res.status === 401
          ? "Please sign in to do that."
          : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}

export const isLocalId = (id: string) => id.startsWith("local-");
export const isLocalVideoId = (id: string) => id.startsWith("lv_");
export const newLocalVideoId = () => randomId("lv_");

type ServerSong = {
  id: string;
  title: string;
  audioUrl: string;
  durationSec: number;
  bpm: number | null;
  beats: number[] | null;
  lyrics: LyricLine[] | null;
};
type ServerVideo = { id: string; spec: VideoSpec; exportUrl: string | null };
type ServerBatch = { id: string; name: string; createdAt: string; settings: BatchSettings; songId: string };

function fromServer(batch: ServerBatch, song: ServerSong | null, videos: ServerVideo[]): StudioBatch {
  return {
    id: batch.id,
    local: false,
    name: batch.name,
    createdAt: batch.createdAt,
    settings: batch.settings,
    song: song
      ? {
          id: song.id,
          title: song.title,
          audioUrl: song.audioUrl,
          durationSec: song.durationSec,
          bpm: song.bpm,
          beats: song.beats ?? [],
          lyrics: song.lyrics ?? [],
        }
      : { id: batch.songId, title: "Untitled", audioUrl: null, durationSec: 0, bpm: null, beats: [], lyrics: [] },
    videos: videos.map((v) => ({ id: v.id, spec: v.spec, exportUrl: v.exportUrl })),
  };
}

async function fromLocal(b: LocalBatch): Promise<StudioBatch> {
  const song = await localStore.getSong(b.songId);
  return {
    id: `local-${b.id}`,
    local: true,
    name: b.name,
    createdAt: new Date(b.createdAt).toISOString(),
    settings: b.settings,
    song: {
      id: b.songId,
      title: song?.title ?? b.settings.songTitle ?? "Untitled",
      audioUrl: null,
      durationSec: song?.durationSec ?? 0,
      bpm: song?.bpm ?? null,
      beats: song?.beats ?? [],
      lyrics: song?.lyrics ?? [],
    },
    videos: b.videos.map((v) => ({ id: v.id, spec: v.spec, exportUrl: v.exportUrl ?? null })),
  };
}

export async function loadBatch(id: string): Promise<StudioBatch> {
  if (isLocalId(id)) {
    const b = await localStore.getBatch(id.slice(6));
    if (!b) throw new ApiError("This batch isn't on this device. Local batches stay in the browser that made them.", 404);
    return fromLocal(b);
  }
  const data = await api<{ batch: ServerBatch; song: ServerSong | null; videos: ServerVideo[] }>(`/api/batches/${encodeURIComponent(id)}`);
  return fromServer(data.batch, data.song, data.videos);
}

export async function loadVideo(videoId: string): Promise<{ batch: StudioBatch; video: StudioVideo }> {
  if (isLocalVideoId(videoId)) {
    const found = await localStore.findVideo(videoId);
    if (!found) throw new ApiError("This video isn't on this device.", 404);
    const batch = await fromLocal(found.batch);
    return { batch, video: batch.videos.find((v) => v.id === videoId)! };
  }
  const data = await api<{ video: ServerVideo & { batchId: string } }>(`/api/videos/${encodeURIComponent(videoId)}`);
  const batch = await loadBatch(data.video.batchId);
  const video = batch.videos.find((v) => v.id === videoId) ?? { id: data.video.id, spec: data.video.spec, exportUrl: data.video.exportUrl };
  return { batch, video };
}

const audioCache = new Map<string, Promise<AudioBuffer>>();

export function loadSongAudio(batch: StudioBatch): Promise<AudioBuffer> {
  const key = batch.local ? `local:${batch.song.id}` : (batch.song.audioUrl ?? "");
  let p = audioCache.get(key);
  if (!p) {
    p = (async () => {
      if (batch.local) {
        const s = await localStore.getSong(batch.song.id);
        if (!s) throw new Error("The song file for this batch is missing from this device.");
        return decodeAudio(s.file);
      }
      if (!batch.song.audioUrl) throw new Error("This batch has no song audio.");
      return fetchAudio(batch.song.audioUrl);
    })();
    p.catch(() => audioCache.delete(key));
    audioCache.set(key, p);
  }
  return p;
}

// Serialise local read-modify-write so parallel saves don't clobber each other.
let localQueue: Promise<unknown> = Promise.resolve();
function withLocalBatch(batch: StudioBatch, fn: (b: LocalBatch) => void): Promise<void> {
  const run = localQueue.then(async () => {
    const b = await localStore.getBatch(batch.id.slice(6));
    if (!b) throw new Error("Batch not found on this device.");
    fn(b);
    await localStore.putBatch(b);
  });
  localQueue = run.catch(() => {});
  return run;
}

export async function saveSpecs(batch: StudioBatch, updates: { id: string; spec: VideoSpec }[]) {
  if (batch.local) {
    await withLocalBatch(batch, (b) => {
      for (const u of updates) {
        const v = b.videos.find((x) => x.id === u.id);
        if (v) v.spec = u.spec;
      }
    });
    return;
  }
  await Promise.all(updates.map((u) => api(`/api/videos/${u.id}`, { method: "PATCH", json: { spec: u.spec } })));
}

export async function deleteVideo(batch: StudioBatch, videoId: string) {
  if (batch.local) return withLocalBatch(batch, (b) => void (b.videos = b.videos.filter((v) => v.id !== videoId)));
  await api(`/api/videos/${videoId}`, { method: "DELETE" });
}

export async function addVideos(batch: StudioBatch, specs: VideoSpec[]): Promise<StudioVideo[]> {
  if (batch.local) {
    const added = specs.map((spec) => ({ id: newLocalVideoId(), spec, exportUrl: null }));
    await withLocalBatch(batch, (b) => void b.videos.push(...added));
    return added;
  }
  const data = await api<{ videos: ServerVideo[] }>(`/api/batches/${batch.id}/videos`, { method: "POST", json: { specs } });
  return data.videos.map((v) => ({ id: v.id, spec: v.spec, exportUrl: v.exportUrl }));
}

export async function renameBatch(batch: StudioBatch, name: string) {
  if (batch.local) return withLocalBatch(batch, (b) => void (b.name = name));
  await api(`/api/batches/${batch.id}`, { method: "PATCH", json: { name } });
}

export async function deleteBatch(id: string) {
  if (isLocalId(id)) return localStore.deleteBatch(id.slice(6));
  await api(`/api/batches/${id}`, { method: "DELETE" });
}

export async function setExportUrl(batch: StudioBatch, videoId: string, exportUrl: string) {
  if (batch.local) return;
  await api(`/api/videos/${videoId}`, { method: "PATCH", json: { exportUrl } });
}

export function safeName(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9.]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-80) || "file"
  );
}

const MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  m4a: "audio/mp4",
  aac: "audio/aac",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};

let storageMode: Promise<"blob" | "local" | null> | null = null;

function putLocal(pathname: string, file: Blob, contentType: string, onProgress?: (pct: number) => void) {
  return new Promise<{ url: string; pathname: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/upload/local?pathname=${encodeURIComponent(pathname)}`);
    xhr.setRequestHeader("content-type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.((e.loaded / e.total) * 100);
    xhr.onload = () => {
      const data = JSON.parse(xhr.responseText || "{}");
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new ApiError(data.error ?? `Upload failed (${xhr.status})`, xhr.status, data));
    };
    xhr.onerror = () => reject(new ApiError("Upload failed. Check your connection.", 0));
    xhr.send(file);
  });
}

// Paths are <folder>/<userId>/<file>; the server only accepts uploads into the caller's own folder.
export async function uploadToBlob(
  folder: "songs" | "clips" | "fonts" | "exports",
  userId: string,
  file: Blob,
  filename: string,
  onProgress?: (pct: number) => void,
) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const pathname = `${folder}/${userId}/${safeName(filename)}`;
  const contentType = file.type || MIME[ext] || "application/octet-stream";
  storageMode ??= api<{ mode: "blob" | "local" | null }>("/api/upload").then((r) => r.mode, () => null);
  if ((await storageMode) === "local") return putLocal(pathname, file, contentType, onProgress);
  return upload(pathname, file, {
    access: "public",
    handleUploadUrl: "/api/upload",
    contentType,
    multipart: file.size > 20 * 1024 * 1024,
    onUploadProgress: onProgress ? (e) => onProgress(e.percentage) : undefined,
  });
}
