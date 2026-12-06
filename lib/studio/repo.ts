"use client";

import { upload } from "@vercel/blob/client";
import type { LyricLine } from "@/lib/db/schema";
import {
  DEFAULT_COLOR,
  DEFAULT_GENERATION,
  type BatchSettings,
  type CaptionPresetId,
  type ClipSource,
  type ColorAdjust,
  type Cut,
  type FootageSource,
  type GenerationSettings,
  type Grade,
  type VideoSpec,
} from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import { localStore, type LocalBatch, type LocalSong } from "@/lib/studio/local-store";
import { decodeAudio, fetchAudio } from "@/lib/studio/audio/analyze";
import { sliceLyrics } from "@/lib/studio/lyrics";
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
  lyrics: LyricLine[]; // song-absolute
  lyricsLanguage?: string | null;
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

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const round3 = (x: number) => Math.round(x * 1000) / 1000;

// ---------- Legacy (v1) migration: old batches must open, never crash ----------

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === "object" ? (v as Loose) : {});
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function segmentOf(v: unknown): { start: number; end: number } {
  const s = obj(v);
  const start = Math.max(0, num(s.start, 0));
  const end = num(s.end, start + 15);
  return { start, end: end > start ? end : start + 15 };
}

export function migrateSettings(raw: unknown): BatchSettings {
  const r = obj(raw);
  const generation: GenerationSettings = { ...DEFAULT_GENERATION, ...(r.version === 2 ? obj(r.generation) : {}) };
  if (r.version === 2) {
    return {
      ...(r as unknown as BatchSettings),
      segment: segmentOf(r.segment),
      footage: arr<FootageSource>(r.footage),
      clips: arr<ClipSource>(r.clips),
      generation,
    };
  }
  const clips = arr<ClipSource>(r.clips);
  const clipIds = arr<string>(r.clipIds).filter((x) => typeof x === "string");
  const ids = clipIds.length ? clipIds : clips.map((c) => c.id);
  const pacing = r.pacing === "smart" || r.pacing === "energy" || r.pacing === "steady" ? r.pacing : generation.pacing;
  const a = obj(r.analysis);
  return {
    version: 2,
    segment: segmentOf(r.segment),
    footage: ids.length ? [{ type: "own", clipIds: ids }] : [],
    clips,
    generation: { ...generation, pacing, count: Math.min(48, Math.max(1, Math.round(num(r.count, generation.count)))) },
    analysis: Array.isArray(a.beats)
      ? {
          bpm: num(a.bpm, 120),
          beats: arr<number>(a.beats),
          downbeats: arr<number>(a.downbeats),
          energy: arr<number>(a.energy),
          lyrics: arr<LyricLine>(a.lyrics),
        }
      : undefined,
    songTitle: typeof r.songTitle === "string" ? r.songTitle : undefined,
  };
}

const LEGACY_CAPTION: Record<string, CaptionPresetId> = {
  "bold-center": "tiktok",
  karaoke: "karaoke",
  "word-pop": "brat-1",
  typewriter: "subtitle",
  "lower-third": "low-line",
  outline: "tiktok-2",
  boxed: "poster",
  stacked: "tall",
};
const LEGACY_GRADE: Record<string, Grade> = { mono: "bw", warm: "warm", cool: "cool", contrast: "punch", fade: "faded", neon: "vivid" };

export function migrateSpec(raw: unknown, fallbackClips: ClipSource[] = []): VideoSpec {
  const r = obj(raw);
  if (r.version === 2) return r as unknown as VideoSpec;
  const look = str(r.look, "none");
  const color: ColorAdjust = {
    ...DEFAULT_COLOR,
    grain: look === "grain" ? 0.4 : 0,
    effects: { ...DEFAULT_COLOR.effects, vhs: look === "vhs" },
  };
  const cuts = arr<Cut>(r.cuts);
  const used = new Set(cuts.map((c) => c.clipId));
  const clips = arr<ClipSource>(r.clips);
  const lyrics = arr<LyricLine>(r.lyrics);
  const style = str(r.captionStyle, "bold-center");
  const textColor = str(r.textColor, "#ffffff");
  return {
    version: 2,
    seed: num(r.seed, 1),
    title: typeof r.title === "string" ? r.title : undefined,
    songId: str(r.songId, ""),
    audioUrl: str(r.audioUrl, ""),
    segment: segmentOf(r.segment),
    cuts,
    clips: clips.length ? clips : fallbackClips.filter((c) => used.has(c.id)),
    beats: arr<number>(r.beats),
    lyrics,
    lyricsOn: r.showLyrics !== false,
    caption: { preset: LEGACY_CAPTION[style] ?? "tiktok" },
    lyricColor: textColor.toLowerCase() === "#ffffff" ? null : textColor,
    caseOverride: null,
    reveal: style === "karaoke" ? "word" : style === "word-pop" ? "single" : "line",
    textPosition: Math.min(1, Math.max(0, num(r.captionY, 0.5))),
    textSize: Math.min(4, Math.max(0.2, num(r.captionScale, 1))),
    rtl: lyrics.some((l) => RTL.test(l.text)) || undefined,
    format: "portrait",
    zoom: r.framing === "zoom" ? 1.2 : 1,
    grade: LEGACY_GRADE[look] ?? "none",
    color,
    hook: null,
  };
}

