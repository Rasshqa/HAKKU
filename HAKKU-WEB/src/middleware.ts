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

// Blokir jalur probing umum (OWASP Vector #3 & #13)
const BLOCKED_PROBE_PREFIXES = [
  "/admin",
  "/wp-admin",
  "/wp-login",
  "/phpmyadmin",
  "/.env",
  "/.git",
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
    /*
     * Match all request paths except for:
     * - api (API routes ditangani langsung oleh route handlers)
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - asset file statis (.png, .svg, .ico, etc.)
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
