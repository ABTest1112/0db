import type { ClipSource, CutFx, VideoSpec } from "@/lib/studio/types";
import {
  addCutAt,
  addWord,
  clearFx,
  cutAt,
  deleteCut,
  deleteWord,
  moveBoundary,
  moveWord,
  randomizeFx,
  reorderCut,
  setClipStart,
  setCut,
  setCutFx,
  shuffleAll,
  shuffleCut,
  snapToBeat,
  splitCut,
  updateWord,
  type SnapMode,
} from "@/lib/studio/engine/edit";
import { randomSeed } from "@/lib/studio/prng";

// Editor-facing spec edits. Engine edits are re-exported so the editor depends on one module.
export {
  addCutAt,
  addWord,
  clearFx,
  cutAt,
  deleteCut,
  deleteWord,
  moveBoundary,
  moveWord,
  randomizeFx,
  reorderCut,
  setClipStart,
  setCut,
  setCutFx,
  shuffleAll,
  shuffleCut,
  snapToBeat,
  splitCut,
  updateWord,
  randomSeed,
};
export type { SnapMode };

export const FX: { id: CutFx; letter: string }[] = [
  { id: "flash", letter: "F" },
  { id: "punch", letter: "P" },
  { id: "shake", letter: "S" },
  { id: "zoom", letter: "Z" },
  { id: "glow", letter: "G" },
  { id: "blur", letter: "B" },
  { id: "glitch", letter: "!" },
  { id: "dolly", letter: "D" },
];
export const fxLetter = (fx: CutFx) => FX.find((f) => f.id === fx)?.letter ?? "•";

// Drag payload types (HTML5 drag and drop between the footage list / FX chips and the timeline).
export const DND_CLIP = "application/x-0db-clip";
export const DND_FX = "application/x-0db-fx";
export const DND_SCENE = "application/x-0db-scene";

const CLIP_COLORS = [
  "#f5b700", "#3b82f6", "#ef4f86", "#22b07d", "#8b5cf6", "#f97316", "#06b6d4", "#84cc16",
  "#e11d48", "#6366f1", "#14b8a6", "#d946ef", "#eab308", "#0ea5e9", "#f43f5e", "#10b981",
];

export function clipColor(pool: ClipSource[], id: string) {
  const i = pool.findIndex((c) => c.id === id);
  let h = 0;
  if (i < 0) for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
  return CLIP_COLORS[(i < 0 ? h : i) % CLIP_COLORS.length];
}

export function clipLabel(clip: ClipSource | undefined, index: number, fallback: string) {
  return clip?.name?.trim() || fallback.replace("{n}", String(index + 1));
}

// "0:08" or with hundredths "0:08.25".
export function fmtClock(sec: number, hundredths = false) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  if (!hundredths) return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const cs = Math.floor(s * 100 + 1e-6) % 6000;
  return `${m}:${String(Math.floor(cs / 100)).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

// Ruler labels: "0:01.0" for in-between seconds, "0:20" on the last tick.
export function rulerLabel(sec: number, last: boolean) {
  if (last) return fmtClock(sec);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

export const specLength = (spec: VideoSpec) => Math.max(0.1, spec.segment.end - spec.segment.start);

export function withClips(spec: VideoSpec, clips: ClipSource[]): VideoSpec {
  const have = new Set(spec.clips.map((c) => c.id));
  const add = clips.filter((c) => !have.has(c.id));
  return add.length ? { ...spec, clips: [...spec.clips, ...add] } : spec;
}

// Put a different clip on scene i (↑/↓ cycle through the footage pool).
export function cycleFootage(spec: VideoSpec, i: number, pool: ClipSource[], dir: 1 | -1): VideoSpec {
  const cut = spec.cuts[i];
  if (!cut || pool.length < 2) return spec;
  const at = pool.findIndex((c) => c.id === cut.clipId);
  const clip = pool[(at + dir + pool.length) % pool.length];
  return placeClip(spec, i, clip);
}

export function placeClip(spec: VideoSpec, i: number, clip: ClipSource): VideoSpec {
  const cut = spec.cuts[i];
  if (!cut) return spec;
  const len = cut.end - cut.start;
  const offset = clip.durationSec > len ? Math.min(cut.clipOffset, Math.max(0, clip.durationSec - len)) : 0;
  return setCut(withClips(spec, [clip]), i, { clipId: clip.id, clipOffset: offset }, clip);
}

// Removes a clip from the video; scenes that used it get other footage from the pool.
export function removeClip(spec: VideoSpec, clipId: string, pool: ClipSource[]): VideoSpec {
  const rest = pool.filter((c) => c.id !== clipId);
  if (!rest.length) return spec;
  let next = spec;
  let k = 0;
  next.cuts.forEach((c, i) => {
    if (c.clipId !== clipId) return;
    const prev = i > 0 ? next.cuts[i - 1].clipId : null;
    let pick = rest[(i + k) % rest.length];
    if (pick.id === prev && rest.length > 1) pick = rest[(i + ++k) % rest.length];
    next = placeClip(next, i, pick);
  });
  return { ...next, clips: next.clips.filter((c) => c.id !== clipId) };
}

// Trim: every scene using this clip starts from `offset` (continuing on for consecutive uses).
export function setOffsetForClip(spec: VideoSpec, clipId: string, offset: number): VideoSpec {
  let next = spec;
  spec.cuts.forEach((c, i) => {
    if (c.clipId === clipId) next = setClipStart(next, i, offset);
  });
  return next;
}

export function isRtlText(s: string) {
  return /[\u0590-\u05FF\u0600-\u06FF]/.test(s);
}
