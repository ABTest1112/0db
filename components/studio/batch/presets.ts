"use client";

import type { ClipSource, FootageSource, GenerationSettings } from "@/lib/studio/types";
import { api } from "@/lib/studio/repo";
import { randomId } from "@/lib/studio/prng";

export type PresetKind = "variations" | "footage" | "recent";
export type PresetData = { settings?: GenerationSettings; footage?: FootageSource[]; clips?: ClipSource[] };
export type SavedPreset = { id: string; name: string; kind: PresetKind; data: PresetData };

const KEY = "0db.presets.v1";

function readLocal(): SavedPreset[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writeLocal(list: SavedPreset[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 150)));
  } catch {}
}

// Signed-in users keep presets in their account; guests keep them in this browser.
export function presetStore(remote: boolean) {
  return {
    async list(kind: PresetKind): Promise<SavedPreset[]> {
      if (!remote) return readLocal().filter((p) => p.kind === kind);
      const r = await api<{ presets: SavedPreset[] }>(`/api/presets?kind=${kind}`);
      return r.presets;
    },
    async save(kind: PresetKind, name: string, data: PresetData): Promise<SavedPreset> {
      if (!remote) {
        const preset: SavedPreset = { id: randomId("lp_"), name, kind, data };
        const rest = readLocal().filter((p) => kind !== "recent" || p.kind !== "recent");
        writeLocal([preset, ...rest]);
        return preset;
      }
      const r = await api<{ preset: SavedPreset }>("/api/presets", { method: "POST", json: { name, kind, data } });
      return r.preset;
    },
    async remove(id: string): Promise<void> {
      if (!remote) return writeLocal(readLocal().filter((p) => p.id !== id));
      await api(`/api/presets/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
  };
}
