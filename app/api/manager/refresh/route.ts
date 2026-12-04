import { NextResponse } from "next/server";
import { NotConfiguredError, handle } from "@/lib/api";
import { features } from "@/lib/env";
import { failStaleSending, managerUser, pollInFlight } from "@/lib/manager/delivery";

export const maxDuration = 60;

// POST → poll TikTok for the current user's in-flight posts (inbox drafts → posted, failures).
export const POST = handle(async () => {
  const user = await managerUser();
  if (user instanceof Response) return user;
  if (!features.tiktok) throw new NotConfiguredError("TikTok", ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"]);
  const stale = await failStaleSending(user.id);
  // Status fetch is limited to 30 requests/min per token; keep one refresh well under that.
  const poll = await pollInFlight({ userId: user.id, limit: 20, deadline: Date.now() + 45_000 });
  return NextResponse.json({ ok: true, ...poll, staleFailed: stale });
});
