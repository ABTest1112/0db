// STUB owned by the captions agent — replace with the real 31 presets. Signatures are the shared contract.
import type { CaptionChoice, CaptionPresetId, CaptionStyleDef } from "@/lib/studio/types";
import { CAPTION_PRESET_IDS } from "@/lib/studio/types";

export type PresetMeta = { id: CaptionPresetId; label: string; style: CaptionStyleDef; tileBg?: string };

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

export const CAPTION_PRESETS = Object.fromEntries(
  CAPTION_PRESET_IDS.map((id) => [id, { id, label: id, style: DEFAULT_STYLE }]),
) as Record<CaptionPresetId, PresetMeta>;

export function resolveCaption(choice: CaptionChoice): CaptionStyleDef {
  return "preset" in choice ? CAPTION_PRESETS[choice.preset].style : choice.custom;
}

export function presetLabel(choice: CaptionChoice): string {
  return "preset" in choice ? CAPTION_PRESETS[choice.preset].label : "Custom";
}
