// Shared contract between upload flow, batch generator, renderer, editor and manager.
import type { LyricLine } from "@/lib/db/schema";

export type Pacing = "smart" | "steady" | "energy";
export type Framing = "fill" | "fit" | "zoom" | "split" | "pan";
export type Look = "none" | "mono" | "warm" | "cool" | "vhs" | "grain" | "contrast" | "fade" | "neon";
export type CaptionStyle =
  | "bold-center"
  | "karaoke"
  | "word-pop"
  | "typewriter"
  | "lower-third"
  | "outline"
  | "boxed"
  | "stacked";

export type ClipSource = {
  id: string;
  url: string;
  durationSec: number;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  // Additive: where the clip comes from. Ids are prefixed: "proc:", "pexels:", "clip:" (server), "local:" (IndexedDB).
  kind?: ClipKind;
  name?: string;
};

export type ClipKind = "procedural" | "stock" | "upload" | "local";

// Segment-relative analysis stored with a batch so it can be regenerated anywhere.
export type SegmentAnalysis = {
  bpm: number;
  beats: number[];
  downbeats: number[];
  energy: number[]; // 0..1, sampled at ENERGY_RATE Hz from segment start
  lyrics: LyricLine[];
};

export const ENERGY_RATE = 10;

export type BatchSettings = {
  segment: { start: number; end: number }; // seconds into the song
  collection: string; // clip collection id/name
  clipIds: string[];
  captionStyles: CaptionStyle[];
  looks: Look[];
  framings: Framing[];
  fonts: string[]; // built-in font family names or custom font ids ("custom:<id>")
  pacing: Pacing;
  count: number; // how many videos to generate
  aspect: "9:16" | "1:1" | "4:5";
  showLyrics: boolean;
  // Additive, optional
  clips?: ClipSource[];
  analysis?: SegmentAnalysis;
  songTitle?: string;
};

export type Cut = { start: number; end: number; clipId: string; clipOffset: number };

export type VideoSpec = {
  seed: number;
  songId: string;
  audioUrl: string;
  segment: { start: number; end: number };
  aspect: BatchSettings["aspect"];
  cuts: Cut[]; // times relative to segment start
  lyrics: LyricLine[]; // times relative to segment start
  captionStyle: CaptionStyle;
  look: Look;
  framing: Framing;
  font: string;
  textColor: string;
  accentColor: string;
  captionY: number; // 0..1 vertical position
  captionScale: number;
  // Additive, optional
  clips?: ClipSource[]; // every clip referenced by cuts, so a spec renders on its own
  beats?: number[]; // relative to segment start
  kept?: boolean;
  title?: string;
};
