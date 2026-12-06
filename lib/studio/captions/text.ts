// Script detection, word-level bidi ordering, grapheme splitting and case for caption text.
import type { CaseMode } from "@/lib/studio/types";

const RTL_CHAR = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0780-\u07BF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const RTL_ALL = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0780-\u07BF\uFB1D-\uFDFF\uFE70-\uFEFF]/g;
const LTR_CHAR = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF]/;
const LTR_ALL = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF]/g;
const DIGIT = /[0-9\u0660-\u0669]/;

export function isRtlText(s: string): boolean {
  return RTL_CHAR.test(s);
}

// Paragraph direction: Hebrew wins when it leads the line or makes up at least half its letters.
export function paragraphRtl(s: string): boolean {
  const rtl = s.match(RTL_ALL)?.length ?? 0;
  if (!rtl) return false;
  for (const ch of s) {
    if (RTL_CHAR.test(ch)) return true;
    if (LTR_CHAR.test(ch)) break;
  }
  return rtl >= (s.match(LTR_ALL)?.length ?? 0);
}

type Dir = "R" | "L" | "N";

export function wordDir(w: string): Dir {
  if (RTL_CHAR.test(w)) return "R";
  if (LTR_CHAR.test(w) || DIGIT.test(w)) return "L";
  return "N";
}

// Word indices in on-screen left→right order (UAX#9 at word granularity: runs of the opposite
// direction keep their own internal order, neutrals take their neighbours' or the paragraph's direction).
export function visualOrder(words: string[], rtl: boolean): number[] {
  const raw = words.map(wordDir);
  const para: Dir = rtl ? "R" : "L";
  const dirs = raw.map((d, i) => {
    if (d !== "N") return d;
    let prev: Dir | null = null;
    for (let j = i - 1; j >= 0 && !prev; j--) if (raw[j] !== "N") prev = raw[j];
    let next: Dir | null = null;
    for (let j = i + 1; j < raw.length && !next; j++) if (raw[j] !== "N") next = raw[j];
    return prev && prev === next ? prev : para;
  });
  const runs: { dir: Dir; idx: number[] }[] = [];
  dirs.forEach((d, i) => {
    const last = runs[runs.length - 1];
    if (last && last.dir === d) last.idx.push(i);
    else runs.push({ dir: d, idx: [i] });
  });
  const out: number[] = [];
  if (rtl) {
    for (let r = runs.length - 1; r >= 0; r--) out.push(...(runs[r].dir === "L" ? runs[r].idx : [...runs[r].idx].reverse()));
  } else {
    for (const run of runs) out.push(...(run.dir === "R" ? [...run.idx].reverse() : run.idx));
  }
  return out;
}

type Seg = { segment(s: string): Iterable<{ segment: string }> };
let segmenter: Seg | null | undefined;

// User-perceived characters; combining marks (niqqud, accents) stay with their base letter.
export function graphemes(s: string): string[] {
  if (segmenter === undefined) {
    const I = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => Seg }).Segmenter;
    segmenter = I ? new I(undefined, { granularity: "grapheme" }) : null;
  }
  if (segmenter) return Array.from(segmenter.segment(s), (x) => x.segment);
  return s.match(/\P{M}\p{M}*/gu) ?? [];
}

// Case only touches cased scripts; Hebrew passes through unchanged.
export function applyCase(s: string, mode: CaseMode): string {
  if (mode === "upper") return s.toLocaleUpperCase();
  if (mode === "lower") return s.toLocaleLowerCase();
  return s;
}
