import type { ReactNode } from "react";
import { cx } from "../ui";

// Batch-page icons (24px grid, currentColor). Directional ones carry `flip` so callers can mirror them in RTL.
const P = {
  wall: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  one: <rect x="7" y="3" width="10" height="18" rx="2" />,
  toStart: (
    <>
      <path d="M6 5v14" />
      <path d="M18 5.5v13L9 12z" fill="currentColor" stroke="none" />
    </>
  ),
  toEnd: (
    <>
      <path d="M18 5v14" />
      <path d="M6 5.5v13L15 12z" fill="currentColor" stroke="none" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  pencil: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2.2 4.3 5 4.5" />,
  instagram: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  compare: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
      <path d="M12 2.5v19" />
    </>
  ),
  checkAll: <path d="M2.5 12.5L6.5 16.5 15 8M10 15.5l1 1L21.5 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  download: <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />,
  hook: (
    <>
      <path d="M4 6V4.5h10V6M9 4.5V16M7 16h4" />
      <path d="M18 11v8M14 15h8" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronLeft: <path d="M15 5l-7 7 7 7" />,
  chevronRight: <path d="M9 5l7 7-7 7" />,
  shuffle: <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />,
  fewerCuts: (
    <>
      <path d="M8 6v12M16 6v12" />
    </>
  ),
  moreCuts: <path d="M4 6v12M8 6v12M12 6v12M16 6v12M20 6v12" />,
  pin: <path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />,
  trash: <path d="M5 7h14M10 7V5h4v2m-7 0l1 12h8l1-12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  undo: <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="M15 14l5-5-5-5m5 5H10a6 6 0 0 0 0 12h3" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  play: <path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  volume: <path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12" />,
  mute: <path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4m0-4l-4 4" />,
  regen: <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5" />,
} satisfies Record<string, ReactNode>;

export type BatchIconName = keyof typeof P;

export function BIcon({ name, className, flip }: { name: BatchIconName; className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cx("h-4 w-4 shrink-0", flip && "rtl:-scale-x-100", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {P[name]}
    </svg>
  );
}
