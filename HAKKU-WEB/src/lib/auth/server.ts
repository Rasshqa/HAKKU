import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { getCaseSchema, getDatabasePool } from "@/modules/db/client";
import {
  SESSION_COOKIE_NAME,
  SessionUser,
  verifySessionToken,
} from "@/lib/auth/session";

export type { SessionUser };

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Menghasilkan UUID valid (RFC 4122) secara deterministik dari seed (email/sub)
 * agar selalu kompatibel dengan kolom `users.id UUID` dan `cases.user_id UUID` di PostgreSQL.
 */
export function toDeterministicUuid(seed: string): string {
  if (UUID_REGEX.test(seed)) return seed.toLowerCase();
  const hash = crypto.createHash("sha256").update(seed.toLowerCase()).digest("hex");
  const versionByte = ((parseInt(hash.slice(12, 14), 16) & 0x0f) | 0x40)
    .toString(16)
    .padStart(2, "0");
  const variantByte = ((parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, "0");
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `${versionByte}${hash.slice(14, 16)}`,
    `${variantByte}${hash.slice(18, 20)}`,
    hash.slice(20, 32),
  ].join("-");
}

export async function resolveCanonicalUserIdByEmail(
  fallbackId: string,
  email: string,
  name: string
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const safeUuid = toDeterministicUuid(normalizedEmail || fallbackId);
  const pool = getDatabasePool();
  if (!pool || !normalizedEmail) return safeUuid;

  try {
    const schema = await getCaseSchema(pool);
    const existing = await pool.query<{ id: string }>(
      `SELECT id FROM ${schema}.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      return existing.rows[0].id;
    }

    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO ${schema}.users (id, display_name, email, created_at, updated_at)
       VALUES ($1::uuid, $2, $3, NOW(), NOW())
       ON CONFLICT (email) DO UPDATE
         SET display_name = EXCLUDED.display_name,
             updated_at = NOW()
       RETURNING id`,
      [safeUuid, name.trim() || "Pengguna HAKKU", normalizedEmail]
    );
    if (!inserted.rows[0]) throw new Error("Missing account");
    return inserted.rows[0].id;
  } catch {
    throw new Error("Account lookup unavailable");
  }
}

async function verifyMobileGoogleBearerToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`,
      { cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      exp?: string | number;
      iss?: string;
      name?: string;
      picture?: string;
      aud?: string;
    };

    const isVerified =
      payload.email_verified === true || payload.email_verified === "true";
    if (!payload.sub || !payload.email || !isVerified ||
        !["accounts.google.com","https://accounts.google.com"].includes(payload.iss ?? "") ||
        !Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= Date.now() / 1000) {
      return null;
    }

    const allowedAudiences = [
      process.env.GOOGLE_MOBILE_CLIENT_ID?.trim(),
      process.env.GOOGLE_IOS_CLIENT_ID?.trim(),
      process.env.GOOGLE_CLIENT_ID?.trim(),
    ].filter((v): v is string => Boolean(v));

    if (
      allowedAudiences.length === 0 ||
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
    return token.length > 20 ? verifyMobileGoogleBearerToken(token) : null;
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
