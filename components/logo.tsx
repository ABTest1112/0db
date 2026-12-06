export function Logo({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      dir="ltr"
      className={`inline-flex items-baseline font-extrabold tracking-[-0.06em] text-ink ${className}`}
    >
      <span className="relative">
        0
        <span className="absolute left-1/2 top-[18%] h-[64%] w-[0.09em] -translate-x-1/2 rotate-[28deg] rounded-full bg-current" />
      </span>
      dB
    </span>
  );
}
