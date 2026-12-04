"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountSummary, LibraryBatch, LibraryVideo, SchedulePreview, WeekView } from "@/lib/manager/types";
import { AccountPanel } from "./account-panel";
import { CalendarIcon, RefreshIcon, SendIcon, SpinnerIcon } from "./icons";
import { ScheduleModal } from "./schedule-modal";
import { SendNowModal } from "./send-now-modal";
import { Toast, apiFetch, btn, cx, type ToastData } from "./ui";
import { WeekCalendar, type CalendarAction } from "./week-calendar";

export type ManagerFlash = { title: string; body?: string; tone?: "success" | "error" | "info" };

export function ManagerApp({
  mode,
  tiktokEnabled,
  accounts,
  limit,
  library,
  initialWeek,
  initialAccountId,
  flash,
}: {
  mode: "live" | "demo";
  tiktokEnabled: boolean;
  accounts: AccountSummary[];
  limit: { used: number; limit: number };
  library: { batches: LibraryBatch[]; videos: LibraryVideo[] };
  initialWeek: WeekView | null;
  initialAccountId: string | null;
  flash: ManagerFlash | null;
}) {
  const router = useRouter();
  const demo = mode === "demo";
  const [selectedId, setSelectedId] = useState<string | null>(initialAccountId);
  const [weekKey, setWeekKey] = useState<string | undefined>(undefined);
  const [week, setWeek] = useState<WeekView | null>(initialWeek);
  const [reloadTick, setReloadTick] = useState(0);
  const [modal, setModal] = useState<null | "schedule" | "send">(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(flash ? { id: 1, ...flash } : null);
  const skipInitialFetch = useRef(true);
  const initialWeekAccount = useRef(initialWeek?.accountId);

  const selected = accounts.find((a) => a.id === selectedId) ?? accounts[0] ?? null;
  const shownWeek = demo ? week : week && selected && week.accountId === selected.id ? week : null;
  const loading =
    !demo &&
    !!selected &&
    (!shownWeek || (weekKey ? shownWeek.weekStart !== weekKey : !shownWeek.isCurrentWeek));

  const notify = useCallback((title: string, body?: string, tone: ToastData["tone"] = "success") => {
    setToast({ id: Date.now(), title, body, tone });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const reload = useCallback(() => {
    router.refresh();
    setReloadTick((t) => t + 1);
  }, [router]);

  // Drop ?connected / ?error from the URL once the flash toast has been shown.
  useEffect(() => {
    if (flash) router.replace("/manager", { scroll: false });
  }, [flash, router]);

  const selectedAccountId = selected?.id;
  useEffect(() => {
    if (demo || !selectedAccountId) return;
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      if (initialWeekAccount.current === selectedAccountId && !weekKey) return;
    }
    let cancelled = false;
    const qs = new URLSearchParams({ accountId: selectedAccountId });
    if (weekKey) qs.set("week", weekKey);
    apiFetch<{ week: WeekView }>(`/api/manager/schedule?${qs}`).then((res) => {
      if (cancelled) return;
      if (res.ok) setWeek(res.data.week);
      else notify("Couldn't load the calendar", res.error, "error");
    });
    return () => {
      cancelled = true;
    };
  }, [demo, selectedAccountId, weekKey, reloadTick, notify]);

  const pollStatuses = useCallback(
    async (manual: boolean) => {
      setRefreshing(true);
      const res = await apiFetch<{ updated: number; checked: number }>("/api/manager/refresh", { method: "POST" });
      setRefreshing(false);
      if (!res.ok) {
        if (manual) notify("Couldn't check TikTok", res.error, "error");
        return;
      }
      if (res.data.updated > 0) reload();
      if (manual) {
        notify(
          res.data.updated ? "Statuses updated" : "Everything is up to date",
          res.data.checked ? `Checked ${res.data.checked} video${res.data.checked === 1 ? "" : "s"} on TikTok.` : undefined,
          "info",
        );
      }
    },
    [notify, reload],
  );

  // Auto-check drafts sitting in TikTok inboxes so posted ones get their check mark.
  const hasInFlight = accounts.some((a) => a.counts.inbox > 0);
  useEffect(() => {
    if (demo || !tiktokEnabled || !hasInFlight) return;
    const t = window.setTimeout(() => void pollStatuses(false), 300);
    return () => window.clearTimeout(t);
  }, [demo, tiktokEnabled, hasInFlight, pollStatuses]);

  async function sendNow(body: { accountId: string; videoId?: string; postId?: string }) {
    notify("Sending to TikTok…", "Uploading the video to the account's inbox.", "info");
    const res = await apiFetch<{ username: string }>("/api/manager/send-now", { method: "POST", body });
    if (!res.ok) {
      notify("Couldn't send to TikTok", res.error, "error");
      reload();
      return false;
    }
    notify("Today's video is in your TikTok inbox", `@${res.data.username} · press Post when you're ready`);
    reload();
    return true;
  }

  async function handleAction(a: CalendarAction): Promise<boolean> {
    if (!selected) return false;
    let res;
    let message = "";
    switch (a.type) {
      case "sendPost":
        return sendNow({ accountId: selected.id, postId: a.postId });
      case "sendVideo":
        return sendNow({ accountId: selected.id, videoId: a.videoId });
      case "swap":
        res = await apiFetch(`/api/manager/posts/${a.postId}`, { method: "PATCH", body: { videoId: a.videoId } });
        message = "Video swapped";
        break;
      case "move":
        res = await apiFetch(`/api/manager/posts/${a.postId}`, { method: "PATCH", body: { date: a.date } });
        message = "Moved to the new day";
        break;
      case "markPosted":
        res = await apiFetch(`/api/manager/posts/${a.postId}`, { method: "PATCH", body: { status: "posted" } });
        message = "Marked as posted";
        break;
      case "unschedule":
        res = await apiFetch(`/api/manager/posts/${a.postId}`, { method: "DELETE" });
        message = "Unscheduled";
        break;
      case "scheduleHere": {
        const r = await apiFetch<{ preview: SchedulePreview }>("/api/manager/schedule", {
          method: "POST",
          body: { accountId: selected.id, videoIds: [a.videoId], days: 1, startDate: a.date },
        });
        res = r;
        const item = r.ok ? r.data.preview.items[0] : undefined;
        message = item && item.date !== a.date ? `That slot was taken or passed. Scheduled for ${item.label}` : "Scheduled";
        break;
      }
    }
    if (!res.ok) {
      notify(res.error, undefined, "error");
      return false;
    }
    notify(message);
    reload();
    return true;
  }

  const usableAccounts = accounts.filter((a) => !a.needsReconnect);
  const actionsDisabled = demo || !usableAccounts.length;

  return (
    <div className={cx(demo && "select-none")}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn.primary} disabled={actionsDisabled} onClick={() => setModal("schedule")}>
          <CalendarIcon /> Schedule a week
        </button>
        <button
          type="button"
          className={btn.secondary}
          disabled={actionsDisabled || !tiktokEnabled}
          onClick={() => setModal("send")}
        >
          <SendIcon /> Send one now
        </button>
        <button
          type="button"
          className={cx(btn.ghost, "ml-auto")}
          disabled={demo || !tiktokEnabled || refreshing || !accounts.length}
          onClick={() => void pollStatuses(true)}
        >
          {refreshing ? <SpinnerIcon /> : <RefreshIcon />} Check TikTok
        </button>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <AccountPanel
          accounts={accounts}
          selectedId={selected?.id ?? null}
          onSelect={(id) => {
            setSelectedId(id);
            setWeekKey(undefined);
          }}
          limit={limit}
          disabled={demo || !tiktokEnabled}
          onChanged={reload}
          notify={notify}
        />
        <WeekCalendar
          title={selected ? `@${selected.username}` : "Calendar"}
          week={shownWeek}
          loading={loading}
          disabled={demo}
          library={library}
          onNavigate={setWeekKey}
          onAction={handleAction}
        />
      </div>

      {modal === "schedule" && (
        <ScheduleModal
          open
          onClose={() => setModal(null)}
          accounts={accounts}
          batches={library.batches}
          defaultAccountId={selected?.id ?? null}
          notify={notify}
          onDone={(created) => {
            setModal(null);
            notify(
              `Scheduled ${created} video${created === 1 ? "" : "s"}`,
              "Manager sends one a day to each account's TikTok inbox.",
            );
            reload();
          }}
        />
      )}
      {modal === "send" && (
        <SendNowModal
          open
          onClose={() => setModal(null)}
          accounts={accounts}
          library={library}
          defaultAccountId={selected?.id ?? null}
          onSend={(accountId, videoId) => sendNow({ accountId, videoId })}
        />
      )}
      <Toast toast={toast} onDone={dismissToast} />
    </div>
  );
}
