import { readBoundedJson } from "@/lib/security";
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
import { decideProposal } from "@/modules/db/approvals";
import { caseLegalSource } from "@/modules/legal/corpus";
import { CaseStatus } from "@/modules/db/types";
import { CaseCategorySchema, UrgencyLevelSchema } from "@/modules/ai/types";

const ExecuteAgentRequestSchema = z.object({
  gateId: z.string().uuid(),
  decision: z.enum(["approve", "reject"]),
}).strict();

function buildIcsCalendarContent(title: string, note: string, daysFromNow: number) {
  const target = new Date(Date.now() + daysFromNow * 86400000 + 7 * 3600000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${target.getUTCFullYear()}${pad(target.getUTCMonth() + 1)}${pad(
    target.getUTCDate()
  )}`;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/,"");
  const cleanTitle = title.replace(/[\r\n,;]/g, " ").slice(0, 120);
  const cleanNote = note.replace(/[\r\n]/g, " ").slice(0, 300);

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HAKKU//Agentic Legal Reminder//ID",
    "BEGIN:VEVENT",
    `UID:hakku-reminder-${Date.now()}@hakku.biz.id`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dateStr}T020000Z`,
    `SUMMARY:${cleanTitle}`,
    `DESCRIPTION:${cleanNote}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return { icsContent, targetDate: target.toISOString().slice(0,10) };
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
  if (!user?.id) {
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
    const rawBody = await readBoundedJson(request, 64 * 1024);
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

    const { gateId, decision } = parsed.data;
    const response = await decideProposal(user.id, gateId, decision, async ({toolName, payload}, repo) => {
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

          const saved = await repo.createCase({
            title,
            userId: user.id,
            factSummary: {
              originalStory: summary.length >= 10 ? summary : `${summary} (Kasus HAKKU)`,
              category,
              categoryLabel,
              urgencyLevel,
              knownFacts: confirmedFacts.length > 0 ? confirmedFacts : ["Fakta awal tercatat."],
              unknownFacts: missingEvidence,
              clarifications: [],
            },
            legalSource: caseLegalSource(category),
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
                category,
                categoryLabel,
                urgencyLevel,
                summary: saved.intake.factsSummary.originalStory,
                knownFacts: saved.intake.factsSummary.knownFacts,
                checklist: missingEvidence,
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

          const updated = await repo.updateCaseStatus(caseCode, statusRaw as CaseStatus);
          if (!updated) return NextResponse.json({success:false,error:"Berkas tidak ditemukan."},{status:404});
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
                newStatus: updated.status,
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

          return NextResponse.json({
            success: true,
            data: {
              gateId,
              toolName,
              status: "approved",
              executedAt,
              message: "Draf surat formil disetujui dan siap dibuka di Generator Surat.",
              result: {
                webHref: "/dokumen",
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
          const daysFromNow = z.number().int().min(1).max(365).parse(payload.daysFromNow);
          const note = sanitizeTextInput(
            String(payload.note || "Tindak lanjuti tahapan hukum Anda sesuai tenggat.")
          ).slice(0, 240);

          const { icsContent, targetDate } = buildIcsCalendarContent(title, note, daysFromNow);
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
                targetDate,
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
              message: "Protokol darurat dikonfirmasi. Membuka halaman bantuan. Pilih nomor dan mulai panggilan sendiri.",
              result: {
                webHref: "/darurat",
                mobileRoute: "/darurat",
                phone: "110",
              },
            },
          });
        }
      }
      throw new Error("Unknown proposal");
    });
    if (response) {
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    return NextResponse.json(
      {success:false,error:"Persetujuan tidak tersedia atau sudah kedaluwarsa."}, {status:409,headers:{"Cache-Control":"private, no-store"}}
    );
  } catch (error) {
    logServerErrorSafely("HAKKU API agent/execute POST", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengeksekusi aksi agen." },
      { status: 500 }
    );
  }
}
