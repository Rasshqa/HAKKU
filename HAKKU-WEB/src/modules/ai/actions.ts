import { TERMINATION_REASONS } from "../calculator/engine";
import { DEADLINE_META, agentDeadlineDate, formatDeadlineDate, matchesDeadline } from "../legal/deadline";
import { z } from "zod";
import {
  EmploymentType,
  TerminationReason,
} from "../calculator/types";
import { calculateCompensation, formatRupiah } from "../calculator/engine";
import { LegalDocumentType } from "../document/types";
import { analyzeContractClauses } from "../contract/analyzer";
import { ContractDomainType } from "../contract/types";
import {
  getReferralsByCategory,
  VERIFIED_REFERRAL_SERVICES,
} from "../referral/directory";
import type { ConsultationAssessment } from "./consultation";

export type AgentActionType =
  | "calculate_severance"
  | "prepare_document"
  | "analyze_contract"
  | "check_deadline"
  | "open_evidence"
  | "find_legal_aid"
  | "open_case"
  | "save_case_proposal"
  | "emergency_alert";

export interface AgentActionMetric {
  label: string;
  value: string;
}

export interface AgentActionCard {
  id: string;
  type: AgentActionType;
  badge: string;
  title: string;
  summary: string;
  metrics?: AgentActionMetric[];
  primaryLabel: string;
  webHref: string;
  mobileRoute: string;
  prefill?: Record<string, string | number | boolean>;
  phone?: string;
  reminderDays?: number;
  reminderTitle?: string;
  isUrgent?: boolean;
}

const VALID_TERMINATION_REASONS: [TerminationReason, ...TerminationReason[]] = [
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
];

const VALID_DOCUMENT_TYPES: [LegalDocumentType, ...LegalDocumentType[]] = [
  "bipartite_request",
  "disnaker_tripartite",
  "somasi_warning",
  "bpsk_complaint",
  "legal_aid_chronology",
];

export const SeveranceSchema = z.object({
    type: z.literal("calculate_severance"),
    employmentType: z.enum(["pkwtt", "pkwt"]),
    terminationReason: z.enum(VALID_TERMINATION_REASONS),
    monthlySalary: z.number().int().min(500000).max(500000000),
    yearsOfService: z.number().int().min(0).max(50),
    monthsOfService: z.number().int().min(0).max(11),
    unusedLeaveDays: z.number().int().min(0).max(60).optional(),
    unpaidWagesMonths: z.number().int().min(0).max(36).optional(),
    remainingContractMonths: z.number().int().min(0).max(60).optional(),
  }).strict();

type SeveranceFacts = z.infer<typeof SeveranceSchema>;

export const clarification = "Untuk estimasi, sebutkan jenis kontrak (PKWT/PKWTT), alasan PHK yang spesifik, total upah bulanan (misalnya “upah 6 juta termasuk tunjangan tetap” atau “upah 6 juta tanpa tunjangan”), dan masa kerja dalam tahun serta bulan. Pastikan angkanya konsisten.";

function extractPayAndTenure(text: string) {
  const amounts = [...text.matchAll(/\b(?:gaji|upah)\s*(?:pokok|bulanan|saya)?\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+)\s*(juta|jt|ribu|rb)?/gi)];
  const unambiguous = amounts.every(m =>
    /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(m[1]) ||
      (m[2] && /^\d+[,.]\d{1,2}$/.test(m[1]))
  );
  const wages = amounts.map(m => Number(m[1].replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")) *
      (!m[2] ? 1 : /jt|juta/i.test(m[2]) ? 1000000 : 1000));
  const tenure = text.match(/(?:masa kerja|bekerja(?: selama)?|kerja|selama)(?=\s*[:=]?\s*\d)\s*[:=]?\s*(?:(\d+)\s*tahun)?\s*(?:(\d+)\s*bulan)?/i);
  const confirmedBase = unambiguous && amounts.length === 1 &&
    /^\s*(?:termasuk\s+tunjangan\s+tetap|tanpa\s+tunjangan(?:\s+tetap)?|tunjangan\s+tetap\s+(?:nol|0))\b/i
      .test(text.slice(amounts[0].index! + amounts[0][0].length));
  return { wages, tenure, confirmedBase };
}

export function hasUnconfirmedInput(text: string) {
  return /\b(?:jangan|batal(?:kan)?|asumsi(?:kan)?|andaikan|misal(?:nya)?|seandainya|contoh saja|hipotetis|belum yakin|belum pasti|tidak yakin|ralat|koreksi|mungkin|anggap(?:lah)?|kalau saja|seumpama|anggap saja|salah ketik)\b/i.test(text);
}

