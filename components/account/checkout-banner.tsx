import { fmt } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/server";

export async function CheckoutBanner({ planName, confirmed }: { planName: string; confirmed: boolean }) {
  const m = (await getMessages("account")).checkout;
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-[20px] border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-900"
    >
      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-3 w-3">
          <path d="M4.5 10.5l3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <p>
        <span className="font-semibold">{m.thanks}</span> {confirmed ? fmt(m.confirmed, { plan: planName }) : m.pending}
      </p>
    </div>
  );
}
