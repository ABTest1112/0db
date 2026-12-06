import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell/app-shell";
import { defaultLocale, hasLocale } from "@/lib/i18n/config";
import { dictionaryFor } from "@/lib/i18n/messages";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return { title: dictionaryFor(hasLocale(lang) ? lang : defaultLocale).fonts.meta.title };
}

export default function FontsLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
