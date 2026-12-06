"use client";

import { PhoneOverlay, type PreviewAs } from "./preview/phone-overlay";

// App chrome plus an optional dashed guide for where captions stay clear of it. Never rendered into exports.
export function SafeZoneOverlay({
  compact,
  kind = "tiktok",
  guide = false,
}: {
  title?: string;
  compact?: boolean;
  kind?: Exclude<PreviewAs, "none">;
  guide?: boolean;
}) {
  return (
    <>
      <PhoneOverlay kind={kind} compact={compact} />
      {guide && (
        <div className="pointer-events-none absolute bottom-[20%] end-[18%] start-[4%] top-[12%] rounded-[6%] border border-dashed border-white/40" />
      )}
    </>
  );
}
