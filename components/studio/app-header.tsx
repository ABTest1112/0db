import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { BUILTIN_FONTS } from "@/lib/studio/fonts/builtin";

// Kept for layouts that still use it; same as <AppShell> plus the caption font declarations canvases need.
export function StudioShell({ children, defaultCollapsed }: { children: ReactNode; defaultCollapsed?: boolean }) {
  return (
    <AppShell defaultCollapsed={defaultCollapsed}>
      <span aria-hidden className="hidden">
        {BUILTIN_FONTS.map((f) => (
          <span key={f.id} className={f.className} />
        ))}
      </span>
      {children}
    </AppShell>
  );
}