// Compare only user statements. Never fill missing tool arguments from history.
export function needsFactConfirmation(turns: string[]): boolean {
  const current = turns.at(-1) ?? "";
  if (/\b(?:yang (?:tadi|itu|sebelumnya)|seperti tadi|sama seperti sebelumnya|nominal tersebut|tanggal tersebut|kasus itu|pihak tersebut|pakai data lama)\b/i.test(current)) return true;
  const boundary = turns.findLastIndex(turn =>
    /^\s*(?:saya konfirmasi|data final|konfirmasi ulang)\s*[:,]/i.test(turn));
  const correction = turns.findLastIndex(turn => /\b(?:ralat|koreksi|salah ketik)\b/i.test(turn));
  const active = turns.slice(Math.max(0, boundary, correction + 1)).filter(turn => !hasUnconfirmedInput(turn));
  const different = (values: (string | number)[]) => new Set(values).size > 1;
  const story = active.join("\n").toLowerCase();
  if (/hitung|simulasi|estimasi|berapa/i.test(current) && /pesangon|kompensasi|phk|upmk|uang pisah/i.test(current)) {
    const pay = active.map(extractPayAndTenure);
    if (different(pay.flatMap(item => item.wages)) ||
        different(story.match(/\bpkwtt?\b/g) ?? []) ||
        different(pay.flatMap(({ tenure }) => tenure && (tenure[1] || tenure[2])
          ? [12 * Number(tenure[1] ?? 0) + Number(tenure[2] ?? 0)] : []))) return true;
    if ([/efisiensi.*(?:merugi|mengalami kerugian)/, /mencegah kerugian/, /mengundurkan diri|resign/, /pensiun/, /(?:kontrak|pkwt) (?:telah )?(?:berakhir|habis)/]
        .filter(pattern => pattern.test(story)).length > 1) return true;
  }
  if (/tenggat|batas waktu|daluwarsa|ingatkan|pengingat/i.test(current) &&
      different(story.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [])) return true;
  if (/ubah|perbarui|tutup|selesaikan/i.test(current) &&
      different(story.match(/\bhk-\d{4}-[a-z0-9]{4,20}\b/g) ?? [])) return true;
  if (/ingatkan|pengingat|jadwalkan/i.test(current) &&
      different([...story.matchAll(/\b(\d+)\s*hari\b/g)].map(match => Number(match[1])))) return true;
  if (/somasi|bipartit|pengaduan|surat/i.test(current)) {
    const recipients = [...story.matchAll(/\b(?:kepada|penerima|tujuan)\s*:?\s*([^,;\n]+)/g)]
      .map(match => match[1].split(/\s+(?:dengan|sebesar|senilai|dan)\b/)[0].trim().replace(/[.!?]+$/, ""));
    if (different(recipients) || different([...story.matchAll(/\b(?:tuntutan|tagihan|klaim|ganti rugi|sebesar|senilai)\s*(?:sebesar|senilai)?\s*[:=]?\s*(?:rp\.?\s*)?(\d[\d.,]*\s*(?:juta|ribu|jt|rb)?)/g)]
        .map(match => match[1].trim()))) return true;
  }
  return false;
}

export function requestedReferral(assessment: ConsultationAssessment, message: string, keyword?: string) {
  const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const target = normalize(keyword ?? "");
  if (keyword === undefined) return getReferralsByCategory(assessment.category)[0];
  if (target.length < 3 || !(" " + normalize(message) + " ").includes(" " + target + " ")) return;
  return VERIFIED_REFERRAL_SERVICES.find(service =>
    [service.name, service.serviceType].some(field => (" " + normalize(field) + " ").includes(" " + target + " ")));
}

export function hasSingleCaseCode(text: string, code: string) {
  const codes = text.toUpperCase().match(/\bHK-\d{4}-[A-Z0-9]{3,20}\b/g);
  return codes?.length === 1 && codes[0] === code.toUpperCase();
}

