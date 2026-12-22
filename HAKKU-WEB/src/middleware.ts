import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/session";

// Halaman yang membutuhkan sesi autentikasi pengguna:
// 1. /akun (Ruang data pribadi dan dokumen tersimpan)
// 2. /konsultasi (Wawancara AI interaktif berbasis Gemini)
// 3. /pendampingan (Alur pendampingan terpandu berbasis AI)
const PROTECTED_ROUTES = ["/akun", "/konsultasi", "/pendampingan"];

// Blokir jalur probing umum, log, debug, dan metadata sensitif (OWASP Vector #3 & #13)
const BLOCKED_PROBE_PREFIXES = [
  "/admin",
  "/wp-admin",
  "/wp-login",
  "/phpmyadmin",
  "/.env",
  "/.git",
  "/.vercel",
  "/logs",
  "/log",
  "/debug",
  "/trace",
  "/metrics",
  "/server-status",
  "/api/logs",
  "/api/debug",
  "/api/env",
  "/api/config",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const lowerPath = pathname.toLowerCase();

  if (
    BLOCKED_PROBE_PREFIXES.some(
      (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`)
    )
  ) {
    return new NextResponse("Not Found", { status: 404 });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const isProtectedRoute = PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (isProtectedRoute) {
    const rawCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const sessionUser = await verifySessionToken(rawCookie);

    if (!sessionUser) {
      const loginUrl = new URL("/auth/masuk", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
