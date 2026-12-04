import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthForm, AuthFormSkeleton } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Create your account · 0dB.studio" };

export default function SignupPage() {
  return (
    <AuthCard title="Create your account" subtitle="One account works on the website and the app.">
      <Suspense fallback={<AuthFormSkeleton fields={3} />}>
        <AuthForm mode="signup" />
      </Suspense>
    </AuthCard>
  );
}
