// Caption font faces. Every built-in face maps to a free Google Fonts stand-in plus a Hebrew counterpart
// used for Hebrew words. Families are loaded lazily at runtime with the CSS Font Loading API.
//
// Stand-ins: Narrow/Arial Narrow → Archivo Narrow, Alte Haas → Inter Tight, Serif → Playfair Display,
// Sans → Arimo (Arial metrics), Times → Tinos (metric-compatible), Genesys (geometric sci-fi) → Orbitron, IntraNet (wide techno) → Michroma,
// Parikesit (ornamental display) → Cinzel Decorative, Y-1999-K (Y2K pixel) → Silkscreen.
import type { FontFace as FaceId } from "@/lib/studio/types";

type Family = { axes: string; w: [number, number] | number[] };

const FAMILIES: Record<string, Family> = {
  "TikTok Sans": { axes: "wght@300..900", w: [300, 900] },
  Inter: { axes: "ital,wght@0,100..900;1,100..900", w: [100, 900] },
  "Archivo Narrow": { axes: "ital,wght@0,400..700;1,400..700", w: [400, 700] },
  "Bebas Neue": { axes: "", w: [400] },
  "Rubik Mono One": { axes: "", w: [400] },
  "Inter Tight": { axes: "ital,wght@0,100..900;1,100..900", w: [100, 900] },
  "Playfair Display": { axes: "ital,wght@0,400..900;1,400..900", w: [400, 900] },
  Orbitron: { axes: "wght@400..900", w: [400, 900] },
  Michroma: { axes: "", w: [400] },
  "Cinzel Decorative": { axes: "wght@400;700;900", w: [400, 700, 900] },
  Silkscreen: { axes: "wght@400;700", w: [400, 700] },
  "Russo One": { axes: "", w: [400] },
  Roboto: { axes: "ital,wght@0,100..900;1,100..900", w: [100, 900] },
  Unbounded: { axes: "wght@200..900", w: [200, 900] },
  "Permanent Marker": { axes: "", w: [400] },
  Caveat: { axes: "wght@400..700", w: [400, 700] },
  "League Spartan": { axes: "wght@100..900", w: [100, 900] },
  Montserrat: { axes: "ital,wght@0,100..900;1,100..900", w: [100, 900] },
  Tinos: { axes: "ital,wght@0,400;0,700;1,400;1,700", w: [400, 700] },
  Arimo: { axes: "ital,wght@0,400..700;1,400..700", w: [400, 700] },
  // Hebrew
  Heebo: { axes: "wght@100..900", w: [100, 900] },
  Rubik: { axes: "ital,wght@0,300..900;1,300..900", w: [300, 900] },
  Karantina: { axes: "wght@300;400;700", w: [300, 400, 700] },
  "Frank Ruhl Libre": { axes: "wght@300..900", w: [300, 900] },
  "Secular One": { axes: "", w: [400] },
  "Suez One": { axes: "", w: [400] },
  "Varela Round": { axes: "", w: [400] },
  "Amatic SC": { axes: "wght@400;700", w: [400, 700] },
};

type HebrewFace = { family: string; weight?: number; wide?: number };
type FaceDef = { label: string; family: string; generic: string; he: HebrewFace };

type BuiltinFace = Exclude<FaceId, `custom:${string}`>;

