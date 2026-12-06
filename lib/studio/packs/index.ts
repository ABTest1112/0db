import type { ColorAdjust, Grade, PackCategory, ScenePack } from "@/lib/studio/types";

// Scene-pack catalog (client-safe). Footage for each pack is resolved server-side by /api/packs/[id].
type Row = [name: string, tagline: string, clipCount: number, isNew?: boolean];

const CURATED: Row[] = [
  ["Abstract", "Avant-garde", 57],
  ["Camcorder", "Candid", 38],
  ["Daydream", "Oneiric", 47],
  ["Night Life", "Glamorous", 27],
  ["Synthetic", "Hypnotic", 21],
  ["Cinema", "Wistful", 26],
  ["VHS Dirt", "Gritty", 43, true],
  ["Static", "Distorted", 36],
  ["Liminal", "Surreal", 24],
  ["Meadow", "Dreamy", 33],
  ["Glitter", "Nostalgic", 36],
  ["Cyberspace", "Retro-future", 27],
  ["Digital Earth", "Futuristic", 29],
  ["Digital Memories", "Rewind", 37, true],
  ["Skate", "Street", 34, true],
  ["Whip Game", "Turbo", 27, true],
  ["Bloom", "Floral", 25, true],
  ["Fashion", "Runway", 32, true],
  ["Nocturne", "Gothic", 41, true],
  ["Drift Smoke", "Burnout", 35, true],
  ["Tape Rewind", "Retro", 53, true],
  ["SD Card", "Grainy", 51, true],
];

const STOCK: Row[] = [
  ["Night Aesthetic", "Neo-noir", 28],
  ["Driving", "Nocturnal", 24],
  ["DJ/Club", "Intense", 16],
  ["Abstract Light", "Luminous", 10],
  ["New York City", "Electric", 29],
  ["Snow", "Serene", 16],
  ["Skies", "Airy", 34, true],
  ["Luxury", "Opulent", 26],
  ["Hometown", "Nostalgic", 23],
  ["Tokyo", "Neon", 41, true],
  ["Flight", "Weightless", 36, true],
  ["Studio", "Analog", 31, true],
  ["Space", "Cosmic", 39, true],
  ["Fields", "Golden", 41, true],
  ["Ocean", "Vast", 42, true],
  ["Tropical", "Lush", 27, true],
  ["Forest", "Earthy", 35, true],
];

export function packSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const build = (rows: Row[], category: PackCategory): ScenePack[] =>
  rows.map(([name, tagline, clipCount, isNew]) => ({ id: packSlug(name), name, tagline, category, clipCount, ...(isNew ? { isNew } : {}) }));

export const SCENE_PACKS: ScenePack[] = [...build(CURATED, "curated"), ...build(STOCK, "stock")];

const byId = new Map(SCENE_PACKS.map((p) => [p.id, p]));

export function getPack(id: string): ScenePack | undefined {
  return byId.get(id);
}

export const MAX_PACKS = 3;

// Prefix for the user's own saved clip sets in pack pickers ("Your scenepacks").
export const OWN_SET_PREFIX = "own:";

export type PackLookHint = { grade?: Grade; effects?: Partial<ColorAdjust["effects"]>; grain?: number };

const LOOK_HINTS: Record<string, PackLookHint> = {
  camcorder: { grade: "subtle", grain: 0.25 },
  "vhs-dirt": { grade: "faded", effects: { vhs: true }, grain: 0.35 },
  static: { effects: { vhs: true, rgbSplit: true }, grain: 0.5 },
  "sd-card": { grade: "faded", grain: 0.45 },
  "tape-rewind": { grade: "warm", effects: { vhs: true }, grain: 0.3 },
  "digital-memories": { effects: { vhs: true }, grain: 0.2 },
  glitter: { effects: { lightLeak: true } },
  daydream: { grade: "bright", effects: { lightLeak: true } },
  meadow: { grade: "warm", effects: { lightLeak: true } },
  cinema: { grade: "faded", grain: 0.2 },
  nocturne: { grade: "cool", grain: 0.15 },
  synthetic: { effects: { rgbSplit: true } },
  cyberspace: { grade: "vivid", effects: { rgbSplit: true } },
  hometown: { grade: "faded", grain: 0.25 },
  fields: { grade: "warm" },
  snow: { grade: "cool" },
  "night-aesthetic": { grade: "cool" },
};

// Optional post-processing the generator may apply to versions cut from this pack.
export function packLookHint(id: string): PackLookHint {
  return LOOK_HINTS[id] ?? {};
}
