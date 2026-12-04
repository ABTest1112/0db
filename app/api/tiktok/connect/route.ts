import { NextResponse, type NextRequest } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { features } from "@/lib/env";
import { isValidTimeZone } from "@/lib/manager/time";
import { getPlan } from "@/lib/plans";
import { beginAuthorization } from "@/lib/tiktok/oauth";

// GET /api/tiktok/connect?tz=Europe/Paris[&reconnect=<accountId>] → TikTok authorize page.
export async function GET(request: NextRequest) {
  const back = (query: string) => NextResponse.redirect(new URL(`/manager?${query}`, request.url));
  if (!features.tiktok) return back("error=not_configured");
  if (!features.db) return back("error=no_db");

  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.redirect(new URL("/auth/login?redirect=%2Fmanager", request.url));

    const plan = getPlan(user.plan);
    if (!plan.manager || plan.tiktokAccounts <= 0) return back("error=upgrade");

    const sp = request.nextUrl.searchParams;
    const tz = sp.get("tz");
    const timezone = tz && isValidTimeZone(tz) ? tz : undefined;

    const db = getDb();
    let reconnectAccountId: string | undefined;
    const rc = z.uuid().safeParse(sp.get("reconnect"));
    if (rc.success) {
      const [owned] = await db
        .select({ id: schema.tiktokAccounts.id })
        .from(schema.tiktokAccounts)
        .where(and(eq(schema.tiktokAccounts.id, rc.data), eq(schema.tiktokAccounts.userId, user.id)))
        .limit(1);
      reconnectAccountId = owned?.id;
    }

    // Reconnecting an existing account doesn't consume a new slot; the callback re-checks the limit.
    if (!reconnectAccountId) {
      const [row] = await db
        .select({ n: count() })
        .from(schema.tiktokAccounts)
        .where(eq(schema.tiktokAccounts.userId, user.id));
      if (Number(row?.n ?? 0) >= plan.tiktokAccounts) return back("error=limit");
    }

    const { url, cookie } = await beginAuthorization({ userId: user.id, timezone, reconnectAccountId });
    const res = NextResponse.redirect(url);
    res.cookies.set(cookie.name, cookie.value, cookie.options);
    return res;
  } catch (err) {
    console.error("[tiktok/connect]", err);
    return back("error=failed");
  }
}
