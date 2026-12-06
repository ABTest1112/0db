import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { getMessages } from "@/lib/i18n/server";
import { getAppUser, listRecentExports, safely } from "@/lib/studio/server/library";
import { ExportsList } from "@/components/app-shell/exports-list";
import { PageBody, PageHeader, pillSecondary } from "@/components/app-shell/page-header";
import { PageSpinner } from "@/components/studio/page-spinner";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("app")).meta.exports };
}

export default async function ExportsPage() {
  const m = await getMessages("app");
  return (
    <PageBody>
      <PageHeader title={m.exports.title} subtitle={m.exports.subtitle} />
      <div className="mt-6">
        <Suspense fallback={<PageSpinner />}>
          <Exports />
        </Suspense>
      </div>
    </PageBody>
  );
}

async function Exports() {
  const user = await getAppUser("/exports");
  const items = user ? await safely(() => listRecentExports(user.id), []) : [];
  const paid = !!user && user.plan !== "free";
  const m = await getMessages("app");
  return (
    <>
      <ExportsList items={items} paid={paid} />
      {!paid && !items.length && (
        <div className="mt-4 flex justify-center">
          <Link href="/pricing" className={pillSecondary}>
            {m.common.seePlans}
          </Link>
        </div>
      )}
    </>
  );
}
