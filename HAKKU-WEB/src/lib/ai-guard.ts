import { scrubPiiForLlm, wrapUserInputForPrompt } from "../modules/ai/privacy";
import { getDatabasePool } from "@/modules/db/client";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit, getClientIp } from "./rate-limiter";

/**
 * Konfigurasi anggaran token & batas harian global per pengguna/IP
 * untuk mencegah penyalahgunaan (abuse) dan menjaga efisiensi kuota 9router/Gemini.
 */
export const AI_BUDGET_LIMITS = {
  globalBurstPerMin: 6,
  globalPerHour: 20,
  globalPerDay: 60,
  maxOlderChatChars: 480,
  maxIntakeCharsForLlm: 2500,
  maxContractCharsForLlm: 8000,
  maxOutputTokens: {
    intake: 950,
    chat: 1100,
    contract: 1100,
    evidenceAudit: 750,
  },
} as const;

const dailyUsageMap = new Map<string, { count: number; resetAt: number }>();

/**
 * Deteksi spam/teks acak (flooding huruf berulang atau kata diulang terus-menerus)
 * agar tidak membakar token LLM secara sia-sia.
 */
export function detectLowEffortSpam(rawText: string): boolean {
  const text = rawText.trim();
  if (text.length < 5) return false;

  // 1. Karakter tunggal berulang >= 12 kali (contoh: "aaaaaaaaaaaa" atau "????????????")
  if (/(.)\1{11,}/i.test(text)) {
    return true;
  }

  // 2. Rasio kata unik sangat rendah pada teks panjang (spam copy-paste kata sama)
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length >= 16) {
    const uniqueRatio = new Set(words).size / words.length;
    if (uniqueRatio < 0.22) {
      return true;
    }
  }

  return false;
}

/**
 * Mengompresi pesan riwayat lama pada sliding window agar hemat 40-60% input token
 * tanpa menghilangkan pesan terbaru pengguna.
 */
