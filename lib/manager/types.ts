// Client-safe shapes for the Manager UI. Never include TikTok tokens here.
// Labels are not baked in: the client formats dates/statuses for the viewer's locale.
import type { FrameFormat } from "@/lib/studio/types";

export type PostStatus = "scheduled" | "sending" | "in_inbox" | "posted" | "failed";

export type AccountPillKind = "live" | "drafts" | "paused" | "reconnect" | "failed" | "idle";

/** A daily slot in the account's timezone; `inDays` is relative to "today" there (0 = today). */
export type SlotRef = { date: string; time: string; inDays: number };

export type AccountSummary = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  postTime: string;
  timezone: string;
  active: boolean;
  needsReconnect: boolean;
  pill: { kind: AccountPillKind; count: number };
  nextPost: SlotRef | null;
  counts: { scheduled: number; inbox: number; failed: number };
};

export type VideoRef = {
  id: string;
  batchId: string;
  batchName: string;
  songTitle: string;
  exportUrl: string | null;
  title: string | null; // VideoSpec.title
  styleLabel: string | null; // caption preset label
  format: FrameFormat | null;
};

export type PostView = {
  id: string;
  status: PostStatus;
  scheduledFor: string; // ISO
  time: string; // HH:mm in account timezone
  error: string | null;
  video: VideoRef;
};

export type DayView = {
  date: string;
  dayOfMonth: number;
  isToday: boolean;
  isPast: boolean;
  slotTime: string;
  posts: PostView[];
};

export type WeekView = {
  accountId: string;
  timezone: string;
  today: string;
  weekStart: string;
  isCurrentWeek: boolean;
  prevWeek: string;
  nextWeek: string;
  days: DayView[];
};

export type LibraryBatch = {
  id: string;
  name: string;
  songTitle: string;
  total: number;
  exported: number;
};

export type LibraryVideo = VideoRef & { exportUrl: string };

export type SchedulePreviewItem = {
  date: string;
  slot: SlotRef;
  at: string; // ISO
  video: VideoRef;
};

export type SchedulePreview = {
  accountId: string;
  items: SchedulePreviewItem[];
  requested: number;
};
