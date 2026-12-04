import "server-only";

// Every third-party integration is optional: features degrade gracefully when a key is missing.
export const env = {
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_SECRET: process.env.AUTH_SECRET ?? "dev-insecure-secret-change-me-in-production",
  APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",

  BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,

  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  PEXELS_API_KEY: process.env.PEXELS_API_KEY,

  POLAR_ACCESS_TOKEN: process.env.POLAR_ACCESS_TOKEN,
  POLAR_WEBHOOK_SECRET: process.env.POLAR_WEBHOOK_SECRET,
  POLAR_SERVER: (process.env.POLAR_SERVER ?? "production") as "production" | "sandbox",
  POLAR_PRODUCT_ARTIST_MONTHLY: process.env.POLAR_PRODUCT_ARTIST_MONTHLY,
  POLAR_PRODUCT_ARTIST_ANNUAL: process.env.POLAR_PRODUCT_ARTIST_ANNUAL,
  POLAR_PRODUCT_PRO_MONTHLY: process.env.POLAR_PRODUCT_PRO_MONTHLY,
  POLAR_PRODUCT_PRO_ANNUAL: process.env.POLAR_PRODUCT_PRO_ANNUAL,

  TIKTOK_CLIENT_KEY: process.env.TIKTOK_CLIENT_KEY,
  TIKTOK_CLIENT_SECRET: process.env.TIKTOK_CLIENT_SECRET,

  RESEND_API_KEY: process.env.RESEND_API_KEY,
  CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL ?? "0db.studio.support@gmail.com",
  CONTACT_FROM_EMAIL: process.env.CONTACT_FROM_EMAIL ?? "0dB.studio <onboarding@resend.dev>",

  CRON_SECRET: process.env.CRON_SECRET,
};

const onVercel = Boolean(process.env.VERCEL);

// Free fallbacks: embedded PGlite + local disk storage when running anywhere with a persistent filesystem.
const storage: "blob" | "local" | null = env.BLOB_READ_WRITE_TOKEN ? "blob" : onVercel ? null : "local";

export const features = {
  db: Boolean(env.DATABASE_URL) || !onVercel || process.env.USE_PGLITE === "true",
  blob: storage !== null,
  storage,
  // Server-side transcription (Groq has a free tier). Without it the browser runs Whisper locally.
  transcription: Boolean(env.GROQ_API_KEY || env.OPENAI_API_KEY),
  stockClips: Boolean(env.PEXELS_API_KEY),
  billing: Boolean(env.POLAR_ACCESS_TOKEN),
  // No payment provider: plan changes apply instantly at no charge.
  demoBilling: !env.POLAR_ACCESS_TOKEN && process.env.DEMO_BILLING !== "false",
  tiktok: Boolean(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET),
  email: Boolean(env.RESEND_API_KEY),
};
