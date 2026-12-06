import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { getStudioEnv } from "@/lib/studio/server/env";
import { FontsManager } from "@/components/studio/fonts/fonts-manager";
import { PageSpinner } from "@/components/studio/page-spinner";

async function Loader() {
  const env = await getStudioEnv();
  return <FontsManager env={env} />;
}

export default async function FontsPage() {
  const m = await getMessages("fonts");
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
      <header className="mb-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{m.page.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-ink">{m.page.title}</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">{m.page.sub}</p>
      </header>
      <p className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 md:hidden">{m.page.desktopOnly}</p>
      <Suspense fallback={<PageSpinner />}>
        <Loader />
      </Suspense>
    </main>
  );
}
