import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { getStudioEnv } from "@/lib/studio/server/env";
import { FontsManager } from "@/components/studio/fonts/fonts-manager";
import { PageSpinner } from "@/components/studio/page-spinner";
import { PageBody, PageHeader } from "@/components/app-shell/page-header";

async function Loader() {
  const env = await getStudioEnv();
  return <FontsManager env={env} />;
}

export default async function FontsPage() {
  const m = await getMessages("fonts");
  return (
    <PageBody>
      <PageHeader title={m.page.title} subtitle={m.page.sub} />
      <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 md:hidden">{m.page.desktopOnly}</p>
      <div className="mt-8">
        <Suspense fallback={<PageSpinner />}>
          <Loader />
        </Suspense>
      </div>
    </PageBody>
  );
}
