import type { CutFx, FrameFormat, Grade } from "@/lib/studio/types";

// Option lists for looks UI (labels live in the "engine" i18n namespace). Safe to import on the server.

export const GRADES: Grade[] = ["none", "vivid", "punch", "warm", "cool", "bw", "bright", "faded", "subtle"];
export const FORMATS: FrameFormat[] = ["portrait", "landscape", "photo", "square"];
export const CUT_FX: CutFx[] = ["flash", "punch", "shake", "zoom", "glow", "blur", "glitch", "dolly"];
export const CUT_FX_LETTER: Record<CutFx, string> = {
  flash: "F",
  punch: "P",
  shake: "S",
  zoom: "Z",
  glow: "G",
  blur: "B",
  glitch: "!",
  dolly: "D",
};
export const EFFECT_KEYS = ["lightLeak", "duotone", "vhs", "rgbSplit", "sharpen"] as const;
export const COLOR_SLIDERS = [
  { key: "exposure", min: -1, max: 1 },
  { key: "contrast", min: -1, max: 1 },
  { key: "saturation", min: -1, max: 1 },
  { key: "hue", min: -180, max: 180 },
  { key: "warmth", min: -1, max: 1 },
  { key: "fade", min: 0, max: 1 },
  { key: "grain", min: 0, max: 1 },
] as const;
