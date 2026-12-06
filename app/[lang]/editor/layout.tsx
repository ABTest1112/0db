import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell/app-shell";
import { ExportQueueProvider } from "@/components/studio/export-queue";
import { getMessages } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages("editor");
  return { title: m.metaTitle };
}

export default function EditorLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell defaultCollapsed>
      <ExportQueueProvider>
        <div className="flex min-h-full min-w-0 flex-1 flex-col">{children}</div>
      </ExportQueueProvider>
    </AppShell>
  );
}
