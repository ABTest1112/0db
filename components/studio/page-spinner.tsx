"use client";

import { useMessages } from "@/lib/i18n/client";

export function PageSpinner() {
  const m = useMessages("common");
  return (
    <div className="flex flex-1 items-center justify-center py-32">
      <span
        role="status"
        aria-label={m.actions.loading}
        className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-ink border-e-transparent"
      />
    </div>
  );
}
