import type { ReactNode } from "react";

export function BrowserWindow({
  url,
  children,
  className = "",
}: {
  url: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[16px] border border-[#8f98a8] bg-card shadow-[0_1px_2px_rgba(25,26,30,0.06),0_40px_80px_-40px_rgba(25,26,30,0.45)] ${className}`}
    >
      <div className="flex items-center gap-3 border-b border-[#8f98a8]/45 bg-card-3 px-3.5 py-2.5" dir="ltr">
        <div className="flex w-12 gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-[#cfd3da]" />
          <span className="size-2.5 rounded-full bg-[#cfd3da]" />
          <span className="size-2.5 rounded-full bg-[#cfd3da]" />
        </div>
        <div className="mx-auto min-w-0 truncate rounded-full border border-line/30 bg-card px-4 py-1 text-[11px] font-medium text-muted">
          {url}
        </div>
        <div className="w-12" aria-hidden />
      </div>
      {children}
    </div>
  );
}
