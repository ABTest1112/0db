import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  uuid,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  passwordHash: text("password_hash"),
  plan: text("plan").notNull().default("free"), // free | artist | pro
  billingInterval: text("billing_interval"), // monthly | annual
  polarCustomerId: text("polar_customer_id"),
  polarSubscriptionId: text("polar_subscription_id"),
  subscriptionStatus: text("subscription_status"), // trialing | active | canceled | past_due
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const songs = pgTable(
  "songs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    artist: text("artist"),
    audioUrl: text("audio_url").notNull(),
    durationSec: real("duration_sec").notNull().default(0),
    sizeBytes: integer("size_bytes").notNull().default(0),
    bpm: real("bpm"),
    beats: jsonb("beats").$type<number[]>(),
    // [{ text, start, end, words: [{ text, start, end }] }]
    lyrics: jsonb("lyrics").$type<LyricLine[]>(),
    lyricsLanguage: text("lyrics_language"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("songs_user_idx").on(t.userId)],
);

export const clips = pgTable(
  "clips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    collection: text("collection").notNull().default("My clips"),
    url: text("url").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    durationSec: real("duration_sec").notNull().default(0),
    width: integer("width"),
    height: integer("height"),
    sizeBytes: integer("size_bytes").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("clips_user_idx").on(t.userId)],
);

export const fonts = pgTable(
  "fonts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Either an uploaded font file URL or a handmade glyph set (SVG paths keyed by character)
    fileUrl: text("file_url"),
    glyphs: jsonb("glyphs").$type<Record<string, string>>(),
    // "Make your own font" caption style (CaptionStyleDef from lib/studio/types.ts)
    style: jsonb("style"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fonts_user_idx").on(t.userId)],
);

export const batches = pgTable(
  "batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    songId: uuid("song_id").notNull().references(() => songs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // BatchSettings from lib/studio/types.ts
    settings: jsonb("settings").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("batches_user_idx").on(t.userId)],
);

export const videos = pgTable(
  "videos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id").notNull().references(() => batches.id, { onDelete: "cascade" }),
    // VideoSpec from lib/studio/types.ts — the full deterministic recipe for rendering
    spec: jsonb("spec").notNull(),
    exportUrl: text("export_url"),
    exportedAt: timestamp("exported_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("videos_batch_idx").on(t.batchId)],
);

export const exportsLog = pgTable(
  "exports_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("exports_user_created_idx").on(t.userId, t.createdAt)],
);

export const tiktokAccounts = pgTable(
  "tiktok_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    openId: text("open_id").notNull(),
    username: text("username").notNull(),
    displayName: text("display_name"),
    avatarUrl: text("avatar_url"),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token").notNull(),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }).notNull(),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    postTime: text("post_time").notNull().default("18:00"), // HH:mm in user's timezone
    timezone: text("timezone").notNull().default("UTC"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tiktok_user_open_idx").on(t.userId, t.openId)],
);

export const scheduledPosts = pgTable(
  "scheduled_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => tiktokAccounts.id, { onDelete: "cascade" }),
    videoId: uuid("video_id").notNull().references(() => videos.id, { onDelete: "cascade" }),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    // scheduled | sending | in_inbox | posted | failed
    status: text("status").notNull().default("scheduled"),
    publishId: text("publish_id"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scheduled_status_time_idx").on(t.status, t.scheduledFor)],
);

// Saved generation-settings presets ("PRESETS", "SAVE AS PRESET…", "USE RECENT").
export const presets = pgTable(
  "presets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull().default("variations"), // variations | footage | recent
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("presets_user_idx").on(t.userId)],
);

export const contactMessages = pgTable("contact_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const reviews = pgTable("reviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  plan: text("plan").notNull(),
  rating: integer("rating").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LyricWord = { text: string; start: number; end: number };
export type LyricLine = { text: string; start: number; end: number; words: LyricWord[] };

export type User = typeof users.$inferSelect;
export type Song = typeof songs.$inferSelect;
export type Clip = typeof clips.$inferSelect;
export type Font = typeof fonts.$inferSelect;
export type Batch = typeof batches.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type TikTokAccount = typeof tiktokAccounts.$inferSelect;
export type ScheduledPost = typeof scheduledPosts.$inferSelect;
