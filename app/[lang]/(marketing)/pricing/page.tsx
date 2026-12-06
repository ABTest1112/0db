import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { getMessages } from "@/lib/i18n/server";
import type { PlanId } from "@/lib/plans";
import { PricingPlans } from "@/components/pricing/pricing-plans";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages("pricing");
  return { title: m.meta.title, description: m.meta.description };
}

export default async function PricingPage() {
  const m = await getMessages("pricing");
  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pt-20">
      <h1 className="text-6xl font-semibold leading-[0.9] tracking-[-0.045em] text-ink sm:text-7xl lg:text-8xl">{m.heading}</h1>
      {features.demoBilling && (
        <p
          role="note"
          className="mt-8 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {m.demo}
        </p>
      )}
      <Suspense fallback={<PricingPlans currentPlan={null} />}>
        <PricingPlansForUser />
      </Suspense>
    </main>
  );
}

async function PricingPlansForUser() {
  await connection();
  let currentPlan: PlanId | null = null;
  try {
    const user = await getCurrentUser();
    if (user && user.plan !== "free") currentPlan = user.plan as PlanId;
  } catch (err) {
    unstable_rethrow(err);
    console.error("Pricing: couldn't load current user", err);
  }
  return <PricingPlans currentPlan={currentPlan} />;
}
