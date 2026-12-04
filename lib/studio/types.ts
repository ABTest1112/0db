// Shared contract (v2) between home setup flow, scene packs, generator, renderer, batch wall, editor, fonts and manager.
// Output video is ALWAYS 9:16 (1080x1920). "Format" only changes how footage sits inside that frame.
import type { LyricLine } from "@/lib/db/schema";

// ---------- Footage ----------
export type ClipKind = "procedural" | "stock" | "upload" | "local" | "pack";

export type ClipSource = {
  id: string; // prefixes: "proc:", "pack:<packId>:<n>", "pexels:", "commons:", "clip:" (server upload), "local:" (IndexedDB)
  url: string;
  durationSec: number;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  kind?: ClipKind;
  name?: string; // e.g. "Night Aesthetic 23"
  packId?: string;
  attribution?: string; // required credit line for CC-BY sources
};

export type PackCategory = "curated" | "stock" | "scenepacks";

export type ScenePack = {
  id: string; // slug, e.g. "night-aesthetic"
  name: string; // "Night Aesthetic"
  tagline: string; // "Neo-noir"
  category: PackCategory;
  isNew?: boolean;
  clipCount: number; // target number of clips
};

// A collection the batch draws from: a scene pack or the user's own clips.
export type FootageSource = { type: "pack"; packId: string } | { type: "own"; clipIds: string[] };

// ---------- Look ----------
export type FrameFormat = "portrait" | "landscape" | "photo" | "square"; // 9:16, 16:9, 3:2, 1:1 inside the 9:16 frame
export type Grade = "none" | "vivid" | "punch" | "warm" | "cool" | "bw" | "bright" | "faded" | "subtle";

export type ColorAdjust = {
  exposure: number; // -1..1
  contrast: number; // -1..1
  saturation: number; // -1..1
  hue: number; // -180..180 degrees
  warmth: number; // -1..1
  fade: number; // 0..1
  grain: number; // 0..1
  effects: { lightLeak: boolean; duotone: boolean; vhs: boolean; rgbSplit: boolean; sharpen: boolean };
};

export const DEFAULT_COLOR: ColorAdjust = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  warmth: 0,
  fade: 0,
  grain: 0,
  effects: { lightLeak: false, duotone: false, vhs: false, rgbSplit: false, sharpen: false },
};

export type CutFx = "flash" | "punch" | "shake" | "zoom" | "glow" | "blur" | "glitch" | "dolly";

// ---------- Captions ----------
// The 31 built-in lyric styles (ids are stable; labels live in lib/studio/captions/presets.ts and i18n).
export const CAPTION_PRESET_IDS = [
  "brat-1", "morph", "spaced", "glow-build", "tall-smear", "small-glow", "focus", "spray", "strobe", "fish-eye-glow",
  "pink-drift", "low-line", "subtitle", "karaoke", "tiktok", "tiktok-2", "poster", "poster-2", "wide-block", "verse",
  "tall", "tall-2", "stack", "brat-2", "brat-3", "brat-official", "brat-4", "float", "echo", "scatter", "scatter-2",
] as const;
export type CaptionPresetId = (typeof CAPTION_PRESET_IDS)[number];

export type FontFace =
  | "tiktok-sans" | "inter-bold" | "narrow" | "bebas" | "rubik-mono" | "alte-haas" | "serif" | "sans"
  | "genesys" | "intranet" | "parikesit" | "y1999k" | "russo" | "roboto" | "unbounded" | "marker" | "caveat"
  | "spartan" | "montserrat" | "times" | "arial-narrow"
  | `custom:${string}`; // user-uploaded font file (fonts table id)

export type CaseMode = "as-is" | "upper" | "lower";
export type Appear = "word" | "build" | "line"; // One word | Building up | Whole line
export type Reveal = "line" | "word" | "single"; // editor TEXT > REVEAL

// Animated treatment layered on top of the static style. Presets set one; custom styles default to "none".
export type CaptionEffect =
  | "none" | "morph" | "glow-build" | "smear" | "strobe" | "fisheye" | "drift" | "karaoke" | "scatter" | "echo"
  | "spray" | "float" | "spaced" | "focus";

