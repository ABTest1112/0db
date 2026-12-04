"use client";

// Hands a dropped song from the landing page (or anywhere) to /studio/new via IndexedDB,
// so guests can start without an account and without uploading first.
const DB = "0db-pending";
const STORE = "files";
const KEY = "song";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePendingSong(file: File): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(file, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function takePendingSong(): Promise<File | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const get = store.get(KEY);
    get.onsuccess = () => {
      store.delete(KEY);
      resolve((get.result as File | undefined) ?? null);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export const ACCEPTED_AUDIO = ".mp3,.wav,.flac,.m4a,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/x-m4a";
