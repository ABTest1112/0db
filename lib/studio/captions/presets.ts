// The 31 built-in lyric styles. Each one is a full CaptionStyleDef (what "Make your own font" edits) plus
// an animated effect implemented in lib/studio/captions/scene.ts. Labels are brand-like names shown as-is in every language.
import type { CaptionChoice, CaptionPresetId, CaptionStyleDef } from "@/lib/studio/types";
import { CAPTION_PRESET_IDS } from "@/lib/studio/types";

export type PresetMeta = {
  id: CaptionPresetId;
  label: string;
  style: CaptionStyleDef;
  tileBg?: string;
  // Preferred vertical centre (0 top … 1 bottom); used while the video keeps the default text position.
  position?: number;
};

export const DEFAULT_STYLE: CaptionStyleDef = {
  face: "narrow",
  weight: 400,
  italic: false,
  caseMode: "lower",
  size: 1,
  tall: 1,
  wide: 1,
  shrinkLongLines: true,
  letterSpacing: 0,
  lineHeight: 1.1,
  fill: "#ffffff",
  outlineWeight: 0,
  outlineColor: "#000000",
  shadowDistance: 0,
  shadowSoftness: 0.06,
  shadowColor: "#000000",
  glow: 0,
  blur: 0,
  appear: "word",
  placement: "fixed",
  lines: "one",
  effect: "none",
  box: null,
};

const s = (o: Partial<CaptionStyleDef>): CaptionStyleDef => ({ ...DEFAULT_STYLE, ...o });

