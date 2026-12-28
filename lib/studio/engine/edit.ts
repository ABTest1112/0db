import type { LyricLine } from "@/lib/db/schema";
import type { ClipSource, Cut, CutFx, VideoSpec } from "@/lib/studio/types";
import { lineFromWords, normalizeLines } from "@/lib/studio/lyrics";
import { createRng, type Rng } from "@/lib/studio/prng";
import { CUT_FX } from "./looks-meta";

// Pure VideoSpec edits. Every edit returns a new spec that the shared renderer draws.

export const MIN_CUT = 0.2;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;
const RTL = /[\u0590-\u05FF\u0600-\u06FF]/;

export function duration(spec: VideoSpec) {
  return Math.max(0.1, spec.segment.end - spec.segment.start);
}

export type SnapMode = "off" | "cuts" | "beats";

// Snap a time to the nearest beat (or cut boundary) within `px` screen pixels.
export function snapToBeat(spec: VideoSpec, t: number, px: number, pxPerSec: number, mode: SnapMode = "beats"): number {
  if (mode === "off" || pxPerSec <= 0) return t;
  const points = mode === "cuts" ? spec.cuts.slice(1).map((c) => c.start) : (spec.beats ?? []);
  let best = t;
  let d = px / pxPerSec;
  for (const b of points) {
    const dd = Math.abs(b - t);
    if (dd < d) {
      d = dd;
      best = b;
    }
  }
  return best;
}

function pruneClips(cuts: Cut[], clips: ClipSource[]): ClipSource[] {
  const used = new Set(cuts.map((c) => c.clipId));
  return clips.filter((c) => used.has(c.id));
}

function withClip(clips: ClipSource[], clip?: ClipSource) {
  return clip && !clips.some((c) => c.id === clip.id) ? [...clips, clip] : clips;
}

export function cutAt(spec: VideoSpec, t: number): number {
  const i = spec.cuts.findIndex((c) => t >= c.start && t < c.end);
  return i >= 0 ? i : t >= (spec.cuts[spec.cuts.length - 1]?.end ?? 0) ? spec.cuts.length - 1 : -1;
}

export function moveBoundary(spec: VideoSpec, i: number, t: number): VideoSpec {
  const a = spec.cuts[i];
  const b = spec.cuts[i + 1];
  if (!a || !b) return spec;
  const x = r3(Math.max(a.start + MIN_CUT, Math.min(b.end - MIN_CUT, t)));
  const cuts = spec.cuts.slice();
  cuts[i] = { ...a, end: x };
  // The next scene keeps showing the same footage moment at the same song time.
  cuts[i + 1] = { ...b, start: x, clipOffset: r2(Math.max(0, b.clipOffset + (x - b.start))) };
  return { ...spec, cuts };
}

export function setCut(spec: VideoSpec, i: number, patch: Partial<Cut>, clip?: ClipSource): VideoSpec {
  if (!spec.cuts[i]) return spec;
  const cuts = spec.cuts.slice();
  cuts[i] = { ...cuts[i], ...patch };
  return { ...spec, cuts, clips: pruneClips(cuts, withClip(spec.clips ?? [], clip)) };
}

export function splitCut(spec: VideoSpec, i: number, t: number): VideoSpec {
  const c = spec.cuts[i];
  if (!c || t - c.start < MIN_CUT || c.end - t < MIN_CUT) return spec;
  const cuts = spec.cuts.slice();
  cuts.splice(i, 1, { ...c, end: r3(t) }, { ...c, start: r3(t), clipOffset: r2(c.clipOffset + (t - c.start)), fx: null });
  return { ...spec, cuts };
}

export function addCutAt(spec: VideoSpec, t: number): VideoSpec {
  const i = cutAt(spec, t);
  return i < 0 ? spec : splitCut(spec, i, t);
}

