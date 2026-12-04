import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/api";
import { env, features } from "@/lib/env";
import { runManagerCron } from "@/lib/manager/cron";

// Vercel Hobby allows one daily run (vercel.json: "0 12 * * *"). On Pro, switch the schedule to
// hourly ("0 * * * *") and set MANAGER_CRON_HOURLY=true so posts go out within the hour.
export const maxDuration = 300;

function authorized(header: string | null, secret: string) {
  const expected = `Bearer ${secret}`;
  if (!header || header.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= header.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function GET(request: NextRequest) {
  const startedAt = Date.now();
  const header = request.headers.get("authorization");
  if (env.CRON_SECRET) {
    if (!authorized(header, env.CRON_SECRET)) return jsonError("Unauthorized", 401);
  } else if (process.env.NODE_ENV === "production") {
    return jsonError("Set CRON_SECRET to enable the Manager cron.", 503, { notConfigured: true });
  }
  if (!features.db || !features.tiktok) {
    return NextResponse.json({ ok: true, skipped: "Database or TikTok not configured" });
  }

  try {
    const summary = await runManagerCron({ startedAt, budgetMs: maxDuration * 1000 });
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    console.error("[cron/manager]", err);
    return jsonError("Cron run failed", 500);
  }
}
