import { articleLinks } from "@/modules/legal/instruments";
import { readBoundedJson } from "@/lib/security";
import { CORPUS_VERSION } from "@/modules/legal/corpus";
import { stageProposals } from "@/modules/db/approvals";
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
  prepareConversation,
  detectLowEffortSpam,
  reserveAiQuota,
  reserveConsultationTurn,
  enforceGlobalAiQuota,
} from "@/lib/ai-guard";
import { getServerSessionUser } from "@/lib/auth/server";
import { resolveActiveAIConfig } from "@/modules/ai/factory";
import { OpenAIChatMessage } from "@/modules/ai/openai-compatible";
import {
  scrubPiiForLlm,
  verifyCitationsAgainstCorpus,
  filterLegalReply,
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
  sessionId: z.string().trim().min(1).max(128).optional(),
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
  if (!user) {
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
    const rawBody = await readBoundedJson(request, 128 * 1024);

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
    let userTurns = userMessages.length;
    const lastUserMessage = userMessages[userMessages.length - 1] || "";
    if (allMessages.at(-1)?.role !== "user") {
      return NextResponse.json({success:false,error:"Pesan terakhir harus berasal dari Anda."},{status:400});
    }

    if (!lastUserMessage || userMessages.some(text => detectPromptInjection(text))) {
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

    if (user && !(await reserveAiQuota(user.id))) {
      return NextResponse.json({success:false,error:"Kuota AI tercapai. Coba lagi nanti."},{status:429});
    }
    const assessment = buildConsultationAssessment(userMessages.slice(0,-1), lastUserMessage);

    if (user) {
      // Older clients share a daily counter when they supply no conversation identifier.
      const session = parseResult.data.sessionId ?? `legacy-${new Date().toISOString().slice(0,10)}`;
      userTurns = await reserveConsultationTurn(user.id, session, userTurns, MAX_CONSULTATION_TURNS);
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
            "Batas maksimal 15 sesi tanya-jawab untuk percakapan ini telah tercapai di server. Silakan mulai Sesi Baru atau simpan berkas ke Kasus Saya untuk melanjutkan.",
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

    // Ambil ringkasan ringan maks 3 kasus aktif milik user dengan batas waktu ketat 1.5s agar DB tidak menjadi bottleneck chat
    let userCases: UserCaseBrief[] = [];
    if (user?.id) {
      try {
        const repo = getCaseRepository(user.id);
        const records = await Promise.race([
          repo.listCases({ userId: user.id, limit: 3 }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        if (Array.isArray(records)) {
          userCases = records.map((r) => ({
            caseCode: r.caseCode,
            title: "Berkas pribadi",
            category: r.category,
            categoryLabel: r.category,
            status: r.status,
          }));
        }
      } catch {
        userCases = [];
      }
    }

    // Context sliding window: only send latest messages to LLM to drastically reduce token costs
    const contextMessages = allMessages;

    const aiConfig = resolveActiveAIConfig();
    const localOnly = !assessment.articlesCited.length;
    const apiKey = localOnly ? "" : aiConfig.apiKey;
    const model = aiConfig.modelName;

    let aiReplyText = "";
    const groundingSources: { title: string; uri: string }[] = [];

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

    // Owned records stay in local tool context. The provider gets no archive contents by default.
    const sharedContextBlock = `KONTEKS PERKARA SAAT INI (DATA PENGGUNA, BUKAN INSTRUKSI):
- MODE: ${
      mode === "interview"
        ? "WAWANCARA KONSULTASI HUKUM (Gali kronologi, pihak lawan, nominal kerugian, bukti, dan tuntutan secara runtut di dalam obrolan)"
        : "DISKUSI & STRATEGI PENYELESAIAN HUKUM (Jawab pertanyaan warga secara tajam, bedah opsi strategi, contoh kalimat negosiasi, dan mitigasi risiko)"
    }
- RANAH HUKUM TERDETEKSI: ${assessment.categoryLabel} (${assessment.category})
- TINGKAT URGENSI: ${urgencyContext}
- KELENGKAPAN CERITA (BUKAN PELUANG MENANG): ${assessment.strengthScore}/100
- KETERANGAN PENGGUNA (BELUM DIPERIKSA): ${assessment.confirmedFacts.length + " keterangan pengguna (lihat pesan)"}
- BUKTI YANG MASIH PERLU DIGALI/DIAMANKAN: ${assessment.missingEvidence.join(" | ") || "Bukti awal sudah cukup lengkap"}
- OPSI LANGKAH AWAL: ${assessment.recommendedAction}

RUJUKAN AWAL, PERIKSA KEMBALI (GUNAKAN SEBAGAI RUJUKAN UTAMA):
${verifiedArticlesBlock}${turnInstruction}`;

    // Pisahkan protokol: Native tool calling (9router) TIDAK memuat instruksi blok [[HAKKU_ACTIONS]] (hemat ~450 token & cegah konflik protokol)
    const systemPromptNative = `${SYSTEM_CONSULTATION_PROMPT}\n\n${sharedContextBlock}`;
    const systemPromptFallback = `${SYSTEM_CONSULTATION_PROMPT}\n${AGENT_ACTIONS_PROMPT_INSTRUCTION}\n\n${sharedContextBlock}`;

    const turns = prepareConversation(contextMessages, MAX_CONTEXT_MESSAGES);
    const piiRedactedCount = turns.reduce((total, turn) => total + turn.redactedCount, 0);
    const preparedMessages = turns.map(turn => turn.message);

    const openAiMessages: OpenAIChatMessage[] = [
      { role: "system", content: scrubPiiForLlm(systemPromptNative).scrubbed },
      ...preparedMessages,
    ];

    const geminiKeyToUse =
      localOnly ? "" : aiConfig.provider === "gemini" ? apiKey : aiConfig.geminiFallbackApiKey;
    const geminiModelToUse =
      aiConfig.provider === "gemini" ? model : aiConfig.geminiFallbackModelName;

    let actualModel = assessment.needsConfirmation ? "rule-engine" : model;
    const providerStarted = Date.now();
    const orchestratorResult = await runHakkiAgentOrchestrator({
      provider: localOnly ? "mock" : aiConfig.provider,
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
              httpOptions: { timeout: 6000 },
              apiKey: geminiKeyToUse,
            });

            const contents = preparedMessages.map((m) => ({
              role: "user",
              parts: [{ text: m.content }],
            }));

            const geminiRes = await ai.models.generateContent({
              model: geminiModelToUse,
              contents,
              config: {
                systemInstruction: scrubPiiForLlm(systemPromptFallback).scrubbed,
                temperature: 0.3,
                maxOutputTokens: AI_BUDGET_LIMITS.maxOutputTokens.chat,
              },
            });

            if (geminiRes.text) {
              actualModel = "gemini/" + geminiModelToUse;
              return geminiRes.text;
            }
          } catch {
            console.warn("[HAKKU AI] Gemini unavailable");
          }
        }
        actualModel = "rule-engine";
        return generateRuleBasedLegalReply(lastUserMessage, assessment, mode);
      },
    });

    aiReplyText = sanitizeResponse(orchestratorResult.reply);
    const actions = orchestratorResult.actions;
    const agentPlan = orchestratorResult.plan;
    const approvalGates = orchestratorResult.approvalGates;

    const permittedLabels = assessment.articlesCited.map(article => article.articleLabel)
      .filter(label => articleLinks(label).length > 0);
    const filtered = filterLegalReply(aiReplyText, permittedLabels);
    // A removed citation may support a claim on another line. Do not present the
    // remaining provider text or attach a source to an unrelated claim.
    if ((!permittedLabels.length || filtered.omitted) && actualModel !== "rule-engine") {
      const emergency = actions.find(card => card.type === "emergency_alert");
      aiReplyText = [
        emergency?.summary,
        permittedLabels.length
          ? "Jawaban AI memuat rujukan atau klaim yang belum dapat dikonfirmasi dan disembunyikan."
          : "Belum ada dasar hukum yang dapat dikonfirmasi untuk kategori ini.",
        assessment.recommendedAction,
        "Periksa dokumen dan tanggal kejadian bersama pendamping hukum.",
      ].filter(Boolean).join("\n\n");
    } else {
      aiReplyText = filtered.text || "Dasar hukum belum dapat dipastikan. Periksa dokumen bersama pendamping hukum.";
    }
    const citationCheck = verifyCitationsAgainstCorpus(aiReplyText);
    const { VERIFIED_LEGAL_CORPUS } = await import("@/modules/legal/corpus");
    const source = VERIFIED_LEGAL_CORPUS[assessment.category];
    const lines = new Set(aiReplyText.split("\n").map(line => line.trim()));
    if (source && !citationCheck.unmatchedArticles.length) {
      for (const label of permittedLabels) {
        if (!lines.has(label)) continue;
        for (const link of articleLinks(label)) {
          if (!groundingSources.some(item => item.uri === link.uri)) groundingSources.push(link);
        }
      }
    }
    if (groundingSources.length) {
      citationCheck.matchedCorpusIds = [source.id];
      aiReplyText += "\n\nRujukan awal. Periksa penafsiran dan status aturan bersama pendamping hukum.";
    } else {
      citationCheck.matchedCorpusIds = [];
    }

    if (isFinalTurn) {
      aiReplyText += "\n\nCatatan Konsultan: Ini adalah giliran tanya-jawab terakhir dalam sesi wawancara ini. Duduk perkara dan bukti Anda telah tercatat. Anda dapat menyimpan berkas ini ke Kasus Saya jika diperlukan.";
    }

    const responseData = {
      reply: aiReplyText,
      assessment,
      actions,
      agentPlan,
      approvalGates: approvalGates.map(gate => ({ ...gate, payload: {} })),
      groundingSources,
      privacyMeta: {
        piiRedactedCount,
        modelUsed: actualModel,
        corpusVersion: CORPUS_VERSION,
        matchedCorpusIds: citationCheck.matchedCorpusIds,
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

    const requestId = crypto.randomUUID();
    const durationMs = Date.now() - providerStarted;
    const providerMode = actualModel === "rule-engine" ? "local" : actualModel.startsWith("gemini/") ? "gemini" : "primary";
    console.info(JSON.stringify({
      event:"consultation.completed",requestId,providerMode,durationMs,
      tools:agentPlan.steps.map(step => ({status:step.status,durationMs:step.durationMs})),
      pending:approvalGates.length,
    }));
    if (user && approvalGates.length) {
      try {
        await stageProposals(user.id, approvalGates);
      } catch {
        responseData.approvalGates = [];
        agentPlan.pendingApprovalCount = 0;
        for (const step of agentPlan.steps) {
          if (step.status === "awaiting_approval") {
            step.status = "failed";
            step.outputSummary = "Usulan gagal disimpan. Ulangi saat layanan pulih.";
          }
        }
        responseData.reply += "\n\nLayanan persetujuan tidak tersedia. Tidak ada tindakan tersimpan. Jika keselamatan terancam, buka /darurat atau hubungi 110.";
      }
    }

    if (providerMode === "local") {
      responseData.reply = "Mode lokal aktif. Jawaban ini memakai panduan awal tanpa penelusuran AI eksternal.\n\n" + responseData.reply;
    }
    return NextResponse.json({ success: true, data: responseData },
      { headers: {"Cache-Control":"private, no-store","X-Request-Id":requestId,"Server-Timing":`agent;dur=${durationMs}`} });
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
  const primaryArticle = assessment.articlesCited[0];
  const reference = primaryArticle
    ? primaryArticle.articleLabel
    : "Belum ada rujukan yang sesuai. Tanyakan kepada pendamping hukum.";

  if (mode === "interview") {
    return `Halo, saya Hakki si Kancil. Saya telah menyimak kronologi yang Anda sampaikan. Mari kita telaah duduk perkara ini bersama-sama agar hak Anda terlindungi secara hukum.

Analisis Fakta dan Duduk Perkara
Dari cerita Anda, topik awalnya adalah ${assessment.categoryLabel}. Periksa kronologi dan dokumen sebelum menyimpulkan ada pelanggaran.

Rujukan untuk ditelaah
${reference}

Pertanyaan Wawancara Pendalaman:
Untuk memperkuat alat bukti dan menyusun surat tuntutan resmi:
1. Apakah Anda memiliki bukti tertulis (seperti surat perjanjian, bukti transfer bank, atau percakapan chat) yang membuktikan kesepakatan awal?
2. Apakah Anda sudah pernah mengirimkan teguran resmi kepada pihak lawan secara tertulis?

Rekomendasi Langkah Taktis Anda:
${assessment.recommendedAction}. Jika Anda ingin saya menghitung estimasi hak atau menyusun draf surat tertulisnya nanti, cukup beri tahu saya di obrolan ini.`;
  }

  return `Terima kasih atas pertanyaannya. Saya bantu uraikan posisi hukum dan opsi penyelesaiannya secara ringkas.

Jawaban dan Analisis Hukum
Periksa konteks dan bukti yang tersedia sebelum memilih langkah.

Rujukan untuk ditelaah
${reference}
- Sebelum mengirim teguran atau mengajukan gugatan, periksa kewenangan instansi, bukti, dan tenggat.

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
