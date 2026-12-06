import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUserId } from "@/lib/auth/session";
import { getMessages } from "@/lib/i18n/server";
import { NewVideoButton, ProjectsBrowser } from "@/components/studio/library";
import { PageBody, PageHeader } from "@/components/app-shell/page-header";
import { PageSpinner } from "@/components/studio/page-spinner";

// Signed in: everything lives in /projects. Guests: the projects kept in this browser.
export default function StudioPage() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <StudioHome />
    </Suspense>
  );
}

async function StudioHome() {
  if (await getSessionUserId()) redirect("/projects");
  const m = await getMessages("app");
  return (
    <PageBody>
      <PageHeader title={m.projects.title} subtitle={m.projects.subtitle} action={<NewVideoButton />} />
      <div className="mt-6">
        <ProjectsBrowser initial={[]} variant="full" guest />
      </div>
    </PageBody>
  );
}
