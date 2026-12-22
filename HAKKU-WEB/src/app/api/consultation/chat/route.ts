import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  ChatMessage,
  buildConsultationAssessment,
  SYSTEM_CONSULTATION_PROMPT,
  MAX_CONSULTATION_TURNS,
  MAX_USER_MESSAGE_LENGTH,
  MAX_CONTEXT_MESSAGES,
} from "@/modules/ai/consultation";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  AI_BUDGET_LIMITS,
  compressChatMessageForLlm,
  detectLowEffortSpam,
  enforceGlobalAiQuota,
  getCachedAiResponse,
  setCachedAiResponse,
} from "@/lib/ai-guard";
import { getServerSessionUser } from "@/lib/auth/server";
import { resolveActiveAIConfig } from "@/modules/ai/factory";
import { OpenAIChatMessage } from "@/modules/ai/openai-compatible";
import {
  scrubPiiForLlm,
  verifyCitationsAgainstCorpus,
  wrapUserInputForPrompt,
} from "@/modules/ai/privacy";
import {
  assertJsonBodySize,
  detectPromptInjection,
  enforceSameOriginForMutation,
  logServerErrorSafely,
  sanitizeTextInput,
} from "@/lib/security";
import {
  AGENT_ACTIONS_PROMPT_INSTRUCTION,
  UserCaseBrief,
} from "@/modules/ai/actions";
import { runHakkiAgentOrchestrator } from "@/modules/ai/agent-orchestrator";
import { getCaseRepository } from "@/modules/db/repository";

const ChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().max(100).optional(),
        role: z.enum(["user", "assistant"]),
        content: z
          .string()
          .min(1, "Pesan tidak boleh kosong")
          .max(MAX_USER_MESSAGE_LENGTH, `Pesan maksimal ${MAX_USER_MESSAGE_LENGTH} karakter`),
        timestamp: z.string().max(64).optional(),
      })
    )
    .min(1, "Daftar pesan tidak boleh kosong")
    .max(50, "Maksimal 50 riwayat pesan"),
  mode: z.enum(["interview", "discussion"]).default("interview"),
});

