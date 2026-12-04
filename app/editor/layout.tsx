import type { ReactNode } from "react";
import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/app-header";

export const metadata: Metadata = { title: "Editor — 0dB.studio" };

export default function EditorLayout({ children }: { children: ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
