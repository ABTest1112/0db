"use client";
// STUB owned by the captions agent. Live mini preview tile of a lyric style.
import type { CaptionChoice } from "@/lib/studio/types";
import { presetLabel } from "@/lib/studio/captions/presets";

export function PresetTile({
  choice,
  selected,
  onClick,
}: {
  choice: CaptionChoice;
  selected?: boolean;
  onClick?: () => void;
  size?: "sm" | "md";
  sampleText?: string;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="rounded-xl bg-black px-3 py-4 text-white">
      {presetLabel(choice)}
    </button>
  );
}
