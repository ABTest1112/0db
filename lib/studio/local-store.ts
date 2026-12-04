"use client";

import type { LyricLine } from "@/lib/db/schema";
import type { BatchSettings, VideoSpec } from "@/lib/studio/types";

// Guest / offline persistence. Everything a batch needs (song file, specs, local clips) lives in IndexedDB.
const DB_NAME = "0db-studio";
const VERSION = 1;

export type LocalSong = {
  id: string;
  title: string;
  file: Blob;
  durationSec: number;
  bpm: number | null;
  beats: number[];
  lyrics: LyricLine[];
  lyricsLanguage: string | null;
  createdAt: number;
};

export type LocalVideo = { id: string; spec: VideoSpec; exportUrl?: string | null };

export type LocalBatch = {
  id: string;
  name: string;
  songId: string;
  settings: BatchSettings;
  videos: LocalVideo[];
  createdAt: number;
};

export type LocalClip = {
  id: string;
  collection: string;
  name: string;
  blob: Blob;
  durationSec: number;
  width: number;
  height: number;
  createdAt: number;
};

type StoreName = "songs" | "batches" | "clips";

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of ["songs", "batches", "clips"]) {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error ?? new Error("IndexedDB is unavailable (private browsing?)."));
      };
    });
  }
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode) {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

async function get<T>(name: StoreName, id: string): Promise<T | null> {
  return ((await wrap((await store(name, "readonly")).get(id))) as T | undefined) ?? null;
}
async function all<T>(name: StoreName): Promise<T[]> {
  return (await wrap((await store(name, "readonly")).getAll())) as T[];
}
async function put<T>(name: StoreName, value: T): Promise<void> {
  await wrap((await store(name, "readwrite")).put(value));
}
async function del(name: StoreName, id: string): Promise<void> {
  await wrap((await store(name, "readwrite")).delete(id));
}

export const localStore = {
  putSong: (s: LocalSong) => put("songs", s),
  getSong: (id: string) => get<LocalSong>("songs", id),
  listSongs: async () => (await all<LocalSong>("songs")).sort((a, b) => b.createdAt - a.createdAt),
  async deleteSong(id: string) {
    for (const b of await all<LocalBatch>("batches")) if (b.songId === id) await del("batches", b.id);
    await del("songs", id);
  },

  putBatch: (b: LocalBatch) => put("batches", b),
  getBatch: (id: string) => get<LocalBatch>("batches", id),
  listBatches: async () => (await all<LocalBatch>("batches")).sort((a, b) => b.createdAt - a.createdAt),
  async deleteBatch(id: string) {
    const b = await get<LocalBatch>("batches", id);
    await del("batches", id);
    if (b && !(await all<LocalBatch>("batches")).some((x) => x.songId === b.songId)) await del("songs", b.songId);
  },
  async findVideo(videoId: string): Promise<{ batch: LocalBatch; video: LocalVideo } | null> {
    for (const b of await all<LocalBatch>("batches")) {
      const v = b.videos.find((x) => x.id === videoId);
      if (v) return { batch: b, video: v };
    }
    return null;
  },

  putClip: (c: LocalClip) => put("clips", c),
  listClips: async () => (await all<LocalClip>("clips")).sort((a, b) => b.createdAt - a.createdAt),
  deleteClip: (id: string) => del("clips", id),
  async getClipBlob(id: string): Promise<Blob | null> {
    return (await get<LocalClip>("clips", id))?.blob ?? null;
  },
};
