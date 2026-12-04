import { Suspense } from "react";
import { getStudioEnv } from "@/lib/studio/server/env";
import { Editor } from "@/components/studio/editor/editor";
import { PageSpinner } from "@/components/studio/page-spinner";

type Props = { params: Promise<{ videoId: string }> };

async function Loader({ params }: Props) {
  const [{ videoId }, env] = await Promise.all([params, getStudioEnv()]);
  return <Editor videoId={decodeURIComponent(videoId)} env={env} />;
}

export default function EditorPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Loader params={params} />
    </Suspense>
  );
}
