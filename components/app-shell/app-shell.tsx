"use client";
// STUB owned by the app-shell agent. Collapsible left sidebar (Create / Library / Help + plan card) around app pages.
import type { ReactNode } from "react";

export function AppShell({ children }: { children: ReactNode; defaultCollapsed?: boolean }) {
  return <div className="flex min-h-full flex-1">{children}</div>;
}
