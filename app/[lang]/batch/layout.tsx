import type { ReactNode } from "react";
import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/app-header";

export const metadata: Metadata = { title: "Batch — 0dB.studio" };

export default function BatchLayout({ children }: { children: ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
