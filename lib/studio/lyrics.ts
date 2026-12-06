import type { LyricLine, LyricWord } from "@/lib/db/schema";

export const MAX_WORDS_PER_LINE = 6;

export type TimedWord = { text: string; start: number; end: number };
export type TimedSegment = { start: number; end: number; text: string };

// Never changes case or script: Hebrew (incl. ״ ׳ geresh/gershayim), Arabic and CJK text pass through untouched.
function clean(text: string) {
  return text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/\s+/g, " ").trim();
}

const PUNCT_ONLY = /^[\p{P}\p{S}]+$/u;
const SENTENCE_END = /[.!?…׃؟。！？]$/;

export function lineFromWords(words: LyricWord[]): LyricLine {
  return {
    text: words.map((w) => w.text).join(" "),
    start: words[0]?.start ?? 0,
    end: words[words.length - 1]?.end ?? 0,
    words,
  };
}

function chunk(words: LyricWord[], out: LyricLine[]) {
  let cur: LyricWord[] = [];
  for (const w of words) {
    const prev = cur[cur.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    const sentenceEnd = prev && SENTENCE_END.test(prev.text);
    if (cur.length && (cur.length >= MAX_WORDS_PER_LINE || gap > 0.6 || (sentenceEnd && cur.length >= 2))) {
      out.push(lineFromWords(cur));
      cur = [];
    }
    cur.push(w);
  }
  if (cur.length) out.push(lineFromWords(cur));
}

// Group word timestamps into short caption lines, respecting segment boundaries when available.
export function groupWords(words: TimedWord[], segments: TimedSegment[] = []): LyricLine[] {
  const ws: LyricWord[] = [];
  for (const w of words) {
    const text = clean(w.text);
    if (!text) continue;
    const prev = ws[ws.length - 1];
    // Stray punctuation tokens (",", "״", "-") belong to the word before them.
    if (prev && PUNCT_ONLY.test(text) && w.start - prev.end < 0.4) {
      prev.text += text;
      prev.end = Math.max(prev.end, w.end);
      continue;
    }
    ws.push({ text, start: Math.max(0, w.start), end: Math.max(w.start, w.end) });
  }
  const lines: LyricLine[] = [];
  if (!ws.length) {
    for (const s of segments) {
      const text = clean(s.text);
      if (!text) continue;
      lines.push(...distributeLine(text, s.start, s.end));
    }
    return lines;
  }
  if (!segments.length) {
    chunk(ws, lines);
    return lines;
  }
  let i = 0;
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const isLast = s === segments.length - 1;
    const group: LyricWord[] = [];
    while (i < ws.length && (isLast || ws[i].start < seg.end - 0.01)) group.push(ws[i++]);
    chunk(group, lines);
  }
  if (i < ws.length) chunk(ws.slice(i), lines);
  return lines;
}

// Evenly distribute a line's words over [start, end], weighted by word length.
export function distributeLine(text: string, start: number, end: number): LyricLine[] {
  const tokens = clean(text).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  const weights = tokens.map((t) => 0.6 + t.length);
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(0.2, end - start);
  let t = start;
  const words: LyricWord[] = tokens.map((tok, k) => {
    const d = (span * weights[k]) / total;
    const w = { text: tok, start: round(t), end: round(t + d * 0.92) };
    t += d;
    return w;
  });
  const out: LyricLine[] = [];
  for (let k = 0; k < words.length; k += MAX_WORDS_PER_LINE) out.push(lineFromWords(words.slice(k, k + MAX_WORDS_PER_LINE)));
  return out;
}

function round(x: number) {
  return Math.round(x * 1000) / 1000;
}

// Spread pasted lyrics over a region using the vocal energy and the beat grid.
export function autoTimeLyrics(
  text: string,
  region: { start: number; end: number },
  beats: number[],
  energy?: { values: ArrayLike<number>; rate: number },
): LyricLine[] {
  const rawLines = text
    .split(/\r?\n/)
    .map(clean)
    .filter(Boolean)
    .flatMap((l) => {
      const toks = l.split(" ");
      const parts: string[] = [];
      for (let k = 0; k < toks.length; k += MAX_WORDS_PER_LINE) parts.push(toks.slice(k, k + MAX_WORDS_PER_LINE).join(" "));
      return parts;
    });
  if (!rawLines.length) return [];

  // Find where the region actually has sound, so lyrics don't start in silence.
  let s = region.start + 0.15;
  let e = region.end - 0.15;
  if (energy && energy.values.length) {
    const at = (t: number) => energy.values[Math.min(energy.values.length - 1, Math.max(0, Math.floor(t * energy.rate)))] ?? 0;
    while (s < e - 2 && at(s) < 0.2) s += 0.1;
    while (e > s + 2 && at(e) < 0.2) e -= 0.1;
  }
  const counts = rawLines.map((l) => l.split(" ").length + 1);
  const total = counts.reduce((a, b) => a + b, 0);
  const snap = (t: number) => {
    let best = t;
    let d = Infinity;
    for (const b of beats) {
      if (b < region.start || b > region.end) continue;
      const dd = Math.abs(b - t);
      if (dd < d) {
        d = dd;
        best = b;
      }
    }
    return d < 0.35 ? best : t;
  };
  const out: LyricLine[] = [];
  let t = s;
  rawLines.forEach((line, k) => {
    const dur = ((e - s) * counts[k]) / total;
    const ls = k === 0 ? t : snap(t);
    const le = Math.max(ls + 0.3, t + dur - 0.08);
    out.push(...distributeLine(line, ls, Math.min(le, region.end)));
    t += dur;
  });
  return out;
}

// Lines overlapping [start,end] shifted to be relative to `start`.
export function sliceLyrics(lines: LyricLine[], start: number, end: number): LyricLine[] {
  const out: LyricLine[] = [];
  for (const line of lines) {
    const words = line.words
      .filter((w) => w.end > start && w.start < end)
      .map((w) => ({ text: w.text, start: round(Math.max(0, w.start - start)), end: round(Math.min(end, w.end) - start) }));
    if (words.length) out.push(lineFromWords(words));
  }
  return out;
}

export function shiftLyrics(lines: LyricLine[], offset: number): LyricLine[] {
  return lines.map((l) => ({
    text: l.text,
    start: round(l.start + offset),
    end: round(l.end + offset),
    words: l.words.map((w) => ({ text: w.text, start: round(w.start + offset), end: round(w.end + offset) })),
  }));
}

export function lyricsToText(lines: LyricLine[]): string {
  return lines.map((l) => l.words.map((w) => w.text).join(" ")).join("\n");
}

// Recompute line text/bounds after words were edited, dropping empty lines.
export function normalizeLines(lines: LyricLine[]): LyricLine[] {
  return lines
    .map((l) => lineFromWords([...l.words].filter((w) => w.text.trim()).sort((a, b) => a.start - b.start)))
    .filter((l) => l.words.length)
    .sort((a, b) => a.start - b.start);
}
