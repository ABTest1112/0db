import type {
  BatchSettings,
  CaptionChoice,
  CaptionPresetId,
  ClipSource,
  ColorAdjust,
  Cut,
  FootageSource,
  FrameFormat,
  GenerationSettings,
  Grade,
  Hook,
  Reveal,
  SegmentAnalysis,
  VideoSpec,
} from "@/lib/studio/types";
import { DEFAULT_COLOR, DEFAULT_GENERATION, ENERGY_RATE } from "@/lib/studio/types";
import type { Locale } from "@/lib/i18n/config";
import engineMessages from "@/lib/i18n/messages/engine";
import { createRng, type Rng } from "@/lib/studio/prng";
import { proceduralClips } from "@/lib/studio/clips/collections";
import { CAPTION_PRESETS, presetLabel, resolveCaption } from "@/lib/studio/captions/presets";
import { pickHookIdeas } from "@/lib/studio/hook-ideas";

export type GenerateHints = { grade?: Grade; effects?: Partial<ColorAdjust["effects"]>; grain?: number };

export type GenerateInput = {
  songId: string;
  audioUrl: string;
  segment: { start: number; end: number };
  analysis: SegmentAnalysis;
  clips: ClipSource[];
  generation: GenerationSettings;
  title?: string;
  hints?: GenerateHints;
  locale?: Locale; // hook-idea language; defaults to the lyrics' language
};

export type ForcedLook = Partial<{ caption: CaptionChoice; grade: Grade; format: FrameFormat; hook: Hook | null }>;

export type GenerateBase = { songId: string; audioUrl: string; title?: string; locale?: Locale; hints?: GenerateHints };

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;
const RTL = /[\u0590-\u05FF\u0600-\u06FF]/;

export function specDuration(spec: Pick<VideoSpec, "segment">) {
  return Math.max(0.1, spec.segment.end - spec.segment.start);
}

function emptyAnalysis(duration: number, bpm = 120): SegmentAnalysis {
  const beats: number[] = [];
  const p = 60 / bpm;
  for (let t = 0; t < duration; t += p) beats.push(r3(t));
  return { bpm, beats, downbeats: beats.filter((_, i) => i % 4 === 0), energy: [], lyrics: [] };
}

function energyAt(a: SegmentAnalysis, t: number, span: number) {
  if (!a.energy.length) return 0.5;
  const i0 = Math.max(0, Math.floor(t * ENERGY_RATE));
  const i1 = Math.min(a.energy.length, Math.max(i0 + 1, Math.ceil((t + span) * ENERGY_RATE)));
  let s = 0;
  for (let i = i0; i < i1; i++) s += a.energy[i];
  return i1 > i0 ? s / (i1 - i0) : 0.5;
}

function nearestBeat(beats: number[], t: number, within: number): number | null {
  let best: number | null = null;
  let d = within;
  for (const b of beats) {
    const dd = Math.abs(b - t);
    if (dd <= d) {
      d = dd;
      best = b;
    }
  }
  return best;
}

// Cut boundaries [0, …, duration]: one roughly every `cutEvery` seconds, snapped to the beat grid.
// steady = even; smart = leans on downbeats and lyric-line starts, longer under vocals; energy = denser when loud.
export function computeCuts(
  duration: number,
  analysis: SegmentAnalysis,
  cutEvery: number,
  pacing: GenerationSettings["pacing"],
  rng: Rng,
): number[] {
  const D = Math.max(0.1, duration);
  const every = Math.min(30, Math.max(0.3, cutEvery || 2));
  const minLen = Math.max(0.3, Math.min(every * 0.45, 1));
  let beats = analysis.beats.filter((b) => b > 0.05 && b < D - 0.05);
  if (beats.length < 2) beats = emptyAnalysis(D, analysis.bpm || 120).beats.filter((b) => b > 0.05);
  const strong = new Set<number>();
  const snapWindow = Math.max(0.15, (60 / (analysis.bpm || 120)) * 0.6);
  for (const d of analysis.downbeats) {
    const b = nearestBeat(beats, d, snapWindow);
    if (b != null) strong.add(b);
  }
  if (pacing === "smart") {
    for (const l of analysis.lyrics) {
      const b = nearestBeat(beats, l.start, snapWindow);
      if (b != null) strong.add(b);
    }
  }
  const bonus = pacing === "smart" ? every * 0.35 : pacing === "steady" ? every * 0.08 : 0;
  const vocalAt = (t: number) => analysis.lyrics.some((l) => l.start <= t + 0.4 && l.end >= t);

  const out = [0];
  let t = 0;
  for (let guard = 0; guard < 2000; guard++) {
    let len = every;
    if (pacing === "smart") len = every * rng.range(0.8, 1.25) * (vocalAt(t) ? 1.15 : 0.9);
    else if (pacing === "energy") {
      const e = Math.min(1, Math.max(0, energyAt(analysis, t, every)));
      len = every * (1.6 - 1.1 * Math.pow(e, 1.2)) * rng.range(0.9, 1.1);
    }
    const target = t + len;
    if (D - target < minLen) break;
    const lo = t + minLen;
    const hi = Math.min(D - minLen, target + len * 0.5);
    let best: number | null = null;
    let score = Infinity;
    for (const b of beats) {
      if (b < lo || b > hi) continue;
      const s = Math.abs(b - target) - (strong.has(b) ? bonus : 0);
      if (s < score) {
        score = s;
        best = b;
      }
    }
    const c = best ?? (target >= lo && target <= hi ? target : null);
    if (c == null) break;
    out.push(r3(c));
    t = c;
  }
  out.push(r3(D));
  return out;
}

