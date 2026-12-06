import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal";
import { getMessages } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages("legal")).privacy;
  return { title: m.metaTitle, description: m.metaDescription };
}

export default function PrivacyPolicyPage() {
  return <LegalPage doc="privacy" />;
}
