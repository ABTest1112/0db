"use client";
// STUB owned by the batch agent. Hook editor popover body + "Hook ideas" library modal; shared with the editor.

export type HookEditorProps = {
  value: string;
  onChange: (text: string) => void;
  onRemove: () => void;
  onDone: () => void;
  applyAll?: boolean;
  onApplyAllChange?: (v: boolean) => void;
};

export function HookEditor({ value, onChange, onDone }: HookEditorProps) {
  return (
    <div>
      <input value={value} maxLength={80} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={onDone}>Done</button>
    </div>
  );
}

export function HookIdeasModal({ open, onClose }: { open: boolean; onClose: () => void; onUse: (text: string) => void }) {
  if (!open) return null;
  return (
    <div role="dialog">
      <button type="button" onClick={onClose}>✕</button>
    </div>
  );
}
