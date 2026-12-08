import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { getDatabasePool } from "@/modules/db/client";
import {
  SESSION_COOKIE_NAME,
  SessionUser,
  verifySessionToken,
} from "@/lib/auth/session";

export type { SessionUser };

export async function resolveCanonicalUserIdByEmail(
  fallbackId: string,
  email: string,
  name: string
): Promise<string> {
  const pool = getDatabasePool();
  if (!pool || !email) return fallbackId;
  try {
    const existing = await pool.query<{ id: string }>(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email]
    );
    if (existing.rows.length > 0) {
      return existing.rows[0].id;
    }
    await pool.query(
      `INSERT INTO users (id, email, full_name, created_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (id) DO NOTHING`,
      [fallbackId, email.toLowerCase(), name || "Pengguna HAKKU"]
    );
    return fallbackId;
  } catch {
    return fallbackId;
  }
}

async function verifyMobileGoogleBearerToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      aud?: string;
    };

    const isVerified =
      payload.email_verified === true || payload.email_verified === "true";
    if (!payload.sub || !payload.email || !isVerified) {
      return null;
    }

    const allowedAudiences = [
      process.env.GOOGLE_MOBILE_CLIENT_ID?.trim(),
      process.env.GOOGLE_IOS_CLIENT_ID?.trim(),
      process.env.GOOGLE_CLIENT_ID?.trim(),
    ].filter((v): v is string => Boolean(v));

    if (
      allowedAudiences.length > 0 &&
      (!payload.aud || !allowedAudiences.includes(payload.aud))
    ) {
      return null;
    }

    const canonicalId = await resolveCanonicalUserIdByEmail(
      `google_${payload.sub}`,
      payload.email,
      payload.name || ""
    );

    return {
      id: canonicalId,
      name: payload.name || payload.email.split("@")[0],
      email: payload.email,
      image: payload.picture,
    };
  } catch {
    return null;
  }
}

/**
 * Mendapatkan user session di server-side:
 * 1. Mobile Bearer Token (Google ID Token dari aplikasi Flutter Android/iOS)
 * 2. Web HttpOnly Session Cookie (Google OAuth langsung hakku.biz.id)
 */
export async function getServerSessionUser(
  req?: NextRequest
): Promise<SessionUser | null> {
  // 1. Mobile Bearer Token
  const authHeader = req?.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 20) {
      const mobileUser = await verifyMobileGoogleBearerToken(token);
      if (mobileUser) return mobileUser;
    }
  }

  // 2. Web HttpOnly Signed Session Cookie
  try {
    let rawCookie: string | undefined;
    if (req) {
      rawCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    } else {
      const cookieStore = await cookies();
      rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    }

    if (!rawCookie) return null;
    const sessionUser = await verifySessionToken(rawCookie);
    if (!sessionUser) return null;

    const canonicalId = await resolveCanonicalUserIdByEmail(
      sessionUser.id,
      sessionUser.email,
      sessionUser.name
    );

    return {
      ...sessionUser,
      id: canonicalId,
    };
  } catch {
    return null;
  }
}
