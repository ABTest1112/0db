import type { ReactNode } from "react";
import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/app-header";

export const metadata: Metadata = { title: "Studio — 0dB.studio" };

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