// Deterministic boundaries for the Generation settings "CUTS · EXAMPLE" preview.
export function exampleCuts(duration: number, cutEvery: number, analysis?: SegmentAnalysis | null): number[] {
  return computeCuts(duration, analysis ?? emptyAnalysis(duration), cutEvery, "steady", createRng(1));
}

function isProc(clip: ClipSource) {
  return clip.id.startsWith("proc:") || clip.url.startsWith("proc:");
}

function offsetFor(clip: ClipSource, len: number, rng: Rng) {
  if (isProc(clip)) return r2(rng.range(0, 300));
  const d = clip.durationSec || 0;
  if (d <= 0) return 0;
  return r2(rng.next() * Math.max(0, d - len - 0.05));
}

function assignClips(bounds: number[], pool: ClipSource[], rng: Rng): Cut[] {
  const order = rng.shuffle(pool);
  const cuts: Cut[] = [];
  let k = rng.int(0, order.length);
  let prev = "";
  for (let i = 0; i + 1 < bounds.length; i++) {
    let clip = order[k % order.length];
    if (clip.id === prev && order.length > 1) clip = order[++k % order.length];
    k++;
    prev = clip.id;
    cuts.push({ start: bounds[i], end: bounds[i + 1], clipId: clip.id, clipOffset: offsetFor(clip, bounds[i + 1] - bounds[i], rng) });
  }
  return cuts;
}

function choicesOf(gen: GenerationSettings): CaptionChoice[] {
  const out: CaptionChoice[] = [
    ...gen.presets.filter((p) => p in CAPTION_PRESETS).map((preset) => ({ preset })),
    ...gen.customStyles.map((custom) => ({ custom })),
  ];
  return out.length ? out : [{ preset: "brat-1" as CaptionPresetId }];
}

// Map a style's APPEAR to the editor's REVEAL (One word → single, Building up → word, Whole line → line).
function revealOf(choice: CaptionChoice): Reveal {
  const appear = resolveCaption(choice).appear;
  return appear === "word" ? "single" : appear === "build" ? "word" : "line";
}

const POSITION_FALLBACK: Partial<Record<CaptionPresetId, number>> = {
  "low-line": 0.8,
  subtitle: 0.82,
  karaoke: 0.72,
};

function styleDefaults(choice: CaptionChoice): { textPosition: number; textSize: number } {
  if (!("preset" in choice)) return { textPosition: 0.5, textSize: 1 };
  // Presets may carry their own default placement; fall back to sensible ones.
  const meta = CAPTION_PRESETS[choice.preset] as unknown as { textPosition?: number; position?: number; textSize?: number } | undefined;
  return {
    textPosition: meta?.textPosition ?? meta?.position ?? POSITION_FALLBACK[choice.preset] ?? 0.5,
    textSize: meta?.textSize ?? 1,
  };
}

function hookTexts(gen: GenerationSettings, n: number, locale: Locale, seed: number, rng: Rng): string[] {
  const pool = (gen.hookPool ?? []).map((h) => h.trim()).filter(Boolean);
  if (pool.length) {
    const order = rng.shuffle(pool);
    return Array.from({ length: n }, (_, i) => order[i % order.length]);
  }
  const ideas = pickHookIdeas(n, locale, seed);
  return Array.from({ length: n }, (_, i) => ideas[i % Math.max(1, ideas.length)] ?? "");
}

