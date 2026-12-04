import { Suspense } from "react";
import type { Metadata } from "next";
import { getStudioEnv } from "@/lib/studio/server/env";
import { SetupWizard } from "@/components/studio/setup/setup-wizard";
import { PageSpinner } from "@/components/studio/page-spinner";

export const metadata: Metadata = { title: "New batch — 0dB.studio" };

async function Loader() {
  const env = await getStudioEnv();
  return <SetupWizard env={env} />;
}

export default function NewBatchPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Loader />
    </Suspense>
  );
}
