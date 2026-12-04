import type { BatchSettings, CaptionStyle, ClipSource, Cut, Framing, Look, Pacing, SegmentAnalysis, VideoSpec } from "@/lib/studio/types";
import { ENERGY_RATE } from "@/lib/studio/types";
import { createRng, type Rng } from "@/lib/studio/prng";
import { isProcedural, proceduralClips } from "@/lib/studio/clips/collections";

export const CAPTION_STYLES: { id: CaptionStyle; label: string }[] = [
  { id: "bold-center", label: "Bold center" },
  { id: "karaoke", label: "Karaoke" },
  { id: "word-pop", label: "Word pop" },
  { id: "typewriter", label: "Typewriter" },
  { id: "lower-third", label: "Lower third" },
  { id: "outline", label: "Outline" },
  { id: "boxed", label: "Boxed" },
  { id: "stacked", label: "Stacked" },
];

export const LOOKS: { id: Look; label: string }[] = [
  { id: "none", label: "Clean" },
  { id: "mono", label: "Mono" },
  { id: "warm", label: "Warm" },
  { id: "cool", label: "Cool" },
  { id: "vhs", label: "VHS" },
  { id: "grain", label: "Grain" },
  { id: "contrast", label: "Contrast" },
  { id: "fade", label: "Fade" },
  { id: "neon", label: "Neon" },
];

export const FRAMINGS: { id: Framing; label: string }[] = [
  { id: "fill", label: "Fill" },
  { id: "fit", label: "Fit" },
  { id: "zoom", label: "Zoom" },
  { id: "split", label: "Split" },
  { id: "pan", label: "Pan" },
];

export const PACINGS: { id: Pacing; label: string; hint: string }[] = [
  { id: "smart", label: "Smart", hint: "Phrase-aware: longer on verses, cuts on downbeats and lyric lines" },
  { id: "steady", label: "Steady", hint: "A cut every few beats, like a metronome" },
  { id: "energy", label: "Energy", hint: "More cuts where the track gets loud" },
];

export const DEFAULT_CAPTION_Y: Record<CaptionStyle, number> = {
  "bold-center": 0.5,
  karaoke: 0.62,
  "word-pop": 0.55,
  typewriter: 0.6,
  "lower-third": 0.8,
  outline: 0.46,
  boxed: 0.66,
  stacked: 0.45,
};

export const TEXT_COLORS = ["#ffffff", "#ffffff", "#fff6e0", "#f4f4f4", "#ffe94d"];
export const ACCENT_COLORS = ["#ffe600", "#ff3d6e", "#3dffb5", "#5ab4ff", "#ff8a00", "#c77dff", "#00e5ff", "#b6ff3b"];

export const DEFAULT_SETTINGS: Omit<BatchSettings, "segment"> = {
  collection: "proc:night-drive",
  clipIds: [],
  captionStyles: ["bold-center", "karaoke", "word-pop", "boxed", "outline", "lower-third"],
  looks: ["none", "warm", "grain", "contrast", "vhs", "fade"],
  framings: ["fill", "zoom", "pan", "fit"],
  fonts: ["Inter", "Anton", "Bebas Neue", "Archivo Black"],
  pacing: "smart",
  count: 12,
  aspect: "9:16",
  showLyrics: true,
};

export type GenerateInput = {
  settings: BatchSettings;
  songId: string;
  audioUrl: string;
};

function emptyAnalysis(duration: number): SegmentAnalysis {
  const beats: number[] = [];
  for (let t = 0; t < duration; t += 0.5) beats.push(Math.round(t * 1000) / 1000);
  return { bpm: 120, beats, downbeats: beats.filter((_, i) => i % 4 === 0), energy: [], lyrics: [] };
}

function energyAt(a: SegmentAnalysis, t: number, span = 1) {
  if (!a.energy.length) return 0.5;
  const i0 = Math.max(0, Math.floor(t * ENERGY_RATE));
  const i1 = Math.min(a.energy.length, Math.ceil((t + span) * ENERGY_RATE));
  let s = 0;
  for (let i = i0; i < i1; i++) s += a.energy[i];
  return i1 > i0 ? s / (i1 - i0) : 0.5;
}

