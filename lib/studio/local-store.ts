"use client";

import type { LyricLine } from "@/lib/db/schema";
import type { BatchSettings, VideoSpec } from "@/lib/studio/types";

// Guest / offline persistence. Everything a batch needs (song file, specs, local clips) lives in IndexedDB.
// Guest work expires after 7 days ("saved for 7 days" on the home page).
const DB_NAME = "0db-studio";
const VERSION = 1;
export const LOCAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

// `settings` / `spec` may be legacy v1 objects in browsers that used an older build; repo.ts migrates on read.
export type LocalBatch = {
  id: string;
  name: string;
  songId: string;
  settings: BatchSettings;
  videos: LocalVideo[];
  createdAt: number;
  updatedAt?: number;
};

export type LocalClip = {
  id: string;
  collection: string; // "My clips" or a named set shown under "Your scenepacks"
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
  getClip: (id: string) => get<LocalClip>("clips", id),
  listClips: async () => (await all<LocalClip>("clips")).sort((a, b) => b.createdAt - a.createdAt),
  deleteClip: (id: string) => del("clips", id),
  async getClipBlob(id: string): Promise<Blob | null> {
    return (await get<LocalClip>("clips", id))?.blob ?? null;
  },
  async renameClipSet(ids: string[], collection: string) {
    for (const id of ids) {
      const c = await get<LocalClip>("clips", id);
      if (c) await put("clips", { ...c, collection });
    }
  },

  // Drop guest work older than 7 days. Returns true if anything was removed.
  async purgeExpired(now = Date.now()): Promise<boolean> {
    const cutoff = now - LOCAL_TTL_MS;
    let removed = false;
    const songs = await all<LocalSong>("songs");
    const expiredSongs = new Set(songs.filter((s) => s.createdAt < cutoff).map((s) => s.id));
    for (const b of await all<LocalBatch>("batches")) {
      if (expiredSongs.has(b.songId) || (b.updatedAt ?? b.createdAt) < cutoff) {
        await del("batches", b.id);
        removed = true;
      }
    }
    for (const id of expiredSongs) {
      await del("songs", id);
      removed = true;
    }
    for (const c of await all<LocalClip>("clips")) {
      if (c.createdAt < cutoff) {
        await del("clips", c.id);
        removed = true;
      }
    }
    return removed;
  },

  // Latest unexpired song plus its most recent batch, for "You already have a song here".
  async resumable(): Promise<{ song: LocalSong; batch: LocalBatch | null } | null> {
    await this.purgeExpired();
    const songs = (await all<LocalSong>("songs")).sort((a, b) => b.createdAt - a.createdAt);
    if (!songs.length) return null;
    const batches = (await all<LocalBatch>("batches")).sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
    const batch = batches[0] ?? null;
    const song = (batch && songs.find((s) => s.id === batch.songId)) || songs[0];
    return { song, batch };
  },

  // "Start fresh": deletes the song, clips and batches kept in this browser.
  async clearAll() {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["songs", "batches", "clips"], "readwrite");
      for (const s of ["songs", "batches", "clips"] as const) tx.objectStore(s).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