export async function POST(request: NextRequest) {
  const originError = enforceSameOriginForMutation(request);
  if (originError) return originError;

  // 1. Cek autentikasi pengguna: Fitur berbasis AI wajib login
  const user = await getServerSessionUser(request);
  if (!user && process.env.NODE_ENV !== "test") {
    return NextResponse.json(
      {
        success: false,
        error:
          "Akses ditolak. Fitur Wawancara AI hanya dapat digunakan setelah masuk dengan akun Google.",
        requiresAuth: true,
      },
      { status: 401 }
    );
  }

  // 2. Rate Limiting & Global AI Budget: Max 6 req/min & 25 req/hour + kuota harian global
  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 6, hourlyLimit: 25 },
    "consultation-chat"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const globalQuotaResponse = enforceGlobalAiQuota(request, user?.id);
  if (globalQuotaResponse) {
    return globalQuotaResponse;
  }

  const sizeError = assertJsonBodySize(request, 128 * 1024);
  if (sizeError) {
    return sizeError;
  }

  try {
    const rawBody = await request.json().catch(() => null);

    const parseResult = ChatRequestSchema.safeParse(rawBody);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Format request konsultasi tidak valid.",
        },
        { status: 400 }
      );
    }

    const { mode } = parseResult.data;
    const allMessages = (parseResult.data.messages as ChatMessage[]).map((m) => ({
      ...m,
      content: m.role === "user" ? sanitizeTextInput(m.content) : m.content,
    }));
    const userMessages = allMessages.filter((m) => m.role === "user").map((m) => m.content);
    const userTurns = userMessages.length;
    const lastUserMessage = userMessages[userMessages.length - 1] || "";

    if (!lastUserMessage || detectPromptInjection(lastUserMessage)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Pesan mengandung pola instruksi sistem yang tidak diperbolehkan. Ceritakan fakta masalah hukum Anda secara wajar.",
        },
        { status: 400 }
      );
    }

    if (detectLowEffortSpam(lastUserMessage)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Pesan terdeteksi berisi spam atau pengulangan karakter. Harap ketik pertanyaan hukum Anda dengan jelas.",
        },
        { status: 400 }
      );
    }

    const assessment = buildConsultationAssessment(userMessages, lastUserMessage);

    // Ambil ringkasan ringan maks 3 kasus aktif milik user dengan batas waktu ketat 1.5s agar DB tidak menjadi bottleneck chat
    let userCases: UserCaseBrief[] = [];
    if (user?.id) {
      try {
        const repo = getCaseRepository();
        const records = await Promise.race([
          repo.listCases({ userId: user.id, limit: 3 }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        if (Array.isArray(records)) {
          userCases = records.map((r) => ({
            caseCode: r.caseCode,
            title: r.title,
            category: r.category,
            categoryLabel: r.categoryLabel,
            status: r.status,
          }));
        }
      } catch {
        userCases = [];
      }
    }

    // 2. Session Turn Limit: Check if user exceeded maximum turns per interview
    const isLimitExceeded = userTurns > MAX_CONSULTATION_TURNS;
    const isFinalTurn = userTurns === MAX_CONSULTATION_TURNS;
    const remainingTurns = Math.max(0, MAX_CONSULTATION_TURNS - userTurns);

    if (isLimitExceeded) {
      return NextResponse.json({
        success: true,
        data: {
          reply:
            "Batas maksimal 15 sesi tanya-jawab untuk percakapan ini telah tercapai di server. Seluruh riwayat obrolan Anda tetap aman dan otomatis tersimpan ke Riwayat Sesi. Silakan mulai Sesi Baru atau simpan berkas ke Kasus Saya untuk melanjutkan.",
          assessment,
          groundingSources: [],
          turnInfo: {
            currentTurn: userTurns,
            maxTurns: MAX_CONSULTATION_TURNS,
            remainingTurns: 0,
            isLimitReached: true,
            limitExceeded: true,
          },
        },
      });
    }

    // Context sliding window: only send latest messages to LLM to drastically reduce token costs
    const contextMessages = allMessages.slice(-MAX_CONTEXT_MESSAGES);

    // Deduplikasi respons untuk pesan identik (mis. double-click / retry cepat) dengan TTL 3 menit
    const chatCacheKeyInput = JSON.stringify({
      uid: user?.id || "anon",
      mode,
      msgs: contextMessages.map((m) => [m.role, m.content.trim().toLowerCase()]),
    });
    const cachedChatPayload = getCachedAiResponse<Record<string, unknown>>(
      "consultation-chat",
      chatCacheKeyInput
    );
    if (cachedChatPayload) {
      return NextResponse.json({
        success: true,
        cached: true,
        data: cachedChatPayload,
      });
    }

    const aiConfig = resolveActiveAIConfig();
    const apiKey = aiConfig.apiKey;
    const model = aiConfig.modelName;

    let aiReplyText = "";
    const groundingSources: { title: string; uri: string }[] = [];
    let piiRedactedCount = 0;

    const turnInstruction = isFinalTurn
      ? "\nPERINGATAN SISTEM: Ini adalah giliran tanya-jawab terakhir dalam sesi ini. Buat rangkuman akhir yang utuh (posisi hukum, daftar bukti yang harus dibawa, hitungan hak bila ada, dan langkah nyata Bipartit/Somasi/Pelaporan)."
      : "";

    const verifiedArticlesBlock = assessment.articlesCited
      .map((a) => `- ${a.articleLabel} (${a.topic}): ${a.explanation}`)
      .join("\n");

    const urgencyContext =
      assessment.urgencyLevel === "urgent_safety"
        ? "DARURAT KESELAMATAN (Prioritaskan langkah penyelamatan diri & nomor darurat 110 / SAPA 129 di awal jawaban!)"
        : assessment.urgencyLevel === "needs_attention"
          ? "PERLU PERHATIAN SEGERA (Ada tenggat waktu atau risiko mendesak)"
          : "NORMAL";

    const savedCasesContext =
      userCases.length > 0
        ? `\nKONTEKS KASUS TERSIMPAN MILIK WARGA (READ-ONLY, JANGAN SEBUTKAN JIKA TIDAK RELEVAN):\n${userCases
            .map((c) => `- [${c.caseCode}] ${c.title} (${c.categoryLabel}, status: ${c.status})`)
            .join("\n")}`
        : "";

    const sharedContextBlock = `KONTEKS PERKARA SAAT INI (DATA TERVERIFIKASI SISTEM):
- MODE: ${
      mode === "interview"
        ? "WAWANCARA KONSULTASI HUKUM (Gali kronologi, pihak lawan, nominal kerugian, bukti, dan tuntutan secara runtut di dalam obrolan)"
        : "DISKUSI & STRATEGI PENYELESAIAN HUKUM (Jawab pertanyaan warga secara tajam, bedah opsi strategi, contoh kalimat negosiasi, dan mitigasi risiko)"
    }
- RANAH HUKUM TERDETEKSI: ${assessment.categoryLabel} (${assessment.category})
- TINGKAT URGENSI: ${urgencyContext}
- SKOR KEKUATAN BERKAS SEMENTARA: ${assessment.strengthScore}/100
- FAKTA YANG SUDAH TERKONFIRMASI (JANGAN DITANYAKAN ULANG): ${assessment.confirmedFacts.join(" | ")}
- BUKTI YANG MASIH PERLU DIGALI/DIAMANKAN: ${assessment.missingEvidence.join(" | ") || "Bukti awal sudah cukup lengkap"}
- REKOMENDASI LANGKAH UTAMA: ${assessment.recommendedAction}${savedCasesContext}

KORPUS PASAL RESMI TERVERIFIKASI (GUNAKAN SEBAGAI RUJUKAN UTAMA):
${verifiedArticlesBlock}${turnInstruction}`;

    // Pisahkan protokol: Native tool calling (9router) TIDAK memuat instruksi blok [[HAKKU_ACTIONS]] (hemat ~450 token & cegah konflik protokol)
    const systemPromptNative = `${SYSTEM_CONSULTATION_PROMPT}\n\n${sharedContextBlock}`;
    const systemPromptFallback = `${SYSTEM_CONSULTATION_PROMPT}\n${AGENT_ACTIONS_PROMPT_INSTRUCTION}\n\n${sharedContextBlock}`;

    // Scrub PII sekali saja agar akurat dan tidak double-count saat fallback ke Gemini
    const preparedMessages = contextMessages.map((m, idx) => {
      const isRecent = idx >= contextMessages.length - 2;
      const compactContent = compressChatMessageForLlm(m.content, isRecent);
      if (m.role === "assistant") {
        return { role: "assistant" as const, content: compactContent };
      }
      const { scrubbed, redactedCount } = scrubPiiForLlm(compactContent);
      piiRedactedCount += redactedCount;
      return {
        role: "user" as const,
        content: wrapUserInputForPrompt("pesan_warga", scrubbed),
      };
    });

    const openAiMessages: OpenAIChatMessage[] = [
      { role: "system", content: systemPromptNative },
      ...preparedMessages,
    ];

    const geminiKeyToUse =
      aiConfig.provider === "gemini" ? apiKey : aiConfig.geminiFallbackApiKey;
    const geminiModelToUse =
      aiConfig.provider === "gemini" ? model : aiConfig.geminiFallbackModelName;

    const orchestratorResult = await runHakkiAgentOrchestrator({
      provider: aiConfig.provider,
      baseUrl: aiConfig.baseUrl,
      apiKey,
      model,
      messages: openAiMessages,
      maxOutputTokens: AI_BUDGET_LIMITS.maxOutputTokens.chat,
      userId: user?.id,
      assessment,
      lastUserMessage,
      userCases,
      fallbackGenerateReply: async () => {
        if (geminiKeyToUse && geminiKeyToUse !== "your_api_key_here") {
          try {
            const ai = new GoogleGenAI({
              apiKey: geminiKeyToUse,
            });

            const contents = preparedMessages.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            }));

            const geminiRes = await ai.models.generateContent({
              model: geminiModelToUse,
              contents,
              config: {
                systemInstruction: systemPromptFallback,
                temperature: 0.3,
              },
            });

            if (geminiRes.text) {
              return geminiRes.text;
            }
          } catch (err) {
            console.warn("[HAKKU AI] Gagal memanggil Gemini SDK, beralih ke generator lokal:", err);
          }
        }
        return generateRuleBasedLegalReply(lastUserMessage, assessment, mode);
      },
    });

    aiReplyText = sanitizeResponse(orchestratorResult.reply);
    const actions = orchestratorResult.actions;
    const agentPlan = orchestratorResult.plan;
    const approvalGates = orchestratorResult.approvalGates;

    const citationCheck = verifyCitationsAgainstCorpus(aiReplyText);
    if (citationCheck.deprecatedWarnings.length > 0) {
      aiReplyText += `\n\n${citationCheck.deprecatedWarnings.join("\n")}`;
    }

    if (isFinalTurn) {
      aiReplyText += "\n\nCatatan Konsultan: Ini adalah giliran tanya-jawab terakhir dalam sesi wawancara ini. Duduk perkara dan bukti Anda telah tercatat. Anda dapat menyimpan berkas ini ke Kasus Saya jika diperlukan.";
    }

    const responseData = {
      reply: aiReplyText,
      assessment,
      actions,
      agentPlan,
      approvalGates,
      groundingSources,
      privacyMeta: {
        piiRedactedCount,
        modelUsed: apiKey && apiKey !== "your_api_key_here" ? model : "rule-engine",
        verifiedCorpusIds: citationCheck.matchedCorpusIds,
        agentMode: agentPlan.mode,
      },
      turnInfo: {
        currentTurn: userTurns,
        maxTurns: MAX_CONSULTATION_TURNS,
        remainingTurns,
        isLimitReached: isFinalTurn,
        limitExceeded: false,
      },
    };

    if (approvalGates.length === 0) {
      setCachedAiResponse("consultation-chat", chatCacheKeyInput, responseData, 3 * 60 * 1000);
    }

    return NextResponse.json({
      success: true,
      data: responseData,
    });
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API consultation/chat POST", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan internal saat memproses sesi wawancara hukum." },
      { status: 500 }
    );
  }
}

