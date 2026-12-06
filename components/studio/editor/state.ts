"use client";

import { createContext, useCallback, useContext, useMemo, useReducer } from "react";
import type { ClipSource, VideoSpec } from "@/lib/studio/types";
import type { StudioEnv } from "@/lib/studio/env";
import type { StudioBatch, StudioVideo } from "@/lib/studio/repo";
import type { SegmentPlayer } from "@/lib/studio/engine/player";
import type { AssetManager } from "@/lib/studio/engine/assets";
import type { Dictionary } from "@/lib/i18n/messages";

export type EditorMode = "simple" | "advanced";
export type VideoTab = "footage" | "frame" | "color" | "fx";
export type Selection = { type: "cut"; index: number } | { type: "marker"; index: number } | { type: "word"; li: number; wi: number } | null;

// ---------- Undo history ----------
const CAP = 200;

type History = { past: VideoSpec[]; present: VideoSpec; future: VideoSpec[]; base: VideoSpec | null };
type Action =
  | { type: "commit"; spec: VideoSpec }
  | { type: "live"; spec: VideoSpec }
  | { type: "end" }
  | { type: "undo" }
  | { type: "redo" };

function reducer(s: History, a: Action): History {
  switch (a.type) {
    case "commit": {
      const prev = s.base ?? s.present;
      if (a.spec === prev) return { ...s, present: a.spec, base: null };
      return { past: [...s.past, prev].slice(-CAP), present: a.spec, future: [], base: null };
    }
    case "live":
      return { ...s, base: s.base ?? s.present, present: a.spec };
    case "end":
      if (!s.base) return s;
      if (s.base === s.present) return { ...s, base: null };
      return { past: [...s.past, s.base].slice(-CAP), present: s.present, future: [], base: null };
    case "undo": {
      if (!s.past.length) return s;
      return { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future].slice(0, CAP), base: null };
    }
    case "redo": {
      if (!s.future.length) return s;
      return { past: [...s.past, s.present].slice(-CAP), present: s.future[0], future: s.future.slice(1), base: null };
    }
  }
}

// Single spec state: `commit` records an undo step, `live` updates during a gesture and `end` records it once.
export function useSpecHistory(initial: VideoSpec) {
  const [h, dispatch] = useReducer(reducer, initial, (spec): History => ({ past: [], present: spec, future: [], base: null }));
  const commit = useCallback((spec: VideoSpec) => dispatch({ type: "commit", spec }), []);
  const live = useCallback((spec: VideoSpec) => dispatch({ type: "live", spec }), []);
  const end = useCallback(() => dispatch({ type: "end" }), []);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);
  return useMemo(
    () => ({
      spec: h.present,
      inGesture: h.base !== null,
      canUndo: h.past.length > 0,
      canRedo: h.future.length > 0,
      commit,
      live,
      end,
      undo,
      redo,
    }),
    [h, commit, live, end, undo, redo],
  );
}

// ---------- Context ----------
export type EditorCtx = {
  env: StudioEnv;
  batch: StudioBatch;
  video: StudioVideo;
  m: Dictionary["editor"];
  spec: VideoSpec;
  commit: (s: VideoSpec) => void;
  live: (s: VideoSpec) => void;
  end: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  player: SegmentPlayer;
  assets: AssetManager;
  audio: AudioBuffer | null;
  peaks: { data: Float32Array; rate: number } | null;
  pool: ClipSource[];
  addToPool: (clips: ClipSource[]) => void;
  removeFromPool: (id: string) => void;
  selection: Selection;
  setSelection: (s: Selection) => void;
  mode: EditorMode;
  setMode: (m: EditorMode) => void;
  videoTab: VideoTab;
  setVideoTab: (t: VideoTab) => void;
  openLyrics: () => void;
  focusCuts: () => void;
};

export const EditorContext = createContext<EditorCtx | null>(null);

export function useEd(): EditorCtx {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEd must be used inside the editor");
  return ctx;
}
