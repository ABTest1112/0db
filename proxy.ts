import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { defaultLocale, hasLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n/config";

const PROTECTED = ["/manager", "/account", "/fonts", "/dashboard", "/projects", "/media", "/exports", "/guide"];

function pickLocale(request: NextRequest): Locale {
  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  if (hasLocale(cookie)) return cookie;
  const accept = request.headers.get("accept-language") ?? "";
  return /(^|,)\s*(he|iw)\b/i.test(accept) ? "he" : defaultLocale;
}

async function signedIn(request: NextRequest) {
  const token = request.cookies.get("0db_session")?.value;
  if (!token) return false;
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-insecure-secret-change-me-in-production");
  try {
    await jwtVerify(token, secret, { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Explicit /he/... or /en/... links: remember the choice and serve without the prefix.
  const seg = pathname.split("/")[1];
  if (hasLocale(seg)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(seg.length + 1) || "/";
    const res = NextResponse.redirect(url);
    res.cookies.set(LOCALE_COOKIE, seg, { path: "/", maxAge: 31536000, sameSite: "lax" });
    return res;
  }

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !(await signedIn(request))) {
    const url = new URL("/auth/login", request.url);
    url.searchParams.set("redirect", pathname + search);
    return NextResponse.redirect(url);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${pickLocale(request)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
