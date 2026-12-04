"use client";
// STUB owned by the render-engine agent. Phone UI overlay for "PREVIEW AS" (TikTok / Instagram Reels / none).
export type PreviewAs = "none" | "tiktok" | "instagram";

export function PhoneOverlay({ kind }: { kind: PreviewAs; compact?: boolean }) {
  if (kind === "none") return null;
  return <div className="pointer-events-none absolute inset-0" />;
}
