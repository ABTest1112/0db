import type { LyricLine } from "@/lib/db/schema";
import type { ClipSource, Cut, VideoSpec } from "@/lib/studio/types";
import { lineFromWords } from "@/lib/studio/lyrics";

// Pure VideoSpec edits used by the editor. Nothing done by hand becomes a special case:
// every edit just returns a new spec that the shared renderer draws.

export const MIN_CUT = 0.2;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function duration(spec: VideoSpec) {
  return Math.max(0.1, spec.segment.end - spec.segment.start);
}

export function snapToBeat(spec: VideoSpec, t: number, px: number, pxPerSec: number): number {
  const beats = spec.beats ?? [];
  let best = t;
  let d = px / pxPerSec;
  for (const b of beats) {
    const dd = Math.abs(b - t);
    if (dd < d) {
      d = dd;
      best = b;
    }
  }
  return best;
}

export function moveBoundary(spec: VideoSpec, i: number, t: number): VideoSpec {
  const cuts = spec.cuts.slice();
  const a = cuts[i];
  const b = cuts[i + 1];
  if (!a || !b) return spec;
  const x = r3(Math.max(a.start + MIN_CUT, Math.min(b.end - MIN_CUT, t)));
  cuts[i] = { ...a, end: x };
  cuts[i + 1] = { ...b, start: x };
  return { ...spec, cuts };
}

export function setCut(spec: VideoSpec, i: number, patch: Partial<Cut>, clip?: ClipSource): VideoSpec {
  const cuts = spec.cuts.slice();
  cuts[i] = { ...cuts[i], ...patch };
  const clips = spec.clips ?? [];
  const nextClips = clip && !clips.some((c) => c.id === clip.id) ? [...clips, clip] : clips;
  return { ...spec, cuts, clips: pruneClips(cuts, nextClips, spec.framing === "split") };
}

function pruneClips(cuts: Cut[], clips: ClipSource[], keepPartner: boolean): ClipSource[] {
  const used = new Set(cuts.map((c) => c.clipId));
  const kept = clips.filter((c) => used.has(c.id));
  if (keepPartner && kept.length < 2) {
    const extra = clips.find((c) => !used.has(c.id));
    if (extra) kept.push(extra);
  }
  return kept;
}

export function splitCut(spec: VideoSpec, i: number, t: number): VideoSpec {
  const c = spec.cuts[i];
  if (!c || t - c.start < MIN_CUT || c.end - t < MIN_CUT) return spec;
  const cuts = spec.cuts.slice();
  cuts.splice(i, 1, { ...c, end: r3(t) }, { ...c, start: r3(t), clipOffset: r3(c.clipOffset + (t - c.start)) });
  return { ...spec, cuts };
}

export function deleteCut(spec: VideoSpec, i: number): VideoSpec {
  if (spec.cuts.length < 2) return spec;
  const cuts = spec.cuts.slice();
  const [gone] = cuts.splice(i, 1);
  if (i > 0) cuts[i - 1] = { ...cuts[i - 1], end: gone.end };
  else cuts[0] = { ...cuts[0], start: gone.start };
  return { ...spec, cuts, clips: pruneClips(cuts, spec.clips ?? [], spec.framing === "split") };
}

export function cutAt(spec: VideoSpec, t: number) {
  return spec.cuts.findIndex((c) => t >= c.start && t < c.end);
}

function withLine(spec: VideoSpec, li: number, line: LyricLine | null): VideoSpec {
  const lyrics = spec.lyrics.slice();
  if (line && line.words.length) lyrics[li] = line;
  else lyrics.splice(li, 1);
  return { ...spec, lyrics };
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
    const next = withLine(spec, li, lineFromWords(words));
    return { spec: next, li, wi: words.indexOf(word) };
  }
  const lyrics = [...spec.lyrics, lineFromWords([word])].sort((a, b) => a.start - b.start);
  const nli = lyrics.findIndex((l) => l.words[0] === word);
  return { spec: { ...spec, lyrics }, li: nli, wi: 0 };
}

export function normalizeSpecLyrics(spec: VideoSpec): VideoSpec {
  const lyrics = spec.lyrics
    .map((l) => lineFromWords([...l.words].sort((a, b) => a.start - b.start)))
    .filter((l) => l.words.length)
    .sort((a, b) => a.start - b.start);
  return { ...spec, lyrics };
}
