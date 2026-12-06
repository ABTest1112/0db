"use client";

import type { ReactNode } from "react";
import { useDir, useMessages } from "@/lib/i18n/client";
import { cx } from "../ui";

// "PREVIEW AS": the app chrome a viewer sees, drawn over a 9:16 preview. Never part of the export.
// Everything is sized in em off a container-relative font size, so it scales with the tile.
export type PreviewAs = "none" | "tiktok" | "instagram";

const MARQUEE_CSS = `
@keyframes po-marquee-ltr { from { transform: translateX(0) } to { transform: translateX(-50%) } }
@keyframes po-marquee-rtl { from { transform: translateX(0) } to { transform: translateX(50%) } }
@keyframes po-spin { to { transform: rotate(360deg) } }
`;

function Svg({ children, className, fill = "none" }: { children: ReactNode; className?: string; fill?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cx("block", className)}
      fill={fill}
      stroke={fill === "none" ? "currentColor" : "none"}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const HEART =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

function StatusBar() {
  const m = useMessages("engine");
  // The OS status bar doesn't mirror, only the app does.
  return (
    <div dir="ltr" className="absolute inset-x-0 top-0 flex h-[2.6em] items-center justify-between px-[1.6em] pt-[0.4em]">
      <span className="text-[1.05em] font-semibold tracking-tight">{m.phone.time}</span>
      <span className="flex items-center gap-[0.35em]">
        <svg viewBox="0 0 18 12" className="h-[0.8em] w-auto" fill="currentColor" aria-hidden>
          <rect x="0" y="8" width="3" height="4" rx="0.8" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="0.8" />
          <rect x="10" y="3" width="3" height="9" rx="0.8" />
          <rect x="15" y="0" width="3" height="12" rx="0.8" />
        </svg>
        <svg viewBox="0 0 16 12" className="h-[0.8em] w-auto" fill="currentColor" aria-hidden>
          <path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.6 10.6 0 0 0 8 .4 10.6 10.6 0 0 0 .5 3.4l1.2 1.3A9 9 0 0 1 8 2.2z" />
          <path d="M8 5.6c1.5 0 2.9.6 4 1.6l1.2-1.3A7.4 7.4 0 0 0 8 3.8c-2 0-3.8.8-5.2 2.1L4 7.2c1.1-1 2.5-1.6 4-1.6z" />
          <path d="M8 9c.6 0 1.2.2 1.6.6L8 11.4 6.4 9.6c.4-.4 1-.6 1.6-.6z" />
        </svg>
        <svg viewBox="0 0 27 13" className="h-[0.85em] w-auto" aria-hidden>
          <rect x="0.5" y="0.5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity="0.45" />
          <rect x="2" y="2" width="20" height="9" rx="2" fill="currentColor" />
          <path d="M25 4.5v4c.8-.3 1.5-1.1 1.5-2s-.7-1.7-1.5-2z" fill="currentColor" opacity="0.45" />
        </svg>
      </span>
    </div>
  );
}

function Shade() {
  return (
    <>
      <div className="absolute inset-x-0 top-0 h-[16%] bg-gradient-to-b from-black/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-black/50 to-transparent" />
    </>
  );
}

function RailItem({ icon, label }: { icon: ReactNode; label?: string }) {
  return (
    <span className="flex flex-col items-center gap-[0.25em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
      {icon}
      {label && <span className="text-[0.85em] font-semibold leading-none">{label}</span>}
    </span>
  );
}

function Instagram({ compact }: { compact: boolean }) {
  const m = useMessages("engine");
  return (
    <>
      <Shade />
      <StatusBar />
      <div className="absolute inset-x-0 top-[2.9em] flex items-center justify-between px-[1.3em]">
        <span className="flex items-center gap-[0.6em]">
          <span className="text-[1.6em] font-bold tracking-tight">{m.phone.reels}</span>
          <span className="flex items-center gap-[0.15em] text-[1.15em] font-semibold opacity-90">
            {m.phone.friends}
            <Svg className="h-[0.9em] w-[0.9em]">
              <path d="M6 9l6 6 6-6" />
            </Svg>
          </span>
        </span>
        <Svg className="h-[1.7em] w-[1.7em]">
          <rect x="3" y="6.5" width="18" height="13.5" rx="4" />
          <circle cx="12" cy="13.2" r="3.6" />
          <path d="M8.5 6.5l1.4-2.5h4.2l1.4 2.5" />
        </Svg>
      </div>

      <div className={cx("absolute end-[0.9em] flex flex-col items-center gap-[1.3em]", compact ? "bottom-[5.2em]" : "bottom-[6.6em]")}>
        <RailItem icon={<Svg className="h-[2em] w-[2em]"><path d={HEART} /></Svg>} label={m.phone.likes} />
        <RailItem
          icon={
            <Svg className="h-[2em] w-[2em]">
              <path d="M20.66 16.6a9.5 9.5 0 1 0-3.5 3.6L21 21l-.34-4.4z" />
            </Svg>
          }
          label={m.phone.comments}
        />
        <RailItem
          icon={
            <Svg className="h-[1.9em] w-[1.9em] rtl:-scale-x-100">
              <path d="M22 3L9.2 10.9M22 3l-7.2 18-3.6-8.6L2 9.2 22 3z" />
            </Svg>
          }
          label={m.phone.shares}
        />
        <RailItem
          icon={
            <Svg className="h-[1.6em] w-[1.6em]" fill="currentColor">
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </Svg>
          }
        />
        <span className="block h-[1.9em] w-[1.9em] rounded-[0.45em] border-[0.15em] border-white bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#515bd4]" />
      </div>

      <div className={cx("absolute start-[1.1em] end-[5em] space-y-[0.55em]", compact ? "bottom-[1.2em]" : "bottom-[4.4em]")}>
        <div className="flex items-center gap-[0.55em]">
          <span className="block h-[2.1em] w-[2.1em] shrink-0 rounded-full border-[0.12em] border-white/80 bg-gradient-to-br from-zinc-300 to-zinc-500" />
          <span className="truncate text-[1.05em] font-semibold">{m.phone.username}</span>
          <svg viewBox="0 0 24 24" className="h-[1em] w-[1em] shrink-0" aria-hidden>
            <path
              d="M12 1.5l2.6 1.9 3.2-.2 1 3 2.7 1.8-1 3 1 3-2.7 1.8-1 3-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3L2.5 16l1-3-1-3 2.7-1.8 1-3 3.2.2z"
              fill="#3897f0"
            />
            <path d="M7.5 12.2l3 3 6-6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="shrink-0 rounded-[0.55em] border-[0.1em] border-white/80 px-[0.7em] py-[0.2em] text-[0.9em] font-semibold">
            {m.phone.follow}
          </span>
        </div>
        {!compact && <p className="truncate text-[0.95em] opacity-95">{m.phone.caption}</p>}
      </div>

      {!compact && (
        <div className="absolute inset-x-0 bottom-0 flex h-[3.4em] items-center gap-[0.7em] bg-black/80 px-[1em]">
          <span className="block h-[1.9em] w-[1.9em] shrink-0 rounded-full bg-gradient-to-br from-zinc-300 to-zinc-500" />
          <span className="flex h-[2.3em] flex-1 items-center rounded-full border-[0.08em] border-white/25 px-[1em] text-[0.95em] text-white/60">
            {m.phone.addComment}
          </span>
        </div>
      )}
    </>
  );
}

function TikTok({ compact, rtl }: { compact: boolean; rtl: boolean }) {
  const m = useMessages("engine");
  return (
    <>
      <Shade />
      <StatusBar />
      <div className="absolute inset-x-0 top-[2.9em] flex items-center justify-center px-[1.2em]">
        <span className="flex items-center gap-[0.9em] text-[1.15em] font-semibold">
          <span className="opacity-70">{m.phone.following}</span>
          <span className="h-[0.9em] w-[0.08em] bg-white/40" />
          <span className="relative">
            {m.phone.forYou}
            <span className="absolute inset-x-[30%] -bottom-[0.45em] h-[0.16em] rounded-full bg-white" />
          </span>
        </span>
        <Svg className="absolute end-[1.2em] h-[1.7em] w-[1.7em]">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5L21 21" />
        </Svg>
      </div>

      <div className="absolute bottom-[1.1em] end-[0.8em] flex flex-col items-center gap-[1.15em]">
        <span className="relative mb-[0.5em] block h-[2.9em] w-[2.9em] rounded-full border-[0.12em] border-white bg-gradient-to-br from-zinc-300 to-zinc-500">
          <span className="absolute -bottom-[0.6em] left-1/2 flex h-[1.25em] w-[1.25em] -translate-x-1/2 items-center justify-center rounded-full bg-[#fe2c55]">
            <svg viewBox="0 0 12 12" className="h-[0.75em] w-[0.75em]" aria-hidden>
              <path d="M6 2v8M2 6h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
        </span>
        <RailItem icon={<Svg className="h-[2.2em] w-[2.2em]" fill="currentColor"><path d={HEART} /></Svg>} label={m.phone.likes} />
        <RailItem
          icon={
            <svg viewBox="0 0 24 24" className="block h-[2.1em] w-[2.1em]" aria-hidden>
              <path
                d="M12 3C6.5 3 2 6.6 2 11c0 2.6 1.6 4.9 4 6.4V21l3.6-2.3c.8.2 1.6.3 2.4.3 5.5 0 10-3.6 10-8s-4.5-8-10-8z"
                fill="currentColor"
              />
              <circle cx="8" cy="11" r="1.2" fill="#222" />
              <circle cx="12" cy="11" r="1.2" fill="#222" />
              <circle cx="16" cy="11" r="1.2" fill="#222" />
            </svg>
          }
          label={m.phone.comments}
        />
        <RailItem
          icon={
            <Svg className="h-[1.95em] w-[1.95em]" fill="currentColor">
              <path d="M6 2.5h12a1.2 1.2 0 0 1 1.2 1.2v17.6L12 16.6l-7.2 4.7V3.7A1.2 1.2 0 0 1 6 2.5z" />
            </Svg>
          }
          label={m.phone.saves}
        />
        <RailItem
          icon={
            <Svg className="h-[2em] w-[2em] rtl:-scale-x-100" fill="currentColor">
              <path d="M13.5 4v4.2C7 8.7 3.7 13.2 2.8 20c2.6-3.6 6.1-5.2 10.7-5.2V19L22 11.5 13.5 4z" />
            </Svg>
          }
          label={m.phone.shares}
        />
        <span
          className="mt-[0.3em] flex h-[2.6em] w-[2.6em] items-center justify-center rounded-full bg-[conic-gradient(#2b2b2b,#4a4a4a,#2b2b2b,#4a4a4a,#2b2b2b)]"
          style={{ animation: "po-spin 5s linear infinite" }}
        >
          <span className="block h-[1.3em] w-[1.3em] rounded-full bg-gradient-to-br from-zinc-300 to-zinc-500" />
        </span>
      </div>

      <div className="absolute bottom-[1.3em] start-[1.1em] end-[5.2em] space-y-[0.45em]">
        <p className="truncate text-[1.1em] font-semibold">@{m.phone.username}</p>
        {!compact && <p className="truncate text-[0.95em] opacity-95">{m.phone.caption}</p>}
        <div className="flex items-center gap-[0.45em] text-[0.95em]">
          <svg viewBox="0 0 24 24" className="h-[1em] w-[1em] shrink-0" fill="currentColor" aria-hidden>
            <path d="M9 18.5a3 3 0 1 1-2-2.83V5l12-2.5v12.5a3 3 0 1 1-2-2.83V6.9L9 8.6v9.9z" />
          </svg>
          <span className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap">
            <span
              className="inline-block whitespace-nowrap"
              style={{ animation: `${rtl ? "po-marquee-rtl" : "po-marquee-ltr"} 7s linear infinite` }}
            >
              <span className="pe-[2.5em]">{m.phone.originalSound}</span>
              <span className="pe-[2.5em]">{m.phone.originalSound}</span>
            </span>
          </span>
        </div>
      </div>
    </>
  );
}

export function PhoneOverlay({ kind, compact = false }: { kind: PreviewAs; compact?: boolean }) {
  const dir = useDir();
  if (kind === "none") return null;
  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden text-white [container-type:size]" aria-hidden>
      <style href="phone-overlay-keyframes" precedence="default">
        {MARQUEE_CSS}
      </style>
      <div dir={dir} className="absolute inset-0 leading-tight" style={{ fontSize: compact ? "4.2cqw" : "3.5cqw" }}>
        {kind === "instagram" ? <Instagram compact={compact} /> : <TikTok compact={compact} rtl={dir === "rtl"} />}
      </div>
    </div>
  );
}