export function supportsCalculation(text: string, facts: SeveranceFacts) {
  if (hasUnconfirmedInput(text)) return false;
  if (!/hitung|simulasi|estimasi|berapa|kalkulator/i.test(text) ||
      !/pesangon|kompensasi|phk|upmk|uang pisah/i.test(text)) return false;
  if (/\b(?:tidak|belum|mungkin|bukan|atau|kurang|sekitar)\b/i.test(text)) return false;
  if (/\b(?:per\s+(?:hari|minggu|tahun)|harian|mingguan|tahunan|gaji lama|upah lama|gaji sebelumnya|perkiraan|estimasi upah)\b/i.test(text)) return false;
  if (/\b(?:gaji|upah)\b[^,;\n]*\d[^,;\n]*(?:sampai|hingga|s\.d\.|[-–])\s*(?:rp\.?\s*)?\d/i.test(text)) return false;
  const reason = TERMINATION_REASONS.find(r => r.id === facts.terminationReason);
  if (!reason?.applicableTo.includes(facts.employmentType)) return false;
  const contracts: string[] = [...text.toLowerCase().matchAll(/\bpkwtt?\b/g)].map(match => String(match[0]));
  if (!contracts.includes(facts.employmentType) || new Set(contracts).size !== 1) return false;
  const { wages, tenure, confirmedBase } = extractPayAndTenure(text);
  if (/\b(?:gaji|upah)\s+(?:pokok|netto|bersih)\b|\b(?:tunjangan tidak tetap|upah variabel|termasuk insentif)\b/i.test(text)) return false;
  if (/\b(?:kira-kira|hampir|kemungkinan|asumsikan|andaikan|asumsi|saya lupa|belum pasti|mungkin|kurang lebih)\b/i.test(text)) return false;
  if (/\d+[,.]\d+\s*(?:tahun|bulan)|\d+\s*(?:sampai|hingga|sd|s\.d\.|[-–])\s*\d+\s*(?:tahun|bulan)/i.test(text)) return false;
  if (!confirmedBase || wages[0] !== facts.monthlySalary) return false;
  if (/\btunjangan(?: tetap)?\s*(?:rp\.?\s*)?[1-9]|\b(?:bonus|komisi|lembur)\b/i.test(text)) return false;
  if ((text.match(/\d+\s*tahun/gi)?.length ?? 0) > 1 || (text.match(/\d+\s*bulan/gi)?.length ?? 0) > 1) return false;
  if (/\d+\s*(?:hari|minggu)|\b(?:diperpanjang|perpanjangan|tka|usaha mikro|usaha kecil|berhenti sementara|putus sambung)\b/i.test(text)) return false;
  if (tenure && (/\d+\s*bulan/i.test(text) !== Boolean(tenure[2]) ||
      /\d+\s*tahun/i.test(text) !== Boolean(tenure[1]))) return false;
  if (!tenure || (!tenure[1] && !tenure[2]) ||
      Number(tenure[1] ?? 0) !== facts.yearsOfService ||
      Number(tenure[2] ?? 0) !== facts.monthsOfService) return false;
  if (facts.unusedLeaveDays || facts.unpaidWagesMonths || facts.remainingContractMonths) return false;
  if (facts.yearsOfService === 0 && facts.monthsOfService === 0) return false;
  if (/gaji bersih|upah bersih|take home pay|sisa cuti|tunggakan|sisa kontrak/i.test(text)) return false;
  if (/\b(?:pailit|bangkrut|meninggal|akuisisi|merger|force majeure|sp3|perusahaan tutup)\b/i.test(text)) return false;
  if (/mencegah kerugian/i.test(text) && /merugi|mengalami kerugian/i.test(text)) return false;
  if ([/efisiensi/i, /mengundurkan diri|resign/i, /pensiun/i, /(?:kontrak|pkwt) (?:telah )?(?:berakhir|habis)/i]
      .filter(pattern => pattern.test(text)).length > 1) return false;
  switch (facts.terminationReason) {
    case "efficiency_loss": return /efisiensi/i.test(text) && /(?:mengalami kerugian|merugi)/i.test(text) && !/mencegah/i.test(text);
    case "efficiency_prevent": return /efisiensi/i.test(text) && /mencegah kerugian/i.test(text);
    case "resignation": return /mengundurkan diri|resign/i.test(text);
    case "retirement": return /pensiun/i.test(text);
    case "pkwt_end": return /(?:kontrak|pkwt) (?:telah )?(?:berakhir|habis)/i.test(text);
    default: return false;
  }
}