export function deleteCut(spec: VideoSpec, i: number): VideoSpec {
  if (spec.cuts.length < 2 || !spec.cuts[i]) return spec;
  const cuts = spec.cuts.slice();
  const [gone] = cuts.splice(i, 1);
  if (i > 0) cuts[i - 1] = { ...cuts[i - 1], end: gone.end };
  else cuts[0] = { ...cuts[0], start: gone.start, clipOffset: r2(Math.max(0, cuts[0].clipOffset - (cuts[0].start - gone.start))) };
  return { ...spec, cuts, clips: pruneClips(cuts, spec.clips ?? []) };
}

// Drag to reorder: footage moves between the time slots; the slots (and their cut FX) stay on the beat.
export function reorderCut(spec: VideoSpec, from: number, to: number): VideoSpec {
  const n = spec.cuts.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return spec;
  const footage = spec.cuts.map((c) => ({ clipId: c.clipId, clipOffset: c.clipOffset }));
  const [moved] = footage.splice(from, 1);
  footage.splice(to, 0, moved);
  return { ...spec, cuts: spec.cuts.map((c, i) => ({ ...c, ...footage[i] })) };
}

function offsetFor(clip: ClipSource | undefined, len: number, rng: Rng) {
  if (!clip || clip.id.startsWith("proc:") || clip.url.startsWith("proc:")) return r2(rng.range(0, 300));
  const d = clip.durationSec || 0;
  return d > 0 ? r2(rng.next() * Math.max(0, d - len - 0.05)) : 0;
}

// New footage for one scene. `pool` (e.g. the batch's clips) widens the choice beyond the spec's own clips.
export function shuffleCut(spec: VideoSpec, i: number, seed: number, pool?: ClipSource[]): VideoSpec {
  const c = spec.cuts[i];
  if (!c) return spec;
  const rng = createRng(seed);
  const all = withPool(spec.clips ?? [], pool);
  const avoid = new Set([c.clipId, spec.cuts[i - 1]?.clipId, spec.cuts[i + 1]?.clipId]);
  const options = all.filter((x) => !avoid.has(x.id));
  const pick = options.length ? rng.pick(options) : all.length ? rng.pick(all) : undefined;
  if (!pick) return spec;
  return setCut(spec, i, { clipId: pick.id, clipOffset: offsetFor(pick, c.end - c.start, rng) }, pick);
}

function withPool(clips: ClipSource[], pool?: ClipSource[]) {
  if (!pool?.length) return clips;
  const ids = new Set(clips.map((c) => c.id));
  return [...clips, ...pool.filter((c) => !ids.has(c.id))];
}

// Re-deal footage for every scene, keeping the cut timings.
export function shuffleAll(spec: VideoSpec, seed: number, pool?: ClipSource[]): VideoSpec {
  const all = withPool(spec.clips ?? [], pool);
  if (!all.length) return spec;
  const rng = createRng(seed);
  const order = rng.shuffle(all);
  let k = rng.int(0, order.length);
  let prev = "";
  const cuts = spec.cuts.map((c) => {
    let clip = order[k % order.length];
    if (clip.id === prev && order.length > 1) clip = order[++k % order.length];
    k++;
    prev = clip.id;
    return { ...c, clipId: clip.id, clipOffset: offsetFor(clip, c.end - c.start, rng) };
  });
  return { ...spec, cuts, clips: pruneClips(cuts, all) };
}

// "Hover it to pick its start": which moment of the clip the scene opens on.
export function setClipStart(spec: VideoSpec, i: number, offset: number): VideoSpec {
  const c = spec.cuts[i];
  if (!c) return spec;
  const clip = spec.clips.find((x) => x.id === c.clipId);
  const max = clip?.durationSec ? Math.max(0, clip.durationSec - 0.05) : 100000;
  return setCut(spec, i, { clipOffset: r2(Math.max(0, Math.min(max, offset))) });
}

export function setCutFx(spec: VideoSpec, i: number, fx: CutFx | null): VideoSpec {
  return setCut(spec, i, { fx });
}