// Fully parametric caption style = the "Make your own font" builder. Every preset resolves to one of these.
export type CaptionStyleDef = {
  face: FontFace;
  weight: number; // 100..900
  italic: boolean;
  caseMode: CaseMode;
  size: number; // relative size, 1 = default
  tall: number; // vertical stretch, 1 = none
  wide: number; // horizontal stretch, 1 = none
  shrinkLongLines: boolean;
  letterSpacing: number; // em
  lineHeight: number; // multiple
  fill: string; // css color or "rainbow"
  outlineWeight: number; // 0 = off, px at 1080w
  outlineColor: string;
  shadowDistance: number; // 0 = off
  shadowSoftness: number; // 0..1
  shadowColor: string;
  glow: number; // 0 = off, 0..1
  blur: number; // 0 = off, 0..1
  appear: Appear;
  placement: "fixed" | "moving"; // Stays put | Each line moves
  lines: "one" | "stack";
  effect: CaptionEffect;
  box?: { color: string; radius: number; padding: number } | null; // background tile behind text
};

export type CaptionChoice = { preset: CaptionPresetId } | { custom: CaptionStyleDef; savedFontId?: string };

export type Hook = { text: string; y?: number }; // y 0..1 (default: top band)

// ---------- Video ----------
export type Cut = {
  start: number; // seconds, relative to segment start
  end: number;
  clipId: string;
  clipOffset: number; // seconds into the clip
  fx?: CutFx | null; // effect played at the START of this cut
};

export type VideoSpec = {
  version: 2;
  seed: number;
  title?: string;
  songId: string;
  audioUrl: string;
  segment: { start: number; end: number }; // seconds into the song
  cuts: Cut[];
  clips: ClipSource[]; // every clip referenced by cuts (self-contained rendering)
  beats?: number[]; // segment-relative, for snapping
  lyrics: LyricLine[]; // segment-relative
  lyricsOn: boolean;
  caption: CaptionChoice;
  lyricColor: string | null; // null = style default ("A" swatch)
  caseOverride: CaseMode | null;
  reveal: Reveal;
  textPosition: number; // 0 (top) .. 1 (bottom) vertical centre of captions
  textSize: number; // multiplier, 1 = default (S=0.8 M=1 L=1.25)
  rtl?: boolean; // set automatically when lyrics contain Hebrew/Arabic
  format: FrameFormat;
  zoom: number; // 0.5..2, 1 = fit format box
  grade: Grade;
  color: ColorAdjust;
  hook: Hook | null;
  kept?: boolean;
  pacingLabel?: string; // "steady" | "smart" | "energy", shown as "10 cuts · steady · brat 1 · Photo"
};

// ---------- Batch / generation settings ----------
export type HookMode = "none" | "some" | "all";

export type GenerationSettings = {
  presets: CaptionPresetId[]; // "28 of 31" picked
  customStyles: CaptionStyleDef[]; // saved fonts the batch may also use
  grades: Grade[]; // empty = keep project look ("none")
  formats: FrameFormat[];
  hookMode: HookMode;
  hookPool?: string[]; // hook texts to draw from ("Add hooks")
  cutEvery: number; // seconds between cuts (slider), e.g. 2.0
  pacing: "smart" | "steady" | "energy";
  count: number; // versions per footage source (default 8)
  language?: string; // transcription language: "auto" | "en" | "he" | ...
};

export const DEFAULT_GENERATION: GenerationSettings = {
  presets: CAPTION_PRESET_IDS.filter((p) => !["stack", "scatter", "scatter-2"].includes(p)),
  customStyles: [],
  grades: [],
  formats: ["portrait", "landscape", "photo", "square"],
  hookMode: "none",
  cutEvery: 2,
  pacing: "steady",
  count: 8,
  language: "auto",
};

// Segment-relative analysis stored with a batch so it can be regenerated anywhere.
export type SegmentAnalysis = {
  bpm: number;
  beats: number[];
  downbeats: number[];
  energy: number[]; // 0..1 sampled at ENERGY_RATE Hz from segment start
  lyrics: LyricLine[];
};

export const ENERGY_RATE = 10;

export type BatchSettings = {
  version: 2;
  segment: { start: number; end: number };
  footage: FootageSource[]; // up to 3 packs, each "becomes its own set of versions"
  clips: ClipSource[]; // resolved clips for all footage sources
  generation: GenerationSettings;
  analysis?: SegmentAnalysis;
  songTitle?: string;
};

export type GenerationPreset = { id: string; name: string; settings: GenerationSettings; footage?: FootageSource[] };
