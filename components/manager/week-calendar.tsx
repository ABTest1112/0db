"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useDir, useLocale, useMessages } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { localizeError } from "@/lib/manager/errors";
import { addDays, weekRangeLabel, weekdayName } from "@/lib/manager/time";
import type { DayView, LibraryBatch, LibraryVideo, PostStatus, PostView, WeekView } from "@/lib/manager/types";
import { CheckCircleIcon, ChevronIcon, ClockIcon, InboxIcon, SpinnerIcon, XCircleIcon } from "./icons";
import { btn, cx, eyebrow } from "./ui";
import { VideoPicker } from "./video-picker";
import { VideoPoster } from "./video-poster";

export type CalendarAction =
  | { type: "sendPost"; postId: string }
  | { type: "sendVideo"; videoId: string }
  | { type: "swap"; postId: string; videoId: string }
  | { type: "move"; postId: string; date: string }
  | { type: "unschedule"; postId: string }
  | { type: "markPosted"; postId: string }
  | { type: "scheduleHere"; date: string; videoId: string };

export function StatusBadge({ status, className }: { status: PostStatus; className?: string }) {
  const title = useMessages("manager").calendar.status[status];
  const common = cx("flex h-6 w-6 items-center justify-center rounded-full shadow-sm", className);
  switch (status) {
    case "posted":
      return (
        <span className={cx(common, "bg-white text-emerald-600")} title={title}>
          <CheckCircleIcon width={22} height={22} />
        </span>
      );
    case "in_inbox":
      return (
        <span className={cx(common, "bg-amber-400 text-ink")} title={title}>
          <InboxIcon width={14} height={14} />
        </span>
      );
    case "failed":
      return (
        <span className={cx(common, "bg-white text-red-600")} title={title}>
          <XCircleIcon width={22} height={22} />
        </span>
      );
    case "sending":
      return (
        <span className={cx(common, "bg-white text-ink")} title={title}>
          <SpinnerIcon width={14} height={14} />
        </span>
      );
    default:
      return (
        <span className={cx(common, "bg-white/90 text-ink-2")} title={title}>
          <ClockIcon width={14} height={14} />
        </span>
      );
  }
}

export function Legend() {
  const t = useMessages("manager").calendar.legend;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <CheckCircleIcon className="text-emerald-600" /> {t.posted}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-ink">
          <InboxIcon width={10} height={10} />
        </span>
        {t.inInbox}
      </span>
      <span className="flex items-center gap-1.5">
        <ClockIcon className="text-ink-2" /> {t.scheduled}
      </span>
      <span className="flex items-center gap-1.5">
        <XCircleIcon className="text-red-600" /> {t.failed}
      </span>
    </div>
  );
}

