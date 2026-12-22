import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/lib/auth/server";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  assertJsonBodySize,
  enforceSameOriginForMutation,
  logServerErrorSafely,
  sanitizeTextInput,
} from "@/lib/security";
import { getCaseRepository } from "@/modules/db/repository";
import { CaseStatus } from "@/modules/db/types";
import { CaseCategorySchema, UrgencyLevelSchema } from "@/modules/ai/types";

const ExecuteAgentRequestSchema = z.object({
  gateId: z.string().min(3).max(120),
  decision: z.enum(["approve", "reject"]),
  toolName: z.enum([
    "create_case_record",
    "update_case_status",
    "prepare_legal_document",
    "schedule_legal_reminder",
    "trigger_emergency_protocol",
  ]),
  payload: z.record(z.string(), z.unknown()).default({}),
});

function buildIcsCalendarContent(title: string, note: string, daysFromNow: number): string {
  const target = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${target.getUTCFullYear()}${pad(target.getUTCMonth() + 1)}${pad(
    target.getUTCDate()
  )}`;
  const stamp = `${dateStr}T090000Z`;
  const cleanTitle = title.replace(/[\r\n,;]/g, " ").slice(0, 120);
  const cleanNote = note.replace(/[\r\n]/g, " ").slice(0, 300);

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HAKKU//Agentic Legal Reminder//ID",
    "BEGIN:VEVENT",
    `UID:hakku-reminder-${Date.now()}@hakku.biz.id`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${dateStr}`,
    `SUMMARY:${cleanTitle}`,
    `DESCRIPTION:${cleanNote}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * POST /api/agent/execute
 * Gerbang Eksekusi Human-in-the-Loop (HITL):
 * Semua aksi mutasi basis data atau tindakan eksternal/formil HANYA dieksekusi
 * setelah pengguna memberikan otorisasi eksplisit ("approve").
 */
export async function POST(request: NextRequest) {
  const originError = enforceSameOriginForMutation(request);
  if (originError) return originError;

  const user = await getServerSessionUser(request);
  if (!user && process.env.NODE_ENV !== "test") {
    return NextResponse.json(
      {
        success: false,
        error: "Akses ditolak. Masuk dengan akun Google untuk menyetujui aksi agen.",
        requiresAuth: true,
      },
      { status: 401 }
    );
  }

  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 12, hourlyLimit: 60 },
    "agent-execute"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const sizeError = assertJsonBodySize(request, 64 * 1024);
  if (sizeError) {
    return sizeError;
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = ExecuteAgentRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Permintaan eksekusi gerbang persetujuan tidak valid.",
        },
        { status: 400 }
      );
    }

    const { gateId, decision, toolName, payload } = parsed.data;
    const executedAt = new Date().toISOString();

    if (decision === "reject") {
      return NextResponse.json({
        success: true,
        data: {
          gateId,
          toolName,
          status: "rejected",
          executedAt,
          message: "Aksi dibatalkan atas keputusan pengguna. Tidak ada perubahan data.",
        },
      });
    }

    switch (toolName) {
      case "create_case_record": {
        const title = sanitizeTextInput(String(payload.title || "Perkara Hukum HAKKU")).slice(
          0,
          120
        );
        const summary = sanitizeTextInput(
          String(payload.summary || "Kronologi perkara hasil wawancara interaktif Agentic Hakki.")
        ).slice(0, 4000);
        const categoryParsed = CaseCategorySchema.safeParse(payload.category);
        const category = categoryParsed.success ? categoryParsed.data : "general_dispute";
        const categoryLabel = sanitizeTextInput(
          String(payload.categoryLabel || "Sengketa Hukum")
        ).slice(0, 100);
        const urgencyParsed = UrgencyLevelSchema.safeParse(payload.urgencyLevel);
        const urgencyLevel = urgencyParsed.success ? urgencyParsed.data : "normal";

        const confirmedFacts = Array.isArray(payload.confirmedFacts)
          ? payload.confirmedFacts
              .map((f) => sanitizeTextInput(String(f)).slice(0, 400))
              .filter(Boolean)
              .slice(0, 15)
          : ["Kronologi dicatat melalui Agentic Hakki."];

        const missingEvidence = Array.isArray(payload.missingEvidence)
          ? payload.missingEvidence
              .map((e) => sanitizeTextInput(String(e)).slice(0, 300))
              .filter(Boolean)
              .slice(0, 10)
          : [];

        const articlesRaw = Array.isArray(payload.articlesCited) ? payload.articlesCited : [];
        const articles =
          articlesRaw.length > 0
            ? articlesRaw.slice(0, 6).map((a, idx) => {
                const rec = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
                return {
                  id: `art-${idx + 1}`,
                  lawNumber: sanitizeTextInput(String(rec.topic || "Hukum Positif RI")),
                  article: sanitizeTextInput(String(rec.articleLabel || "Ketentuan Terkait")),
                  summary: sanitizeTextInput(String(rec.explanation || "")),
                  relevanceNote: "Diverifikasi melalui Agentic Hakki.",
                };
              })
            : [
                {
                  id: "art-1",
                  lawNumber: "Hukum Positif RI",
                  article: "Ketentuan Terkait",
                  summary: sanitizeTextInput(
                    String(payload.recommendedAction || "Telaah hukum awal.")
                  ),
                  relevanceNote: "Diverifikasi melalui Agentic Hakki.",
                },
              ];

        const repo = getCaseRepository();
        const saved = await repo.createCase({
          title,
          userId: user?.id ?? null,
          factSummary: {
            originalStory: summary.length >= 10 ? summary : `${summary} (Kasus HAKKU)`,
            category,
            categoryLabel,
            urgencyLevel,
            knownFacts: confirmedFacts.length > 0 ? confirmedFacts : ["Fakta awal tercatat."],
            unknownFacts: missingEvidence,
            clarifications: [],
          },
          legalSource: {
            id: `src-${category}`,
            title: String(articles[0]?.article || "Peraturan Perundang-Undangan RI"),
            sourceUrl: "https://jdih.go.id",
            articles,
            actionOptions: [
              {
                title: "Langkah Penyelesaian Utama",
                rationale: sanitizeTextInput(
                  String(payload.recommendedAction || "Siapkan bukti dan tempuh jalur formil.")
                ),
              },
            ],
            uncertainties: missingEvidence,
          },
          checklistItems: missingEvidence.map((ev, idx) => ({
            id: `ev-${idx + 1}`,
            title: ev,
            description: "Dokumen bukti pendukung perkara.",
            required: true,
            isCompleted: false,
          })),
        });

        return NextResponse.json({
          success: true,
          data: {
            gateId,
            toolName,
            status: "approved",
            executedAt,
            message: `Kasus berhasil disimpan dengan kode ${saved.caseRecord.caseCode}.`,
            result: {
              caseCode: saved.caseRecord.caseCode,
              title: saved.caseRecord.title,
              webHref: `/kasus/${saved.caseRecord.caseCode}`,
              mobileRoute: `/kasus/${saved.caseRecord.caseCode}`,
            },
          },
        });
      }

      case "update_case_status": {
        const caseCode = sanitizeTextInput(String(payload.caseCode || "")).toUpperCase();
        const statusRaw = String(payload.status || "");
        const validStatuses: CaseStatus[] = ["active", "awaiting_help", "resolved", "closed"];
        if (!caseCode || !validStatuses.includes(statusRaw as CaseStatus)) {
          return NextResponse.json(
            { success: false, error: "Kode kasus atau status baru tidak valid." },
            { status: 400 }
          );
        }

        const repo = getCaseRepository();
        const existing = await repo.getCaseByCode(caseCode);
        if (!existing) {
          return NextResponse.json(
            { success: false, error: "Berkas kasus tidak ditemukan." },
            { status: 404 }
          );
        }

        // Proteksi IDOR ketat: pastikan kasus milik user yang sedang login
        if (
          user?.id &&
          existing.caseRecord.userId &&
          existing.caseRecord.userId !== user.id
        ) {
          return NextResponse.json(
            { success: false, error: "Anda tidak memiliki izin mengubah berkas kasus ini." },
            { status: 403 }
          );
        }

        const updated = await repo.updateCaseStatus(caseCode, statusRaw as CaseStatus);
        return NextResponse.json({
          success: true,
          data: {
            gateId,
            toolName,
            status: "approved",
            executedAt,
            message: `Status berkas ${caseCode} diperbarui menjadi ${statusRaw}.`,
            result: {
              caseCode,
              newStatus: updated?.status || statusRaw,
              webHref: `/kasus/${caseCode}`,
              mobileRoute: `/kasus/${caseCode}`,
            },
          },
        });
      }

      case "prepare_legal_document": {
        const sp = new URLSearchParams();
        for (const key of ["docType", "recipient", "summary", "amount"]) {
          const val = payload[key];
          if (typeof val === "string" && val.trim()) {
            sp.set(key, sanitizeTextInput(val).slice(0, 260));
          }
        }
        const qs = sp.toString();
        return NextResponse.json({
          success: true,
          data: {
            gateId,
            toolName,
            status: "approved",
            executedAt,
            message: "Draf surat formil disetujui dan siap dibuka di Generator Surat.",
            result: {
              webHref: `/dokumen${qs ? `?${qs}` : ""}`,
              mobileRoute: "/perangkat/dokumen",
              prefill: Object.fromEntries(sp.entries()),
            },
          },
        });
      }

      case "schedule_legal_reminder": {
        const title = sanitizeTextInput(
          String(payload.title || "Pengingat Tenggat Hukum HAKKU")
        ).slice(0, 120);
        const daysFromNow = Math.max(
          1,
          Math.min(365, Math.round(Number(payload.daysFromNow) || 7))
        );
        const note = sanitizeTextInput(
          String(payload.note || "Tindak lanjuti tahapan hukum Anda sesuai tenggat.")
        ).slice(0, 240);

        const icsContent = buildIcsCalendarContent(title, note, daysFromNow);
        return NextResponse.json({
          success: true,
          data: {
            gateId,
            toolName,
            status: "approved",
            executedAt,
            message: `Pengingat "${title}" (${daysFromNow} hari) siap ditambahkan ke kalender.`,
            result: {
              title,
              daysFromNow,
              note,
              icsContent,
              icsFilename: `hakku-pengingat-${daysFromNow}hari.ics`,
            },
          },
        });
      }

      case "trigger_emergency_protocol": {
        return NextResponse.json({
          success: true,
          data: {
            gateId,
            toolName,
            status: "approved",
            executedAt,
            message: "Protokol darurat dikonfirmasi. Membuka Pusat Darurat 24 Jam.",
            result: {
              webHref: "/darurat",
              mobileRoute: "/darurat",
              phone: "110",
            },
          },
        });
      }
    }
  } catch (error) {
    logServerErrorSafely("HAKKU API agent/execute POST", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengeksekusi aksi agen." },
      { status: 500 }
    );
  }
}
