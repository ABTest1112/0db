"use client";
// STUB owned by the batch agent. Shared by the batch page and the full editor.
import type { LyricLine } from "@/lib/db/schema";

export type EditLyricsDrawerProps = {
  open: boolean;
  onClose: () => void;
  songLyrics: LyricLine[]; // song-absolute times
  segment: { start: number; end: number };
  onSave: (songLyrics: LyricLine[]) => void | Promise<void>;
  audioBuffer?: AudioBuffer | null;
  language?: string;
};

export function EditLyricsDrawer({ open, onClose }: EditLyricsDrawerProps) {
  if (!open) return null;
  return (
    <aside>
      <button type="button" onClick={onClose}>✕</button>
    </aside>
  );
}
