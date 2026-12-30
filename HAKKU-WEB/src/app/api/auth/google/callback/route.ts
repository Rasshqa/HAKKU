import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSessionToken,
  getCanonicalOrigin,
  sanitizeCallbackPath,
  verifyOAuthStateToken,
} from "@/lib/auth/session";
import { resolveCanonicalUserIdByEmail } from "@/lib/auth/server";

function redirectWithError(origin: string, code: string) {
  const url = new URL("/auth/masuk", origin);
  url.searchParams.set("error", code);
  const res = NextResponse.redirect(url);
  res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
  return res;
}

export async function GET(request: NextRequest) {
  const origin = getCanonicalOrigin(request.url);
  const searchParams = request.nextUrl.searchParams;

  const oauthError = searchParams.get("error");
  if (oauthError) {
    return redirectWithError(origin, oauthError);
  }

  const code = searchParams.get("code");
  const returnedState = searchParams.get("state");
  const rawStateCookie = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !returnedState || !rawStateCookie) {
    return redirectWithError(origin, "invalid_oauth_request");
  }

  const statePayload = await verifyOAuthStateToken(rawStateCookie);
  if (!statePayload || statePayload.state !== returnedState) {
    return redirectWithError(origin, "invalid_oauth_state");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectWithError(origin, "oauth_not_configured");
  }

  const redirectUri = `${origin}/api/auth/google/callback`;

  try {
    // 1. Tukar authorization code + PKCE verifier ke Google Token Endpoint
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: statePayload.codeVerifier,
      }).toString(),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return redirectWithError(origin, "token_exchange_failed");
    }

    const tokenData = (await tokenRes.json()) as { id_token?: string };
    if (!tokenData.id_token) {
      return redirectWithError(origin, "missing_id_token");
    }

    // 2. Verifikasi ID Token ke Google
    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(
        tokenData.id_token
      )}`,
      { cache: "no-store" }
    );

    if (!infoRes.ok) {
      return redirectWithError(origin, "invalid_id_token");
    }

    const profile = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      aud?: string;
      iss?: string;
      exp?: string | number;
    };

    const isVerified =
      profile.email_verified === true || profile.email_verified === "true";

    if (
      !profile.sub ||
      !profile.email ||
      !isVerified ||
      !["accounts.google.com", "https://accounts.google.com"].includes(profile.iss ?? "") ||
      !Number.isFinite(Number(profile.exp)) ||
      Number(profile.exp) <= Date.now() / 1000 ||
      profile.aud !== clientId
    ) {
      return redirectWithError(origin, "unverified_google_account");
    }

    // 3. Sinkronkan user_id kanonis di PostgreSQL (menjaga sinkronisasi Web <-> Mobile)
    const canonicalId = await resolveCanonicalUserIdByEmail(
      `google_${profile.sub}`,
      profile.email,
      profile.name || ""
    );

    const sessionToken = await createSessionToken({
      id: canonicalId,
      name: profile.name || profile.email.split("@")[0],
      email: profile.email,
      image: profile.picture,
    });

    const destination = new URL(
      sanitizeCallbackPath(statePayload.callbackUrl),
      origin
    );
    const response = NextResponse.redirect(destination);
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return response;
  } catch {
    return redirectWithError(origin, "oauth_callback_error");
  }
}
