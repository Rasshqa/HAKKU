import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { IntakeRequestSchema } from "@/modules/ai/types";
import { getAIProvider } from "@/modules/ai/factory";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  detectLowEffortSpam,
  reserveAiQuota,
  enforceGlobalAiQuota,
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
  if (!user) {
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

  if (user && !(await reserveAiQuota(user.id))) {
    return NextResponse.json({success:false,error:"Kuota AI tercapai. Coba lagi nanti."},{status:429});
  }
  const globalQuotaResponse = enforceGlobalAiQuota(request, user?.id);
  if (globalQuotaResponse) {
    return globalQuotaResponse;
  }

  const sizeError = assertJsonBodySize(request, 32 * 1024);
  if (sizeError) return sizeError;

  try {
    const rawBody = await readBoundedJson(request, 128 * 1024);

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

    const provider = getAIProvider();
    const analysis = await provider.analyzeIntake(cleanedStory);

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
  } catch {
    console.error("[HAKKU API] Error processing intake analysis:");

    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan internal pada server saat menganalisis cerita perkara.",
      },
      { status: 500 }
    );
  }
}