const FACES: Record<BuiltinFace, FaceDef> = {
  "tiktok-sans": { label: "TikTok Sans", family: "TikTok Sans", generic: "sans-serif", he: { family: "Rubik" } },
  "inter-bold": { label: "Inter Bold", family: "Inter", generic: "sans-serif", he: { family: "Heebo" } },
  narrow: { label: "Narrow", family: "Archivo Narrow", generic: "sans-serif", he: { family: "Heebo", wide: 0.85 } },
  bebas: { label: "Bebas", family: "Bebas Neue", generic: "sans-serif", he: { family: "Karantina", weight: 700 } },
  "rubik-mono": { label: "Rubik Mono", family: "Rubik Mono One", generic: "sans-serif", he: { family: "Rubik", weight: 900 } },
  "alte-haas": { label: "Alte Haas", family: "Inter Tight", generic: "sans-serif", he: { family: "Heebo" } },
  serif: { label: "Serif", family: "Playfair Display", generic: "serif", he: { family: "Frank Ruhl Libre" } },
  sans: { label: "Sans", family: "Arimo", generic: "sans-serif", he: { family: "Heebo" } },
  genesys: { label: "Genesys", family: "Orbitron", generic: "sans-serif", he: { family: "Varela Round" } },
  intranet: { label: "IntraNet", family: "Michroma", generic: "sans-serif", he: { family: "Varela Round" } },
  parikesit: { label: "Parikesit", family: "Cinzel Decorative", generic: "serif", he: { family: "Frank Ruhl Libre" } },
  y1999k: { label: "Y-1999-K", family: "Silkscreen", generic: "monospace", he: { family: "Varela Round" } },
  russo: { label: "Russo", family: "Russo One", generic: "sans-serif", he: { family: "Secular One" } },
  roboto: { label: "Roboto", family: "Roboto", generic: "sans-serif", he: { family: "Heebo" } },
  unbounded: { label: "Unbounded", family: "Unbounded", generic: "sans-serif", he: { family: "Suez One" } },
  marker: { label: "Marker", family: "Permanent Marker", generic: "cursive", he: { family: "Amatic SC", weight: 700 } },
  caveat: { label: "Caveat", family: "Caveat", generic: "cursive", he: { family: "Amatic SC" } },
  spartan: { label: "Spartan", family: "League Spartan", generic: "sans-serif", he: { family: "Heebo" } },
  montserrat: { label: "Montserrat", family: "Montserrat", generic: "sans-serif", he: { family: "Heebo" } },
  times: { label: "Times", family: "Tinos", generic: "serif", he: { family: "Frank Ruhl Libre" } },
  "arial-narrow": { label: "Arial Narrow", family: "Archivo Narrow", generic: "sans-serif", he: { family: "Heebo", wide: 0.85 } },
};

// Order of the FACE dropdown in "Make your own font" (the rest follow under "More faces").
export const BUILDER_FACES: BuiltinFace[] = [
  "tiktok-sans", "inter-bold", "narrow", "bebas", "rubik-mono", "alte-haas", "serif", "sans",
  "genesys", "intranet", "parikesit", "y1999k",
];
export const MORE_FACES: BuiltinFace[] = (Object.keys(FACES) as BuiltinFace[]).filter((f) => !BUILDER_FACES.includes(f));

export const HOOK_FACE: BuiltinFace = "tiktok-sans";

// ---- user-uploaded faces ----
type CustomRec = { name: string; url: string; family: string };
const custom = new Map<string, CustomRec>();
let customSeq = 0;

export function registerCustomFaces(list: { id: string; name: string; url: string }[]) {
  for (const f of list) {
    const prev = custom.get(f.id);
    if (prev && prev.url === f.url) {
      prev.name = f.name;
      continue;
    }
    custom.set(f.id, { name: f.name, url: f.url, family: `0db-custom-${f.id.replace(/[^a-zA-Z0-9-]/g, "")}-${++customSeq}` });
    for (const k of [...loads.keys()]) {
      if (!k.startsWith(`custom:${f.id}|`)) continue;
      loads.delete(k);
      done.delete(k);
    }
  }
}

export function isCustomFace(face: string): face is `custom:${string}` {
  return face.startsWith("custom:");
}

function def(face: FaceId): FaceDef {
  return (FACES as Record<string, FaceDef>)[face] ?? FACES.narrow;
}

export function faceLabel(face: FaceId): string {
  if (isCustomFace(face)) return custom.get(face.slice(7))?.name ?? "";
  return def(face).label;
}

function nearestWeight(family: string, weight: number): number {
  const f = FAMILIES[family];
  if (!f) return weight;
  if (f.axes.includes("..")) return Math.max(f.w[0], Math.min(f.w[f.w.length - 1], weight));
  return f.w.reduce((a, b) => (Math.abs(b - weight) < Math.abs(a - weight) ? b : a));
}

export type ResolvedFont = { family: string; weight: number; wide: number; stack: string };

// Concrete family/weight for a face, switching to the Hebrew counterpart for Hebrew text.
export function resolveFont(face: FaceId, weight: number, hebrew: boolean): ResolvedFont {
  if (isCustomFace(face)) {
    const rec = custom.get(face.slice(7));
    const family = rec?.family ?? "Archivo Narrow";
    const stack = `"${family}", ${hebrew ? '"Heebo", ' : ""}"Archivo Narrow", "Heebo", sans-serif`;
    return { family, weight, wide: 1, stack };
  }
  const d = def(face);
  if (hebrew) {
    const w = nearestWeight(d.he.family, d.he.weight ?? weight);
    return { family: d.he.family, weight: w, wide: d.he.wide ?? 1, stack: `"${d.he.family}", "${d.family}", "Heebo", ${d.generic}` };
  }
  return { family: d.family, weight: nearestWeight(d.family, weight), wide: 1, stack: `"${d.family}", "${d.he.family}", ${d.generic}` };
}

