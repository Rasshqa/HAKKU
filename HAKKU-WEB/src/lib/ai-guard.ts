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
  cacheTtlMs: 10 * 60 * 1000, // 10 menit
  cacheMaxEntries: 200,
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

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const aiResponseCache = new Map<string, CacheEntry<unknown>>();
const dailyUsageMap = new Map<string, { count: number; resetAt: number }>();

function buildCacheKey(scope: string, input: string): string {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, " ");
  const digest = createHash("sha256").update(`${scope}:${normalized}`).digest("hex");
  return `${scope}:${digest}`;
}

export function getCachedAiResponse<T>(scope: string, input: string): T | null {
  const key = buildCacheKey(scope, input);
  const entry = aiResponseCache.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }

  return entry.value as T;
}

export function setCachedAiResponse<T>(
  scope: string,
  input: string,
  value: T,
  ttlMs: number = AI_BUDGET_LIMITS.cacheTtlMs
): void {
  const key = buildCacheKey(scope, input);
  if (aiResponseCache.size >= AI_BUDGET_LIMITS.cacheMaxEntries) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey) {
      aiResponseCache.delete(oldestKey);
    }
  }
  aiResponseCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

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
  aiResponseCache.clear();
  dailyUsageMap.clear();
}