function colorFor(hints?: GenerateHints): ColorAdjust {
  return {
    ...DEFAULT_COLOR,
    grain: hints?.grain ?? DEFAULT_COLOR.grain,
    effects: { ...DEFAULT_COLOR.effects, ...hints?.effects },
  };
}

function localeFor(input: GenerateInput): Locale {
  if (input.locale) return input.locale;
  return input.analysis?.lyrics.some((l) => RTL.test(l.text)) ? "he" : "en";
}

function settingsOf(gen: GenerationSettings): GenerationSettings {
  return { ...DEFAULT_GENERATION, ...gen };
}

export function generateSpec(input: GenerateInput, seed: number, forced?: ForcedLook): VideoSpec {
  const rng = createRng(seed);
  const gen = settingsOf(input.generation);
  const D = Math.max(0.5, input.segment.end - input.segment.start);
  const analysis = input.analysis ?? emptyAnalysis(D);
  const caption = forced?.caption ?? rng.pick(choicesOf(gen));
  const grade = forced?.grade ?? (gen.grades.length ? rng.pick(gen.grades) : (input.hints?.grade ?? "none"));
  const format = forced?.format ?? rng.pick<FrameFormat>(gen.formats.length ? gen.formats : ["portrait"]);
  const bounds = computeCuts(D, analysis, gen.cutEvery, gen.pacing, rng);
  const pool = input.clips.length ? input.clips : proceduralClips("night-drive");
  const cuts = assignClips(bounds, pool, rng);
  const used = new Set(cuts.map((c) => c.clipId));
  let hook: Hook | null = null;
  if (forced && "hook" in forced) hook = forced.hook ?? null;
  else if (gen.hookMode === "all" || (gen.hookMode === "some" && rng.chance(0.5))) {
    const text = hookTexts(gen, 1, localeFor(input), seed, rng)[0];
    hook = text ? { text } : null;
  }
  const lyrics = analysis.lyrics ?? [];
  return {
    version: 2,
    seed,
    title: input.title,
    songId: input.songId,
    audioUrl: input.audioUrl,
    segment: { start: input.segment.start, end: input.segment.end },
    cuts,
    clips: pool.filter((c) => used.has(c.id)),
    beats: analysis.beats,
    lyrics,
    lyricsOn: true,
    caption,
    lyricColor: null,
    caseOverride: null,
    reveal: revealOf(caption),
    ...styleDefaults(caption),
    rtl: lyrics.some((l) => RTL.test(l.text)),
    format,
    zoom: 1,
    grade,
    color: colorFor(input.hints),
    hook,
    pacingLabel: gen.pacing,
  };
}

const choiceKey = (c: CaptionChoice) => ("preset" in c ? c.preset : JSON.stringify(c.custom));
const lookKey = (c: CaptionChoice, g: Grade, f: FrameFormat) => `${choiceKey(c)}|${g}|${f}`;

// A batch spreads presets, grades and formats evenly so no two versions look the same.
export function generateBatch(input: GenerateInput, count: number, baseSeed: number): VideoSpec[] {
  const rng = createRng((baseSeed ^ 0x9e3779b9) >>> 0);
  const gen = settingsOf(input.generation);
  const choices = rng.shuffle(choicesOf(gen));
  const grades = rng.shuffle<Grade>(gen.grades.length ? gen.grades : [input.hints?.grade ?? "none"]);
  const formats = rng.shuffle<FrameFormat>(gen.formats.length ? gen.formats : ["portrait"]);
  const n = Math.max(0, Math.floor(count));
  let hookOn: boolean[];
  if (gen.hookMode === "all") hookOn = Array(n).fill(true);
  else if (gen.hookMode === "some") {
    const k = n === 1 ? (rng.chance(0.5) ? 1 : 0) : Math.round(n / 2);
    hookOn = rng.shuffle(Array.from({ length: n }, (_, i) => i < k));
  } else hookOn = Array(n).fill(false);
  const hooks = gen.hookMode === "none" ? [] : hookTexts(gen, n, localeFor(input), baseSeed, rng);
  const C = choices.length;
  const G = grades.length;
  const F = formats.length;
  const seen = new Set<string>();
  const out: VideoSpec[] = [];
  for (let i = 0; i < n; i++) {
    const caption = choices[i % C];
    let gi = (i + Math.floor(i / C)) % G;
    let fi = (i + Math.floor(i / (C * G))) % F;
    for (let k = 0; k < G * F && seen.has(lookKey(caption, grades[gi], formats[fi])); k++) {
      fi = (fi + 1) % F;
      if (fi === 0) gi = (gi + 1) % G;
    }
    seen.add(lookKey(caption, grades[gi], formats[fi]));
    const text = hooks[i];
    out.push(
      generateSpec(input, (baseSeed + i * 7919) >>> 0, {
        caption,
        grade: grades[gi],
        format: formats[fi],
        hook: hookOn[i] && text ? { text } : null,
      }),
    );
  }
  return out;
}

