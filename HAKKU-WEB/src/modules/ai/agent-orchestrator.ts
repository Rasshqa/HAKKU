import { DEADLINE_META, agentDeadlineDate, formatDeadlineDate, matchesDeadline } from "../legal/deadline";
import { z } from "zod";
import { calculateCompensation, formatRupiah } from "../calculator/engine";
import { EmploymentType } from "../calculator/types";
import { analyzeContractClauses } from "../contract/analyzer";
import { ContractDomainType } from "../contract/types";
import { LegalDocumentType } from "../document/types";
import {
  getReferralsByCategory,
  VERIFIED_REFERRAL_SERVICES,
} from "../referral/directory";
import { getCaseRepository } from "../db/repository";
import { CaseStatus } from "../db/types";
import {
  AgentActionCard,
  executeAgentIntents,
  SeveranceSchema,
  supportsCalculation,
  contractMatches,
  documentFactsMatch,
  hasUnconfirmedInput,
  hasSingleCaseCode,
  localIntents,
  clarification,
  extractActionIntentsFromReply,
  RawActionIntent,
  UserCaseBrief,
} from "./actions";
import { ConsultationAssessment } from "./consultation";
import {
  callOpenAICompatibleWithTools,
  OpenAIChatMessage,
  OpenAIToolDefinition,
} from "./openai-compatible";

export type AgentToolRiskCategory = "read_only" | "approval_gated";

export type AgentStepStatus =
  | "completed"
  | "awaiting_approval"
  | "executed"
  | "failed"
  | "rejected";

export interface AgentPlanStep {
  id: string;
  title: string;
  toolName: string;
  category: AgentToolRiskCategory;
  status: AgentStepStatus;
  durationMs?: number;
  outputSummary: string;
}

export interface AgentPlan {
  goal: string;
  mode: "native_tool_calling" | "hybrid_orchestrator";
  totalSteps: number;
  completedSteps: number;
  pendingApprovalCount: number;
  steps: AgentPlanStep[];
}

export interface AgentApprovalParameter {
  label: string;
  value: string;
}

export interface AgentApprovalGate {
  id: string;
  stepId: string;
  toolName:
    | "create_case_record"
    | "update_case_status"
    | "prepare_legal_document"
    | "schedule_legal_reminder"
    | "trigger_emergency_protocol";
  badge: string;
  title: string;
  summary: string;
  riskLevel: "medium" | "high";
  impactDescription: string;
  parameters: AgentApprovalParameter[];
  payload: Record<string, unknown>;
  approveLabel: string;
  rejectLabel: string;
  status: "pending" | "approved" | "rejected";
  webHref?: string;
  mobileRoute?: string;
  phone?: string;
  reminderDays?: number;
  reminderTitle?: string;
}

export interface AgentOrchestratorResult {
  reply: string;
  plan: AgentPlan;
  approvalGates: AgentApprovalGate[];
  actions: AgentActionCard[];
  usedNativeTools: boolean;
}

/**
 * Definisi formal OpenAI Tool Calling untuk Agen Hakki
 * Memisahkan tool baca/komputasi (otomatis) dan tool mutasi/sensitif (wajib Human-in-the-Loop).
 */
