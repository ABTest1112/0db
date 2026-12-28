import { Suspense } from "react";
import type { Metadata } from "next";
import { NewVideo } from "@/components/home-flow/new-video";
import { PageSpinner } from "@/components/studio/page-spinner";
import { getMessages } from "@/lib/i18n/server";
import { getStudioEnv } from "@/lib/studio/server/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("setup")).newVideo.metaTitle };
}

async function Loader() {
  const env = await getStudioEnv();
  return <NewVideo env={env} />;
}

export default function NewVideoPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Loader />
    </Suspense>
  );
}
