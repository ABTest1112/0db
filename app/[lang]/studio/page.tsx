import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { getStudioEnv } from "@/lib/studio/server/env";
import { getRemoteLibrary } from "@/lib/studio/server/library";
import { Library, type RemoteLibrary } from "@/components/studio/library";
import { PageSpinner } from "@/components/studio/page-spinner";

async function LibraryLoader() {
  const env = await getStudioEnv();
  let remote: RemoteLibrary | null = null;
  if (env.user && env.features.db) {
    const user = await getCurrentUser().catch(() => null);
    if (user) remote = await getRemoteLibrary(user).catch(() => null);
  }
  return <Library env={env} remote={remote} />;
}

export default function StudioPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <LibraryLoader />
    </Suspense>
  );
}