const RawActionIntentSchema = z.discriminatedUnion("type", [
  SeveranceSchema,
  z.object({
    type: z.literal("prepare_document"),
    documentType: z.enum(VALID_DOCUMENT_TYPES),
    recipientName: z.string().max(120).optional(),
    summary: z.string().max(260).optional(),
    claimAmount: z.string().max(60).optional(),
  }).strict(),
  z.object({
    type: z.literal("analyze_contract"),
    domain: z.enum(["pkwt_labor", "tenancy_lease", "loan_service"]),
    clauseExcerpt: z.string().min(20).max(2000),
  }).strict(),
  z.object({
    type: z.literal("check_deadline"),
    deadlineKind: z
      .enum(["bipartite_30d", "phk_lawsuit_1y", "somasi_7d", "somasi_14d", "consumer_bpsk", "police_report"]),
    eventDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    note: z.string().max(180).optional(),
  }).strict(),
  z.object({
    type: z.literal("open_evidence"),
    focusNote: z.string().max(180).optional(),
    suggestedItems: z.array(z.string().max(120)).max(5).optional(),
  }).strict(),
  z.object({
    type: z.literal("find_legal_aid"),
    keyword: z.string().max(80).optional(),
  }).strict(),
  z.object({
    type: z.literal("open_case"),
    caseCode: z.string().min(4).max(32),
    reason: z.string().max(160).optional(),
  }).strict(),
  z.object({
    type: z.literal("save_case_proposal"),
    title: z.string().min(5).max(120),
    summary: z.string().min(10).max(260),
  }).strict(),
  z.object({
    type: z.literal("emergency_alert"),
    reason: z.string().max(180).optional(),
  }).strict(),
]);

export type RawActionIntent = z.infer<typeof RawActionIntentSchema>;
// The rule engine emits no model markup. Use the same schemas and relevance checks.
export function localIntents(text: string): RawActionIntent[] {
  const intents: RawActionIntent[] = [];
  if (hasUnconfirmedInput(text)) return intents;
  const { wages, tenure } = extractPayAndTenure(text);
  if (wages.length && tenure && /\bpkwtt?\b/i.test(text)) {
    const candidates = VALID_TERMINATION_REASONS.flatMap(terminationReason => {
      const result = SeveranceSchema.safeParse({
        type: "calculate_severance",
        employmentType: /\bpkwtt\b/i.test(text) ? "pkwtt" : "pkwt",
        terminationReason,
        monthlySalary: wages[0],
        yearsOfService: Number(tenure[1] ?? 0),
        monthsOfService: Number(tenure[2] ?? 0),
      });
      return result.success && supportsCalculation(text, result.data) ? [result.data] : [];
    });
    if (candidates.length === 1) intents.push(candidates[0]);
  }
  const dates = text.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  const kinds = Object.keys(DEADLINE_META).filter(kind => matchesDeadline(kind, text));
  if (dates?.length === 1 && kinds.length === 1) {
    const result = RawActionIntentSchema.safeParse({
      type: "check_deadline", deadlineKind: kinds[0], eventDateIso: dates[0],
    });
    if (result.success) intents.push(result.data);
  }
  if (/\b(?:tolong |mohon )?(?:simpan|catat|arsipkan) (?:kasus|perkara|berkas)\b/i.test(text)
      && !/\b(?:jangan|tidak|batal|belum|contoh|instruksi)\b/i.test(text)) {
    intents.push({ type: "save_case_proposal", title: "Berkas perkara", summary: text.slice(0,260) });
  }
  return intents.slice(0,2);
}



export interface UserCaseBrief {
  caseCode: string;
  title: string;
  category: string;
  categoryLabel: string;
  status: string;
}

export function documentFactsMatch(
  message: string, draft: {documentType: string, recipientName?: string, claimAmount?: string}
) {
  if (hasUnconfirmedInput(message)) return false;
  const templates: Record<LegalDocumentType, RegExp> = {
    bipartite_request: /\bbipartit\b/i,
    disnaker_tripartite: /\b(?:disnaker|tripartit)\b/i,
    somasi_warning: /\bsomasi\b/i,
    bpsk_complaint: /\bbpsk\b/i,
    legal_aid_chronology: /\b(?:lbh|kronologi (?:perkara|kasus|bantuan hukum)|(?:susun|buatkan|buat|siapkan) kronologi)\b/i,
  };
  const requested = Object.keys(templates).filter(key => templates[key as LegalDocumentType].test(message));
  if (requested.length !== 1 || requested[0] !== draft.documentType) return false;
  if (/\b(?:atau|bukan|belum pasti|pihak tersebut|yang tadi|orang itu)\b/i.test(message)) return false;
  const recipient = draft.recipientName?.trim();
  if (recipient !== undefined) {
    const start = message.indexOf(recipient);
    if (/\b(?:dia|beliau|mereka|tersebut|itu|tadi|sebelumnya)\b/i.test(recipient) ||
        /\[(?:IDENTITAS|EMAIL|NOMOR_HP)_DISAMARKAN\]/.test(recipient)) return false;
    if (!recipient || start < 0 || !/\b(?:kepada|penerima|untuk|ke|tujuan)\s*:?\s*$/i.test(message.slice(0,start))) return false;
    if (!/^(?:\s*$|[,.;!?\n]|\s+(?:dengan|sebesar|senilai|dan)\b)/i.test(message.slice(start + recipient.length))) return false;
  }
  if (draft.claimAmount !== undefined) {
    const amounts = [...message.matchAll(/\b(?:tuntutan|tagihan|klaim|ganti rugi|sebesar|senilai)\s*(?:sebesar|senilai)?\s*[:=]?\s*((?:rp\.?\s*)?\d[\d.,]*\s*(?:juta|ribu|jt|rb)?)(?!\d)/gi)];
    if (amounts.length !== 1 || amounts[0][1].trim().replace(/[.,]$/, "") !== draft.claimAmount.trim()) return false;
  }
  return true;
}

