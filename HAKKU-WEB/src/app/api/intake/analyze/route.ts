import { NextRequest, NextResponse } from "next/server";
import { IntakeRequestSchema } from "@/modules/ai/types";
import { getAIProvider } from "@/modules/ai/factory";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  detectLowEffortSpam,
  enforceGlobalAiQuota,
  getCachedAiResponse,
  setCachedAiResponse,
} from "@/lib/ai-guard";
import { getServerSessionUser } from "@/lib/auth/server";
import {
  assertJsonBodySize,
  detectPromptInjection,
  sanitizeTextInput,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  // 1. Cek autentikasi pengguna: Analisis kasus berbasis AI wajib login
  const user = await getServerSessionUser(request);
  if (!user && process.env.NODE_ENV !== "test") {
    return NextResponse.json(
      {
        success: false,
        error:
          "Akses ditolak. Analisis kronologi hukum berbasis AI memerlukan autentikasi akun Google.",
        requiresAuth: true,
      },
      { status: 401 }
    );
  }

  // 2. Rate Limiting & Global AI Budget (hemat token & anti-abuse)
  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 4, hourlyLimit: 15 },
    "intake-analyze"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const globalQuotaResponse = enforceGlobalAiQuota(request, user?.id);
  if (globalQuotaResponse) {
    return globalQuotaResponse;
  }

  const sizeError = assertJsonBodySize(request, 32 * 1024);
  if (sizeError) return sizeError;

  try {
    const rawBody = await request.json().catch(() => null);

    if (!rawBody) {
      return NextResponse.json(
        {
          success: false,
          error: "Format request tidak valid. Diperlukan JSON body.",
        },
        { status: 400 }
      );
    }

    const parseResult = IntakeRequestSchema.safeParse(rawBody);

    if (!parseResult.success) {
      const errorMessages = parseResult.error.issues
        .map((issue) => issue.message)
        .join(", ");

      return NextResponse.json(
        {
          success: false,
          error: `Validasi gagal: ${errorMessages}`,
          details: parseResult.error.issues,
        },
        { status: 400 }
      );
    }

    const cleanedStory = sanitizeTextInput(parseResult.data.story);
    if (detectPromptInjection(cleanedStory)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Input terdeteksi mengandung instruksi sistem tidak wajar. Harap tuliskan kronologi masalah hukum Anda secara normal.",
        },
        { status: 400 }
      );
    }

    if (detectLowEffortSpam(cleanedStory)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Cerita terdeteksi tidak wajar atau berisi pengulangan karakter/kata. Harap jelaskan masalah hukum Anda secara singkat dan jelas.",
        },
        { status: 400 }
      );
    }

    const cached = getCachedAiResponse<{
      analysis: unknown;
      provider: string;
    }>("intake", cleanedStory);
    if (cached) {
      return NextResponse.json(
        {
          success: true,
          data: cached.analysis,
          provider: cached.provider,
          cached: true,
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        }
      );
    }

    const provider = getAIProvider();
    const analysis = await provider.analyzeIntake(cleanedStory);
    setCachedAiResponse("intake", cleanedStory, {
      analysis,
      provider: provider.name,
    });

    return NextResponse.json(
      {
        success: true,
        data: analysis,
        provider: provider.name,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error: unknown) {
    console.error("[HAKKU API] Error processing intake analysis:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan internal pada server saat menganalisis cerita perkara.",
      },
      { status: 500 }
    );
  }
}
