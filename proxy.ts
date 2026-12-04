import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PROTECTED = ["/manager", "/account", "/fonts"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  const token = request.cookies.get("0db_session")?.value;
  const secret = new TextEncoder().encode(
    process.env.AUTH_SECRET ?? "dev-insecure-secret-change-me-in-production",
  );
  if (token) {
    try {
      await jwtVerify(token, secret, { algorithms: ["HS256"] });
      return NextResponse.next();
    } catch {}
  }
  const url = new URL("/auth/login", request.url);
  url.searchParams.set("redirect", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/manager/:path*", "/account/:path*", "/fonts/:path*"],
};
