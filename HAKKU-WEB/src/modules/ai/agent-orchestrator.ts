import { z } from "zod";
import { calculateCompensation, formatRupiah } from "../calculator/engine";
import { EmploymentType, TerminationReason } from "../calculator/types";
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
        "Menghitung estimasi pesangon, UPMK, atau kompensasi PKWT secara deterministik sesuai PP No. 35/2021. Gunakan HANYA jika nominal gaji dan masa kerja disebut pengguna.",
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
        required: ["monthlySalary", "yearsOfService"],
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
        required: ["clauseExcerpt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_deadline",
      description:
        "Menghitung tenggat waktu dan daluwarsa hukum (Bipartit 30 hari, Gugatan PHK 1 tahun, Somasi 7/14 hari, BPSK, SPKT Polri). Gunakan HANYA jika pengguna menanyakan batas waktu, tenggat, atau daluwarsa.",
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
          eventDateIso: { type: "string", description: "Tanggal kejadian YYYY-MM-DD jika ada." },
          note: { type: "string", description: "Catatan singkat tenggat." },
        },
        required: ["deadlineKind"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_legal_aid",
      description:
        "Mencari direktori LBH gratis atau instansi pengaduan resmi terverifikasi (Disnaker, OJK, BPSK, Polri, SAPA). Gunakan HANYA jika pengguna meminta rekomendasi LBH, pengacara, atau kontak instansi pengaduan.",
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
          daysFromNow: { type: "number", description: "Jumlah hari dari hari ini (1-365)." },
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

const ROUND_1_TIMEOUT_MS = 18_000;
const ROUND_2_TIMEOUT_MS = 15_000;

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
      const hasNumericAmount =
        /\b\d[\d.,]*\s*(juta|jt|ribu|rb)\b|rp\s*\d|\b\d{6,}\b/i.test(text);
      const asksToCalculate =
        /(hitung(kan)?|kalkulator|simulasi|berapa\s+(estimasi\s+)?(pesangon|kompensasi|uang\s+pisah|hak\s+uang))/i.test(
          text
        );
      return hasNumericAmount || asksToCalculate;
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
      return /(simpan|catat|arsip(kan)?|masukkan|buat\s+berkas)\s+.*(kasus|perkara|berkas|riwayat)/i.test(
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

const DEADLINE_META: Record<
  "bipartite_30d" | "phk_lawsuit_1y" | "somasi_7d" | "somasi_14d" | "consumer_bpsk" | "police_report",
  { title: string; days: number; basis: string }
> = {
  bipartite_30d: {
    title: "Batas Perundingan Bipartit (30 Hari Kerja)",
    days: 30,
    basis: "Pasal 3 ayat (2) UU No. 2 Tahun 2004",
  },
  phk_lawsuit_1y: {
    title: "Daluwarsa Gugatan PHK (1 Tahun)",
    days: 365,
    basis: "Pasal 82 UU No. 2 Tahun 2004",
  },
  somasi_7d: {
    title: "Tenggat Tanggapan Somasi (7 Hari)",
    days: 7,
    basis: "Pasal 1238 KUHPerdata",
  },
  somasi_14d: {
    title: "Tenggat Somasi & Penyelesaian (14 Hari)",
    days: 14,
    basis: "Pasal 1238 KUHPerdata",
  },
  consumer_bpsk: {
    title: "Tindak Lanjut Pengaduan Konsumen (14 Hari)",
    days: 14,
    basis: "UU No. 8 Tahun 1999",
  },
  police_report: {
    title: "Pengamanan Bukti & Laporan SPKT (3 Hari)",
    days: 3,
    basis: "KUHAP & UU ITE No. 1/2024",
  },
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

function buildGoalSummary(lastUserMessage: string, assessment: ConsultationAssessment): string {
  const clean = lastUserMessage.trim().replace(/\s+/g, " ");
  if (clean.length <= 72) {
    return clean;
  }
  return `Pendampingan ${assessment.categoryLabel}: ${clean.slice(0, 64)}...`;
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

function formatDeadlineDate(daysFromBase: number, baseIso?: string): string {
  const parsed = baseIso ? new Date(baseIso) : new Date();
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const target = new Date(base.getTime() + daysFromBase * 24 * 60 * 60 * 1000);
  return target.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

async function executeReadOnlyTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: {
    userId?: string;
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
          const repo = getCaseRepository();
          const records = await repo.listCases({ userId: ctx.userId, limit: 5 });
          cases = records.map((r) => ({
            caseCode: r.caseCode,
            title: r.title,
            category: r.category,
            categoryLabel: r.categoryLabel,
            status: r.status,
          }));
        } catch {
          cases = [];
        }
      }

      if (requestedCode) {
        const matched = cases.find((c) => c.caseCode.toUpperCase() === requestedCode);
        if (matched) {
          return {
            stepTitle: `Kueri Basis Data Kasus (${matched.caseCode})`,
            outputSummary: `Ditemukan berkas ${matched.caseCode}: ${matched.title} (${matched.status}).`,
            toolOutputJson: { found: true, case: matched },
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
        toolOutputJson: { count: cases.length, cases },
      };
    }

    case "calculate_severance": {
      const schema = z.object({
        employmentType: z.enum(["pkwtt", "pkwt"]).default("pkwtt"),
        terminationReason: z.string().optional(),
        monthlySalary: z.coerce.number().min(500000).max(500000000),
        yearsOfService: z.coerce.number().min(0).max(50).default(0),
        monthsOfService: z.coerce.number().min(0).max(11).default(0),
      });
      const parsed = schema.safeParse(args);
      if (!parsed.success) {
        return {
          stepTitle: "Kalkulasi Hak Pesangon PP 35/2021",
          outputSummary: "Data gaji atau masa kerja belum lengkap untuk dihitung.",
          toolOutputJson: { error: "Parameter gaji/masa kerja tidak valid." },
        };
      }

      const empType: EmploymentType = parsed.data.employmentType;
      const reason = (parsed.data.terminationReason ||
        (empType === "pkwt" ? "pkwt_end" : "efficiency_loss")) as TerminationReason;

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
          summary: `Dihitung resmi dari upah ${formatRupiah(calc.monthlySalary)}/bulan (${empType.toUpperCase()}).`,
          metrics: [
            { label: "Estimasi Total Hak", value: formatRupiah(calc.grandTotal) },
            { label: "Masa Kerja", value: calc.tenureFormatted },
          ],
          primaryLabel: "Buka di Kalkulator",
          webHref: `/kalkulator${buildQueryString(prefill)}`,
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

      if (excerpt.length < 15) {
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
        typeof args.deadlineKind === "string" && args.deadlineKind in DEADLINE_META
          ? args.deadlineKind
          : "somasi_7d"
      ) as keyof typeof DEADLINE_META;
      const meta = DEADLINE_META[kind];
      const eventDateIso =
        typeof args.eventDateIso === "string" ? args.eventDateIso : undefined;
      const targetDate = formatDeadlineDate(meta.days, eventDateIso);
      const prefill = {
        kind,
        days: meta.days,
        ...(eventDateIso ? { startDate: eventDateIso } : {}),
      };

      return {
        stepTitle: "Perhitungan Tenggat & Daluwarsa Hukum",
        outputSummary: `${meta.title} — estimasi batas ${targetDate} (${meta.basis}).`,
        toolOutputJson: {
          title: meta.title,
          days: meta.days,
          targetDate,
          basis: meta.basis,
        },
        actionCard: {
          id: `act_deadline_${Date.now()}`,
          type: "check_deadline",
          badge: "TENGGAT HUKUM",
          title: meta.title,
          summary:
            typeof args.note === "string" && args.note.trim()
              ? args.note.trim()
              : `Batas waktu hukum berdasarkan ${meta.basis}.`,
          metrics: [
            { label: "Estimasi Batas", value: targetDate },
            { label: "Dasar Hukum", value: meta.basis },
          ],
          primaryLabel: "Buka Kalkulator Tenggat",
          webHref: `/tenggat${buildQueryString(prefill)}`,
          mobileRoute: "/perangkat/tenggat",
          prefill,
          reminderDays: Math.min(meta.days, 30),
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
        stepTitle: `Evaluasi ${toolName}`,
        outputSummary: "Langkah dievaluasi oleh sistem.",
        toolOutputJson: { ok: true },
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
  const gateId = `gate_${toolName}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  switch (toolName) {
    case "create_case_record": {
      const title =
        typeof args.title === "string" && args.title.trim().length >= 4
          ? args.title.trim().slice(0, 120)
          : `Perkara ${ctx.assessment.categoryLabel}`;
      const summary =
        typeof args.summary === "string" && args.summary.trim().length >= 8
          ? args.summary.trim().slice(0, 260)
          : ctx.lastUserMessage.slice(0, 240);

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
            articlesCited: ctx.assessment.articlesCited,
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
      if (!owned) return null;

      const status: CaseStatus =
        args.status === "awaiting_help" ||
        args.status === "resolved" ||
        args.status === "closed"
          ? args.status
          : "active";
      const reason =
        typeof args.reason === "string" && args.reason.trim()
          ? args.reason.trim().slice(0, 180)
          : `Perubahan status berkas ${owned.caseCode} menjadi ${STATUS_LABELS[status]}.`;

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
      const docType = (
        typeof args.documentType === "string" && args.documentType in DOCUMENT_TITLES
          ? args.documentType
          : "somasi_warning"
      ) as LegalDocumentType;
      const docTitle = DOCUMENT_TITLES[docType];
      const recipientName =
        typeof args.recipientName === "string" ? args.recipientName.trim().slice(0, 120) : "";
      const summary =
        typeof args.summary === "string" && args.summary.trim()
          ? args.summary.trim().slice(0, 260)
          : "Menyusun draf surat hukum resmi format A4 siap cetak.";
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
          summary,
          riskLevel: "medium",
          impactDescription:
            "Surat hukum memiliki konsekuensi formil. Periksa pihak tujuan dan ringkasan fakta sebelum draf disiapkan.",
          parameters,
          payload: prefill,
          approveLabel: "Setujui & Buat Draf",
          rejectLabel: "Tolak",
          status: "pending",
          webHref: `/dokumen${buildQueryString(prefill)}`,
          mobileRoute: "/perangkat/dokumen",
        },
      };
    }

    case "schedule_legal_reminder": {
      const title =
        typeof args.title === "string" && args.title.trim()
          ? args.title.trim().slice(0, 120)
          : "Pengingat Tenggat Hukum HAKKU";
      const daysFromNow = Math.max(
        1,
        Math.min(365, Math.round(Number(args.daysFromNow) || 7))
      );
      const note =
        typeof args.note === "string" && args.note.trim()
          ? args.note.trim().slice(0, 200)
          : "Pastikan dokumen dan tindak lanjut hukum telah dikirim sebelum batas waktu.";
      const targetDate = formatDeadlineDate(daysFromNow);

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
        typeof args.reason === "string" && args.reason.trim()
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
  const relevantIntents = intents.filter((intent) =>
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
        durationMs: 3,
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
        durationMs: 3,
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
    durationMs: 2,
    outputSummary: `Skor berkas ${ctx.assessment.strengthScore}/100 · ${ctx.assessment.articlesCited.length} pasal terverifikasi.`,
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
  const goal = buildGoalSummary(params.lastUserMessage, params.assessment);
  const intakeStep: AgentPlanStep = {
    id: "step_intake_classify",
    title: `Pemetaan Perkara (${params.assessment.categoryLabel})`,
    toolName: "legal_intake_analyzer",
    category: "read_only",
    status: "completed",
    durationMs: 2,
    outputSummary: `Skor berkas ${params.assessment.strengthScore}/100 · ${params.assessment.articlesCited.length} pasal terverifikasi.`,
  };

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
      const boundedCalls = round1.toolCalls.slice(0, 4);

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
            assessment: params.assessment,
            userCases: params.userCases,
          });

          return {
            step: {
              id: stepId,
              title: execResult.stepTitle,
              toolName,
              category: "read_only" as const,
              status: "completed" as const,
              durationMs: Math.max(1, Date.now() - t0),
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

      // Round 2: Sintesis jawaban final berdasarkan hasil nyata dari eksekusi tool
      const synthesisMessages: OpenAIChatMessage[] = [
        ...params.messages,
        {
          role: "assistant",
          content: round1.content,
          tool_calls: boundedCalls,
        },
        ...toolMessages,
      ];

      const round2 = await callOpenAICompatibleWithTools({
        baseUrl: params.baseUrl,
        apiKey: params.apiKey,
        model: params.model,
        messages: synthesisMessages,
        temperature: 0.25,
        maxTokens: params.maxOutputTokens,
        timeoutMs: ROUND_2_TIMEOUT_MS,
        tools: HAKKU_AGENT_TOOLS,
        toolChoice: "none",
      });

      const finalSteps = realSteps.length > 0 ? [intakeStep, ...realSteps] : [];
      const rawFinalText =
        round2?.content ||
        round1.content ||
        buildDeterministicToolSummary(finalSteps, approvalGates);

      const { cleanReply } = extractActionIntentsFromReply(rawFinalText);
      const completedSteps = finalSteps.filter((s) => s.status === "completed").length;

      return {
        reply: cleanReply,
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
        reply: cleanReply,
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
  const { cleanReply, intents } = extractActionIntentsFromReply(fallbackRaw);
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
    reply: cleanReply,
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