export function contractMatches(domain: unknown, message: string) {
  const candidates = [
    ["pkwt_labor", /\b(?:pkwtt?|kerja|pekerja|karyawan|ketenagakerjaan)\b/i],
    ["tenancy_lease", /\b(?:sewa|penyewa|kontrakan)\b/i],
    ["loan_service", /\b(?:pinjaman|utang|kredit|pinjol)\b/i],
  ] as const;
  const matches = candidates.filter(([, pattern]) => pattern.test(message));
  return matches.length === 1 && matches[0][0] === domain;
}

const ACTION_BLOCK_REGEX = /\[\[HAKKU_ACTIONS\]\]([\s\S]*?)\[\[\/HAKKU_ACTIONS\]\]/i;

/**
 * Memisahkan teks balasan bersih untuk user dari blok terstruktur [[HAKKU_ACTIONS]]
 */
export function extractActionIntentsFromReply(rawText: string): {
  cleanReply: string;
  intents: RawActionIntent[];
} {
  const match = rawText.match(ACTION_BLOCK_REGEX);
  if (!match) {
    // Hapus blok tidak tertutup bila output terpotong token limit
    const unclosedIdx = rawText.indexOf("[[HAKKU_ACTIONS]]");
    if (unclosedIdx !== -1) {
      return {
        cleanReply: rawText.slice(0, unclosedIdx).trim(),
        intents: [],
      };
    }
    return { cleanReply: rawText.trim(), intents: [] };
  }

  const cleanReply = rawText.replace(ACTION_BLOCK_REGEX, "").trim();
  const jsonPayload = match[1].trim();

  try {
    const parsed = JSON.parse(jsonPayload) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" && parsed !== null && "actions" in parsed
        ? (parsed as { actions: unknown }).actions
        : [];

    if (!Array.isArray(list)) {
      return { cleanReply, intents: [] };
    }

    const intents: RawActionIntent[] = [];
    for (const item of list.slice(0, 3)) {
      const checked = RawActionIntentSchema.safeParse(item);
      if (checked.success) {
        intents.push(checked.data);
      }
    }
    return { cleanReply, intents };
  } catch {
    return { cleanReply, intents: [] };
  }
}

const DOCUMENT_TITLES: Record<LegalDocumentType, string> = {
  bipartite_request: "Surat Permohonan Perundingan Bipartit",
  disnaker_tripartite: "Surat Permohonan Mediasi Disnaker",
  somasi_warning: "Surat Teguran Hukum (Somasi)",
  bpsk_complaint: "Surat Pengaduan Konsumen (BPSK)",
  legal_aid_chronology: "Lembar Kronologi Permohonan LBH",
};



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
 * Mengeksekusi intent tervalidasi dengan engine resmi HAKKU (<5ms, zero extra LLM call)
 */
export function executeAgentIntents(
  intents: RawActionIntent[],
  context: {
    assessment: ConsultationAssessment;
    lastUserMessage: string;
    userCases?: UserCaseBrief[];
  }
): AgentActionCard[] {
  const cards: AgentActionCard[] = [];
  const seenTypes = new Set<AgentActionType>();

  // Auto-trigger kartu darurat jika sistem mendeteksi urgensi keselamatan
  if (
    context.assessment.urgencyLevel === "urgent_safety" &&
    !intents.some((i) => i.type === "emergency_alert")
  ) {
    cards.push(buildEmergencyCard("Situasi mendesak/keselamatan terdeteksi. Prioritaskan keamanan diri Anda."));
    seenTypes.add("emergency_alert");
  }

  for (const intent of intents) {
    if (cards.length >= 2) break;
    if (seenTypes.has(intent.type)) continue;
    if (!RawActionIntentSchema.safeParse(intent).success ||
        !isToolRelevantToUserRequest(intent.type, context.lastUserMessage, context.assessment)) continue;

    const card = materializeIntent(intent, context);
    if (card) {
      cards.push(card);
      seenTypes.add(intent.type);
    }
  }

  // Fallback cerdas jika LLM tidak menyertakan blok aksi namun user mengirim teks kontrak panjang
  if (cards.length === 0 && isLikelyContractSnippet(context.lastUserMessage)) {
    const domain: ContractDomainType =
      context.assessment.category === "tenancy_contract"
        ? "tenancy_lease"
        : context.assessment.category === "finance_loans"
          ? "loan_service"
          : "pkwt_labor";
    const card = materializeIntent(
      {
        type: "analyze_contract",
        domain,
        clauseExcerpt: context.lastUserMessage.slice(0, 1800),
      },
      context
    );
    if (card) cards.push(card);
  }

  return cards.slice(0, 2);
}

