import { fmt } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/messages";
import { addDays, dateKeyInTz, dayOfMonth, startOfWeek } from "./time";
import type { AccountSummary, DayView, PostStatus, VideoRef, WeekView } from "./types";

type DemoNames = Dictionary["manager"]["demo"];

function demoVideos(t: DemoNames): VideoRef[] {
  const v = (n: number, batch: number, song: number, format: VideoRef["format"]): VideoRef => ({
    id: `demo-${n}`,
    batchId: `demo-${"abcde"[n - 1]}`,
    batchName: fmt(t.batch, { n: batch }),
    songTitle: t.songs[song],
    exportUrl: null,
    title: null,
    styleLabel: null,
    format,
  });
  return [v(1, 1, 0, "portrait"), v(2, 1, 0, "photo"), v(3, 2, 1, "landscape"), v(4, 2, 1, "square"), v(5, 3, 2, "portrait")];
}

// Static preview shown when TikTok/DB isn't configured or the plan doesn't include Manager.
export function demoData(now: Date, t: DemoNames): { accounts: AccountSummary[]; week: WeekView } {
  const tz = "UTC";
  const today = dateKeyInTz(now, tz);
  const weekStart = startOfWeek(today);
  const videos = demoVideos(t);
  const accounts: AccountSummary[] = [
    {
      id: "demo-account-1",
      username: "yourartistname",
      displayName: t.artist,
      avatarUrl: null,
      postTime: "18:00",
      timezone: tz,
      active: true,
      needsReconnect: false,
      pill: { kind: "live", count: 4 },
      nextPost: { date: today, time: "18:00", inDays: 0 },
      counts: { scheduled: 4, inbox: 0, failed: 0 },
    },
    {
      id: "demo-account-2",
      username: "yourlabel",
      displayName: t.label,
      avatarUrl: null,
      postTime: "12:30",
      timezone: tz,
      active: true,
      needsReconnect: false,
      pill: { kind: "drafts", count: 1 },
      nextPost: { date: addDays(today, 1), time: "12:30", inDays: 1 },
      counts: { scheduled: 3, inbox: 1, failed: 0 },
    },
  ];
  const days: DayView[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const status: PostStatus = date < today ? "posted" : date === today ? "in_inbox" : "scheduled";
    return {
      date,
      dayOfMonth: dayOfMonth(date),
      isToday: date === today,
      isPast: date < today,
      slotTime: "18:00",
      posts: [
        {
          id: `demo-post-${i}`,
          status,
          scheduledFor: `${date}T18:00:00.000Z`,
          time: "18:00",
          error: null,
          video: videos[i % videos.length],
        },
      ],
    };
  });
  return {
    accounts,
    week: {
      accountId: accounts[0].id,
      timezone: tz,
      today,
      weekStart,
      isCurrentWeek: true,
      prevWeek: addDays(weekStart, -7),
      nextWeek: addDays(weekStart, 7),
      days,
    },
  };
}
