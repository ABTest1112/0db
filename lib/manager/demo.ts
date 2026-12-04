import { addDays, dateKeyInTz, dayOfMonth, startOfWeek, weekdayShort, weekRangeLabel } from "./time";
import type { AccountSummary, DayView, PostStatus, VideoRef, WeekView } from "./types";

// Static preview shown when TikTok/DB isn't configured or the plan doesn't include Manager.
const DEMO_VIDEOS: VideoRef[] = [
  { id: "demo-1", batchId: "demo-a", batchName: "Batch 1", songTitle: "Midnight Drive", exportUrl: null },
  { id: "demo-2", batchId: "demo-b", batchName: "Batch 1", songTitle: "Midnight Drive", exportUrl: null },
  { id: "demo-3", batchId: "demo-c", batchName: "Batch 2", songTitle: "Glass Hours", exportUrl: null },
  { id: "demo-4", batchId: "demo-d", batchName: "Batch 2", songTitle: "Glass Hours", exportUrl: null },
  { id: "demo-5", batchId: "demo-e", batchName: "Batch 3", songTitle: "Low Tide", exportUrl: null },
];

export function demoData(now: Date): { accounts: AccountSummary[]; week: WeekView } {
  const tz = "UTC";
  const today = dateKeyInTz(now, tz);
  const weekStart = startOfWeek(today);
  const accounts: AccountSummary[] = [
    {
      id: "demo-account-1",
      username: "yourartistname",
      displayName: "Your Artist Name",
      avatarUrl: null,
      postTime: "18:00",
      timezone: tz,
      active: true,
      needsReconnect: false,
      pill: { kind: "live", label: "Live" },
      nextPostLabel: "Today 18:00",
      counts: { scheduled: 4, inbox: 0, failed: 0 },
    },
    {
      id: "demo-account-2",
      username: "yourlabel",
      displayName: "Your Label",
      avatarUrl: null,
      postTime: "12:30",
      timezone: tz,
      active: true,
      needsReconnect: false,
      pill: { kind: "drafts", label: "1 draft needs you" },
      nextPostLabel: "Tomorrow 12:30",
      counts: { scheduled: 3, inbox: 1, failed: 0 },
    },
  ];
  const days: DayView[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const status: PostStatus = date < today ? "posted" : date === today ? "in_inbox" : "scheduled";
    return {
      date,
      weekday: weekdayShort(date),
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
          video: DEMO_VIDEOS[i % DEMO_VIDEOS.length],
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
      label: weekRangeLabel(weekStart),
      isCurrentWeek: true,
      prevWeek: addDays(weekStart, -7),
      nextWeek: addDays(weekStart, 7),
      days,
    },
  };
}
