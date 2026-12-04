import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { env } from "@/lib/env";

// Login Kit for Web (OAuth v2): https://developers.tiktok.com/doc/login-kit-web
const AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/";
const TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";
const REVOKE_URL = "https://open.tiktokapis.com/v2/oauth/revoke/";

export const TIKTOK_SCOPES = ["user.info.basic", "user.info.profile", "video.upload"] as const;
export const OAUTH_COOKIE = "0db_tiktok_oauth";
export const OAUTH_COOKIE_PATH = "/api/tiktok";
const STATE_TTL_SEC = 10 * 60;
const STATE_AUDIENCE = "tiktok-oauth";

// TikTok documents PKCE (hex-encoded SHA-256) for desktop/mobile only; web apps use client_secret.
// The verifier is always generated and kept in the signed state; set TIKTOK_USE_PKCE=true to send it.
const pkceEnabled = () => process.env.TIKTOK_USE_PKCE === "true";

const stateKey = () => new TextEncoder().encode(env.AUTH_SECRET);

export function redirectUri() {
  return `${env.APP_URL.replace(/\/+$/, "")}/api/tiktok/callback`;
}

function base64url(bytes: Uint8Array) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(bytes: number) {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function sha256Hex(input: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const statePayload = z.object({
  nonce: z.string().min(16),
  uid: z.uuid(),
  cv: z.string().min(43).max(128),
  tz: z.string().max(64).optional(),
  rc: z.uuid().optional(),
});
export type OAuthState = z.infer<typeof statePayload>;

/** Builds the TikTok authorize URL and the signed state cookie to set alongside the redirect. */
export async function beginAuthorization(opts: { userId: string; timezone?: string; reconnectAccountId?: string }) {
  const nonce = randomToken(24);
  // 64 random bytes → 86 unreserved characters (within PKCE's 43–128 range).
  const codeVerifier = randomToken(64);
  const payload: OAuthState = {
    nonce,
    uid: opts.userId,
    cv: codeVerifier,
    ...(opts.timezone ? { tz: opts.timezone } : {}),
    ...(opts.reconnectAccountId ? { rc: opts.reconnectAccountId } : {}),
  };
  const cookieValue = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(STATE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${STATE_TTL_SEC}s`)
    .sign(stateKey());

  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_key", env.TIKTOK_CLIENT_KEY ?? "");
  url.searchParams.set("scope", TIKTOK_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("state", nonce);
  if (pkceEnabled()) {
    url.searchParams.set("code_challenge", await sha256Hex(codeVerifier));
    url.searchParams.set("code_challenge_method", "S256");
  }

  return {
    url: url.toString(),
    cookie: {
      name: OAUTH_COOKIE,
      value: cookieValue,
      options: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
        path: OAUTH_COOKIE_PATH,
        maxAge: STATE_TTL_SEC,
      },
    },
  };
}

/** Verifies the signed cookie, the `state` echo and that the same user is signed in. */
export async function verifyState(
  cookieValue: string | undefined,
  stateParam: string | null,
  userId: string,
): Promise<OAuthState | null> {
  if (!cookieValue || !stateParam) return null;
  try {
    const { payload } = await jwtVerify(cookieValue, stateKey(), {
      algorithms: ["HS256"],
      audience: STATE_AUDIENCE,
    });
    const parsed = statePayload.safeParse(payload);
    if (!parsed.success) return null;
    if (!timingSafeEqual(parsed.data.nonce, stateParam)) return null;
    if (parsed.data.uid !== userId) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export class TikTokOAuthError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const tokenSuccess = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number(),
  refresh_token: z.string().min(1),
  refresh_expires_in: z.coerce.number(),
  open_id: z.string().min(1),
  scope: z.string().default(""),
  token_type: z.string().optional(),
});
const tokenError = z.object({
  error: z.string(),
  error_description: z.string().optional(),
  log_id: z.string().optional(),
});

export type TokenSet = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
  openId: string;
  scopes: string[];
};

async function postForm(url: string, body: Record<string, string>) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams(body).toString(),
    cache: "no-store",
  });
  const json: unknown = await res.json().catch(() => ({}));
  return { res, json };
}

async function tokenRequest(body: Record<string, string>): Promise<TokenSet> {
  const { res, json } = await postForm(TOKEN_URL, {
    client_key: env.TIKTOK_CLIENT_KEY ?? "",
    client_secret: env.TIKTOK_CLIENT_SECRET ?? "",
    ...body,
  });
  const ok = tokenSuccess.safeParse(json);
  if (ok.success) {
    const now = Date.now();
    return {
      accessToken: ok.data.access_token,
      refreshToken: ok.data.refresh_token,
      accessTokenExpiresAt: new Date(now + ok.data.expires_in * 1000),
      refreshTokenExpiresAt: new Date(now + ok.data.refresh_expires_in * 1000),
      openId: ok.data.open_id,
      scopes: ok.data.scope.split(",").map((s) => s.trim()).filter(Boolean),
    };
  }
  const err = tokenError.safeParse(json);
  throw new TikTokOAuthError(
    err.success ? err.data.error : `http_${res.status}`,
    err.success ? (err.data.error_description ?? err.data.error) : `TikTok token request failed (${res.status})`,
  );
}

export function exchangeCode(code: string, codeVerifier: string) {
  return tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri(),
    ...(pkceEnabled() ? { code_verifier: codeVerifier } : {}),
  });
}

export function refreshTokens(refreshToken: string) {
  return tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
}

/** Best-effort: disconnects the app from the TikTok account. */
export async function revokeToken(accessToken: string): Promise<boolean> {
  try {
    const { res } = await postForm(REVOKE_URL, {
      client_key: env.TIKTOK_CLIENT_KEY ?? "",
      client_secret: env.TIKTOK_CLIENT_SECRET ?? "",
      token: accessToken,
    });
    return res.ok;
  } catch {
    return false;
  }
}