export function WeekCalendar({
  week,
  loading,
  disabled,
  library,
  onNavigate,
  onAction,
  title,
}: {
  week: WeekView | null;
  loading: boolean;
  disabled: boolean;
  library: { batches: LibraryBatch[]; videos: LibraryVideo[] };
  onNavigate: (weekKey: string | undefined) => void;
  onAction: (action: CalendarAction) => Promise<boolean>;
  title?: string;
}) {
  const t = useMessages("manager").calendar;
  const locale = useLocale();
  const rtl = useDir() === "rtl";
  const [open, setOpen] = useState<{ date: string; style: CSSProperties } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close);
    };
  }, [open]);

  function toggle(date: string, anchor: HTMLElement) {
    if (open?.date === date) return setOpen(null);
    // Fixed positioning so the popover isn't clipped by the horizontally scrollable grid.
    const r = anchor.getBoundingClientRect();
    const width = 288;
    const left = Math.max(8, Math.min(rtl ? r.right - width : r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom;
    const style: CSSProperties =
      below >= 320 || below >= r.top
        ? { position: "fixed", top: r.bottom + 8, left, width, maxHeight: below - 16 }
        : { position: "fixed", bottom: window.innerHeight - r.top + 8, left, width, maxHeight: r.top - 16 };
    setOpen({ date, style });
  }

  const openDay = open ? week?.days.find((d) => d.date === open.date) : undefined;
  const range = week ? weekRangeLabel(week.weekStart, locale) : "";

  return (
    <section ref={rootRef} className="rounded-3xl border border-line/40 bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={eyebrow}>{title ?? t.calendar}</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink rtl:tracking-normal">
            {week && !week.isCurrentWeek ? range : t.thisWeek}
            {week?.isCurrentWeek && <span className="ms-2 text-sm font-normal text-muted">{range}</span>}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          {loading && <SpinnerIcon className="me-2 text-muted" />}
          {week && !week.isCurrentWeek && (
            <button type="button" className={btn.ghost} onClick={() => onNavigate(undefined)} disabled={disabled}>
              {t.today}
            </button>
          )}
          <button
            type="button"
            className={cx(btn.secondary, "h-9 w-9 px-0")}
            aria-label={t.prevWeek}
            onClick={() => week && onNavigate(week.prevWeek)}
            disabled={disabled || !week}
          >
            <ChevronIcon dir="left" className="rtl:-scale-x-100" />
          </button>
          <button
            type="button"
            className={cx(btn.secondary, "h-9 w-9 px-0")}
            aria-label={t.nextWeek}
            onClick={() => week && onNavigate(week.nextWeek)}
            disabled={disabled || !week}
          >
            <ChevronIcon className="rtl:-scale-x-100" />
          </button>
        </div>
      </div>
      <div className="mt-3">
        <Legend />
      </div>

      <div className="-mx-5 mt-4 overflow-x-auto px-5 pb-2" onScroll={() => open && setOpen(null)}>
        <div className="grid min-w-[700px] grid-cols-7 gap-2">
          {(week?.days ?? placeholderDays()).map((day) => (
            <DayCell
              key={day.date}
              day={day}
              open={open?.date === day.date}
              disabled={disabled || !week}
              onToggle={(el) => toggle(day.date, el)}
            />
          ))}
        </div>
      </div>
      {open && openDay && (
        <div
          style={open.style}
          className="z-40 overflow-y-auto rounded-2xl border border-line/40 bg-card p-4 shadow-xl"
          role="dialog"
          aria-label={`${weekdayName(openDay.date, locale, "long")} ${openDay.dayOfMonth}`}
        >
          {openDay.posts.length ? (
            <div className="space-y-4">
              {openDay.posts.map((p) => (
                <PostMenu
                  key={p.id}
                  post={p}
                  day={openDay}
                  today={week?.today ?? ""}
                  library={library}
                  onAction={onAction}
                  onClose={() => setOpen(null)}
                />
              ))}
            </div>
          ) : (
            <EmptyDayMenu day={openDay} library={library} onAction={onAction} onClose={() => setOpen(null)} />
          )}
        </div>
      )}
      {week && (
        <p className="mt-3 text-xs text-muted">{fmt(t.tzNote, { tz: week.timezone.replace(/_/g, " ") })}</p>
      )}
    </section>
  );
}

// 2024-01-01 is a Monday; only the weekday names are shown while the week loads.
function placeholderDays(): DayView[] {
  return Array.from({ length: 7 }, (_, i) => ({
    date: addDays("2024-01-01", i),
    dayOfMonth: 0,
    isToday: false,
    isPast: false,
    slotTime: "--:--",
    posts: [],
  }));
}

function DayCell({
  day,
  open,
  disabled,
  onToggle,
}: {
  day: DayView;
  open: boolean;
  disabled: boolean;
  onToggle: (anchor: HTMLElement) => void;
}) {
  const t = useMessages("manager").calendar;
  const locale = useLocale();
  const post = day.posts[0];
  const canOpen = !disabled && (day.posts.length > 0 || !day.isPast);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => onToggle(e.currentTarget)}
        disabled={!canOpen}
        aria-expanded={open}
        className={cx(
          "flex w-full flex-col rounded-2xl border p-2 text-start transition",
          day.isToday ? "border-ink/70 bg-card-3" : "border-line/30",
          canOpen && "hover:border-line-strong",
          day.isPast && !post && "opacity-60",
        )}
      >
        <span className="flex items-baseline justify-between">
          <span className={cx("text-xs font-semibold", day.isToday ? "text-ink" : "text-ink-2")}>
            {day.isToday ? t.today : weekdayName(day.date, locale)}
          </span>
          {day.dayOfMonth > 0 && <span className="text-[11px] text-muted">{day.dayOfMonth}</span>}
        </span>
        <span className="text-[11px] text-muted">{post?.time ?? day.slotTime}</span>
        <span className="relative mt-2 block">
          {post ? (
            <>
              <VideoPoster video={post.video} showText={false} dim={post.status === "posted"} />
              <StatusBadge status={post.status} className="absolute end-1.5 top-1.5" />
              {day.posts.length > 1 && (
                <span className="absolute bottom-1.5 start-1.5 rounded-full bg-black/60 px-1.5 text-[10px] font-medium text-white">
                  +{day.posts.length - 1}
                </span>
              )}
            </>
          ) : (
            <span className="flex aspect-[9/16] w-full items-center justify-center rounded-xl border border-dashed border-line/50 text-lg text-placeholder">
              {day.isPast ? "–" : "+"}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}

function PostMenu({
  post,
  day,
  today,
  library,
  onAction,
  onClose,
}: {
  post: PostView;
  day: DayView;
  today: string;
  library: { batches: LibraryBatch[]; videos: LibraryVideo[] };
  onAction: (action: CalendarAction) => Promise<boolean>;
  onClose: () => void;
}) {
  const m = useMessages("manager");
  const t = m.calendar;
  const locale = useLocale();
  const [mode, setMode] = useState<"menu" | "swap" | "move">("menu");
  const [pick, setPick] = useState<string | null>(null);
  const [date, setDate] = useState(day.date < today ? today : day.date);
  const [busy, setBusy] = useState(false);
  const editable = post.status === "scheduled" || post.status === "failed";

  async function run(action: CalendarAction) {
    setBusy(true);
    const ok = await onAction(action);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <div>
      <div className="flex items-start gap-3">
        <div className="w-12 shrink-0">
          <VideoPoster video={post.video} showText={false} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{post.video.songTitle}</p>
          <p className="truncate text-xs text-muted">{post.video.batchName}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-2">
            <StatusBadge status={post.status} className="h-4 w-4 shadow-none" />
            {post.status === "scheduled" ? fmt(t.scheduledFor, { time: post.time }) : t.statusText[post.status]}
          </p>
        </div>
      </div>
      {post.error && (
        <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{localizeError(post.error, m.errors)}</p>
      )}
      {!post.video.exportUrl && (
        <p className="mt-2 text-xs text-muted">
          {t.notExported}{" "}
          <Link href={`/batch/${post.video.batchId}`} className="font-medium text-link hover:underline">
            {t.exportFirst}
          </Link>
        </p>
      )}

      {mode === "menu" && (
        <div className="mt-3 flex flex-col items-stretch gap-1">
          {editable && (
            <button type="button" disabled={busy} className={cx(btn.primary, "w-full")} onClick={() => run({ type: "sendPost", postId: post.id })}>
              {busy ? <SpinnerIcon /> : null} {t.sendNow}
            </button>
          )}
          {editable && (
            <button type="button" disabled={busy} className={cx(btn.ghost, "justify-start")} onClick={() => setMode("swap")}>
              {t.swap}
            </button>
          )}
          {editable && (
            <button type="button" disabled={busy} className={cx(btn.ghost, "justify-start")} onClick={() => setMode("move")}>
              {t.move}
            </button>
          )}
          {post.status !== "posted" && post.status !== "sending" && (
            <button type="button" disabled={busy} className={cx(btn.ghost, "justify-start")} onClick={() => run({ type: "markPosted", postId: post.id })}>
              <CheckCircleIcon className="text-emerald-600" /> {t.markPosted}
            </button>
          )}
          {editable && (
            <button type="button" disabled={busy} className={cx(btn.danger, "justify-start")} onClick={() => run({ type: "unschedule", postId: post.id })}>
              {t.unschedule}
            </button>
          )}
          {post.status === "posted" && <p className="text-xs text-muted">{t.postedNote}</p>}
        </div>
      )}

      {mode === "swap" && (
        <div className="mt-3">
          <div className="max-h-72 overflow-y-auto pe-1">
            <VideoPicker
              videos={library.videos}
              batches={library.batches}
              selectedId={pick}
              onSelect={setPick}
              preferBatchId={post.video.batchId}
              compact
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={btn.ghost} onClick={() => setMode("menu")}>
              {t.back}
            </button>
            <button
              type="button"
              className={btn.primary}
              disabled={!pick || busy}
              onClick={() => pick && run({ type: "swap", postId: post.id, videoId: pick })}
            >
              {t.useVideo}
            </button>
          </div>
        </div>
      )}

      {mode === "move" && (
        <div className="mt-3">
          <label className="block text-xs font-medium text-ink-2">
            {t.newDay}
            <input
              type="date"
              lang={locale}
              value={date}
              min={today}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line/60 bg-card px-3 py-2 text-sm text-ink"
            />
          </label>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className={btn.ghost} onClick={() => setMode("menu")}>
              {t.back}
            </button>
            <button
              type="button"
              className={btn.primary}
              disabled={!date || busy}
              onClick={() => run({ type: "move", postId: post.id, date })}
            >
              {t.moveBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyDayMenu({
  day,
  library,
  onAction,
  onClose,
}: {
  day: DayView;
  library: { batches: LibraryBatch[]; videos: LibraryVideo[] };
  onAction: (action: CalendarAction) => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useMessages("manager").calendar;
  const locale = useLocale();
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: CalendarAction) {
    setBusy(true);
    const ok = await onAction(action);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <div>
      <p className="text-sm font-semibold text-ink">
        {day.isToday ? t.today : `${weekdayName(day.date, locale)} ${day.dayOfMonth}`} ·{" "}
        <span dir="ltr">{day.slotTime}</span>
      </p>
      <p className="text-xs text-muted">{t.emptyDay}</p>
      <div className="mt-3 max-h-72 overflow-y-auto pe-1">
        <VideoPicker videos={library.videos} batches={library.batches} selectedId={pick} onSelect={setPick} compact />
      </div>
      {library.videos.length > 0 && (
        <div className="mt-3 flex justify-end gap-2">
          {day.isToday && (
            <button
              type="button"
              className={btn.secondary}
              disabled={!pick || busy}
              onClick={() => pick && run({ type: "sendVideo", videoId: pick })}
            >
              {t.sendNow}
            </button>
          )}
          <button
            type="button"
            className={btn.primary}
            disabled={!pick || busy}
            onClick={() => pick && run({ type: "scheduleHere", date: day.date, videoId: pick })}
          >
            {t.schedule}
          </button>
        </div>
      )}
    </div>
  );
}
