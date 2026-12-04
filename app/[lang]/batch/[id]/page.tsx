import { Suspense } from "react";
import { getStudioEnv } from "@/lib/studio/server/env";
import { BatchWall } from "@/components/studio/batch/batch-wall";
import { PageSpinner } from "@/components/studio/page-spinner";

type Props = { params: Promise<{ id: string }> };

async function Loader({ params }: Props) {
  const [{ id }, env] = await Promise.all([params, getStudioEnv()]);
  return <BatchWall id={decodeURIComponent(id)} env={env} />;
}

export default function BatchPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Loader params={params} />
    </Suspense>
  );
}