// ---------- Loading ----------

type ServerSong = {
  id: string;
  title: string;
  audioUrl: string;
  durationSec: number;
  bpm: number | null;
  beats: number[] | null;
  lyrics: LyricLine[] | null;
  lyricsLanguage?: string | null;
};
type ServerVideo = { id: string; spec: unknown; exportUrl: string | null };
type ServerBatch = { id: string; name: string; createdAt: string; settings: unknown; songId: string };

function toVideos(list: { id: string; spec: unknown; exportUrl?: string | null }[], settings: BatchSettings): StudioVideo[] {
  return list.map((v) => ({ id: v.id, spec: migrateSpec(v.spec, settings.clips), exportUrl: v.exportUrl ?? null }));
}

function fromServer(batch: ServerBatch, song: ServerSong | null, videos: ServerVideo[]): StudioBatch {
  const settings = migrateSettings(batch.settings);
  return {
    id: batch.id,
    local: false,
    name: batch.name,
    createdAt: batch.createdAt,
    settings,
    song: song
      ? {
          id: song.id,
          title: song.title,
          audioUrl: song.audioUrl,
          durationSec: song.durationSec,
          bpm: song.bpm,
          beats: song.beats ?? [],
          lyrics: song.lyrics ?? [],
          lyricsLanguage: song.lyricsLanguage ?? null,
        }
      : { id: batch.songId, title: "Untitled", audioUrl: null, durationSec: 0, bpm: null, beats: [], lyrics: [] },
    videos: toVideos(videos, settings),
  };
}