export const HAKKU_AGENT_TOOLS: OpenAIToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "query_user_cases",
      description:
        "Membaca daftar berkas kasus hukum tersimpan milik pengguna dari basis data HAKKU (read-only). Gunakan HANYA jika pengguna menanyakan status kasus tersimpan atau menyebut kode kasus HK-XXXX-XXXX.",
      parameters: {
        type: "object",
        properties: {
          caseCode: {
            type: "string",
            description: "Kode kasus spesifik seperti HK-2026-8841 jika disebut pengguna.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calculate_severance",
      description:
        "Menghitung estimasi pesangon, UPMK, atau kompensasi PKWT secara deterministik sesuai PP No. 35/2021. Gunakan HANYA jika pengguna mengonfirmasi dasar upah termasuk tunjangan tetap atau tanpa tunjangan, masa kerja, jenis kontrak dan alasan PHK.",
      parameters: {
        type: "object",
        properties: {
          employmentType: { type: "string", enum: ["pkwtt", "pkwt"] },
          terminationReason: {
            type: "string",
            enum: [
              "efficiency_loss",
              "efficiency_prevent",
              "merger_worker_refuse",
              "merger_company_refuse",
              "bankruptcy",
              "force_majeure",
              "violation_sp3",
              "prolonged_illness",
              "retirement",
              "death",
              "resignation",
              "pkwt_end",
              "pkwt_early_employer",
            ],
          },
          monthlySalary: { type: "number", description: "Upah bulanan dalam Rupiah." },
          yearsOfService: { type: "number", description: "Masa kerja dalam tahun." },
          monthsOfService: { type: "number", description: "Sisa bulan masa kerja (0-11)." },
        },
        required: ["employmentType","terminationReason","monthlySalary","yearsOfService","monthsOfService"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "analyze_contract",
      description:
        "Mengaudit cuplikan klausul kontrak kerja, sewa, atau pinjaman terhadap risiko hukum positif Indonesia. Gunakan HANYA jika pengguna menempelkan teks klausul kontrak atau secara eksplisit meminta audit kontrak.",
      parameters: {
        type: "object",
        properties: {
          domain: {
            type: "string",
            enum: ["pkwt_labor", "tenancy_lease", "loan_service"],
          },
          clauseExcerpt: {
            type: "string",
            description: "Kutipan isi pasal kontrak yang dikirim pengguna.",
          },
        },
        required: ["domain", "clauseExcerpt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_deadline",
      description:
        "Menghitung tenggat waktu dan daluwarsa hukum (Bipartit 30 hari kerja, Gugatan PHK 1 tahun sejak mediasi/konsiliasi gagal, Somasi 7/14 hari, BPSK, SPKT Polri). Gunakan HANYA jika pengguna menanyakan batas waktu, tenggat, atau daluwarsa.",
      parameters: {
        type: "object",
        properties: {
          deadlineKind: {
            type: "string",
            enum: [
              "bipartite_30d",
              "phk_lawsuit_1y",
              "somasi_7d",
              "somasi_14d",
              "consumer_bpsk",
              "police_report",
            ],
          },
          eventDateIso: { type: "string", description: "Tanggal awal YYYY-MM-DD dari pesan pengguna. Minta tanggal jika belum diketahui." },
          note: { type: "string", description: "Catatan singkat tenggat." },
        },
        required: ["deadlineKind", "eventDateIso"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_legal_aid",
      description:
        "Mencari direktori LBH gratis atau instansi pengaduan resmi (Disnaker, OJK, BPSK, Polri, SAPA). Gunakan HANYA jika pengguna meminta rekomendasi LBH, pengacara, atau kontak instansi pengaduan.",
      parameters: {
        type: "object",
        properties: {
          keyword: {
            type: "string",
            description: "Kata kunci instansi seperti Disnaker, OJK, LBH, BPSK, Polri, SAPA.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_case_record",
      description:
        "[BUTUH PERSETUJUAN MANUSIA] Mengusulkan penyimpanan berkas perkara baru ke basis data Kasus Saya milik pengguna. Gunakan HANYA jika pengguna secara eksplisit meminta menyimpan kasusnya.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Judul ringkas berkas kasus." },
          summary: { type: "string", description: "Ringkasan kronologi 1-2 kalimat." },
        },
        required: ["title", "summary"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_case_status",
      description:
        "[BUTUH PERSETUJUAN MANUSIA] Mengusulkan pembaruan status berkas kasus milik pengguna di basis data. Gunakan HANYA jika pengguna meminta mengubah status kode kasus tertentu.",
      parameters: {
        type: "object",
        properties: {
          caseCode: { type: "string", description: "Kode kasus milik pengguna, mis. HK-2026-8841." },
          status: {
            type: "string",
            enum: ["active", "awaiting_help", "resolved", "closed"],
          },
          reason: { type: "string", description: "Alasan perubahan status." },
        },
        required: ["caseCode", "status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "prepare_legal_document",
      description:
        "[BUTUH PERSETUJUAN MANUSIA] Menyiapkan draf surat hukum resmi format A4 (Bipartit, Disnaker, Somasi, BPSK, atau Kronologi LBH). Gunakan HANYA jika pengguna secara eksplisit meminta dibuatkan surat/somasi/draf.",
      parameters: {
        type: "object",
        properties: {
          documentType: {
            type: "string",
            enum: [
              "bipartite_request",
              "disnaker_tripartite",
              "somasi_warning",
              "bpsk_complaint",
              "legal_aid_chronology",
            ],
          },
          recipientName: { type: "string", description: "Nama pihak tujuan jika disebut." },
          summary: { type: "string", description: "Ringkasan tujuan surat." },
          claimAmount: { type: "string", description: "Nominal tuntutan jika ada." },
        },
        required: ["documentType"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "schedule_legal_reminder",
      description:
        "[BUTUH PERSETUJUAN MANUSIA] Mengusulkan pemasangan pengingat tenggat hukum ke kalender (.ics) atau notifikasi perangkat. Gunakan HANYA jika pengguna meminta dipasang pengingat/jadwal.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Judul pengingat hukum." },
          daysFromNow: { type: "number", description: "Jumlah hari dari hari ini kalender (1-365)." },
          note: { type: "string", description: "Catatan langkah saat tenggat tiba." },
        },
        required: ["title", "daysFromNow"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "trigger_emergency_protocol",
      description:
        "[BUTUH PERSETUJUAN MANUSIA] Menyiapkan tindakan darurat keselamatan ke Polri 110 atau SAPA 129 jika ada ancaman fisik/KDRT/penculikan.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string", description: "Alasan urgensi keselamatan." },
        },
      },
    },
  },
];

const APPROVAL_GATED_TOOLS = new Set([
  "create_case_record",
  "update_case_status",
  "prepare_legal_document",
  "schedule_legal_reminder",
  "trigger_emergency_protocol",
]);

const ROUND_1_TIMEOUT_MS = 7_000;
const ROUND_2_TIMEOUT_MS = 5_000;

/**
 * Penjaga relevansi tool sisi server (Consultation-First Guard):
 * Mencegah LLM memicu kartu perangkat/tool yang tidak diminta pengguna pada obrolan biasa,
 * sapaan, atau penggalian fakta awal — kecuali diminta eksplisit, data lengkap, atau darurat.
 */
export function isToolRelevantToUserRequest(
  toolName: string,
  userText: string,
  assessment: ConsultationAssessment
): boolean {
  const text = userText.trim();
  if (!text) return false;
  if (!["trigger_emergency_protocol", "emergency_alert"].includes(toolName) && (assessment.needsConfirmation || hasUnconfirmedInput(text))) return false;

  switch (toolName) {
    case "trigger_emergency_protocol":
    case "emergency_alert":
      return (
        assessment.urgencyLevel === "urgent_safety" ||
        /(kdrt|ancaman\s+fisik|pisau|senjata|bunuh|culik|pukul|kekerasan|darurat|polisi\s+sekarang)/i.test(
          text
        )
      );

    case "calculate_severance": {
      if (!/pesangon|kompensasi|phk|pkwtt?|uang pisah/i.test(text)) return false;
      const hasNumericAmount =
        /\b\d[\d.,]*\s*(juta|jt|ribu|rb)\b|rp\s*\d|\b\d{6,}\b/i.test(text);
      const asksToCalculate =
        /(hitung(kan)?|kalkulator|simulasi|berapa\s+(estimasi\s+)?(pesangon|kompensasi|uang\s+pisah|hak\s+uang))/i.test(
          text
        );
      return hasNumericAmount && asksToCalculate;
    }

    case "analyze_contract": {
      const asksContractAudit =
        /(cek\s+kontrak|audit\s+kontrak|periksa\s+(kontrak|pasal|klausul)|bedah\s+(kontrak|pasal|klausul))/i.test(
          text
        );
      const looksLikeClause =
        text.length >= 120 &&
        /\b(pasal\s+\d+|pihak\s+pertama|pihak\s+kedua|perjanjian\s+kerja|masa\s+percobaan|denda\s+penalti)\b/i.test(
          text
        );
      return asksContractAudit || looksLikeClause;
    }

    case "prepare_legal_document":
    case "prepare_document":
      return (
        /(buat(kan)?|siapkan|susun|bikin|cetak|draf(t)?|format|template|tolong\s+surat)\s+.*(surat|somasi|bipartit|pengaduan|laporan|kronologi|disnaker|bpsk)/i.test(
          text
        ) ||
        /\b(draf\s+somasi|surat\s+bipartit|surat\s+somasi|surat\s+pengaduan|surat\s+teguran|surat\s+mediasi)\b/i.test(
          text
        )
      );

    case "create_case_record":
    case "save_case_proposal":
      return !/\b(?:jangan|tidak|batal|belum)\s+(?:pernah\s+)?(?:simpan|catat|arsip|masukkan|buat)/i.test(text) &&
        /(simpan|catat|arsip(kan)?|masukkan|buat\s+berkas)\s+.*?(kasus|perkara|berkas|riwayat)/i.test(
        text
      );

    case "update_case_status":
    case "query_user_cases":
    case "open_case":
      return (
        /\bHK-\d{4}-\d{3,6}\b/i.test(text) ||
        /(kasus\s+saya|berkas\s+saya|cek\s+kasus|daftar\s+kasus|status\s+(kasus|perkara)|ubah\s+status|perbarui\s+status|tutup\s+kasus|selesai(kan)?\s+kasus)/i.test(
          text
        )
      );

    case "check_deadline":
      return /(tenggat|batas\s+waktu|daluwarsa|kadaluarsa|berapa\s+(hari|lama)|deadline|kapan\s+batas)/i.test(
        text
      );

    case "schedule_legal_reminder":
      return /(pengingat|ingatkan|jadwal(kan)?|kalender|reminder|notifikasi)/i.test(
        text
      );

    case "find_legal_aid":
      return /(lbh|bantuan\s+hukum|pengacara\s+gratis|advokat|lapor\s+ke\s+mana|kontak\s+(disnaker|ojk|bpsk|polri|sapa|lbh)|rujukan|instansi\s+pengaduan|cari(kan)?\s+lbh)/i.test(
        text
      );

    case "open_evidence":
      return /(matriks\s+bukti|audit\s+bukti|cek\s+kelengkapan\s+bukti|susun\s+alat\s+bukti)/i.test(
        text
      );

    default:
      return false;
  }
}

/**
 * Sintesis deterministik jika LLM Putaran 2 gagal atau timeout agar hasil komputasi tool
 * tetap tersampaikan utuh kepada pengguna, bukan pesan generik kosong.
 */
function buildDeterministicToolSummary(
  steps: AgentPlanStep[],
  approvalGates: AgentApprovalGate[]
): string {
  const realCompleted = steps.filter(
    (s) => s.toolName !== "legal_intake_analyzer" && s.status === "completed"
  );
  const lines: string[] = [];

  if (realCompleted.length > 0) {
    lines.push("Berikut hasil analisis dan perhitungan yang telah dijalankan:");
    for (const s of realCompleted) {
      lines.push(`- ${s.title}: ${s.outputSummary}`);
    }
  }

  if (approvalGates.length > 0) {
    lines.push(
      approvalGates.length === 1
        ? `Saya telah menyiapkan usulan "${approvalGates[0].title}". Silakan tinjau detailnya dan tekan setuju jika Anda ingin melanjutkannya.`
        : `Saya telah menyiapkan ${approvalGates.length} usulan tindakan lanjutan di bawah ini untuk Anda tinjau dan setujui terlebih dahulu.`
    );
  }

  if (lines.length === 0) {
    return "Telaah hukum awal telah selesai disusun. Silakan beri tahu detail tambahan atau pertanyaan lanjutan yang ingin Anda bahas.";
  }

  return lines.join("\n\n");
}

const DOCUMENT_TITLES: Record<LegalDocumentType, string> = {
  bipartite_request: "Surat Permohonan Perundingan Bipartit",
  disnaker_tripartite: "Surat Permohonan Mediasi Disnaker",
  somasi_warning: "Surat Teguran Hukum (Somasi)",
  bpsk_complaint: "Surat Pengaduan Konsumen (BPSK)",
  legal_aid_chronology: "Lembar Kronologi Permohonan LBH",
};

const STATUS_LABELS: Record<CaseStatus, string> = {
  active: "Aktif Berjalan",
  awaiting_help: "Menunggu Bantuan",
  resolved: "Selesai",
  closed: "Ditutup",
};

function safeParseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function buildGoalSummary(assessment: ConsultationAssessment): string {
  return `Pendampingan ${assessment.categoryLabel}`;
}

function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

async function executeReadOnlyTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: {
    userId?: string;
    lastUserMessage: string;
    assessment: ConsultationAssessment;
    userCases: UserCaseBrief[];
  }
): Promise<{
  stepTitle: string;
  outputSummary: string;
  toolOutputJson: Record<string, unknown>;
  actionCard?: AgentActionCard;
}> {
  switch (toolName) {
    case "query_user_cases": {
      const requestedCode =
        typeof args.caseCode === "string" ? args.caseCode.trim().toUpperCase() : "";
      let cases = ctx.userCases;

      if (ctx.userId && cases.length === 0) {
        try {
          const repo = getCaseRepository(ctx.userId);
          const records = await repo.listCases({ userId: ctx.userId, limit: 5 });
          cases = records.map((r) => ({
            caseCode: r.caseCode,
            title: "Berkas pribadi",
            category: r.category,
            categoryLabel: r.categoryLabel,
            status: r.status,
          }));
        } catch {
          cases = [];
        }
      }

      if (requestedCode) {
        if (!hasSingleCaseCode(ctx.lastUserMessage, requestedCode)) {
          return { stepTitle: "Arsip", outputSummary: "Konfirmasi kode perkara.", toolOutputJson: {found:false} };
        }
        const matched = cases.find((c) => c.caseCode.toUpperCase() === requestedCode);
        if (matched) {
          return {
            stepTitle: `Kueri Basis Data Kasus (${matched.caseCode})`,
            outputSummary: `Ditemukan berkas ${matched.caseCode}: ${matched.title} (${matched.status}).`,
            toolOutputJson: { found: true, status: matched.status },
            actionCard: {
              id: `act_case_${matched.caseCode}`,
              type: "open_case",
              badge: `BERKAS ${matched.caseCode}`,
              title: matched.title,
              summary: `Kategori ${matched.categoryLabel} • Status: ${matched.status}.`,
              primaryLabel: "Buka Berkas Kasus",
              webHref: `/kasus/${matched.caseCode}`,
              mobileRoute: `/kasus/${matched.caseCode}`,
            },
          };
        }
      }

      return {
        stepTitle: "Kueri Basis Data Kasus Pengguna",
        outputSummary:
          cases.length > 0
            ? `Membaca ${cases.length} berkas perkara tersimpan milik pengguna.`
            : "Belum ada berkas kasus tersimpan pada akun ini.",
        toolOutputJson: { count: cases.length, cases: cases.map(({ status }) => ({status})) },
      };
    }

    case "calculate_severance": {
      const parsed = SeveranceSchema.safeParse({...args, type: "calculate_severance"});
      if (!parsed.success || !supportsCalculation(ctx.lastUserMessage, parsed.data)) {
        return {
          stepTitle: "Kalkulasi Hak Pesangon PP 35/2021",
          outputSummary: clarification,
          toolOutputJson: { error: "Parameter gaji/masa kerja tidak valid." },
        };
      }

      const empType: EmploymentType = parsed.data.employmentType;
      const reason = parsed.data.terminationReason;

      const calc = calculateCompensation({
        employmentType: empType,
        terminationReason: reason,
        monthlySalary: Math.round(parsed.data.monthlySalary),
        yearsOfService: Math.floor(parsed.data.yearsOfService),
        monthsOfService: Math.floor(parsed.data.monthsOfService),
        unusedLeaveDays: 0,
        unpaidWagesMonths: 0,
        remainingContractMonths: 0,
      });

      const prefill = {
        type: empType,
        reason,
        salary: Math.round(parsed.data.monthlySalary),
        years: Math.floor(parsed.data.yearsOfService),
        months: Math.floor(parsed.data.monthsOfService),
      };

      return {
        stepTitle: "Eksekusi Engine Kalkulator PP 35/2021",
        outputSummary: `Total estimasi hak: ${formatRupiah(calc.grandTotal)} (${calc.tenureFormatted}).`,
        toolOutputJson: {
          employmentType: empType,
          reasonLabel: calc.reasonLabel,
          tenureFormatted: calc.tenureFormatted,
          pesangonAmount: calc.pesangonAmount,
          upmkAmount: calc.upmkAmount,
          pkwtCompensationAmount: calc.pkwtCompensationAmount,
          grandTotal: calc.grandTotal,
          grandTotalFormatted: formatRupiah(calc.grandTotal),
        },
        actionCard: {
          id: `act_calc_${Date.now()}`,
          type: "calculate_severance",
          badge: "KALKULATOR PP 35/2021",
          title: `Simulasi Hak: ${calc.reasonLabel}`,
          summary: `Estimasi dari upah ${formatRupiah(calc.monthlySalary)}/bulan (${empType.toUpperCase()}). Cuti, tunggakan dan sisa kontrak diasumsikan nol.`,
          metrics: [
            { label: "Estimasi Total Hak", value: formatRupiah(calc.grandTotal) },
            { label: "Masa Kerja", value: calc.tenureFormatted },
          ],
          primaryLabel: "Buka di Kalkulator",
          webHref: "/kalkulator",
          mobileRoute: "/perangkat/kalkulator",
          prefill,
        },
      };
    }

    case "analyze_contract": {
      const excerpt =
        typeof args.clauseExcerpt === "string" ? args.clauseExcerpt.trim() : "";
      const domain: ContractDomainType =
        args.domain === "tenancy_lease" || args.domain === "loan_service"
          ? args.domain
          : "pkwt_labor";

      if (!contractMatches(args.domain, ctx.lastUserMessage) || excerpt.length < 20 || excerpt.length > 1800 || !ctx.lastUserMessage.includes(excerpt)) {
        return {
          stepTitle: "Audit Klausul Kontrak",
          outputSummary: "Teks pasal terlalu singkat untuk diaudit.",
          toolOutputJson: { error: "Kutipan pasal minimal 15 karakter." },
        };
      }

      const audit = analyzeContractClauses(domain, excerpt.slice(0, 1800));
      const prefill = { domain, text: excerpt.slice(0, 1200) };

      return {
        stepTitle: "Eksekusi Audit Klausul Kontrak",
        outputSummary: `Hasil audit: ${audit.overallRiskLabel} (${audit.highRiskCount} risiko tinggi, ${audit.warningCount} perlu negosiasi).`,
        toolOutputJson: {
          overallRiskLabel: audit.overallRiskLabel,
          highRiskCount: audit.highRiskCount,
          warningCount: audit.warningCount,
          summaryText: audit.summaryText,
        },
        actionCard: {
          id: `act_contract_${Date.now()}`,
          type: "analyze_contract",
          badge: "PEMERIKSA KONTRAK",
          title: `Audit Klausul: ${audit.overallRiskLabel}`,
          summary: audit.summaryText,
          metrics: [
            { label: "Risiko Tinggi", value: `${audit.highRiskCount} klausul` },
            { label: "Perlu Negosiasi", value: `${audit.warningCount} klausul` },
          ],
          primaryLabel: "Bedah di Cek Kontrak",
          webHref: `/kontrak${buildQueryString({ domain })}`,
          mobileRoute: "/perangkat/kontrak",
          prefill,
        },
      };
    }

    case "check_deadline": {
      const kind = (
        typeof args.deadlineKind === "string" && Object.hasOwn(DEADLINE_META, args.deadlineKind)
          ? args.deadlineKind
          : null
      ) as keyof typeof DEADLINE_META | null;
      if (!kind) return {stepTitle:"Tenggat",outputSummary:"Pilih jenis tenggat.",toolOutputJson:{error:"Jenis tidak valid"}};
      const meta = DEADLINE_META[kind];
      const eventDateIso =
        typeof args.eventDateIso === "string" ? args.eventDateIso : undefined;
      const targetDate = formatDeadlineDate(kind, eventDateIso);
      if (!targetDate || !eventDateIso || !ctx.lastUserMessage.includes(eventDateIso) || !matchesDeadline(kind, ctx.lastUserMessage)) {
        return { stepTitle: "Tenggat", outputSummary: "Sebutkan jenis tenggat dan tanggal awal YYYY-MM-DD.", toolOutputJson: {error: "Tanggal atau aturan belum jelas."} };
      }
      const prefill = {
        targetDate: agentDeadlineDate(kind, eventDateIso)!.toISOString().slice(0, 10),
        kind,
        ...(meta.days === 0 ? { years: 1 } : { days: meta.days }),
        startDate: eventDateIso,
      };

      return {
        stepTitle: "Perhitungan Tenggat & Daluwarsa Hukum",
        outputSummary: `${meta.title} — estimasi batas ${targetDate} (${meta.basis}).`,
        toolOutputJson: {
          title: meta.title,
          ...(meta.days === 0 ? { years: 1 } : { days: meta.days }),
          targetDate,
          basis: meta.basis,
        },
        actionCard: {
          id: `act_deadline_${Date.now()}`,
          type: "check_deadline",
          badge: "TENGGAT HUKUM",
          title: meta.title,
          summary: [meta.summary, meta.basis].join(" "),
          metrics: [
            { label: "Estimasi Batas", value: targetDate },
            { label: "Dasar Hukum", value: meta.basis },
          ],
          primaryLabel: "Buka Kalkulator Tenggat",
          webHref: "/tenggat",
          mobileRoute: "/perangkat/tenggat",
          prefill,

          reminderTitle: meta.title,
        },
      };
    }

    case "find_legal_aid": {
      const keyword =
        typeof args.keyword === "string" ? args.keyword.toLowerCase().trim() : "";
      const byCategory = getReferralsByCategory(ctx.assessment.category);
      const matched =
        (keyword
          ? VERIFIED_REFERRAL_SERVICES.find(
              (r) =>
                r.name.toLowerCase().includes(keyword) ||
                r.serviceType.toLowerCase().includes(keyword) ||
                r.description.toLowerCase().includes(keyword)
            )
          : undefined) ||
        byCategory[0] ||
        VERIFIED_REFERRAL_SERVICES[0];

      const cleanPhone = matched.phone?.match(/[\d\-+()]+/)?.[0];

      return {
        stepTitle: "Pencarian Direktori LBH & Instansi Resmi",
        outputSummary: `Instansi cocok: ${matched.name} (${matched.feePolicy}).`,
        toolOutputJson: {
          name: matched.name,
          serviceType: matched.serviceType,
          feePolicy: matched.feePolicy,
          phone: matched.phone,
          website: matched.website,
        },
        actionCard: {
          id: `act_referral_${Date.now()}`,
          type: "find_legal_aid",
          badge: matched.serviceType.toUpperCase(),
          title: matched.name,
          summary: `${matched.feePolicy}. ${matched.jurisdiction}.`,
          metrics: matched.phone
            ? [{ label: "Kontak Resmi", value: matched.phone }]
            : [{ label: "Portal", value: matched.website }],
          primaryLabel: "Buka Direktori LBH",
          webHref: `/rujukan${buildQueryString({ category: ctx.assessment.category })}`,
          mobileRoute: "/rujukan",
          prefill: { category: ctx.assessment.category },
          phone: cleanPhone,
        },
      };
    }

    default:
      return {
        stepTitle: "Perangkat",
        outputSummary: "Perangkat tidak tersedia.",
        toolOutputJson: { error: "Perangkat tidak didukung." },
      };
  }
}

function stageApprovalGate(
  toolName: string,
  args: Record<string, unknown>,
  stepId: string,
  ctx: {
    assessment: ConsultationAssessment;
    lastUserMessage: string;
    userCases: UserCaseBrief[];
  }
): { stepTitle: string; outputSummary: string; gate: AgentApprovalGate } | null {
  const gateId = crypto.randomUUID();

  switch (toolName) {
    case "create_case_record": {
      const title = `Perkara ${ctx.assessment.categoryLabel}`;
      const summary = ctx.lastUserMessage.slice(0, 4000);

      return {
        stepTitle: "Simpan Berkas Kasus ke Basis Data",
        outputSummary: `Menunggu persetujuan pengguna untuk menyimpan kasus "${title}".`,
        gate: {
          id: gateId,
          stepId,
          toolName: "create_case_record",
          badge: "GERBANG PERSETUJUAN · BASIS DATA",
          title: `Simpan Kasus: ${title}`,
          summary,
          riskLevel: "medium",
          impactDescription:
            "Aksi ini akan menulis berkas perkara baru beserta daftar bukti ke basis data Kasus Saya milik akun Anda.",
          parameters: [
            { label: "Judul Kasus", value: title },
            { label: "Kategori", value: ctx.assessment.categoryLabel },
          ],
          payload: {
            title,
            summary,
            category: ctx.assessment.category,
            categoryLabel: ctx.assessment.categoryLabel,
            urgencyLevel: ctx.assessment.urgencyLevel,
            confirmedFacts: ctx.assessment.confirmedFacts,
            missingEvidence: ctx.assessment.missingEvidence,
            recommendedAction: ctx.assessment.recommendedAction,
          },
          approveLabel: "Setujui & Simpan Kasus",
          rejectLabel: "Tolak",
          status: "pending",
          webHref: "/kasus",
          mobileRoute: "/kasus",
        },
      };
    }

    case "update_case_status": {
      const code =
        typeof args.caseCode === "string" ? args.caseCode.trim().toUpperCase() : "";
      const owned = ctx.userCases.find((c) => c.caseCode.toUpperCase() === code);
      if (!owned || !hasSingleCaseCode(ctx.lastUserMessage, code)) return null;
      if (!/\b(?:ubah|perbarui|jadikan|tutup|selesaikan|aktifkan)\b/i.test(ctx.lastUserMessage) ||
          /\b(?:jangan|belum|bukan|tidak|atau)\b/i.test(ctx.lastUserMessage)) return null;
      const requestedStatus: Record<CaseStatus, RegExp> = {
        active: /\baktif(?:kan)?\b/i,
        awaiting_help: /menunggu bantuan|awaiting_help/i,
        resolved: /\bselesai(?:kan)?\b|resolved/i,
        closed: /\btutup\w*\b|ditutup|closed/i,
      };
      const choices = Object.entries(requestedStatus).filter(([,pattern]) =>
        pattern.test(ctx.lastUserMessage));
      if (choices.length !== 1 || choices[0][0] !== args.status) return null;

      const status = choices[0][0] as CaseStatus;
      const reason = `Ubah status ${owned.caseCode} menjadi ${STATUS_LABELS[status]}.`;

      return {
        stepTitle: `Ubah Status Kasus ${owned.caseCode}`,
        outputSummary: `Menunggu persetujuan untuk mengubah status ${owned.caseCode} ke ${STATUS_LABELS[status]}.`,
        gate: {
          id: gateId,
          stepId,
          toolName: "update_case_status",
          badge: "GERBANG PERSETUJUAN · MODIFIKASI DATA",
          title: `Ubah Status ${owned.caseCode}`,
          summary: reason,
          riskLevel: "medium",
          impactDescription:
            "Aksi ini akan memodifikasi status perkara pada basis data HAKKU secara permanen.",
          parameters: [
            { label: "Kode Kasus", value: owned.caseCode },
            { label: "Status Baru", value: STATUS_LABELS[status] },
          ],
          payload: {
            caseCode: owned.caseCode,
            status,
            reason,
          },
          approveLabel: "Setujui Perubahan",
          rejectLabel: "Tolak",
          status: "pending",
          webHref: `/kasus/${owned.caseCode}`,
          mobileRoute: `/kasus/${owned.caseCode}`,
        },
      };
    }

    case "prepare_legal_document": {
      if (typeof args.documentType !== "string" || !Object.hasOwn(DOCUMENT_TITLES, args.documentType)) return null;
      if (!documentFactsMatch(ctx.lastUserMessage, {
        documentType: args.documentType,
        recipientName: args.recipientName as string | undefined,
        claimAmount: args.claimAmount as string | undefined,
      })) return null;
      const docType = args.documentType as LegalDocumentType;
      const docTitle = DOCUMENT_TITLES[docType];
      const recipientName =
        typeof args.recipientName === "string" ? args.recipientName.trim().slice(0, 120) : "";
      const summary =
        typeof args.summary === "string" && args.summary.trim() && ctx.lastUserMessage.includes(args.summary)
          ? args.summary.trim().slice(0, 260)
          : "";
      const claimAmount =
        typeof args.claimAmount === "string" ? args.claimAmount.trim().slice(0, 60) : "";

      const prefill: Record<string, string> = {
        docType,
        ...(recipientName ? { recipient: recipientName } : {}),
        ...(summary ? { summary } : {}),
        ...(claimAmount ? { amount: claimAmount } : {}),
      };

      const parameters: AgentApprovalParameter[] = [{ label: "Jenis Surat", value: docTitle }];
      if (recipientName) parameters.push({ label: "Pihak Tujuan", value: recipientName });
      if (claimAmount) parameters.push({ label: "Nominal", value: claimAmount });

      return {
        stepTitle: `Susun ${docTitle}`,
        outputSummary: `Menunggu persetujuan pengguna sebelum membuka draf ${docTitle}.`,
        gate: {
          id: gateId,
          stepId,
          toolName: "prepare_legal_document",
          badge: "GERBANG PERSETUJUAN · DOKUMEN HUKUM",
          title: docTitle,
          summary: summary || "Lengkapi kronologi pada draf sebelum mencetak surat.",
          riskLevel: "medium",
          impactDescription:
            "Surat hukum memiliki konsekuensi formil. Periksa pihak tujuan dan ringkasan fakta sebelum draf disiapkan.",
          parameters,
          payload: prefill,
          approveLabel: "Setujui & Buat Draf",
          rejectLabel: "Tolak",
          status: "pending",
          webHref: "/dokumen",
          mobileRoute: "/perangkat/dokumen",
        },
      };
    }

    case "schedule_legal_reminder": {
      if (!z.number().int().min(1).max(365).safeParse(args.daysFromNow).success) return null;
      if (/\b(?:kerja|atau|jangan|batal|bukan)\b/i.test(ctx.lastUserMessage)) return null;
      const intervals = [...ctx.lastUserMessage.matchAll(/\b(\d{1,3})\s*hari\b/gi)];
      if (intervals.length !== 1) return null;
      const requestedDays = intervals[0];
      if (!requestedDays || Number(requestedDays[1]) !== args.daysFromNow) return null;
      if (/\d{4}-\d{2}-\d{2}|hari\s+kerja/i.test(ctx.lastUserMessage)) return null;
      const title =
        typeof args.title === "string" && args.title.trim() && ctx.lastUserMessage.includes(args.title)
          ? args.title.trim().slice(0, 120)
          : "Pengingat Tenggat Hukum HAKKU";
      const daysFromNow = Math.max(
        1,
        Math.min(365, Math.round(Number(args.daysFromNow) || 7))
      );
      const note =
        typeof args.note === "string" && args.note.trim() && ctx.lastUserMessage.includes(args.note)
          ? args.note.trim().slice(0, 200)
          : "Pastikan dokumen dan tindak lanjut hukum telah dikirim sebelum batas waktu.";
      const targetDate = new Date(Date.now() + daysFromNow * 86400000).toLocaleDateString("id-ID", {timeZone:"Asia/Jakarta"});

      return {
        stepTitle: "Jadwalkan Pengingat Tenggat Hukum",
        outputSummary: `Menunggu persetujuan memasang pengingat "${title}" (${daysFromNow} hari).`,
        gate: {
          id: gateId,
          stepId,
          toolName: "schedule_legal_reminder",
          badge: "GERBANG PERSETUJUAN · PENGINGAT",
          title,
          summary: note,
          riskLevel: "medium",
          impactDescription:
            "Aksi ini akan membuat pengingat kalender (.ics di Web / notifikasi lokal di Mobile).",
          parameters: [
            { label: "Tenggat", value: `${daysFromNow} hari (${targetDate})` },
          ],
          payload: {
            title,
            daysFromNow,
            note,
          },
          approveLabel: "Setujui & Pasang Pengingat",
          rejectLabel: "Tolak",
          status: "pending",
          reminderDays: daysFromNow,
          reminderTitle: title,
        },
      };
    }

    case "trigger_emergency_protocol": {
      const reason =
        typeof args.reason === "string" && args.reason.trim() && ctx.lastUserMessage.includes(args.reason)
          ? args.reason.trim().slice(0, 180)
          : "Situasi mendesak/keselamatan terdeteksi. Konfirmasi untuk membuka layanan darurat 110 / SAPA 129.";

      return {
        stepTitle: "Protokol Darurat Keselamatan",
        outputSummary: "Menunggu konfirmasi pengguna untuk menghubungi layanan darurat resmi.",
        gate: {
          id: gateId,
          stepId,
          toolName: "trigger_emergency_protocol",
          badge: "GERBANG PERSETUJUAN · DARURAT",
          title: "Hubungi Layanan Darurat 24 Jam",
          summary: reason,
          riskLevel: "high",
          impactDescription:
            "Aksi eksternal berisiko tinggi: membuka panggilan/pusat darurat Polri 110 atau SAPA 129.",
          parameters: [
            { label: "Polri Darurat", value: "110" },
            { label: "SAPA KDRT/Anak", value: "129" },
          ],
          payload: { reason, phone: "110" },
          approveLabel: "Konfirmasi & Buka Darurat",
          rejectLabel: "Tutup",
          status: "pending",
          webHref: "/darurat",
          mobileRoute: "/darurat",
          phone: "110",
        },
      };
    }

    default:
      return null;
  }
}

/**
 * Mengonversi intent legacy [[HAKKU_ACTIONS]] ke rencana multi-tahap + gerbang HITL
 * agar mode fallback (Gemini / rule-engine / model tanpa native tool_calls) tetap
 * menjalankan 4 prinsip Agentic AI secara utuh.
 */
function buildHybridPlanFromIntents(
  intents: RawActionIntent[],
  actionCards: AgentActionCard[],
  ctx: {
    assessment: ConsultationAssessment;
    lastUserMessage: string;
    userCases: UserCaseBrief[];
  }
): { steps: AgentPlanStep[]; approvalGates: AgentApprovalGate[]; filteredCards: AgentActionCard[] } {
  const relevantIntents = intents.filter((intent, index) =>
    intents.findIndex(item => item.type === intent.type) === index &&
    isToolRelevantToUserRequest(intent.type, ctx.lastUserMessage, ctx.assessment)
  );

  const realSteps: AgentPlanStep[] = [];
  const approvalGates: AgentApprovalGate[] = [];
  const filteredCards: AgentActionCard[] = [];

  for (const intent of relevantIntents) {
    const stepId = `step_${intent.type}_${realSteps.length + 2}`;
    if (intent.type === "save_case_proposal") {
      const staged = stageApprovalGate(
        "create_case_record",
        { title: intent.title, summary: intent.summary },
        stepId,
        ctx
      );
      if (staged) {
        realSteps.push({
          id: stepId,
          title: staged.stepTitle,
          toolName: "create_case_record",
          category: "approval_gated",
          status: "awaiting_approval",
          outputSummary: staged.outputSummary,
        });
        approvalGates.push(staged.gate);
      }
      continue;
    }

    if (intent.type === "prepare_document") {
      const staged = stageApprovalGate(
        "prepare_legal_document",
        {
          documentType: intent.documentType,
          recipientName: intent.recipientName,
          summary: intent.summary,
          claimAmount: intent.claimAmount,
        },
        stepId,
        ctx
      );
      if (staged) {
        realSteps.push({
          id: stepId,
          title: staged.stepTitle,
          toolName: "prepare_legal_document",
          category: "approval_gated",
          status: "awaiting_approval",
          outputSummary: staged.outputSummary,
        });
        approvalGates.push(staged.gate);
      }
      continue;
    }

    if (intent.type === "emergency_alert") {
      const staged = stageApprovalGate(
        "trigger_emergency_protocol",
        { reason: intent.reason },
        stepId,
        ctx
      );
      if (staged) {
        realSteps.push({
          id: stepId,
          title: staged.stepTitle,
          toolName: "trigger_emergency_protocol",
          category: "approval_gated",
          status: "awaiting_approval",
          outputSummary: staged.outputSummary,
        });
        approvalGates.push(staged.gate);
      }
      continue;
    }

    // Read-only intent yang sudah dieksekusi oleh executeAgentIntents
    const matchingCard = actionCards.find((c) => c.type === intent.type);
    if (matchingCard) {
      realSteps.push({
        id: stepId,
        title: matchingCard.title,
        toolName: intent.type,
        category: "read_only",
        status: "completed",
        outputSummary: matchingCard.summary,
      });
      filteredCards.push(matchingCard);
    }
  }

  // Sertakan kartu darurat otomatis jika urgensi keselamatan terdeteksi
  if (
    ctx.assessment.urgencyLevel === "urgent_safety" &&
    !approvalGates.some((g) => g.toolName === "trigger_emergency_protocol")
  ) {
    const stepId = `step_emergency_${realSteps.length + 2}`;
    const staged = stageApprovalGate(
      "trigger_emergency_protocol",
      { reason: "Situasi mendesak/keselamatan terdeteksi. Prioritaskan keamanan diri Anda." },
      stepId,
      ctx
    );
    if (staged) {
      realSteps.push({
        id: stepId,
        title: staged.stepTitle,
        toolName: "trigger_emergency_protocol",
        category: "approval_gated",
        status: "awaiting_approval",
        outputSummary: staged.outputSummary,
      });
      approvalGates.push(staged.gate);
    }
  }

  // Sertakan kartu non-gated lain hanya jika relevan (mis. deteksi teks kontrak panjang yang ditempel user)
  for (const card of actionCards) {
    if (
      card.type !== "save_case_proposal" &&
      card.type !== "prepare_document" &&
      card.type !== "emergency_alert" &&
      isToolRelevantToUserRequest(card.type, ctx.lastUserMessage, ctx.assessment) &&
      !filteredCards.some((c) => c.id === card.id)
    ) {
      realSteps.push({
        id: `step_${card.type}_${realSteps.length + 2}`,
        title: card.title,
        toolName: card.type,
        category: "read_only",
        status: "completed",
        outputSummary: card.summary,
      });
      filteredCards.push(card);
    }
  }

  // Jangan tampilkan langkah analisis semu pada obrolan konsultasi biasa tanpa tool/gate nyata
  if (realSteps.length === 0 && approvalGates.length === 0) {
    return { steps: [], approvalGates: [], filteredCards: [] };
  }

  const intakeStep: AgentPlanStep = {
    id: "step_intake_classify",
    title: `Analisis Duduk Perkara (${ctx.assessment.categoryLabel})`,
    toolName: "legal_intake_analyzer",
    category: "read_only",
    status: "completed",
    outputSummary: `Skor berkas ${ctx.assessment.strengthScore}/100 · ${ctx.assessment.articlesCited.length} rujukan awal.`,
  };

  return { steps: [intakeStep, ...realSteps], approvalGates, filteredCards };
}

/**
 * Menjalankan siklus Agen Hakki (Plan -> Autonomous Read-Only Tools -> Synthesize -> HITL Approval Gates)
 */
export async function runHakkiAgentOrchestrator(params: {
  provider: "9router" | "gemini" | "mock";
  baseUrl?: string;
  apiKey?: string;
  model: string;
  messages: OpenAIChatMessage[];
  maxOutputTokens: number;
  userId?: string;
  assessment: ConsultationAssessment;
  lastUserMessage: string;
  userCases: UserCaseBrief[];
  fallbackGenerateReply: () => Promise<string>;
}): Promise<AgentOrchestratorResult> {
  const started = Date.now();
  const goal = buildGoalSummary(params.assessment);
  const intakeStep: AgentPlanStep = {
    id: "step_intake_classify",
    title: `Pemetaan Perkara (${params.assessment.categoryLabel})`,
    toolName: "legal_intake_analyzer",
    category: "read_only",
    status: "completed",
    outputSummary: `Skor berkas ${params.assessment.strengthScore}/100 · ${params.assessment.articlesCited.length} rujukan awal.`,
  };

  if (params.assessment.needsConfirmation) {
    const actions = executeAgentIntents([], params);
    const safety = actions.find(card => card.type === "emergency_alert");
    return {
      reply: [safety?.summary, "Ada data berbeda atau rujukan yang belum jelas. Belum ada tindakan yang dijalankan. Tulis “Saya konfirmasi:” lalu ulangi permintaan beserta seluruh data yang benar dalam satu pesan."].filter(Boolean).join("\n"),
      actions,
      plan: { goal, mode: "hybrid_orchestrator", totalSteps: 1, completedSteps: 1, pendingApprovalCount: 0, steps: [intakeStep] },
      approvalGates: [],
      usedNativeTools: false,
    };
  }

  // Jalur 1: Native OpenAI Tool Calling melalui 9router (bounded max 2 round, paralel untuk read-only)
  if (
    params.provider === "9router" &&
    params.baseUrl &&
    params.apiKey &&
    params.apiKey !== "your_api_key_here"
  ) {
    const round1 = await callOpenAICompatibleWithTools({
      baseUrl: params.baseUrl,
      apiKey: params.apiKey,
      model: params.model,
      messages: params.messages,
      temperature: 0.25,
      maxTokens: params.maxOutputTokens,
      timeoutMs: ROUND_1_TIMEOUT_MS,
      tools: HAKKU_AGENT_TOOLS,
      toolChoice: "auto",
    });

    if (round1 && round1.toolCalls.length > 0) {
      const boundedCalls = round1.toolCalls.filter(call =>
        typeof call.id === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(call.id) &&
        validToolArguments(call.function.name, call.function.arguments)
      ).filter((call, index, calls) =>
        calls.findIndex(c => c.id === call.id || c.function.name === call.function.name) === index
      ).slice(0, 4);

      // Evaluasi & eksekusi seluruh tool calls secara paralel (read-only) sambil menahan aksi sensitif di HITL gate
      const callOutcomes = await Promise.all(
        boundedCalls.map(async (tc, idx) => {
          const toolName = tc.function.name;
          const parsedArgs = safeParseJsonObject(tc.function.arguments);
          const stepId = `step_${toolName}_${idx + 2}`;
          const t0 = Date.now();

          if (!isToolRelevantToUserRequest(toolName, params.lastUserMessage, params.assessment)) {
            return {
              step: null as AgentPlanStep | null,
              gate: null as AgentApprovalGate | null,
              actionCard: undefined as AgentActionCard | undefined,
              toolMessage: {
                role: "tool" as const,
                tool_call_id: tc.id,
                name: toolName,
                content: JSON.stringify({
                  status: "not_needed",
                  message:
                    "Pengguna belum meminta perangkat ini. Jawab langsung sebagai konsultan hukum di dalam percakapan tanpa mengarahkan ke menu perangkat.",
                }),
              },
            };
          }

          if (APPROVAL_GATED_TOOLS.has(toolName)) {
            const staged = stageApprovalGate(toolName, parsedArgs, stepId, {
              assessment: params.assessment,
              lastUserMessage: params.lastUserMessage,
              userCases: params.userCases,
            });

            if (staged) {
              return {
                step: {
                  id: stepId,
                  title: staged.stepTitle,
                  toolName,
                  category: "approval_gated" as const,
                  status: "awaiting_approval" as const,
                  durationMs: Date.now() - t0,
                  outputSummary: staged.outputSummary,
                },
                gate: staged.gate,
                actionCard: undefined as AgentActionCard | undefined,
                toolMessage: {
                  role: "tool" as const,
                  tool_call_id: tc.id,
                  name: toolName,
                  content: JSON.stringify({
                    status: "awaiting_human_approval",
                    gateId: staged.gate.id,
                    message:
                      "Aksi ini tertahan di Gerbang Persetujuan (Human-in-the-Loop). Jelaskan singkat ke pengguna agar meninjau dan menyetujui kartu di bawah.",
                  }),
                },
              };
            }

            return {
              step: null as AgentPlanStep | null,
              gate: null as AgentApprovalGate | null,
              actionCard: undefined as AgentActionCard | undefined,
              toolMessage: {
                role: "tool" as const,
                tool_call_id: tc.id,
                name: toolName,
                content: JSON.stringify({
                  status: "skipped",
                  reason: "Parameter atau kepemilikan berkas tidak valid.",
                }),
              },
            };
          }

          // Eksekusi otonom paralel untuk read-only tool
          const execResult = await executeReadOnlyTool(toolName, parsedArgs, {
            userId: params.userId,
            lastUserMessage: params.lastUserMessage,
            assessment: params.assessment,
            userCases: params.userCases,
          }).catch(() => ({
            stepTitle: "Pemeriksaan perangkat",
            outputSummary: "Perangkat tidak tersedia. Periksa data dan coba kembali.",
            toolOutputJson: { error: "Perangkat gagal dijalankan." },
            actionCard: undefined,
          }));

          return {
            step: {
              id: stepId,
              title: execResult.stepTitle,
              toolName,
              category: "read_only" as const,
              status: "error" in execResult.toolOutputJson ? "failed" as const : "completed" as const,
              durationMs: Date.now() - t0,
              outputSummary: execResult.outputSummary,
            },
            gate: null as AgentApprovalGate | null,
            actionCard: execResult.actionCard,
            toolMessage: {
              role: "tool" as const,
              tool_call_id: tc.id,
              name: toolName,
              content: JSON.stringify(execResult.toolOutputJson),
            },
          };
        })
      );

      const realSteps: AgentPlanStep[] = [];
      const approvalGates: AgentApprovalGate[] = [];
      const actionCards: AgentActionCard[] = [];
      const toolMessages: OpenAIChatMessage[] = [];

      for (const outcome of callOutcomes) {
        if (outcome.step) realSteps.push(outcome.step);
        if (outcome.gate) approvalGates.push(outcome.gate);
        if (outcome.actionCard) actionCards.push(outcome.actionCard);
        toolMessages.push(outcome.toolMessage);
      }

      // Pastikan protokol darurat selalu muncul jika urgensi keselamatan terdeteksi
      if (
        params.assessment.urgencyLevel === "urgent_safety" &&
        !approvalGates.some((g) => g.toolName === "trigger_emergency_protocol")
      ) {
        const stepId = `step_emergency_${realSteps.length + 2}`;
        const staged = stageApprovalGate(
          "trigger_emergency_protocol",
          { reason: "Situasi mendesak/keselamatan terdeteksi. Prioritaskan keamanan diri Anda." },
          stepId,
          {
            assessment: params.assessment,
            lastUserMessage: params.lastUserMessage,
            userCases: params.userCases,
          }
        );
        if (staged) {
          realSteps.push({
            id: stepId,
            title: staged.stepTitle,
            toolName: "trigger_emergency_protocol",
            category: "approval_gated",
            status: "awaiting_approval",
            outputSummary: staged.outputSummary,
          });
          approvalGates.push(staged.gate);
        }
      }

      const synthesisMessages: OpenAIChatMessage[] = [
        ...params.messages,
        {
          role: "assistant",
          content: null,
          tool_calls: boundedCalls,
        },
        ...toolMessages,
      ];

      const needsSynthesis = realSteps.length > 0 && !approvalGates.length &&
        realSteps.every(step => step.status === "completed") &&
        !actionCards.some(card => ["calculate_severance","check_deadline"].includes(card.type));
      const round2 = needsSynthesis && Date.now() - started < 12000 ? await callOpenAICompatibleWithTools({
        baseUrl: params.baseUrl,
        apiKey: params.apiKey,
        model: params.model,
        messages: synthesisMessages,
        temperature: 0.25,
        maxTokens: params.maxOutputTokens,
        timeoutMs: Math.max(1, Math.min(ROUND_2_TIMEOUT_MS, 12500 - (Date.now() - started))),
        tools: HAKKU_AGENT_TOOLS,
        toolChoice: "none",
      }) : null;

      const finalSteps = realSteps.length > 0 ? [intakeStep, ...realSteps] : [];
      const authoritative = buildDeterministicToolSummary(finalSteps, approvalGates);
      const rawFinalText = approvalGates.length || finalSteps.some(step => step.status === "failed")
        ? authoritative
        : round2?.content || authoritative;

      const { cleanReply } = extractActionIntentsFromReply(rawFinalText);
      const completedSteps = finalSteps.filter((s) => s.status === "completed").length;

      return {
        reply: consultationReply(cleanReply, params.lastUserMessage, actionCards),
        plan: {
          goal,
          mode: "native_tool_calling",
          totalSteps: finalSteps.length,
          completedSteps,
          pendingApprovalCount: approvalGates.length,
          steps: finalSteps,
        },
        approvalGates,
        actions: actionCards.slice(0, 2),
        usedNativeTools: realSteps.length > 0,
      };
    }

    // Jika model mengembalikan teks langsung tanpa native tool_calls, lanjutkan ke hybrid extractor
    if (round1?.content) {
      const { cleanReply, intents } = extractActionIntentsFromReply(round1.content);
      const rawCards = executeAgentIntents(intents, {
        assessment: params.assessment,
        lastUserMessage: params.lastUserMessage,
        userCases: params.userCases,
      });
      const hybrid = buildHybridPlanFromIntents(intents, rawCards, {
        assessment: params.assessment,
        lastUserMessage: params.lastUserMessage,
        userCases: params.userCases,
      });
      const completedSteps = hybrid.steps.filter((s) => s.status === "completed").length;

      return {
        reply: consultationReply(cleanReply, params.lastUserMessage, hybrid.filteredCards),
        plan: {
          goal,
          mode: "hybrid_orchestrator",
          totalSteps: hybrid.steps.length,
          completedSteps,
          pendingApprovalCount: hybrid.approvalGates.length,
          steps: hybrid.steps,
        },
        approvalGates: hybrid.approvalGates,
        actions: hybrid.filteredCards.slice(0, 2),
        usedNativeTools: false,
      };
    }
  }

  // Jalur 2: Fallback (Gemini / Rule-Engine) tetap menjalankan Hybrid Orchestrator + HITL Gates
  const fallbackRaw = await params.fallbackGenerateReply();
  const { cleanReply, intents: extracted } = extractActionIntentsFromReply(fallbackRaw);
  const intents = extracted.length || !fallbackRaw.trim() ? extracted : localIntents(params.lastUserMessage);
  const rawCards = executeAgentIntents(intents, {
    assessment: params.assessment,
    lastUserMessage: params.lastUserMessage,
    userCases: params.userCases,
  });
  const hybrid = buildHybridPlanFromIntents(intents, rawCards, {
    assessment: params.assessment,
    lastUserMessage: params.lastUserMessage,
    userCases: params.userCases,
  });
  const completedSteps = hybrid.steps.filter((s) => s.status === "completed").length;

  return {
    reply: consultationReply(cleanReply, params.lastUserMessage, hybrid.filteredCards),
    plan: {
      goal,
      mode: "hybrid_orchestrator",
      totalSteps: hybrid.steps.length,
      completedSteps,
      pendingApprovalCount: hybrid.approvalGates.length,
      steps: hybrid.steps,
    },
    approvalGates: hybrid.approvalGates,
    actions: hybrid.filteredCards.slice(0, 2),
    usedNativeTools: false,
  };
}

function consultationReply(reply: string, question: string, cards: AgentActionCard[]) {
  const calculation = cards.find(card => card.type === "calculate_severance");
  const deadline = cards.find(card => card.type === "check_deadline");
  const deadlineText = deadline
    ? [deadline.title, deadline.summary, ...(deadline.metrics ?? []).map(m => m.label + ": " + m.value)].join("\n")
    : "";
  if (deadline && !calculation) return deadlineText;
  if (calculation) {
    return [calculation.summary, ...(calculation.metrics ?? []).map(item => item.label + ": " + item.value), deadlineText,
      "Simulasi dari data Anda. Cuti, tunggakan dan sisa kontrak diasumsikan nol. Periksa dasar upah dan alasan PHK."].join("\n");
  }
  if (/hitung|berapa|simulasi|estimasi/i.test(question) && /pesangon|kompensasi|upmk/i.test(question)) return clarification;
  if (/tenggat|batas waktu|kedaluwarsa|daluwarsa/i.test(question) && /bipartit|phk|bpsk|somasi/i.test(question)) {
    return "Sebutkan jenis perkara, kejadian yang memulai perhitungan dan tanggalnya (YYYY-MM-DD). Pastikan tanggal awal dari dokumen perkara.";
  }
  return reply;
}

export function validToolArguments(toolName: string, raw: string) {
  if (typeof raw !== "string" || raw.length > 12000) return false;
  const tool = HAKKU_AGENT_TOOLS.find(entry => entry.function.name === toolName);
  if (!tool) return false;
  const schema = tool.function.parameters as {
    properties?: Record<string,{type?: string, enum?: unknown[]}>, required?: string[]
  };
  try {
    const input = JSON.parse(raw);
    if (!input || Array.isArray(input) || typeof input !== "object") return false;
    if (schema.required?.some(key => !Object.hasOwn(input, key))) return false;
    if (toolName === "update_case_status" && !/^HK-\d{4}-[A-Z0-9]{4,20}$/i.test(input.caseCode)) return false;
    if (toolName === "query_user_cases" && input.caseCode !== undefined && !/^HK-\d{4}-[A-Z0-9]{4,20}$/i.test(input.caseCode)) return false;
    if (toolName === "calculate_severance" &&
        !SeveranceSchema.safeParse({ ...input, type:"calculate_severance" }).success) return false;
    if (toolName === "schedule_legal_reminder" &&
        !z.number().int().min(1).max(365).safeParse(input.daysFromNow).success) return false;
    if (toolName === "check_deadline" && !agentDeadlineDate(input.deadlineKind, input.eventDateIso)) return false;
    const limits: Record<string, number> = {
      clauseExcerpt: 1800, recipientName: 120, summary: toolName === "create_case_record" ? 4000 : 260,
      claimAmount: 60, caseCode: 32, keyword: 80, note: 200, title: 120, reason: 180,
    };
    return Object.entries(input).every(([key, value]) => {
      if (!schema.properties || !Object.hasOwn(schema.properties, key)) return false;
      const spec = schema.properties[key];
      if (typeof value === "string" && (value.length > (limits[key] ?? 120) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))) return false;
      if (key === "clauseExcerpt" && typeof value === "string" && value.trim().length < 20) return false;
      if (spec.enum && !spec.enum.includes(value)) return false;
      if (spec.type === "array") return Array.isArray(value) && value.length <= 5 && value.every(v => typeof v === "string" && v.length <= 120);
      if (spec.type === "integer") return Number.isSafeInteger(value);
      if (typeof value === "number") return spec.type === "number" && Number.isFinite(value);
      return typeof value === spec.type && typeof value === "string" && value.trim().length > 0;
    });
  } catch {
    return false;
  }
}