export function compressChatMessageForLlm(
  content: string,
  isRecentMessage: boolean
): string {
  const cleaned = content.replace(/\s+/g, " ").trim();
  if (isRecentMessage || cleaned.length <= AI_BUDGET_LIMITS.maxOlderChatChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, AI_BUDGET_LIMITS.maxOlderChatChars)}... [diringkas untuk efisiensi]`;
}

/**
 * Pembatasan kuota AI global per pengguna/IP (per menit, per jam, dan per 24 jam).
 */
export function enforceGlobalAiQuota(
  request: NextRequest,
  userId?: string | null
): NextResponse | null {
  if (process.env.NODE_ENV === "test") {
    return null;
  }

  const identity = userId ? `uid:${userId}` : `ip:${getClientIp(request)}`;

  // 1. Burst & hourly global limit across ALL AI endpoints
  const shortLimit = enforceRateLimit(
    request,
    {
      burstLimit: AI_BUDGET_LIMITS.globalBurstPerMin,
      hourlyLimit: AI_BUDGET_LIMITS.globalPerHour,
    },
    `ai-global-${identity}`
  );
  if (shortLimit) {
    return shortLimit;
  }

  // 2. Daily 24h cap per user/IP
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  let daily = dailyUsageMap.get(identity);

  if (!daily || now > daily.resetAt) {
    if (dailyUsageMap.size >= 5000) {
      const oldest = dailyUsageMap.keys().next().value;
      if (oldest) dailyUsageMap.delete(oldest);
    }
    daily = { count: 0, resetAt: now + dayMs };
    dailyUsageMap.set(identity, daily);
  }

  if (daily.count >= AI_BUDGET_LIMITS.globalPerDay) {
    const retryAfterSec = Math.max(60, Math.ceil((daily.resetAt - now) / 1000));
    const hoursLeft = Math.max(1, Math.ceil(retryAfterSec / 3600));
    return NextResponse.json(
      {
        success: false,
        error: `Kuota harian AI Anda telah mencapai batas (${AI_BUDGET_LIMITS.globalPerDay} permintaan/24 jam). Anda tetap dapat memakai kalkulator, draf surat, dan perangkat offline, atau coba lagi dalam ±${hoursLeft} jam.`,
        rateLimit: {
          retryAfterSec,
          reason: "daily",
          limit: AI_BUDGET_LIMITS.globalPerDay,
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": retryAfterSec.toString(),
          "X-RateLimit-Limit": AI_BUDGET_LIMITS.globalPerDay.toString(),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  daily.count += 1;
  return null;
}

export function resetAiGuardStateForTest(): void {
  dailyUsageMap.clear();
}

// The three reservations and the quota check share one transaction across instances.
export async function reserveAiQuota(userId: string, limits = AI_BUDGET_LIMITS) {
  const pool = getDatabasePool();
  if (!pool) {
    if (process.env.NODE_ENV === "production") throw new Error("Quota storage unavailable");
    return true;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{period_seconds: number, requests:number}>(`
      INSERT INTO public.ai_usage_windows AS w(owner_id, period_seconds)
      SELECT $1, seconds FROM unnest(ARRAY[60,3600,86400]) AS seconds ORDER BY seconds
      ON CONFLICT (owner_id, period_seconds) DO UPDATE SET
        requests=CASE WHEN w.started_at + w.period_seconds * interval '1 second' <= now()
                      THEN 1 ELSE w.requests + 1 END,
        started_at=CASE WHEN w.started_at + w.period_seconds * interval '1 second' <= now()
                        THEN now() ELSE w.started_at END
      RETURNING period_seconds,requests`, [userId]);
    const maxima: Record<number,number> = {
      60: limits.globalBurstPerMin, 3600: limits.globalPerHour, 86400: limits.globalPerDay,
    };
    const allowed = result.rows.every(row => row.requests <= maxima[row.period_seconds]);
    await client.query(allowed ? "COMMIT" : "ROLLBACK");
    return allowed;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Mobile sends a sliding window. Count accepted requests without storing chat content.
export async function reserveConsultationTurn(
  owner: string, sessionId: string, reported: number, maximum: number
): Promise<number> {
  const pool = getDatabasePool();
  if (!pool) {
    if (process.env.NODE_ENV === "production") throw new Error("Session storage unavailable");
    return reported;
  }
  if (reported > maximum) return reported;
  const sessionHash = createHash("sha256").update(sessionId).digest("hex");
  const result = await pool.query<{ turns: number }>(`
    INSERT INTO public.consultation_turns AS s(owner_id, session_hash, turns)
    VALUES ($1, $2, $3)
    ON CONFLICT (owner_id, session_hash) DO UPDATE SET
      turns = GREATEST(s.turns + 1, EXCLUDED.turns), updated_at = now()
    WHERE s.turns < $4
    RETURNING turns`, [owner, sessionHash, reported, maximum]);
  return result.rows[0]?.turns ?? maximum + 1;
}

// Redact the complete span before truncating. A length limit can split a phone number or email.
export function providerTurn(input: string, recent: boolean) {
  const result = scrubPiiForLlm(input);
  return {
    redactedCount: result.redactedCount,
    message: {
      role: "user" as const,
      content: wrapUserInputForPrompt("pesan_warga", compressChatMessageForLlm(result.scrubbed, recent)),
    },
  };
}

export function prepareConversation(
  history: ReadonlyArray<{role:string; content:string}>,
  limit: number
) {
  const users = history.filter(m => m.role === "user");
  // Check adjacent user turns before the context window drops the first fragment.
  return users.map(({content}, index) => {
    const previous = users[index - 1]?.content ?? "";
    const next = users[index + 1]?.content ?? "";
    const splitLeft = /\p{Nd}[\s().+/_-]*$/u.test(previous) && /^[\s().+/_-]*\p{Nd}/u.test(content);
    const splitRight = /\p{Nd}[\s().+/_-]*$/u.test(content) && /^[\s().+/_-]*\p{Nd}/u.test(next);
    const hidden = "[IDENTITAS_DISAMARKAN]";
    if (splitLeft) content = content.replace(/^[\p{Nd}\s().+/_-]+/u, hidden);
    if (splitRight) content = content.replace(/[\p{Nd}\s().+/_-]+$/u, hidden);
    return {content, split:splitLeft || splitRight};
  }).slice(-limit).map(({content,split},index,turns) => {
    const turn = providerTurn(content,index >= turns.length - 2);
    if (split) turn.redactedCount++;
    return turn;
  });
}
