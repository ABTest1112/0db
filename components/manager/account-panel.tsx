"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AccountSummary } from "@/lib/manager/types";
import { GearIcon, TikTokIcon } from "./icons";
import { Avatar, StatusPill, apiFetch, btn, cx, eyebrow } from "./ui";

export function connectUrl(reconnectId?: string) {
  const params = new URLSearchParams();
  try {
    params.set("tz", Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {}
  if (reconnectId) params.set("reconnect", reconnectId);
  return `/api/tiktok/connect?${params.toString()}`;
}

export function AccountPanel({
  accounts,
  selectedId,
  onSelect,
  limit,
  disabled,
  onChanged,
  notify,
}: {
  accounts: AccountSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  limit: { used: number; limit: number };
  disabled: boolean;
  onChanged: () => void;
  notify: (title: string, body?: string, tone?: "success" | "error") => void;
}) {
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const atLimit = limit.used >= limit.limit;

  return (
    <section className="rounded-3xl border border-line/40 bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className={eyebrow}>TikTok accounts</p>
        <span className="text-xs text-muted">
          {limit.used}/{limit.limit} used
        </span>
      </div>

      <ul className="mt-4 space-y-2">
        {accounts.map((a) => (
          <li key={a.id} className="relative">
            <div
              className={cx(
                "flex items-center gap-3 rounded-2xl border p-3 transition",
                selectedId === a.id ? "border-ink/70 bg-card-3" : "border-line/30 hover:bg-card-3",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(a.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                aria-pressed={selectedId === a.id}
              >
                <Avatar url={a.avatarUrl} name={a.displayName || a.username} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-ink">@{a.username}</span>
                    <StatusPill kind={a.pill.kind} label={a.pill.label} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {a.needsReconnect
                      ? "Access expired"
                      : a.nextPostLabel
                        ? `Next post ${a.nextPostLabel}`
                        : `Daily at ${a.postTime}`}
                  </span>
                </span>
              </button>
              {a.needsReconnect && !disabled ? (
                <a
                  href={`/api/tiktok/connect?reconnect=${a.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    window.location.assign(connectUrl(a.id));
                  }}
                  className="rounded-full bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
                >
                  Reconnect
                </a>
              ) : null}
              <button
                type="button"
                className={cx(btn.ghost, "px-2")}
                aria-label={`Settings for @${a.username}`}
                aria-expanded={settingsFor === a.id}
                disabled={disabled}
                onClick={() => setSettingsFor(settingsFor === a.id ? null : a.id)}
              >
                <GearIcon />
              </button>
            </div>
            {settingsFor === a.id && (
              <AccountSettings
                account={a}
                onClose={() => setSettingsFor(null)}
                onSaved={(msg) => {
                  setSettingsFor(null);
                  notify(msg);
                  onChanged();
                }}
                onError={(msg) => notify(msg, undefined, "error")}
              />
            )}
          </li>
        ))}
        {!accounts.length && (
          <li className="rounded-2xl border border-dashed border-line/60 p-5 text-center text-sm text-muted">
            Connect a TikTok account to start sending one video a day to its inbox.
          </li>
        )}
      </ul>

      <div className="mt-4">
        {atLimit && !disabled ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-card-3 px-4 py-3">
            <p className="text-xs text-muted">Account limit reached on your plan.</p>
            <Link href="/pricing" className="text-xs font-medium text-link hover:underline">
              Upgrade →
            </Link>
          </div>
        ) : (
          <a
            href="/api/tiktok/connect"
            aria-disabled={disabled}
            onClick={(e) => {
              e.preventDefault();
              if (!disabled) window.location.assign(connectUrl());
            }}
            className={cx(btn.secondary, "w-full", disabled && "pointer-events-none opacity-50")}
          >
            <TikTokIcon />
            Connect TikTok account
            <span className="text-xs font-normal text-muted">
              {limit.used}/{limit.limit}
            </span>
          </a>
        )}
      </div>
    </section>
  );
}

function AccountSettings({
  account,
  onClose,
  onSaved,
  onError,
}: {
  account: AccountSummary;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const browserTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return "UTC";
    }
  }, []);
  const zones = useMemo(() => {
    let list: string[] = [];
    try {
      list = Intl.supportedValuesOf("timeZone");
    } catch {}
    const extra = [account.timezone, browserTz, "UTC"].filter((z) => !list.includes(z));
    return [...extra, ...list];
  }, [account.timezone, browserTz]);

  const [postTime, setPostTime] = useState(account.postTime);
  // Default to the browser's timezone for accounts still on the "UTC" default.
  const [timezone, setTimezone] = useState(account.timezone === "UTC" ? browserTz : account.timezone);
  const [active, setActive] = useState(account.active);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const res = await apiFetch<{ moved: number }>(`/api/tiktok/accounts/${account.id}`, {
      method: "PATCH",
      body: { postTime, timezone, active },
    });
    setBusy(false);
    if (!res.ok) return onError(res.error);
    onSaved(active ? `@${account.username} posts daily at ${postTime}` : `@${account.username} is paused`);
  }

  async function disconnect() {
    if (!window.confirm(`Disconnect @${account.username}? Its scheduled posts will be removed.`)) return;
    setBusy(true);
    const res = await apiFetch(`/api/tiktok/accounts/${account.id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return onError(res.error);
    onSaved(`@${account.username} disconnected`);
  }

  return (
    <div className="absolute right-0 top-full z-30 mt-2 w-full min-w-[280px] rounded-2xl border border-line/40 bg-card p-4 shadow-xl sm:w-80">
      <p className={eyebrow}>Settings · @{account.username}</p>
      <label className="mt-3 block text-xs font-medium text-ink-2">
        Post time
        <input
          type="time"
          step={60}
          value={postTime}
          onChange={(e) => setPostTime(e.target.value.slice(0, 5))}
          className="mt-1 w-full rounded-xl border border-line/60 bg-card px-3 py-2 text-sm text-ink"
        />
      </label>
      <label className="mt-3 block text-xs font-medium text-ink-2">
        Timezone
        <select
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className="mt-1 w-full rounded-xl border border-line/60 bg-card px-3 py-2 text-sm text-ink"
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, " ")}
              {z === browserTz ? " (this device)" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 flex items-center justify-between gap-3 text-sm text-ink">
        <span>
          <span className="font-medium">Send daily</span>
          <span className="block text-xs text-muted">Pause to stop sending without losing the schedule.</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={active}
          onClick={() => setActive(!active)}
          className={cx("relative h-6 w-11 shrink-0 rounded-full transition", active ? "bg-ink" : "bg-disabled")}
        >
          <span
            className={cx(
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
              active ? "left-[22px]" : "left-0.5",
            )}
          />
        </button>
      </label>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" onClick={disconnect} disabled={busy} className={btn.danger}>
          Disconnect
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={btn.ghost}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={busy || !/^\d{2}:\d{2}$/.test(postTime)} className={btn.primary}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
