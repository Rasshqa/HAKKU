import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { AnalyzeContractInputSchema } from "@/modules/contract/types";
import { analyzeContractClauses } from "@/modules/contract/analyzer";
import { enhanceContractAuditWithAI } from "@/modules/contract/ai-enhancer";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  detectLowEffortSpam,
  reserveAiQuota,
  enforceGlobalAiQuota,
} from "@/lib/ai-guard";
import { getServerSessionUser } from "@/lib/auth/server";
import { detectPromptInjection } from "@/lib/security";

export async function POST(req: NextRequest) {
  const rateLimitResponse = enforceRateLimit(
    req,
    { burstLimit: 3, hourlyLimit: 12 },
    "contract-analyze"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  try {
    const body = await readBoundedJson(req, 128 * 1024);
    const parsed = AnalyzeContractInputSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error:
            parsed.error.issues[0]?.message ||
            "Input teks kontrak tidak valid.",
        },
        { status: 400 }
      );
    }

    const { contractType, contractText } = parsed.data;
    if (detectPromptInjection(contractText)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Teks kontrak terdeteksi mengandung instruksi sistem tidak wajar. Harap masukkan isi perjanjian asli saja.",
        },
        { status: 400 }
      );
    }

    if (detectLowEffortSpam(contractText)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Teks kontrak terdeteksi tidak wajar atau berisi pengulangan acak. Harap tempel naskah perjanjian yang valid.",
        },
        { status: 400 }
      );
    }

    const baselineResult = analyzeContractClauses(contractType, contractText);

    // Peningkatan analisis AI hanya untuk user terautentikasi & dalam kuota global (anti-abuse bot)
    const user = await getServerSessionUser(req);
    const canUseAi =
      enforceGlobalAiQuota(req, user?.id) === null && !!user && await reserveAiQuota(user.id);

    const result = canUseAi
      ? await enhanceContractAuditWithAI(contractType, contractText, baselineResult)
      : baselineResult;


    return NextResponse.json(
      {
        success: true,
        data: result,
      },
      { status: 200 }
    );
  } catch {
    console.error("[POST /api/contract/analyze] Error:");
    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan saat menganalisis klausul kontrak.",
      },
      { status: 500 }
    );
  }
}
