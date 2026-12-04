export type PlanId = "free" | "artist" | "pro";
export type BillingInterval = "monthly" | "annual";

export type Plan = {
  id: PlanId;
  name: string;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  exportsPerMonth: number;
  tiktokAccounts: number;
  manager: boolean;
  transcription: boolean;
  storageGb: number;
  songsStored: number;
  popular?: boolean;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    exportsPerMonth: 0,
    tiktokAccounts: 0,
    manager: false,
    transcription: true,
    storageGb: 1,
    songsStored: 1,
  },
  artist: {
    id: "artist",
    name: "Artist",
    monthlyPrice: 10,
    annualMonthlyPrice: 8,
    exportsPerMonth: 60,
    tiktokAccounts: 2,
    manager: true,
    transcription: true,
    storageGb: 20,
    songsStored: 3,
    popular: true,
  },
  pro: {
    id: "pro",
    name: "Pro",
    monthlyPrice: 25,
    annualMonthlyPrice: 20,
    exportsPerMonth: 180,
    tiktokAccounts: 6,
    manager: true,
    transcription: true,
    storageGb: 50,
    songsStored: 20,
  },
};

export const TRIAL_DAYS = 7;

export function getPlan(id: string | null | undefined): Plan {
  return PLANS[(id as PlanId) ?? "free"] ?? PLANS.free;
}