function generateRuleBasedLegalReply(
  userText: string,
  assessment: ReturnType<typeof buildConsultationAssessment>,
  mode: "interview" | "discussion"
): string {
  const primaryArticle = assessment.articlesCited[0] || {
    articleLabel: "Pasal 1365 KUHPerdata",
    topic: "Perbuatan Melawan Hukum (PMH)",
    explanation:
      "Tiap perbuatan yang melanggar hukum dan membawa kerugian kepada orang lain, mewajibkan orang yang menimbulkan kerugian tersebut untuk menggantinya.",
  };

  if (mode === "interview") {
    return `Halo, saya Hakki si Kancil. Saya telah menyimak kronologi yang Anda sampaikan. Mari kita telaah duduk perkara ini bersama-sama agar hak Anda terlindungi secara hukum.

Analisis Fakta dan Duduk Perkara
Berdasarkan fakta yang Anda sampaikan, perkara ini masuk ke dalam ranah ${assessment.categoryLabel}. Unsur perselisihan hak telah mulai terlihat, dan posisi Anda memiliki dasar yang dapat diperjuangkan.

Dasar Hukum Sah yang Melindungi Anda
- ${primaryArticle.articleLabel} (${primaryArticle.topic}): "${primaryArticle.explanation}"

Pertanyaan Wawancara Pendalaman:
Untuk memperkuat alat bukti dan menyusun surat tuntutan resmi:
1. Apakah Anda memiliki bukti tertulis (seperti surat perjanjian, bukti transfer bank, atau percakapan chat) yang membuktikan kesepakatan awal?
2. Apakah Anda sudah pernah mengirimkan teguran resmi kepada pihak lawan secara tertulis?

Rekomendasi Langkah Taktis Anda:
${assessment.recommendedAction}. Jika Anda ingin saya menghitung estimasi hak atau menyusun draf surat tertulisnya nanti, cukup beri tahu saya di obrolan ini.`;
  }

  return `Terima kasih atas pertanyaannya. Saya bantu uraikan posisi hukum dan opsi penyelesaiannya secara ringkas.

Jawaban dan Analisis Hukum
Dalam ranah ${assessment.categoryLabel}, hukum positif Indonesia memberikan perlindungan bagi pihak yang dirugikan agar penyelesaian dilakukan secara sah dan terukur.

Ketentuan Peraturan Perundang-undangan:
- ${primaryArticle.articleLabel}: Mengatur hak dan kewajiban para pihak terkait ${primaryArticle.topic}.
- Prinsip hukum melarang pihak mana pun mengambil tindakan sepihak (eigenrichting / main hakim sendiri) tanpa melalui mekanisme yang sah.

Langkah Taktis yang Dapat Anda Ambil:
1. Amankan seluruh jejak digital dan fisik: simpan rekaman, mutasi rekening koran, dan tangkapan layar percakapan.
2. Ajukan musyawarah atau teguran tertulis terlebih dahulu dengan tenggat waktu respons yang jelas (misalnya 7 hari kerja).
3. Catat kronologi kejadian secara berurutan tanggal agar posisi tawar Anda kuat apabila perlu diteruskan ke mediasi atau instansi berwenang.

Apakah ada fakta tambahan (seperti nominal kerugian atau respons pihak lawan) yang ingin Anda bahas lebih lanjut?`;
}

function sanitizeResponse(text: string): string {
  let cleaned = text;
  cleaned = cleaned.replace(/^#{1,6}\s+/gm, "");
  cleaned = cleaned.replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1");
  cleaned = cleaned.replace(
    /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F000}-\u{1F02F}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{20E3}]/gu,
    ""
  );
  cleaned = cleaned.replace(/^>\s*/gm, "");
  cleaned = cleaned.replace(/\n{3,}/g, "\n\n");
  return cleaned.trim();
}
