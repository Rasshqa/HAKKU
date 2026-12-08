import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_SECONDS,
  createOAuthStateToken,
  createPkceChallenge,
  generateRandomUrlSafeString,
  getCanonicalOrigin,
  sanitizeCallbackPath,
} from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const origin = getCanonicalOrigin(request.url);

  if (!clientId) {
    const errorUrl = new URL("/auth/masuk", origin);
    errorUrl.searchParams.set(
      "error_description",
      "Konfigurasi GOOGLE_CLIENT_ID belum diatur di server."
    );
    return NextResponse.redirect(errorUrl);
  }

  const callbackUrl = sanitizeCallbackPath(
    request.nextUrl.searchParams.get("callbackUrl")
  );
  const state = generateRandomUrlSafeString(24);
  const codeVerifier = generateRandomUrlSafeString(32);
  const codeChallenge = await createPkceChallenge(codeVerifier);
  const signedStateCookie = await createOAuthStateToken(
    state,
    codeVerifier,
    callbackUrl
  );

  const redirectUri = `${origin}/api/auth/google/callback`;
  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", state);
  googleAuthUrl.searchParams.set("code_challenge", codeChallenge);
  googleAuthUrl.searchParams.set("code_challenge_method", "S256");
  googleAuthUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(googleAuthUrl);
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, signedStateCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });

  return response;
}
