"use client";

import { useRef } from "react";
import { useMessages } from "@/lib/i18n/client";
import type { VideoRef } from "@/lib/manager/types";
import { cx } from "./ui";

// Deterministic dark gradient per batch so posters are recognisable without a rendered thumbnail.
const GRADIENTS = [
  "from-[#1d1e24] via-[#2c2f3a] to-[#4a3f5c]",
  "from-[#16181d] via-[#24323a] to-[#2f5a5b]",
  "from-[#1b1b20] via-[#3a2a2a] to-[#6b3b2f]",
  "from-[#121317] via-[#252a3d] to-[#3b4a7a]",
  "from-[#18181b] via-[#2f2f33] to-[#575760]",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function VideoPoster({
  video,
  className,
  showText = true,
  dim,
}: {
  video: VideoRef;
  className?: string;
  showText?: boolean;
  dim?: boolean;
}) {
  const formats = useMessages("manager").poster.format;
  const ref = useRef<HTMLVideoElement>(null);
  const gradient = GRADIENTS[hash(video.batchId) % GRADIENTS.length];
  return (
    <div
      className={cx("relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-linear-to-br", gradient, className)}
      onMouseEnter={() => ref.current?.play().catch(() => {})}
      onMouseLeave={() => {
        if (ref.current) {
          ref.current.pause();
          ref.current.currentTime = 0.1;
        }
      }}
    >
      {video.exportUrl && (
        <video
          ref={ref}
          src={`${video.exportUrl}#t=0.1`}
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {dim && <div className="absolute inset-0 bg-white/40" />}
      {showText && video.format && (
        <span className="absolute start-1.5 top-1.5 rounded-full bg-black/55 px-1.5 text-[10px] font-medium text-white">
          {formats[video.format]}
        </span>
      )}
      {showText && (
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-2 pb-2 pt-6">
          <p className="truncate text-[11px] font-semibold leading-tight text-white">{video.title || video.songTitle}</p>
          <p className="truncate text-[10px] leading-tight text-white/70">
            {video.styleLabel ? `${video.batchName} · ${video.styleLabel}` : video.batchName}
          </p>
        </div>
      )}
    </div>
  );
}