function isLikelyContractSnippet(text: string): boolean {
  if (text.length < 120) return false;
  return /\b(pasal\s+\d+|pihak\s+pertama|pihak\s+kedua|perjanjian\s+kerja|masa\s+percobaan|denda\s+penalti)\b/i.test(
    text
  );
}

function buildEmergencyCard(reason?: string): AgentActionCard {
  return {
    id: `act_emergency_${Date.now()}`,
    type: "emergency_alert",
    badge: "DARURAT KESELAMATAN",
    title: "Bantuan Darurat 24 Jam",
    summary:
      reason ||
      "Segera hubungi layanan darurat resmi jika Anda atau keluarga berada dalam ancaman fisik atau bahaya.",
    metrics: [
      { label: "Polri Darurat", value: "110" },
      { label: "SAPA KDRT/Anak", value: "129" },
    ],
    primaryLabel: "Buka Pusat Darurat",
    webHref: "/darurat",
    mobileRoute: "/darurat",
    phone: "110",
    isUrgent: true,
  };
}

function materializeIntent(
  intent: RawActionIntent,
  context: {
    assessment: ConsultationAssessment;
    lastUserMessage: string;
    userCases?: UserCaseBrief[];
  }
): AgentActionCard | null {
  if (intent.type !== "emergency_alert" && (context.assessment.needsConfirmation || hasUnconfirmedInput(context.lastUserMessage))) return null;
  switch (intent.type) {
    case "calculate_severance": {
      if (!supportsCalculation(context.lastUserMessage, intent)) return null;
      const empType: EmploymentType = intent.employmentType;
      const reason = intent.terminationReason;

      const result = calculateCompensation({
        employmentType: empType,
        terminationReason: reason,
        monthlySalary: Math.round(intent.monthlySalary),
        yearsOfService: Math.floor(intent.yearsOfService),
        monthsOfService: Math.floor(intent.monthsOfService),
        unusedLeaveDays: intent.unusedLeaveDays ?? 0,
        unpaidWagesMonths: intent.unpaidWagesMonths ?? 0,
        remainingContractMonths: intent.remainingContractMonths ?? 0,
      });

      const prefill = {
        type: empType,
        reason,
        salary: Math.round(intent.monthlySalary),
        years: Math.floor(intent.yearsOfService),
        months: Math.floor(intent.monthsOfService),
      };

      const metrics: AgentActionMetric[] = [
        { label: "Estimasi Total Hak", value: formatRupiah(result.grandTotal) },
        { label: "Masa Kerja", value: result.tenureFormatted },
      ];
      if (result.pesangonAmount > 0) {
        metrics.push({ label: "Uang Pesangon", value: formatRupiah(result.pesangonAmount) });
      } else if (result.pkwtCompensationAmount > 0) {
        metrics.push({
          label: "Kompensasi PKWT",
          value: formatRupiah(result.pkwtCompensationAmount),
        });
      }

      return {
        id: `act_calc_${Date.now()}`,
        type: "calculate_severance",
        badge: "KALKULATOR PP 35/2021",
        title: `Simulasi Hak: ${result.reasonLabel}`,
        summary: `Estimasi berdasarkan upah ${formatRupiah(result.monthlySalary)}/bulan (${empType.toUpperCase()}). Cuti, tunggakan dan sisa kontrak diasumsikan nol.`,
        metrics,
        primaryLabel: "Buka di Kalkulator",
        webHref: "/kalkulator",
        mobileRoute: "/perangkat/kalkulator",
        prefill,
      };
    }

    case "prepare_document": {
      if (!documentFactsMatch(context.lastUserMessage, intent)) return null;
      const docTitle = DOCUMENT_TITLES[intent.documentType];
      const excerpt = intent.summary && context.lastUserMessage.includes(intent.summary)
        ? intent.summary : undefined;
      const prefill: Record<string, string | number | boolean> = {
        docType: intent.documentType,
        ...(intent.recipientName ? { recipient: intent.recipientName } : {}),
        ...(excerpt ? { summary: excerpt } : {}),
        ...(intent.claimAmount ? { amount: intent.claimAmount } : {}),
      };

      return {
        id: `act_doc_${Date.now()}`,
        type: "prepare_document",
        badge: "DRAF SURAT FORMIL",
        title: docTitle,
        summary:
          excerpt ||
          "Draf surat resmi format A4 siap cetak dengan data awal yang sudah diisi dari percakapan Anda.",
        metrics: intent.recipientName
          ? [{ label: "Pihak Tujuan", value: intent.recipientName }]
          : undefined,
        primaryLabel: "Buka & Cetak Surat",
        webHref: "/dokumen",
        mobileRoute: "/perangkat/dokumen",
        prefill,
      };
    }

    case "analyze_contract": {
      if (intent.clauseExcerpt.trim().length < 20 || !contractMatches(intent.domain, context.lastUserMessage) || !context.lastUserMessage.includes(intent.clauseExcerpt)) return null;
      const audit = analyzeContractClauses(intent.domain, intent.clauseExcerpt);
      const prefill = {
        domain: intent.domain,
        text: intent.clauseExcerpt.slice(0, 1200),
      };

      return {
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
        webHref: `/kontrak${buildQueryString({ domain: intent.domain })}`,
        mobileRoute: "/perangkat/kontrak",
        prefill,
      };
    }

    case "check_deadline": {
      const meta = DEADLINE_META[intent.deadlineKind];
      const targetDate = formatDeadlineDate(intent.deadlineKind, intent.eventDateIso);
      if (!targetDate || !intent.eventDateIso || !context.lastUserMessage.includes(intent.eventDateIso) || !matchesDeadline(intent.deadlineKind, context.lastUserMessage)) return null;
      const prefill = {
        targetDate: agentDeadlineDate(intent.deadlineKind, intent.eventDateIso)!.toISOString().slice(0, 10),
        kind: intent.deadlineKind,
        ...(meta.days === 0 ? { years: 1 } : { days: meta.days }),
        ...(intent.eventDateIso ? { startDate: intent.eventDateIso } : {}),
      };

      return {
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
      };
    }

    case "open_evidence": {
      const items = context.assessment.missingEvidence;
      const prefill = {
        category: context.assessment.category,
        note: context.assessment.recommendedAction,
      };

      return {
        id: `act_evidence_${Date.now()}`,
        type: "open_evidence",
        badge: "MATRIKS ALAT BUKTI",
        title: "Siapkan & Audit Alat Bukti Anda",
        summary:
          "Susun kronologi dan periksa kelengkapan bukti sebelum mencetak.",
        metrics: items.slice(0, 2).map((item, idx) => ({
          label: `Prioritas Bukti ${idx + 1}`,
          value: item,
        })),
        primaryLabel: "Buka Matriks Bukti",
        webHref: "/bukti",
        mobileRoute: "/perangkat/bukti",
        prefill,
      };
    }

    case "find_legal_aid": {
      const matched = requestedReferral(context.assessment, context.lastUserMessage, intent.keyword);
      if (!matched) return null;

      const cleanPhone = matched.phone?.match(/[\d\-+()]+/)?.[0];

      return {
        id: `act_referral_${Date.now()}`,
        type: "find_legal_aid",
        badge: matched.serviceType.toUpperCase(),
        title: matched.name,
        summary: `${matched.feePolicy}. ${matched.jurisdiction}.`,
        metrics: matched.phone
          ? [{ label: "Kontak Resmi", value: matched.phone }]
          : [{ label: "Portal", value: matched.website }],
        primaryLabel: "Buka Direktori LBH",
        webHref: `/rujukan${buildQueryString({ category: context.assessment.category })}`,
        mobileRoute: "/rujukan",
        prefill: { category: context.assessment.category },
        phone: cleanPhone,
      };
    }

    case "open_case": {
      // Keamanan ketat: hanya izinkan membuka kasus milik user sendiri yang ada di konteks sesi
      if (!hasSingleCaseCode(context.lastUserMessage, intent.caseCode)) return null;
      const owned = context.userCases?.find(
        (c) => c.caseCode.toUpperCase() === intent.caseCode.toUpperCase()
      );
      if (!owned) return null;

      return {
        id: `act_case_${owned.caseCode}`,
        type: "open_case",
        badge: `BERKAS ${owned.caseCode}`,
        title: owned.title,
        summary:
          `Kategori ${owned.categoryLabel} • Status: ${owned.status}.`,
        primaryLabel: "Buka Berkas Kasus",
        webHref: `/kasus/${owned.caseCode}`,
        mobileRoute: `/kasus/${owned.caseCode}`,
      };
    }

    // Only the server-side approval gate may offer persistence.
    case "save_case_proposal":
      return null;

    case "emergency_alert":
      return buildEmergencyCard();

    default:
      return null;
  }
}

