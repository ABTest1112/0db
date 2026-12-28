"use client";

import { MY_CLIPS } from "@/lib/studio/clips/collections";
import { localStore, type LocalClip } from "@/lib/studio/local-store";
import { getPack, OWN_SET_PREFIX, SCENE_PACKS } from "@/lib/studio/packs";
import { hashString, randomId } from "@/lib/studio/prng";
import { api, uploadToBlob } from "@/lib/studio/repo";
import type { ClipSource, FootageSource, ScenePack } from "@/lib/studio/types";

export type PackPreview = { url: string; thumbnailUrl?: string; clipId: string; source: "pexels" | "commons" | "procedural" };
export type PackCatalogEntry = ScenePack & { preview: PackPreview | null };

const FALLBACK_COLLECTIONS = ["night-drive", "grain-film", "neon", "ocean", "smoke", "concrete"];

// Offline preview when /api/packs can't be reached: a generated clip seeded by the pack id.
export function fallbackPreviewId(packId: string) {
  const h = hashString(packId);
  return `proc:${FALLBACK_COLLECTIONS[h % FALLBACK_COLLECTIONS.length]}:${(h % 90000) * 100}`;
}

let catalog: Promise<PackCatalogEntry[]> | null = null;

export function fetchPackCatalog(): Promise<PackCatalogEntry[]> {
  catalog ??= api<{ packs: PackCatalogEntry[] }>("/api/packs")
    .then((d) => d.packs)
    .catch(() => {
      catalog = null;
      return SCENE_PACKS.map((p) => ({ ...p, preview: { url: "", clipId: fallbackPreviewId(p.id), source: "procedural" as const } }));
    });
  return catalog;
}

const packClips = new Map<string, Promise<ClipSource[]>>();

// Resolved footage for a scene pack (cached per page load; the server caches for a day).
export function fetchPackClips(packId: string): Promise<ClipSource[]> {
  let p = packClips.get(packId);
  if (!p) {
    p = api<{ clips: ClipSource[] }>(`/api/packs/${encodeURIComponent(packId)}`).then((d) => d.clips);
    p.catch(() => packClips.delete(packId));
    packClips.set(packId, p);
  }
  return p;
}

type ServerClip = {
  id: string;
  url: string;
  thumbnailUrl: string | null;
  durationSec: number;
  width: number | null;
  height: number | null;
  collection: string;
};

export function serverClipSource(c: ServerClip, name?: string): ClipSource {
  return {
    id: `clip:${c.id}`,
    url: c.url,
    durationSec: c.durationSec,
    width: c.width ?? undefined,
    height: c.height ?? undefined,
    thumbnailUrl: c.thumbnailUrl ?? undefined,
    kind: "upload",
    name: name ?? c.collection,
  };
}

export function localClipSource(c: LocalClip): ClipSource {
  return { id: `local:${c.id}`, url: "", durationSec: c.durationSec, width: c.width, height: c.height, kind: "local", name: c.name };
}

export type OwnClip = ClipSource & { collection: string };

// All of the user's own clips: account uploads when they can save, otherwise this browser's.
export async function listOwnClips(remote: boolean): Promise<OwnClip[]> {
  if (remote) {
    const d = await api<{ clips: ServerClip[] }>("/api/clips");
    return d.clips.map((c) => ({ ...serverClipSource(c), collection: c.collection }));
  }
  await localStore.purgeExpired().catch(() => false);
  return (await localStore.listClips()).map((c) => ({ ...localClipSource(c), collection: c.collection }));
}

export type OwnSet = { id: string; name: string; clips: ClipSource[] };

// Named sets ("Your scenepacks"). Unnamed uploads stay in "My clips" and aren't listed here.
const setsCache = new Map<boolean, Promise<OwnSet[]>>();

export function listOwnSets(remote: boolean): Promise<OwnSet[]> {
  let p = setsCache.get(remote);
  if (!p) {
    p = listOwnClips(remote).then((clips) => {
      const sets = new Map<string, ClipSource[]>();
      for (const c of clips) {
        if (c.collection === MY_CLIPS) continue;
        const list = sets.get(c.collection) ?? [];
        list.push(c);
        sets.set(c.collection, list);
      }
      return [...sets].map(([name, list]) => ({ id: `${OWN_SET_PREFIX}${name}`, name, clips: list }));
    });
    p.catch(() => setsCache.delete(remote));
    setsCache.set(remote, p);
  }
  return p;
}

