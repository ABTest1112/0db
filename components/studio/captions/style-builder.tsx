"use client";
// STUB owned by the captions agent. "Make your own font" builder panel.
import type { CaptionStyleDef } from "@/lib/studio/types";

export type StyleBuilderProps = {
  initial: CaptionStyleDef;
  sampleText?: string;
  onChange?: (style: CaptionStyleDef) => void;
  onUse: (style: CaptionStyleDef) => void;
  onSave?: (style: CaptionStyleDef, name: string) => void | Promise<void>;
  onCancel: () => void;
};

export function StyleBuilder({ initial, onUse, onCancel }: StyleBuilderProps) {
  return (
    <div>
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="button" onClick={() => onUse(initial)}>Use in this video</button>
    </div>
  );
}

export function LyricColorSwatches({ value, onChange }: { value: string | null; onChange: (c: string | null) => void }) {
  return (
    <div>
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)}>A</button>
    </div>
  );
}
