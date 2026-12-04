import { Suspense } from "react";
import { getStudioEnv } from "@/lib/studio/server/env";
import { FontsManager } from "@/components/studio/fonts/fonts-manager";
import { PageSpinner } from "@/components/studio/page-spinner";

async function Loader() {
  const env = await getStudioEnv();
  return <FontsManager env={env} />;
}

export default function FontsPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Loader />
    </Suspense>
  );
}