async function fromLocal(b: LocalBatch): Promise<StudioBatch> {
  const song = await localStore.getSong(b.songId);
  const settings = migrateSettings(b.settings);
  return {
    id: `local-${b.id}`,
    local: true,
    name: b.name,
    createdAt: new Date(b.createdAt).toISOString(),
    settings,
    song: {
      id: b.songId,
      title: song?.title ?? settings.songTitle ?? "Untitled",
      audioUrl: null,
      durationSec: song?.durationSec ?? 0,
      bpm: song?.bpm ?? null,
      beats: song?.beats ?? [],
      lyrics: song?.lyrics ?? [],
      lyricsLanguage: song?.lyricsLanguage ?? null,
    },
    videos: toVideos(b.videos, settings),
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
  const video = batch.videos.find((v) => v.id === videoId) ?? {
    id: data.video.id,
    spec: migrateSpec(data.video.spec, batch.settings.clips),
    exportUrl: data.video.exportUrl,
  };
  return { batch, video };
}

// Every batch kept in this browser (newest first), after dropping anything older than 7 days.
export async function listLocalBatches(): Promise<StudioBatch[]> {
  await localStore.purgeExpired().catch(() => false);
  const list = await localStore.listBatches();
  return Promise.all(list.map(fromLocal));
}

// ---------- Audio ----------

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

// Decoded song audio for a batch (cached per song).
export const getAudioBuffer = loadSongAudio;

// Seed the cache when the caller already decoded the song (the setup flow does).
export function primeAudioBuffer(key: { local: boolean; songId: string; audioUrl: string | null }, buffer: AudioBuffer) {
  audioCache.set(key.local ? `local:${key.songId}` : (key.audioUrl ?? ""), Promise.resolve(buffer));
}

// ---------- Writes ----------

// Serialise local read-modify-write so parallel saves don't clobber each other.
let localQueue: Promise<unknown> = Promise.resolve();
function withLocalBatch(batch: StudioBatch, fn: (b: LocalBatch) => void | Promise<void>): Promise<void> {
  const run = localQueue.then(async () => {
    const b = await localStore.getBatch(batch.id.slice(6));
    if (!b) throw new Error("Batch not found on this device.");
    await fn(b);
    b.updatedAt = Date.now();
    await localStore.putBatch(b);
  });
  localQueue = run.catch(() => {});
  return run;
}

export async function saveSpecs(batch: StudioBatch, updates: { id: string; spec: VideoSpec }[]) {
  if (!updates.length) return;
  if (batch.local) {
    await withLocalBatch(batch, (b) => {
      for (const u of updates) {
        const v = b.videos.find((x) => x.id === u.id);
        if (v) v.spec = u.spec;
      }
    });
    return;
  }
  for (let i = 0; i < updates.length; i += 48) {
    await api(`/api/batches/${batch.id}/videos`, { method: "PATCH", json: { updates: updates.slice(i, i + 48) } });
  }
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
  return toVideos(data.videos, batch.settings);
}

// "Regenerate": replaces every version. Server keeps versions that already have an export file.
export async function replaceVideos(batch: StudioBatch, specs: VideoSpec[]): Promise<StudioVideo[]> {
  if (batch.local) {
    const videos = specs.map((spec) => ({ id: newLocalVideoId(), spec, exportUrl: null }));
    await withLocalBatch(batch, (b) => void (b.videos = videos));
    return videos;
  }
  const data = await api<{ videos: ServerVideo[] }>(`/api/batches/${batch.id}/videos`, { method: "PUT", json: { specs } });
  return toVideos(data.videos, batch.settings);
}

// "A fresh take of this version lands in this slot."
export async function replaceVideo(batch: StudioBatch, videoId: string, spec: VideoSpec): Promise<StudioVideo> {
  const prev = batch.videos.find((v) => v.id === videoId);
  if (batch.local) {
    await withLocalBatch(batch, (b) => {
      const v = b.videos.find((x) => x.id === videoId);
      if (v) v.spec = spec;
    });
    return { id: videoId, spec, exportUrl: prev?.exportUrl ?? null };
  }
  const data = await api<{ video: ServerVideo }>(`/api/videos/${videoId}`, { method: "PATCH", json: { spec } });
  return { id: data.video.id, spec: migrateSpec(data.video.spec, batch.settings.clips), exportUrl: data.video.exportUrl };
}

export async function updateBatchSettings(batch: StudioBatch, settings: BatchSettings): Promise<StudioBatch> {
  if (batch.local) await withLocalBatch(batch, (b) => void (b.settings = settings));
  else await api(`/api/batches/${batch.id}`, { method: "PATCH", json: { settings } });
  return { ...batch, settings };
}

export async function renameBatch(batch: StudioBatch, name: string) {
  if (batch.local) return withLocalBatch(batch, (b) => void (b.name = name));
  await api(`/api/batches/${batch.id}`, { method: "PATCH", json: { name } });
}

// Saves song-level lyrics and re-slices them into the batch analysis and every version's spec.
export async function saveSongLyrics(batch: StudioBatch, songLyrics: LyricLine[]): Promise<StudioBatch> {
  const seg = batch.settings.segment;
  const settings: BatchSettings = {
    ...batch.settings,
    analysis: batch.settings.analysis ? { ...batch.settings.analysis, lyrics: sliceLyrics(songLyrics, seg.start, seg.end) } : undefined,
  };
  const videos = batch.videos.map((v) => {
    const lyrics = sliceLyrics(songLyrics, v.spec.segment.start, v.spec.segment.end);
    return { ...v, spec: { ...v.spec, lyrics, rtl: lyrics.some((l) => RTL.test(l.text)) || undefined } };
  });
  if (batch.local) {
    const song = await localStore.getSong(batch.song.id);
    if (song) await localStore.putSong({ ...song, lyrics: songLyrics });
    await withLocalBatch(batch, (b) => {
      b.settings = settings;
      for (const v of b.videos) {
        const next = videos.find((x) => x.id === v.id);
        if (next) v.spec = next.spec;
      }
    });
  } else {
    await api(`/api/songs/${batch.song.id}`, { method: "PATCH", json: { lyrics: songLyrics } });
    await api(`/api/batches/${batch.id}`, { method: "PATCH", json: { settings } });
    await saveSpecs(batch, videos.map((v) => ({ id: v.id, spec: v.spec })));
  }
  return { ...batch, settings, song: { ...batch.song, lyrics: songLyrics }, videos };
}

export async function deleteBatch(idOrBatch: string | StudioBatch) {
  const id = typeof idOrBatch === "string" ? idOrBatch : idOrBatch.id;
  if (isLocalId(id)) return localStore.deleteBatch(id.slice(6));
  await api(`/api/batches/${id}`, { method: "DELETE" });
}

// Editor "SAVE AS PROJECT": copy one version into its own single-video batch.
export async function duplicateAsProject(batch: StudioBatch, videoId: string, name?: string): Promise<StudioBatch> {
  const video = batch.videos.find((v) => v.id === videoId);
  if (!video) throw new ApiError("That version isn't in this batch anymore.", 404);
  const title = (name ?? `${batch.name} variation`).slice(0, 120);
  const spec: VideoSpec = { ...video.spec, title, kept: true };
  if (batch.local) {
    const id = randomId();
    const now = Date.now();
    await localStore.putBatch({
      id,
      name: title,
      songId: batch.song.id,
      settings: { ...batch.settings, generation: { ...batch.settings.generation, count: 1 } },
      videos: [{ id: newLocalVideoId(), spec }],
      createdAt: now,
      updatedAt: now,
    });
    return loadBatch(`local-${id}`);
  }
  const data = await api<{ batch: ServerBatch; videos: ServerVideo[] }>("/api/batches", {
    method: "POST",
    json: { songId: batch.song.id, name: title, settings: { ...batch.settings, generation: { ...batch.settings.generation, count: 1 } }, specs: [spec] },
  });
  return fromServer(data.batch, batch.song.audioUrl ? { ...batch.song, audioUrl: batch.song.audioUrl } : null, data.videos);
}

export async function setExportUrl(batch: StudioBatch, videoId: string, exportUrl: string) {
  if (batch.local) return;
  await api(`/api/videos/${videoId}`, { method: "PATCH", json: { exportUrl } });
}

// ---------- New batches (setup flow) ----------

export async function createLocalBatch(input: {
  song: Omit<LocalSong, "createdAt">;
  name: string;
  settings: BatchSettings;
  specs: VideoSpec[];
}): Promise<string> {
  const now = Date.now();
  const existing = await localStore.getSong(input.song.id);
  await localStore.putSong({ ...input.song, createdAt: existing?.createdAt ?? now });
  const id = randomId();
  await localStore.putBatch({
    id,
    name: input.name.slice(0, 120) || "Untitled",
    songId: input.song.id,
    settings: input.settings,
    videos: input.specs.map((spec) => ({ id: newLocalVideoId(), spec })),
    createdAt: now,
    updatedAt: now,
  });
  return `local-${id}`;
}

export async function createServerBatch(input: { songId: string; name: string; settings: BatchSettings; specs: VideoSpec[] }): Promise<string> {
  const d = await api<{ batch: { id: string } }>("/api/batches", {
    method: "POST",
    json: { songId: input.songId, name: input.name.slice(0, 120) || "Untitled", settings: input.settings, specs: input.specs.slice(0, 144) },
  });
  return d.batch.id;
}

// ---------- Session / storage capabilities from the browser ----------

let envPromise: Promise<StudioEnv> | null = null;

export function getClientEnv(): Promise<StudioEnv> {
  envPromise ??= (async () => {
    const [me, mode, transcription] = await Promise.all([
      api<{ user: StudioEnv["user"] }>("/api/auth/me").catch(() => ({ user: null })),
      getStorageMode(),
      api<{ server: boolean }>("/api/transcribe").then((d) => d.server, () => false),
    ]);
    const blob = mode !== null;
    return {
      user: me.user,
      features: { db: !!me.user, blob, transcription, stockClips: true },
      canSave: Boolean(me.user && blob),
    };
  })();
  envPromise.catch(() => (envPromise = null));
  return envPromise;
}

// ---------- Uploads ----------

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
function getStorageMode() {
  storageMode ??= api<{ mode: "blob" | "local" | null }>("/api/upload").then(
    (r) => r.mode,
    () => null,
  );
  return storageMode;
}

function putLocal(pathname: string, file: Blob, contentType: string, onProgress?: (pct: number) => void) {
  return new Promise<{ url: string; pathname: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/upload/local?pathname=${encodeURIComponent(pathname)}`);
    xhr.setRequestHeader("content-type", contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.((e.loaded / e.total) * 100);
    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as { url: string; pathname: string });
      else reject(new ApiError(typeof data.error === "string" ? data.error : `Upload failed (${xhr.status})`, xhr.status, data));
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
  if ((await getStorageMode()) === "local") return putLocal(pathname, file, contentType, onProgress);
  return upload(pathname, file, {
    access: "public",
    handleUploadUrl: "/api/upload",
    contentType,
    multipart: file.size > 20 * 1024 * 1024,
    onUploadProgress: onProgress ? (e) => onProgress(e.percentage) : undefined,
  });
}