// "Randomize drops a random effect on every cut."
export function randomizeFx(spec: VideoSpec, seed: number): VideoSpec {
  const rng = createRng(seed);
  let prev: CutFx | null = null;
  const cuts = spec.cuts.map((c, i) => {
    if (i === 0) return { ...c, fx: c.fx ?? null };
    let fx = rng.pick(CUT_FX);
    if (fx === prev) fx = rng.pick(CUT_FX);
    prev = fx;
    return { ...c, fx };
  });
  return { ...spec, cuts };
}

export function clearFx(spec: VideoSpec): VideoSpec {
  return { ...spec, cuts: spec.cuts.map((c) => ({ ...c, fx: null })) };
}

// ---------- lyrics ----------

function withLine(spec: VideoSpec, li: number, line: LyricLine | null): VideoSpec {
  const lyrics = spec.lyrics.slice();
  if (line && line.words.length) lyrics[li] = line;
  else lyrics.splice(li, 1);
  return { ...spec, lyrics, rtl: lyrics.some((l) => RTL.test(l.text)) };
}

export function updateWord(spec: VideoSpec, li: number, wi: number, patch: { text?: string; start?: number; end?: number }): VideoSpec {
  const line = spec.lyrics[li];
  if (!line?.words[wi]) return spec;
  const D = duration(spec);
  const words = line.words.slice();
  const w = { ...words[wi], ...patch };
  w.start = r3(Math.max(0, Math.min(D - 0.05, w.start)));
  w.end = r3(Math.max(w.start + 0.05, Math.min(D, w.end)));
  if (patch.text !== undefined && !patch.text.trim()) words.splice(wi, 1);
  else words[wi] = { ...w, text: (patch.text ?? w.text).trim() };
  return withLine(spec, li, words.length ? lineFromWords(words) : null);
}

export function moveWord(spec: VideoSpec, li: number, wi: number, start: number): VideoSpec {
  const w = spec.lyrics[li]?.words[wi];
  if (!w) return spec;
  const len = w.end - w.start;
  const s = Math.max(0, Math.min(duration(spec) - len, start));
  return updateWord(spec, li, wi, { start: s, end: s + len });
}

export function deleteWord(spec: VideoSpec, li: number, wi: number): VideoSpec {
  return updateWord(spec, li, wi, { text: "" });
}

export function addWord(spec: VideoSpec, t: number, text = "word"): { spec: VideoSpec; li: number; wi: number } {
  const D = duration(spec);
  const start = r3(Math.max(0, Math.min(D - 0.3, t)));
  const word = { text, start, end: r3(Math.min(D, start + 0.35)) };
  const li = spec.lyrics.findIndex((l) => t >= l.start - 0.3 && t <= l.end + 0.3 && l.words.length < 8);
  if (li >= 0) {
    const words = [...spec.lyrics[li].words, word].sort((a, b) => a.start - b.start);
    return { spec: withLine(spec, li, lineFromWords(words)), li, wi: words.indexOf(word) };
  }
  const lyrics = [...spec.lyrics, lineFromWords([word])].sort((a, b) => a.start - b.start);
  return { spec: { ...spec, lyrics, rtl: spec.rtl || RTL.test(text) }, li: lyrics.findIndex((l) => l.words[0] === word), wi: 0 };
}

export function normalizeSpecLyrics(spec: VideoSpec): VideoSpec {
  return { ...spec, lyrics: normalizeLines(spec.lyrics) };
}

// Replace a version's words with segment-relative lines (e.g. after "Fix lyrics").
export function applyLyricsToSpec(spec: VideoSpec, lines: LyricLine[]): VideoSpec {
  const D = duration(spec);
  const clipped = lines
    .map((l) => ({
      ...l,
      words: l.words
        .filter((w) => w.end > 0 && w.start < D)
        .map((w) => ({ text: w.text, start: r3(Math.max(0, w.start)), end: r3(Math.min(D, w.end)) })),
    }))
    .filter((l) => l.words.length);
  const lyrics = normalizeLines(clipped);
  return { ...spec, lyrics, rtl: lyrics.some((l) => RTL.test(l.text)) };
}
