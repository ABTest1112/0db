import { NextResponse, type NextRequest } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { features } from "@/lib/env";
import { getPlan } from "@/lib/plans";
import { getUserInfo } from "@/lib/tiktok/client";
import {
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
  exchangeCode,
  revokeToken,
  verifyState,
} from "@/lib/tiktok/oauth";

// TikTok redirects here with ?code&scopes&state (or ?error&error_description).
export async function GET(request: NextRequest) {
  const back = (query: string) => {
    const res = NextResponse.redirect(new URL(`/manager?${query}`, request.url));
    res.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return res;
  };
  if (!features.tiktok || !features.db) return back("error=not_configured");

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/auth/login?redirect=%2Fmanager", request.url));

  const sp = request.nextUrl.searchParams;
  const state = await verifyState(request.cookies.get(OAUTH_COOKIE)?.value, sp.get("state"), user.id);
  if (!state) return back("error=state");

  const tiktokError = sp.get("error");
  if (tiktokError) return back(tiktokError === "access_denied" ? "error=denied" : "error=tiktok");
  const code = sp.get("code");
  if (!code) return back("error=tiktok");

  try {
    const tokens = await exchangeCode(code, state.cv);
    if (tokens.scopes.length && !tokens.scopes.includes("video.upload")) {
      await revokeToken(tokens.accessToken);
      return back("error=scope");
    }

    const info = await getUserInfo(tokens.accessToken);
    if (info.open_id !== tokens.openId) throw new Error("open_id mismatch between token and user info");

    const db = getDb();
    const plan = getPlan(user.plan);
    const accounts = schema.tiktokAccounts;
    const profile = {
      username: info.username || info.display_name || `tiktok-${tokens.openId.slice(0, 6)}`,
      displayName: info.display_name ?? null,
      avatarUrl: info.avatar_url ?? null,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt: tokens.accessTokenExpiresAt,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
    };

    const [existing] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.userId, user.id), eq(accounts.openId, tokens.openId)))
      .limit(1);

    let accountId: string;
    if (existing) {
      await db.update(accounts).set(profile).where(eq(accounts.id, existing.id));
      accountId = existing.id;
    } else {
      const [row] = await db.select({ n: count() }).from(accounts).where(eq(accounts.userId, user.id));
      if (!plan.manager || Number(row?.n ?? 0) >= plan.tiktokAccounts) {
        await revokeToken(tokens.accessToken);
        return back("error=limit");
      }
      const [created] = await db
        .insert(accounts)
        .values({
          userId: user.id,
          openId: tokens.openId,
          ...profile,
          ...(state.tz ? { timezone: state.tz } : {}),
        })
        .onConflictDoUpdate({ target: [accounts.userId, accounts.openId], set: profile })
        .returning({ id: accounts.id });
      accountId = created.id;
    }

    return back(`connected=1&account=${encodeURIComponent(accountId)}`);
  } catch (err) {
    console.error("[tiktok/callback]", err);
    return back("error=tiktok");
  }
}
