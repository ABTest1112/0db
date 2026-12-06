import type { Metadata } from "next";
import { Suspense } from "react";
import { getMessages } from "@/lib/i18n/server";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm, AuthFormSkeleton } from "@/components/auth/auth-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages("auth")).meta.signup };
}

export default async function SignupPage() {
  const m = await getMessages("auth");
  return (
    <AuthCard title={m.signup.title} subtitle={m.signup.subtitle}>
      <Suspense fallback={<AuthFormSkeleton fields={3} />}>
        <AuthForm mode="signup" />
      </Suspense>
    </AuthCard>
  );
}