const LIST: Record<CaptionPresetId, Omit<PresetMeta, "id">> = {
  "brat-1": { label: "brat 1", style: s({ face: "narrow", size: 0.78, letterSpacing: -0.02, lineHeight: 1, appear: "word" }) },
  morph: { label: "Morph", style: s({ face: "sans", caseMode: "upper", size: 0.8, letterSpacing: 0.02, appear: "build", effect: "morph" }) },
  spaced: { label: "spaced", style: s({ face: "sans", size: 0.72, letterSpacing: 0.32, appear: "line", effect: "spaced" }) },
  "glow-build": {
    label: "Glow build",
    style: s({ face: "roboto", weight: 500, caseMode: "upper", size: 0.82, glow: 0.35, appear: "build", lines: "stack", effect: "glow-build" }),
  },
  "tall-smear": {
    label: "Tall smear",
    style: s({
      face: "sans", weight: 800, caseMode: "upper", size: 0.62, tall: 3.4, letterSpacing: 0.02,
      fill: "transparent", outlineWeight: 2.2, outlineColor: "#ffffff", appear: "word", effect: "smear",
    }),
  },
  "small-glow": { label: "Small glow", style: s({ face: "inter-bold", weight: 700, caseMode: "upper", size: 0.52, letterSpacing: 0.06, glow: 0.7, appear: "line" }) },
  focus: { label: "focus", style: s({ face: "narrow", size: 0.95, fill: "#e21a54", appear: "word", effect: "focus" }) },
  spray: { label: "Spray", style: s({ face: "russo", caseMode: "upper", size: 0.9, appear: "word", effect: "spray" }) },
  strobe: {
    label: "Strobe",
    style: s({ face: "sans", weight: 700, caseMode: "upper", size: 0.85, fill: "#f80000", outlineWeight: 0.6, outlineColor: "#f80000", appear: "line", effect: "strobe" }),
  },
  "fish-eye-glow": { label: "fish-eye glow", style: s({ face: "sans", size: 0.92, glow: 0.45, appear: "line", effect: "fisheye" }) },
  "pink-drift": { label: "pink drift", style: s({ face: "narrow", size: 0.86, fill: "#e679ec", appear: "line", effect: "drift" }) },
  "low-line": { label: "low line", style: s({ face: "narrow", size: 0.6, wide: 0.9, letterSpacing: 0.01, appear: "line" }), position: 0.8 },
  subtitle: {
    label: "subtitle",
    style: s({ face: "sans", weight: 700, italic: true, size: 0.58, fill: "#f7e6ac", shadowDistance: 3, shadowSoftness: 0.25, appear: "line" }),
    position: 0.77,
  },
  karaoke: {
    label: "karaoke",
    style: s({ face: "alte-haas", weight: 700, size: 0.84, outlineWeight: 1.6, outlineColor: "#ffffff", appear: "line", lines: "stack", effect: "karaoke" }),
  },
  tiktok: {
    label: "TikTok",
    style: s({ face: "tiktok-sans", weight: 700, caseMode: "upper", size: 0.82, outlineWeight: 5, outlineColor: "#000000", appear: "line", lines: "stack" }),
  },
  // Same TikTok type, one big word at a time with a heavier outline and a drop shadow.
  "tiktok-2": {
    label: "TikTok 2",
    style: s({
      face: "tiktok-sans", weight: 700, caseMode: "upper", size: 1.05, outlineWeight: 7, outlineColor: "#000000",
      shadowDistance: 6, shadowSoftness: 0.12, shadowColor: "#000000", appear: "word",
    }),
  },
  poster: { label: "Poster", style: s({ face: "bebas", caseMode: "upper", size: 1.55, lineHeight: 0.88, fill: "#c51904", appear: "line", lines: "stack" }) },
  "poster-2": { label: "Poster 2", style: s({ face: "bebas", caseMode: "upper", size: 1.55, lineHeight: 0.88, appear: "line", lines: "stack" }) },
  "wide-block": {
    label: "Wide block",
    style: s({ face: "sans", weight: 800, caseMode: "upper", size: 0.62, wide: 1.6, letterSpacing: 0.02, appear: "line", lines: "stack" }),
  },
  verse: { label: "Verse", style: s({ face: "serif", caseMode: "as-is", size: 0.95, fill: "#ffdd3d", lineHeight: 1.05, appear: "build", lines: "stack" }) },
  tall: { label: "TALL", style: s({ face: "times", weight: 600, caseMode: "upper", size: 0.8, tall: 2.2, wide: 0.9, appear: "word" }) },
  "tall-2": { label: "TALL 2", style: s({ face: "sans", weight: 700, caseMode: "upper", size: 0.74, tall: 2, wide: 0.92, letterSpacing: -0.01, appear: "word" }) },
  stack: { label: "stack", style: s({ face: "narrow", size: 0.92, lineHeight: 0.92, appear: "build", lines: "stack" }), tileBg: "#5d5f66" },
  "brat-2": { label: "brat 2", style: s({ face: "arial-narrow", weight: 600, size: 0.9, letterSpacing: -0.02, appear: "word" }) },
  "brat-3": { label: "brat 3", style: s({ face: "narrow", size: 0.78, letterSpacing: 0.18, appear: "line" }) },
  "brat-official": { label: "brat official", style: s({ face: "narrow", size: 0.96, wide: 0.92, letterSpacing: -0.03, blur: 0.14, appear: "line" }) },
  "brat-4": {
    label: "brat 4",
    style: s({ face: "arial-narrow", weight: 600, size: 0.8, letterSpacing: -0.04, lineHeight: 0.95, appear: "build", lines: "stack" }),
  },
  float: { label: "float", style: s({ face: "sans", weight: 700, italic: true, size: 0.84, appear: "build", effect: "float" }) },
  echo: { label: "Echo", style: s({ face: "serif", weight: 500, caseMode: "upper", size: 0.84, appear: "word", effect: "echo" }) },
  scatter: { label: "Scatter", style: s({ face: "tiktok-sans", weight: 700, caseMode: "upper", size: 0.78, appear: "build", effect: "scatter" }) },
  // "Each line moves" turns scatter into the rotated variant.
  "scatter-2": {
    label: "Scatter 2",
    style: s({ face: "tiktok-sans", weight: 700, caseMode: "upper", size: 0.78, appear: "build", placement: "moving", effect: "scatter" }),
  },
};

export const CAPTION_PRESETS = Object.fromEntries(CAPTION_PRESET_IDS.map((id) => [id, { id, ...LIST[id] }])) as Record<
  CaptionPresetId,
  PresetMeta
>;

export function resolveCaption(choice: CaptionChoice): CaptionStyleDef {
  return "preset" in choice ? (CAPTION_PRESETS[choice.preset]?.style ?? DEFAULT_STYLE) : choice.custom;
}

export function presetLabel(choice: CaptionChoice): string {
  return "preset" in choice ? (CAPTION_PRESETS[choice.preset]?.label ?? choice.preset) : "Custom";
}

// Text position a new video should start with for this style (0.5 = centre).
export function defaultTextPosition(choice: CaptionChoice): number {
  return ("preset" in choice && CAPTION_PRESETS[choice.preset]?.position) || 0.5;
}