export function invalidateOwnSets() {
  setsCache.clear();
}

const VIDEO_EXT = /\.(mp4|m4v|mov|webm)$/i;
export const ACCEPTED_VIDEO = "video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm";

export function isVideoFile(file: File) {
  return file.type.startsWith("video/") || VIDEO_EXT.test(file.name);
}

export type VideoMeta = { duration: number; width: number; height: number };

// Null when this browser can't play the file.
export async function probeVideo(file: Blob): Promise<VideoMeta | null> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
    const ok = await new Promise<boolean>((resolve) => {
      v.onloadedmetadata = () => resolve(true);
      v.onerror = () => resolve(false);
    });
    return ok ? { duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight } : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Store one of the user's clips: uploaded to the account when `remote`, otherwise kept in IndexedDB.
export async function addOwnClip(
  file: File,
  meta: VideoMeta,
  opts: { remote: boolean; userId: string | null; collection?: string; onProgress?: (pct: number) => void },
): Promise<ClipSource> {
  const collection = opts.collection?.trim().slice(0, 80) || MY_CLIPS;
  if (collection !== MY_CLIPS) invalidateOwnSets();
  if (opts.remote && opts.userId) {
    const blob = await uploadToBlob("clips", opts.userId, file, file.name, opts.onProgress);
    const d = await api<{ clip: ServerClip }>("/api/clips", {
      method: "POST",
      json: { collection, url: blob.url, durationSec: meta.duration, width: meta.width, height: meta.height, sizeBytes: file.size },
    });
    return serverClipSource(d.clip, file.name);
  }
  const id = randomId();
  await localStore.putClip({
    id,
    collection,
    name: file.name,
    blob: file,
    durationSec: meta.duration,
    width: meta.width,
    height: meta.height,
    createdAt: Date.now(),
  });
  return { id: `local:${id}`, url: "", durationSec: meta.duration, width: meta.width, height: meta.height, kind: "local", name: file.name };
}

export async function removeOwnClip(clipId: string) {
  if (clipId.startsWith("clip:")) await api(`/api/clips/${encodeURIComponent(clipId.slice(5))}`, { method: "DELETE" });
  else if (clipId.startsWith("local:")) await localStore.deleteClip(clipId.slice(6));
  invalidateOwnSets();
}

export async function saveOwnSet(remote: boolean, clipIds: string[], name: string) {
  setsCache.delete(remote);
  if (remote) {
    const ids = clipIds.filter((id) => id.startsWith("clip:")).map((id) => id.slice(5));
    if (ids.length) await api("/api/clips", { method: "PATCH", json: { ids, collection: name } });
    return;
  }
  await localStore.renameClipSet(
    clipIds.filter((id) => id.startsWith("local:")).map((id) => id.slice(6)),
    name,
  );
}

// Turn picker selections (pack ids and "own:<set>" ids) into batch footage + resolved clips.
export async function resolveFootage(
  selected: string[],
  opts: { remote: boolean; ownClips?: ClipSource[] },
): Promise<{ footage: FootageSource[]; clips: ClipSource[] }> {
  const footage: FootageSource[] = [];
  const clips: ClipSource[] = [];
  const seen = new Set<string>();
  const add = (list: ClipSource[]) => {
    for (const c of list) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      clips.push(c);
    }
  };
  if (opts.ownClips?.length) {
    footage.push({ type: "own", clipIds: opts.ownClips.map((c) => c.id) });
    add(opts.ownClips);
  }
  const sets = selected.some((id) => id.startsWith(OWN_SET_PREFIX)) ? await listOwnSets(opts.remote) : [];
  for (const id of selected) {
    if (id.startsWith(OWN_SET_PREFIX)) {
      const set = sets.find((s) => s.id === id);
      if (!set?.clips.length) continue;
      footage.push({ type: "own", clipIds: set.clips.map((c) => c.id) });
      add(set.clips);
    } else if (getPack(id)) {
      const list = await fetchPackClips(id);
      if (!list.length) continue;
      footage.push({ type: "pack", packId: id });
      add(list);
    }
  }
  return { footage, clips };
}
