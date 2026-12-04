import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm, AuthFormSkeleton } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Sign in · 0dB.studio" };

export default function LoginPage() {
  return (
    <AuthCard title="Welcome back">
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <AuthForm mode="login" />
      </Suspense>
    </AuthCard>
  );
}
