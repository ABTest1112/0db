import type { ClipSource } from "@/lib/studio/types";
import { PROCEDURAL_COLLECTIONS, VARIANTS_PER_COLLECTION } from "./procedural";

export const PROCEDURAL_DURATION = 600;

export function proceduralClips(collectionId: string): ClipSource[] {
  const c = PROCEDURAL_COLLECTIONS.find((x) => x.id === collectionId) ?? PROCEDURAL_COLLECTIONS[0];
  return Array.from({ length: VARIANTS_PER_COLLECTION }, (_, v) => ({
    id: `proc:${c.id}:${v}`,
    url: "",
    durationSec: PROCEDURAL_DURATION,
    width: 1080,
    height: 1920,
    kind: "procedural" as const,
    name: `${c.name} ${v + 1}`,
  }));
}

export const STOCK_PRESETS = [
  { id: "night city", name: "Night city" },
  { id: "nature", name: "Nature" },
  { id: "car driving", name: "Car" },
  { id: "dance", name: "Dance" },
  { id: "concert crowd", name: "Crowd" },
  { id: "abstract", name: "Abstract" },
];

export const MY_CLIPS = "My clips";

export function isProcedural(id: string) {
  return id.startsWith("proc:");
}
