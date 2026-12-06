import type { Metadata } from "next";
import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm, AuthFormSkeleton } from "@/components/auth/auth-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("auth")).meta.login };
}

export default async function LoginPage() {
  const m = await getMessages("auth");
  return (
    <AuthCard title={m.login.title}>
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <AuthForm mode="login" />
      </Suspense>
    </AuthCard>
  );
}
