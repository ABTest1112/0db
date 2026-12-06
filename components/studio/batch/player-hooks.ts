"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import type { SegmentPlayer } from "@/lib/studio/engine/player";

export function usePlayerState(player: SegmentPlayer | null) {
  const sub = useCallback((cb: () => void) => (player ? player.subscribe(cb) : () => {}), [player]);
  const playing = useSyncExternalStore(sub, () => !!player?.playing, () => false);
  const muted = useSyncExternalStore(sub, () => !!player?.muted, () => false);
  return { playing, muted };
}

// Writes the player clock into an element every frame without re-rendering React.
export function useClockText(player: SegmentPlayer | null, ref: RefObject<HTMLElement | null>, format: (t: number) => string) {
  const fmtRef = useRef(format);
  useEffect(() => {
    fmtRef.current = format;
  });
  useEffect(() => {
    if (!player) return;
    let raf = 0;
    let last = "";
    const loop = () => {
      const s = fmtRef.current(player.time());
      if (s !== last && ref.current) {
        last = s;
        ref.current.textContent = s;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [player, ref]);
}

export function clock(sec: number) {
  const s = Math.max(0, sec);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

const CLIP_COLORS = ["#f5b700", "#3b82f6", "#ef4f86", "#22b07d", "#8b5cf6", "#f97316", "#06b6d4", "#84cc16", "#e11d48", "#6366f1", "#14b8a6", "#d946ef"];

// Stable colour per clip, used for scene borders.
export function clipColor(order: string[], id: string) {
  let i = order.indexOf(id);
  if (i < 0) {
    i = 0;
    for (let k = 0; k < id.length; k++) i = (i * 31 + id.charCodeAt(k)) >>> 0;
  }
  return CLIP_COLORS[i % CLIP_COLORS.length];
}

export function isTypingTarget(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}
