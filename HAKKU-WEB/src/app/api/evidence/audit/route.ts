import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { EvidenceAuditInputSchema } from "@/modules/evidence/schema";
import {
  evaluateEvidenceReadiness,
  EVIDENCE_TYPE_LABELS,
} from "@/modules/evidence/evaluator";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  AI_BUDGET_LIMITS,
  reserveAiQuota,
  enforceGlobalAiQuota,
} from "@/lib/ai-guard";
import { getServerSessionUser } from "@/lib/auth/server";
import { resolveActiveAIConfig } from "@/modules/ai/factory";
import { callOpenAICompatibleChat } from "@/modules/ai/openai-compatible";
import { hasGeneratedCitation, scrubPiiForLlm } from "@/modules/ai/privacy";
import {
  assertJsonBodySize,
  detectPromptInjection,
  sanitizeTextInput,
} from "@/lib/security";

export interface GroundingSourceItem {
  title: string;
  uri: string;
}

export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      typeLabels: EVIDENCE_TYPE_LABELS,
    },
  });
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 10, hourlyLimit: 50 },
    "evidence-audit"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const sizeError = assertJsonBodySize(request, 128 * 1024);
  if (sizeError) {
    return sizeError;
  }

  try {
    const rawBody = await readBoundedJson(request, 128 * 1024);
    const parseResult = EvidenceAuditInputSchema.safeParse(rawBody);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Format input audit alat bukti tidak valid.",
          details: parseResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const cleanCaseTitle = sanitizeTextInput(parseResult.data.caseTitle);
    if (!cleanCaseTitle || detectPromptInjection(cleanCaseTitle)) {
      return NextResponse.json(
        {
          success: false,
          error: "Judul perkara tidak valid atau mengandung pola instruksi terlarang.",
        },
        { status: 400 }
      );
    }

    const sanitizedData = {
      ...parseResult.data,
      caseTitle: cleanCaseTitle,
    };

    const evaluation = evaluateEvidenceReadiness(sanitizedData);
    let groundingSummary = "";
    const groundingSources: GroundingSourceItem[] = [];

    if (parseResult.data.includeSearchGrounding) {
      const user = await getServerSessionUser(request);
      if (!user) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Fitur AI Search Grounding memerlukan login. Silakan masuk dengan akun Google terlebih dahulu.",
            requiresAuth: true,
          },
          { status: 401 }
        );
      }

      if (user?.id && !(await reserveAiQuota(user.id))) {
      return NextResponse.json({success:false,error:"Kuota AI tercapai. Coba lagi nanti."},{status:429});
    }
        const globalQuotaResponse = enforceGlobalAiQuota(request, user?.id);
      if (globalQuotaResponse) {
        return globalQuotaResponse;
      }

      const aiConfig = resolveActiveAIConfig();
      const apiKey = aiConfig.apiKey;
      // External search only needs the types and availability of exhibits.
      const inventory = [...new Set(parseResult.data.evidences
        .filter(item => item.isAvailable)
        .map(item => EVIDENCE_TYPE_LABELS[item.type]))];

      {
        const auditPrompt = `Susun panduan awal untuk memeriksa kelengkapan dokumen.
Gunakan hanya jenis dokumen di bawah. Bedakan langkah praktis dari aturan hukum.
Jangan simpulkan keabsahan, hasil perkara, atau fakta yang tidak diberikan.
Batasi jawaban pada langkah praktis tanpa menyebut pasal atau peraturan. Jelaskan bila perlu peninjauan.
Jenis dokumen yang ditandai tersedia — ${inventory.join(", ") || "belum ada"}.`;

        if (aiConfig.provider === "9router" && apiKey && apiKey !== "your_api_key_here") {
          try {
            const reply = await callOpenAICompatibleChat({
              baseUrl: aiConfig.baseUrl,
              apiKey,
              model: aiConfig.modelName,
              temperature: 0.2,
              maxTokens: AI_BUDGET_LIMITS.maxOutputTokens.evidenceAudit,
              messages: [
                {
                  role: "system",
                  content:
                    "Anda adalah auditor alat bukti hukum positif Indonesia tingkat senior di platform HAKKU. Berikan 4 poin audit yang akurat, konkret, ramah warga awam, bebas pasal fiktif, dan langsung bisa dipraktikkan.",
                },
                { role: "user", content: auditPrompt },
              ],
            });

            if (reply) {
              groundingSummary = reply.trim();
            }
          } catch {
            console.warn("[HAKKU 9router Evidence Audit] Trying Gemini/local fallback:");
          }
        }

        const geminiKeyToUse =
          aiConfig.provider === "gemini" ? apiKey : aiConfig.geminiFallbackApiKey;
        const geminiModelToUse =
          aiConfig.provider === "gemini"
            ? aiConfig.modelName
            : aiConfig.geminiFallbackModelName;

        if (!groundingSummary && geminiKeyToUse && geminiKeyToUse !== "your_api_key_here") {
          try {
            const ai = new GoogleGenAI({httpOptions:{timeout:6000},
              apiKey: geminiKeyToUse,
            });

            const response = await ai.models.generateContent({
              model: geminiModelToUse,
              contents: scrubPiiForLlm(auditPrompt).scrubbed,
              config: {
                maxOutputTokens: AI_BUDGET_LIMITS.maxOutputTokens.evidenceAudit,
                tools: [{ googleSearch: {} }],
              },
            });

            if (response.text) {
              groundingSummary = response.text.trim();
            }

            const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(chunks)) {
              for (const chunk of chunks) {
                if (chunk?.web?.uri && /^https:\/\//i.test(chunk.web.uri) && chunk.web.title) {
                  groundingSources.push({
                    title: chunk.web.title,
                    uri: chunk.web.uri,
                  });
                }
              }
            }
          } catch {
            console.warn("[HAKKU Search Grounding] Fallback used");
          }
        }

      }

      if (hasGeneratedCitation(groundingSummary)) {
        groundingSummary = "";
        groundingSources.length = 0;
      }
      if (!groundingSummary) {
        groundingSummary = "Analisis otomatis tidak tersedia. Simpan berkas asli, sumber dan waktu perolehan. Mintalah pendamping hukum memeriksa keaslian serta prosedur perolehan bukti.";
        groundingSources.push({
          title: "UU 1/2024 tentang perubahan UU ITE",
          uri: "https://peraturan.go.id/files/uu-no-1-tahun-2024.pdf",
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ...evaluation,
        groundingSummary,
        groundingSources,
      },
    });
  } catch {
    console.error("[HAKKU Evidence Audit API Error]:");
    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan internal saat mengevaluasi kekuatan alat bukti.",
      },
      { status: 500 }
    );
  }
}
