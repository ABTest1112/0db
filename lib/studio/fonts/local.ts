"use client";
// Guest storage for "My fonts": styles in localStorage, uploaded font files in IndexedDB (this browser only).
import type { CaptionStyleDef } from "@/lib/studio/types";

export type LocalStyle = { id: string; name: string; style: CaptionStyleDef; createdAt: string };
export type LocalFile = { id: string; name: string; blob: Blob; createdAt: string };

const STYLES_KEY = "0db.myFonts.v1";
const DB_NAME = "0db-fonts";
const STORE = "files";

export function readLocalStyles(): LocalStyle[] {
  try {
    const raw = localStorage.getItem(STYLES_KEY);
    const list = raw ? (JSON.parse(raw) as LocalStyle[]) : [];
    return Array.isArray(list) ? list.filter((f) => f && typeof f.id === "string" && f.style) : [];
  } catch {
    return [];
  }
}

export function writeLocalStyles(list: LocalStyle[]) {
  localStorage.setItem(STYLES_KEY, JSON.stringify(list));
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function listLocalFiles(): Promise<LocalFile[]> {
  if (typeof indexedDB === "undefined") return [];
  return tx("readonly", (s) => s.getAll() as IDBRequest<LocalFile[]>).catch(() => []);
}

export const putLocalFile = (f: LocalFile) => tx("readwrite", (s) => s.put(f));
export const deleteLocalFile = (id: string) => tx("readwrite", (s) => s.delete(id));