export const AGENT_ACTIONS_PROMPT_INSTRUCTION = `
KEMAMPUAN TOOL PERANGKAT HAKKU (GUNAKAN SECARA SELEKTIF, BUKAN DI SETIAP PESAN):
Pada percakapan biasa, sapaan, tanya-jawab konsep hukum, atau penggalian kronologi awal, JANGAN tulis blok [[HAKKU_ACTIONS]] sama sekali.
Tambahkan blok berikut PERSIS di bagian PALING AKHIR balasan Anda HANYA JIKA warga secara eksplisit meminta aksi perangkat (hitung pesangon dengan nominal lengkap, buat surat resmi, audit pasal kontrak yang ditempel, simpan kasus, cek tenggat, cari LBH) atau terjadi kondisi darurat keselamatan:

[[HAKKU_ACTIONS]]
[{"type":"..."}]
[[/HAKKU_ACTIONS]]

Daftar aksi yang didukung (maksimal 2 aksi, HANYA bila diminta atau datanya lengkap):
1. Hitung pesangon/PKWT (HANYA jika jenis kontrak, alasan PHK dan masa kerja jelas serta pengguna mengonfirmasi upah bulanan termasuk tunjangan tetap atau tanpa tunjangan):
   {"type":"calculate_severance","employmentType":"pkwtt"|"pkwt","terminationReason":"efficiency_loss"|"efficiency_prevent"|"violation_sp3"|"resignation"|"pkwt_end"|"pkwt_early_employer","monthlySalary":6000000,"yearsOfService":4,"monthsOfService":0}
2. Siapkan draf surat resmi (HANYA bila warga meminta membuat surat/somasi/bipartit/pengaduan):
   {"type":"prepare_document","documentType":"bipartite_request"|"disnaker_tripartite"|"somasi_warning"|"bpsk_complaint"|"legal_aid_chronology","recipientName":"Nama pihak lawan jika disebut","summary":"Ringkasan singkat tujuan surat","claimAmount":"Nominal jika ada"}
3. Audit cuplikan kontrak (HANYA bila warga menempelkan isi pasal kontrak):
   {"type":"analyze_contract","domain":"pkwt_labor"|"tenancy_lease"|"loan_service","clauseExcerpt":"Kutipan pasal dari pesan warga"}
4. Cek tenggat/daluwarsa hukum (HANYA bila warga menanyakan batas waktu/daluwarsa):
   {"type":"check_deadline","deadlineKind":"bipartite_30d"|"phk_lawsuit_1y"|"somasi_7d"|"somasi_14d"|"consumer_bpsk"|"police_report","eventDateIso":"YYYY-MM-DD sesuai tanggal awal yang dikonfirmasi"}
5. Siapkan matriks alat bukti (HANYA bila warga meminta audit/matriks bukti):
   {"type":"open_evidence","focusNote":"Fokus pembuktian","suggestedItems":["Bukti 1","Bukti 2"]}
6. Cari LBH / instansi pengaduan resmi (HANYA bila warga meminta rekomendasi LBH/kontak instansi):
   {"type":"find_legal_aid","keyword":"Disnaker|OJK|LBH|BPSK|Polri|SAPA"}
7. Buka kasus tersimpan milik warga (HANYA jika warga menyebut kode kasus di KONTEKS KASUS TERSIMPAN):
   {"type":"open_case","caseCode":"HK-XXXX-XXXX","reason":"Alasan membuka berkas ini"}
8. Tawarkan simpan kasus baru (HANYA jika warga meminta menyimpan kasusnya):
   {"type":"save_case_proposal","title":"Judul singkat kasus","summary":"Ringkasan 1-2 kalimat"}
9. Peringatan darurat (jika ada ancaman fisik/KDRT/penculikan):
   {"type":"emergency_alert","reason":"Alasan darurat"}

ATURAN KETAT:
- JANGAN mengarang angka gaji atau kode kasus yang tidak disebutkan warga.
- Jika warga belum meminta perangkat/dokumen secara eksplisit, JANGAN tulis blok [[HAKKU_ACTIONS]].
- Jangan pernah menyebutkan tag [[HAKKU_ACTIONS]] dalam teks percakapan kepada warga.`;
