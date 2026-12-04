"use client";

import { localStore } from "@/lib/studio/local-store";
import type { ClipSource } from "@/lib/studio/types";

const cache = new Map<string, Promise<string>>();

// Resolve a playable URL for a clip. Local clips live in IndexedDB and become object URLs.
export function resolveClipUrl(clip: ClipSource): Promise<string> {
  if (!clip.id.startsWith("local:")) return Promise.resolve(clip.url);
  let p = cache.get(clip.id);
  if (!p) {
    p = localStore.getClipBlob(clip.id.slice(6)).then((blob) => {
      if (!blob) throw new Error("This clip is no longer on this device.");
      return URL.createObjectURL(blob);
    });
    p.catch(() => cache.delete(clip.id));
    cache.set(clip.id, p);
  }
  return p;
}
