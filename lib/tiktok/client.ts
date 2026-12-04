import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import type { TikTokAccount } from "@/lib/db/schema";
import { refreshTokens, TikTokOAuthError } from "./oauth";

const API_BASE = "https://open.tiktokapis.com";
// Refresh a little before the 2h access token actually expires.
const REFRESH_SKEW_MS = 5 * 60_000;

export class TikTokApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public httpStatus: number,
    public logId?: string,
  ) {
    super(message);
  }
}

export class ReconnectRequiredError extends Error {
  constructor() {
    super("TikTok access expired. Reconnect the account to keep posting.");
  }
}

const envelope = z.object({
  data: z.unknown().optional(),
  error: z
    .object({
      code: z.string(),
      message: z.string().optional(),
      log_id: z.string().optional(),
    })
    .optional(),
});

export async function tiktokApi<T>(
  path: string,
  accessToken: string,
  opts: { method?: "GET" | "POST"; body?: unknown; schema: z.ZodType<T> },
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(opts.body !== undefined ? { "Content-Type": "application/json; charset=UTF-8" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const parsed = envelope.safeParse(await res.json().catch(() => null));
  const err = parsed.success ? parsed.data.error : undefined;
  const code = err?.code ?? (res.ok ? "ok" : `http_${res.status}`);
  if (!res.ok || code !== "ok") {
    throw new TikTokApiError(
      code === "ok" ? `http_${res.status}` : code,
      err?.message || `TikTok API request failed (${res.status})`,
      res.status,
      err?.log_id,
    );
  }
  return opts.schema.parse(parsed.success ? parsed.data.data : undefined);
}

export function needsReconnect(account: Pick<TikTokAccount, "refreshTokenExpiresAt">, now = new Date()) {
  return Boolean(account.refreshTokenExpiresAt && account.refreshTokenExpiresAt.getTime() <= now.getTime());
}

export async function loadAccount(accountId: string): Promise<TikTokAccount | null> {
  const [row] = await getDb()
    .select()
    .from(schema.tiktokAccounts)
    .where(eq(schema.tiktokAccounts.id, accountId))
    .limit(1);
  return row ?? null;
}

/**
 * Returns a usable access token, refreshing on demand and persisting the rotated tokens.
 * Mutates `account` so later calls in the same request see the new tokens.
 */
export async function getAccessToken(account: TikTokAccount, opts: { force?: boolean } = {}): Promise<string> {
  const now = Date.now();
  if (!opts.force && account.accessTokenExpiresAt.getTime() - now > REFRESH_SKEW_MS) return account.accessToken;
  if (needsReconnect(account)) throw new ReconnectRequiredError();

  const db = getDb();
  let tokens;
  try {
    tokens = await refreshTokens(account.refreshToken);
  } catch (err) {
    if (!(err instanceof TikTokOAuthError)) throw err;
    // Refresh tokens rotate: a concurrent run may have refreshed already.
    const fresh = await loadAccount(account.id);
    if (
      fresh &&
      fresh.refreshToken !== account.refreshToken &&
      fresh.accessTokenExpiresAt.getTime() - Date.now() > REFRESH_SKEW_MS
    ) {
      Object.assign(account, fresh);
      return fresh.accessToken;
    }
    if (err.code === "invalid_grant") {
      await db
        .update(schema.tiktokAccounts)
        .set({ refreshTokenExpiresAt: new Date() })
        .where(eq(schema.tiktokAccounts.id, account.id));
      throw new ReconnectRequiredError();
    }
    throw err;
  }

  const update = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
  };
  await db.update(schema.tiktokAccounts).set(update).where(eq(schema.tiktokAccounts.id, account.id));
  Object.assign(account, update);
  return tokens.accessToken;
}

/** Runs `fn` with a valid token, retrying once with a forced refresh if TikTok rejects it. */
export async function withAccessToken<T>(account: TikTokAccount, fn: (token: string) => Promise<T>): Promise<T> {
  const token = await getAccessToken(account);
  try {
    return await fn(token);
  } catch (err) {
    if (err instanceof TikTokApiError && err.code === "access_token_invalid") {
      return fn(await getAccessToken(account, { force: true }));
    }
    throw err;
  }
}

const userInfoSchema = z.object({
  user: z.object({
    open_id: z.string(),
    union_id: z.string().optional(),
    avatar_url: z.string().optional(),
    display_name: z.string().optional(),
    username: z.string().optional(),
  }),
});

export async function getUserInfo(accessToken: string) {
  const fields = "open_id,union_id,avatar_url,display_name,username";
  const data = await tiktokApi(`/v2/user/info/?fields=${fields}`, accessToken, { schema: userInfoSchema });
  return data.user;
}
