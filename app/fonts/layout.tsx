import type { ReactNode } from "react";
import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/app-header";

export const metadata: Metadata = { title: "Fonts — 0dB.studio" };

export default function FontsLayout({ children }: { children: ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