export function clipsForSource(settings: BatchSettings, source: FootageSource): ClipSource[] {
  if (source.type === "pack") {
    return settings.clips.filter((c) => c.packId === source.packId || c.id.startsWith(`pack:${source.packId}:`));
  }
  const ids = new Set(source.clipIds);
  return settings.clips.filter((c) => ids.has(c.id));
}

function inputFor(settings: BatchSettings, base: GenerateBase, clips: ClipSource[]): GenerateInput {
  const D = Math.max(0.5, settings.segment.end - settings.segment.start);
  return {
    songId: base.songId,
    audioUrl: base.audioUrl,
    segment: settings.segment,
    analysis: settings.analysis ?? emptyAnalysis(D),
    clips,
    generation: settings.generation,
    title: base.title ?? settings.songTitle,
    hints: base.hints,
    locale: base.locale,
  };
}

function sourcesWithClips(settings: BatchSettings): ClipSource[][] {
  const sets = settings.footage.map((s) => clipsForSource(settings, s)).filter((c) => c.length);
  return sets.length ? sets : [settings.clips];
}

// One set of `generation.count` versions per footage source, each cut only from that source's clips.
export function generateForSettings(settings: BatchSettings, base: GenerateBase, baseSeed: number): VideoSpec[] {
  const count = settings.generation.count || DEFAULT_GENERATION.count;
  return sourcesWithClips(settings).flatMap((clips, si) =>
    generateBatch(inputFor(settings, base, clips), count, (baseSeed + si * 104729) >>> 0),
  );
}

// "A fresh take of this version": new style, grade, framing and cuts from the same footage source.
// Pass the old spec to keep its footage source, hook and (possibly hand-fixed) lyrics.
export function regenerateOne(settings: BatchSettings, base: GenerateBase, seed: number, from?: VideoSpec): VideoSpec {
  const sets = sourcesWithClips(settings);
  let clips = sets[createRng(seed).int(0, sets.length)];
  if (from) {
    const ids = new Set(from.cuts.map((c) => c.clipId));
    let best = -1;
    for (const s of sets) {
      const overlap = s.filter((c) => ids.has(c.id)).length;
      if (overlap > best) {
        best = overlap;
        clips = s;
      }
    }
  }
  const input = inputFor(settings, base, clips);
  if (!from) return generateSpec(input, seed >>> 0);
  input.analysis = { ...input.analysis, lyrics: from.lyrics };
  // The new take always changes style, grade and framing when the settings leave room for it.
  const gen = settingsOf(settings.generation);
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
  const other = <T,>(list: T[], same: (x: T) => boolean) => {
    const rest = list.filter((x) => !same(x));
    return rng.pick(rest.length ? rest : list);
  };
  const fromKey = choiceKey(from.caption);
  const forced: ForcedLook = {
    hook: from.hook,
    caption: other(choicesOf(gen), (c) => choiceKey(c) === fromKey),
    grade: other<Grade>(gen.grades.length ? gen.grades : [base.hints?.grade ?? "none"], (g) => g === from.grade),
    format: other<FrameFormat>(gen.formats.length ? gen.formats : ["portrait"], (f) => f === from.format),
  };
  const spec = generateSpec(input, seed >>> 0, forced);
  return { ...spec, lyricsOn: from.lyricsOn, kept: from.kept };
}

// "10 cuts · steady · brat 1 · Photo"
export function describeSpec(spec: VideoSpec, locale: Locale = "en"): { cuts: number; pacing: string; style: string; format: string } {
  const m = engineMessages[locale] ?? engineMessages.en;
  const label = (spec.pacingLabel ?? "steady") as keyof typeof m.pacing;
  return {
    cuts: spec.cuts.length,
    pacing: m.pacing[label] ?? spec.pacingLabel ?? "",
    style: "preset" in spec.caption ? presetLabel(spec.caption) : m.describe.custom,
    format: m.formats[spec.format] ?? spec.format,
  };
}
