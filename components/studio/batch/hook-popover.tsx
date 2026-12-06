"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HookEditor } from "../hooks-ui/hook-editor";

// Hook editor anchored under the top of a tile (where the hook sits on the video).
export function HookPopover({
  anchor,
  label,
  value,
  onChange,
  onRemove,
  onDone,
  applyAll,
  onApplyAllChange,
}: {
  anchor: HTMLElement;
  label: string;
  value: string;
  onChange: (text: string) => void;
  onRemove: () => void;
  onDone: () => void;
  applyAll: boolean;
  onApplyAllChange: (v: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    let raf = 0;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const width = Math.min(340, window.innerWidth - 16);
      const h = ref.current?.offsetHeight ?? 360;
      let top = r.top + Math.min(r.height * 0.16, 90);
      if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8);
      const left = Math.min(window.innerWidth - width - 8, Math.max(8, r.left + r.width / 2 - width / 2));
      setPos((p) => (p && p.top === top && p.left === left && p.width === width ? p : { top, left, width }));
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.contains(t)) return;
      // Clicks inside another dialog (the ideas library) don't count as outside.
      if ((t as Element).closest?.("[role=dialog]")) return;
      done.current();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [anchor]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onDone();
        }
      }}
      className="fixed z-[55] rounded-[20px] border border-line/50 bg-card p-4 shadow-2xl"
      style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { visibility: "hidden" }}
    >
      <HookEditor
        value={value}
        onChange={onChange}
        onRemove={onRemove}
        onDone={onDone}
        applyAll={applyAll}
        onApplyAllChange={onApplyAllChange}
      />
    </div>,
    document.body,
  );
}