function nearest(candidates: number[], target: number, min: number, max: number, bonus?: Set<number>, bonusAmt = 0) {
  let best: number | null = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    if (c <= min || c >= max) continue;
    const score = Math.abs(c - target) - (bonus?.has(c) ? bonusAmt : 0);
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function computeBoundaries(duration: number, analysis: SegmentAnalysis, pacing: Pacing, rng: Rng): number[] {
  const D = duration;
  const beats = analysis.beats.filter((b) => b > 0.05 && b < D - 0.05);
  const p = 60 / (analysis.bpm || 120);
  const out: number[] = [];
  if (!beats.length) return out;

  if (pacing === "steady") {
    const options: number[] = [];
    for (let n = 1; n <= 16; n++) if (n * p >= 0.8 && n * p <= 2.0) options.push(n);
    const N = options.length ? rng.pick(options) : Math.max(1, Math.round(1.3 / p));
    const firstDown = analysis.downbeats.find((d) => d > 0.05);
    const di = firstDown != null ? beats.findIndex((b) => Math.abs(b - firstDown) < 0.02) : 0;
    const phase = di >= 0 ? di % N : 0;
    for (let i = phase; i < beats.length; i += N) if (beats[i] > 0.4 && D - beats[i] > 0.4) out.push(beats[i]);
    return out;
  }

  if (pacing === "smart") {
    const strong = new Set<number>();
    const snapToBeat = (t: number) => {
      let best = t;
      let d = Infinity;
      for (const b of beats) {
        const dd = Math.abs(b - t);
        if (dd < d) {
          d = dd;
          best = b;
        }
      }
      return d < 0.3 ? best : null;
    };
    for (const d of analysis.downbeats) {
      const s = snapToBeat(d);
      if (s != null) strong.add(s);
    }
    for (const l of analysis.lyrics) {
      const s = snapToBeat(l.start);
      if (s != null) strong.add(s);
    }
    const vocalAt = (t: number) => analysis.lyrics.some((l) => l.start <= t + 0.5 && l.end >= t);
    let t = 0;
    for (let guard = 0; guard < 400; guard++) {
      const target = vocalAt(t) ? rng.range(2.0, 3.4) : rng.range(1.0, 2.0);
      const c = nearest(beats, t + target, t + 0.7, t + target * 1.7, strong, p * 0.9);
      if (c == null || D - c < 0.6) break;
      out.push(c);
      t = c;
    }
    return out;
  }

  // energy: cut length inversely proportional to loudness; allow half-beats in the loudest parts.
  const cands = [...beats];
  if (p > 0.4) for (let i = 0; i + 1 < beats.length; i++) cands.push((beats[i] + beats[i + 1]) / 2);
  cands.sort((a, b) => a - b);
  let t = 0;
  for (let guard = 0; guard < 600; guard++) {
    const e = Math.pow(Math.min(1, energyAt(analysis, t)), 1.3);
    const len = 2.3 + (0.42 - 2.3) * e;
    const c = nearest(e > 0.75 ? cands : beats, t + len * rng.range(0.85, 1.15), t + 0.3, t + len * 2 + 0.5);
    if (c == null || D - c < 0.4) break;
    out.push(c);
    t = c;
  }
  return out;
}

function assignClips(bounds: number[], clips: ClipSource[], rng: Rng): Cut[] {
  const pool = clips.length ? clips : proceduralClips("night-drive");
  const order = rng.shuffle(pool);
  const cuts: Cut[] = [];
  let k = rng.int(0, order.length);
  let prevId = "";
  for (let i = 0; i + 1 < bounds.length; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    let clip = order[k % order.length];
    if (clip.id === prevId && order.length > 1) clip = order[++k % order.length];
    k++;
    prevId = clip.id;
    const len = end - start;
    const span = isProcedural(clip.id) ? 300 : Math.max(0, (clip.durationSec || 0) - len - 0.05);
    cuts.push({
      start: Math.round(start * 1000) / 1000,
      end: Math.round(end * 1000) / 1000,
      clipId: clip.id,
      clipOffset: Math.round(rng.next() * span * 100) / 100,
    });
  }
  return cuts;
}

export type Variation = { captionStyle: CaptionStyle; look: Look; framing: Framing; font: string };

function pickOr<T>(rng: Rng, items: T[], fallback: T): T {
  return items.length ? rng.pick(items) : fallback;
}

export function generateSpec(input: GenerateInput, seed: number, forced?: Partial<Variation>): VideoSpec {
  const { settings } = input;
  const rng = createRng(seed);
  const D = Math.max(1, settings.segment.end - settings.segment.start);
  const analysis = settings.analysis ?? emptyAnalysis(D);
  const captionStyle = forced?.captionStyle ?? pickOr(rng, settings.captionStyles, "bold-center");
  const look = forced?.look ?? pickOr(rng, settings.looks, "none");
  const framing = forced?.framing ?? pickOr(rng, settings.framings, "fill");
  const font = forced?.font ?? pickOr(rng, settings.fonts, "Inter");
  const bounds = [0, ...computeBoundaries(D, analysis, settings.pacing, rng), D];
  const pool = settings.clips?.length
    ? settings.clipIds.length
      ? settings.clips.filter((c) => settings.clipIds.includes(c.id))
      : settings.clips
    : [];
  const cuts = assignClips(bounds, pool.length ? pool : (settings.clips ?? []), rng);
  const used = new Set(cuts.map((c) => c.clipId));
  const allClips = pool.length ? pool : (settings.clips ?? proceduralClips("night-drive"));
  const clips = allClips.filter((c) => used.has(c.id));
  // Keep a partner clip around for split framing.
  if (framing === "split") {
    for (const c of allClips) {
      if (!used.has(c.id)) {
        clips.push(c);
        break;
      }
    }
  }
  if (!clips.length) clips.push(...proceduralClips("night-drive").filter((c) => used.has(c.id)));
  const baseY = DEFAULT_CAPTION_Y[captionStyle];
  return {
    seed,
    songId: input.songId,
    audioUrl: input.audioUrl,
    segment: { ...settings.segment },
    aspect: settings.aspect,
    cuts,
    lyrics: settings.showLyrics ? analysis.lyrics : [],
    captionStyle,
    look,
    framing,
    font,
    textColor: look === "mono" ? "#ffffff" : rng.pick(TEXT_COLORS),
    accentColor: look === "mono" ? rng.pick(["#ffffff", "#ff2d2d", "#ffe600"]) : rng.pick(ACCENT_COLORS),
    captionY: Math.round(Math.min(0.85, Math.max(0.2, baseY + rng.range(-0.05, 0.05))) * 1000) / 1000,
    captionScale: Math.round(rng.range(0.9, 1.15) * 100) / 100,
    clips,
    beats: analysis.beats,
    title: settings.songTitle,
  };
}

// Stratified variations so a batch covers the selected options evenly and no two videos match.
export function generateBatch(input: GenerateInput, count: number, baseSeed: number): VideoSpec[] {
  const rng = createRng(baseSeed ^ 0x9e3779b9);
  const s = input.settings;
  const styles = rng.shuffle(s.captionStyles.length ? s.captionStyles : (["bold-center"] as CaptionStyle[]));
  const looks = rng.shuffle(s.looks.length ? s.looks : (["none"] as Look[]));
  const framings = rng.shuffle(s.framings.length ? s.framings : (["fill"] as Framing[]));
  const fonts = rng.shuffle(s.fonts.length ? s.fonts : ["Inter"]);
  return Array.from({ length: count }, (_, i) =>
    generateSpec(input, (baseSeed + i * 7919) >>> 0, {
      captionStyle: styles[i % styles.length],
      look: looks[(i + Math.floor(i / styles.length)) % looks.length],
      framing: framings[(i * 3 + 1) % framings.length],
      font: fonts[(i * 5 + 2) % fonts.length],
    }),
  );
}

export function specDuration(spec: VideoSpec) {
  return Math.max(0.1, spec.segment.end - spec.segment.start);
}
