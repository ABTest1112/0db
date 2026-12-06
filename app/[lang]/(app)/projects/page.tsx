import type { Metadata } from "next";
import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { getAppUser, listProjects, safely } from "@/lib/studio/server/library";
import { NewVideoButton, ProjectsBrowser } from "@/components/studio/library";
import { PageBody, PageHeader } from "@/components/app-shell/page-header";
import { PageSpinner } from "@/components/studio/page-spinner";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("app")).meta.projects };
}

export default async function ProjectsPage() {
  const m = await getMessages("app");
  return (
    <PageBody>
      <PageHeader title={m.projects.title} subtitle={m.projects.subtitle} action={<NewVideoButton />} />
      <div className="mt-6">
        <Suspense fallback={<PageSpinner />}>
          <Projects />
        </Suspense>
      </div>
    </PageBody>
  );
}

async function Projects() {
  const user = await getAppUser("/projects");
  const initial = user ? await safely(() => listProjects(user.id), []) : [];
  return <ProjectsBrowser initial={initial} variant="full" guest={!user} />;
}
