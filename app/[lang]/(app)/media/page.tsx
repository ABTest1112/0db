import type { Metadata } from "next";
import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { getAppUser, getMediaLibrary, safely } from "@/lib/studio/server/library";
import { MediaBrowser } from "@/components/app-shell/media-browser";
import { PageBody, PageHeader } from "@/components/app-shell/page-header";
import { PageSpinner } from "@/components/studio/page-spinner";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("app")).meta.media };
}

export default async function MediaPage() {
  const m = await getMessages("app");
  return (
    <PageBody>
      <PageHeader title={m.media.title} subtitle={m.media.subtitle} />
      <div className="mt-6">
        <Suspense fallback={<PageSpinner />}>
          <Media />
        </Suspense>
      </div>
    </PageBody>
  );
}

async function Media() {
  const user = await getAppUser("/media");
  const lib = user ? await safely(() => getMediaLibrary(user), null) : null;
  return <MediaBrowser initial={lib} />;
}
