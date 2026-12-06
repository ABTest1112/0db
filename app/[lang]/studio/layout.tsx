import type { ReactNode } from "react";
import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/app-header";
import { getMessages } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("app")).meta.studio };
}

export default function StudioLayout({ children }: { children: ReactNode }) {
  return <StudioShell>{children}</StudioShell>;
}
