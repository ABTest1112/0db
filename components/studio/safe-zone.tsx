// A TikTok-style UI overlay so previews show what the audience sees. Never rendered into exports.
export function SafeZoneOverlay({ title, compact }: { title?: string; compact?: boolean }) {
  const s = compact ? 0.75 : 1;
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white" style={{ fontSize: `${10 * s}px` }}>
      <div className="absolute inset-x-0 top-0 h-[9%] bg-gradient-to-b from-black/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-[22%] bg-gradient-to-t from-black/45 to-transparent" />
      <div className="absolute inset-x-0 top-[3%] flex justify-center gap-[8%] font-semibold opacity-90">
        <span className="opacity-60">Following</span>
        <span className="border-b-2 border-white pb-0.5">For You</span>
      </div>
      <div className="absolute bottom-[14%] right-[3%] flex flex-col items-center gap-[1.4em]">
        <span className="h-[3.2em] w-[3.2em] rounded-full border-2 border-white bg-white/30" />
        {["♥", "💬", "⤴"].map((g) => (
          <span key={g} className="flex flex-col items-center gap-0.5">
            <span className="text-[1.9em] leading-none drop-shadow">{g}</span>
            <span className="text-[0.85em] opacity-90">1.2K</span>
          </span>
        ))}
        <span className="h-[2.8em] w-[2.8em] animate-spin rounded-full border-[0.6em] border-neutral-800 bg-neutral-500 [animation-duration:4s]" />
      </div>
      <div className="absolute bottom-[4%] left-[4%] right-[22%] space-y-[0.4em]">
        <p className="text-[1.25em] font-semibold">@yourname</p>
        <p className="truncate opacity-90">new music out now ✦ #fyp</p>
        <p className="truncate opacity-90">♫ {title ?? "original sound"}</p>
      </div>
      {/* Safe area guide */}
      <div className="absolute left-[4%] right-[18%] top-[10%] bottom-[20%] rounded-[6%] border border-dashed border-white/40" />
    </div>
  );
}