export function fontString(face: FaceId, weight: number, italic: boolean, px: number, hebrew: boolean): { font: string; wide: number } {
  const r = resolveFont(face, weight, hebrew);
  return { font: `${italic ? "italic " : ""}${r.weight} ${Math.max(1, px).toFixed(2)}px ${r.stack}`, wide: r.wide };
}

// ---- loading ----
const css = new Map<string, Promise<void>>();
const loads = new Map<string, Promise<void>>();
const done = new Set<string>();
const addedCustom = new Set<string>();

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]).catch(() => undefined);

function addLink(href: string): Promise<boolean> {
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.captionFont = "1";
    link.onload = () => resolve(true);
    link.onerror = () => {
      link.remove();
      resolve(false);
    };
    document.head.appendChild(link);
  });
}

function ensureCss(family: string): Promise<void> {
  let p = css.get(family);
  if (!p) {
    const f = FAMILIES[family];
    const name = family.replace(/ /g, "+");
    const base = "https://fonts.googleapis.com/css2?family=";
    p = (async () => {
      const ok = await addLink(`${base}${name}${f?.axes ? `:${f.axes}` : ""}&display=swap`);
      if (!ok && f?.axes) await addLink(`${base}${name}&display=swap`);
    })();
    css.set(family, withTimeout(p, 6000));
  }
  return css.get(family)!;
}

async function loadFamily(family: string, weight: number, italic: boolean, sample: string) {
  if (!FAMILIES[family]) return;
  await ensureCss(family);
  await withTimeout(document.fonts.load(`${italic ? "italic " : ""}${weight} 40px "${family}"`, sample), 8000);
}

async function loadCustom(id: string) {
  if (!custom.has(id)) {
    const { listMyFonts } = await import("@/lib/studio/fonts/client");
    await listMyFonts().catch(() => []);
  }
  const rec = custom.get(id);
  if (!rec || addedCustom.has(rec.family)) return;
  const face = new FontFace(rec.family, `url(${JSON.stringify(rec.url)})`);
  await withTimeout(face.load(), 10000);
  if (face.status === "loaded") {
    document.fonts.add(face);
    addedCustom.add(rec.family);
  }
}

const HE_SAMPLE = "אבגדהוזחטיכלמנסעפצקרשת";
const LATIN_SAMPLE = "AaBbGg09";

export type LoadOpts = { weight?: number; italic?: boolean; hebrew?: boolean };

export function loadFace(face: FaceId, opts: LoadOpts = {}): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return Promise.resolve();
  const weight = opts.weight ?? 400;
  const italic = !!opts.italic;
  const hebrew = !!opts.hebrew;
  const key = `${face}|${weight}|${italic ? 1 : 0}|${hebrew ? 1 : 0}`;
  let p = loads.get(key);
  if (!p) {
    p = (async () => {
      if (isCustomFace(face)) {
        await loadCustom(face.slice(7));
        if (hebrew) await loadFamily("Heebo", weight, false, HE_SAMPLE);
        return;
      }
      const r = resolveFont(face, weight, hebrew);
      await loadFamily(r.family, r.weight, italic, hebrew ? HE_SAMPLE : LATIN_SAMPLE);
    })()
      .catch(() => undefined)
      .then(() => void done.add(key));
    loads.set(key, p);
  }
  return p;
}

// Non-blocking: kick off a load from inside a draw call; the next frames pick the face up.
export function requestFace(face: FaceId, weight: number, italic: boolean, hebrew: boolean) {
  const key = `${face}|${weight}|${italic ? 1 : 0}|${hebrew ? 1 : 0}`;
  if (done.has(key) || loads.has(key)) return;
  void loadFace(face, { weight, italic, hebrew });
}

export async function ensureFaces(faces: FaceId[]): Promise<void> {
  const uniq = [...new Set(faces)];
  await Promise.all(
    uniq.flatMap((f) => [400, 700].flatMap((weight) => [loadFace(f, { weight }), loadFace(f, { weight, hebrew: true })])),
  );
}
