import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal";
import { getMessages } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages("legal")).terms;
  return { title: m.metaTitle, description: m.metaDescription };
}

export default function TermsPage() {
  return <LegalPage doc="terms" />;
}
