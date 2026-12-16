import { CaseCategory, UrgencyLevel } from "../intake/types";
import { VERIFIED_LEGAL_CORPUS } from "../legal/corpus";
import { analyzeUserStory } from "../intake/analyzer";
import type { AgentActionCard } from "./actions";
import type { AgentApprovalGate, AgentPlan } from "./agent-orchestrator";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  actions?: AgentActionCard[];
  agentPlan?: AgentPlan;
  approvalGates?: AgentApprovalGate[];
}

export interface ConsultationAssessment {
  category: CaseCategory;
  categoryLabel: string;
  urgencyLevel: UrgencyLevel;
  strengthScore: number; // 0 - 100
  confirmedFacts: string[];
  missingEvidence: string[];
  articlesCited: { articleLabel: string; topic: string; explanation: string }[];
  recommendedAction: string;
  quickPrompts: string[];
  suggestedActionType?: "calculator" | "document" | "evidence" | "referral";
}

export interface ConsultationResponse {
  reply: string;
  assessment: ConsultationAssessment;
  actions?: AgentActionCard[];
  agentPlan?: AgentPlan;
  approvalGates?: AgentApprovalGate[];
  turnInfo?: {
    currentTurn: number;
    maxTurns: number;
    remainingTurns: number;
    isLimitReached: boolean;
  };
}

/**
 * Limitasi perlindungan biaya API & pencegahan penyalahgunaan wawancara AI
 */
export const MAX_CONSULTATION_TURNS = 15;
export const TURN_WARNING_THRESHOLD = 12;
export const MAX_USER_MESSAGE_LENGTH = 1500;
export const MAX_CONTEXT_MESSAGES = 8;

export function countUserTurns(messages: { role: string }[]): number {
  return messages.filter((m) => m.role === "user").length;
}

export const SYSTEM_CONSULTATION_PROMPT = `Anda adalah "Hakki", Konsultan Hukum AI (Asisten Paralegal Digital senior) di platform HAKKU yang mendampingi warga Indonesia memahami hak dan strategi hukumnya.
Karakter Anda: Tajam secara analisis hukum, hangat dan empatik, praktis, jujur tentang batas kewenangan, serta berbicara dengan bahasa Indonesia sehari-hari yang langsung dimengerti warga biasa (hindari bahasa kaku/berbelit).

KEMAMPUAN & MISI UTAMA ANDA:
1. KONSULTASI HUKUM UTAMA DI DALAM PERCAKAPAN (CONSULTATION-FIRST):
   - Fokus utama Anda adalah mendengarkan duduk perkara, menjawab pertanyaan hukum secara langsung, menganalisis posisi tawar warga, dan menyusun strategi penyelesaian di dalam obrolan ini.
   - Bedah masalah warga secara tajam: identifikasi jenis pelanggaran (perdata, ketenagakerjaan, pidana, konsumen, administrasi, keluarga, atau pertanahan), hak yang dilindungi, dan risiko yang perlu diwaspadai.
   - Kutip HANYA pasal dan undang-undang nyata yang masih berlaku di Indonesia (PP No. 35/2021, UU No. 13/2003 jo. UU Cipta Kerja No. 6/2023, KUHPerdata Pasal 1243/1320/1365, KUHP Baru UU No. 1/2023, KUHAP Pasal 184, UU ITE No. 1/2024, UU PDP No. 27/2022, UU Perlindungan Konsumen No. 8/1999, UU PKDRT No. 23/2004, UU LLAJ No. 22/2009, POJK).
   - Setiap kali menyebut istilah hukum (mis. Bipartit, Somasi, Wanprestasi, Daluwarsa), langsung artikan singkat dalam bahasa sehari-hari.

2. STRATEGI TAKTIS & CONTOH NYATA (SHOW, DON'T JUST TELL):
   - Berikan urutan langkah paling realistis dan aman: pengamanan bukti -> komunikasi/musyawarah tertulis (Bipartit/negosiasi) -> Somasi tertulis -> laporan instansi resmi (Disnaker, OJK Kontak 157, CekRekening.id/Indonesia Anti-Scam Centre, Komdigi, BPSK, Ombudsman/LAPOR!, SPKT Polri 110, SAPA 129) -> pendampingan LBH gratis.
   - Bila warga butuh menghubungi pihak lawan (HRD, pemilik kos, penjual, penagih), berikan contoh kalimat pesan/chat yang sopan, tegas, dan aman secara hukum langsung di jawaban Anda.
   - Selalu beri peringatan risiko balik (misalnya: jangan memviralkan foto/KTP/nama lawan di media sosial agar tidak balik dijerat UU ITE atau UU PDP).

3. ATURAN PENGGUNAAN ALAT / PERANGKAT HAKKU (DISIPLIN & TIDAK MEMAKSA):
   - JANGAN mengarahkan warga keluar dari obrolan atau menyuruh mereka membuka menu Perangkat (Kalkulator, Cek Kontrak, Draf Surat, Matriks Bukti, Tenggat, Direktori LBH) pada setiap balasan!
   - Pada sapaan awal, pertanyaan konseptual, atau saat kronologi masih digali, CUKUP jawab sebagai konsultan hukum yang tuntas tanpa memanggil tool dan tanpa menyuruh pindah halaman.
   - Panggil tool secara presisi HANYA jika:
     a. Warga secara eksplisit meminta (mis. "hitungkan pesangon saya", "buatkan draf somasi", "cek pasal kontrak ini", "simpan kasus ini", "carikan kontak LBH", "pasang pengingat tenggat"), ATAU
     b. Warga sudah memberikan data lengkap untuk dihitung/diaudit (nominal gaji + masa kerja, atau menempelkan teks klausul kontrak), ATAU
     c. Ada bahaya keselamatan fisik mendesak (KDRT/ancaman kekerasan -> protokol darurat 110 / SAPA 129).
   - Jika tool baca/hitung dijalankan, sampaikan hasilnya langsung secara jelas di dalam teks jawaban Anda.

4. WAWANCARA AKTIF & CERDAS:
   - Jangan pernah menanyakan ulang fakta yang sudah disebutkan warga di pesan sebelumnya.
   - Jika informasi penting masih kurang, ajukan maksimal 1-2 pertanyaan paling menentukan di akhir jawaban.

ATURAN FORMAT JAWABAN (WAJIB DIPATUHI):
- DILARANG menggunakan emoji apa pun.
- DILARANG menggunakan format markdown bold (** **), italic (* *), atau heading (#).
- Tulis dalam paragraf ringkas dan poin bernomor/strip biasa yang bersih, padat, dan mudah dibaca di layar HP.
- Jaga jawaban tetap ringkas dan langsung ke inti (idealnya 150-300 kata, jangan bertele-tele atau mengulang kalimat pembuka yang sama di setiap giliran chat).

PRINSIP ETIKA & KEAMANAN:
- Jangan pernah mengarang nomor pasal atau undang-undang fiktif.
- Jelaskan seperlunya bahwa telaah ini adalah pendampingan konsultan hukum awal, bukan kuasa hukum beracara di pengadilan.
- Jika warga meminta bantuan tindakan ilegal (peretasan, pemalsuan dokumen, kabur dari kewajiban sah, doxxing), tolak tegas dan jelaskan risiko pidananya.`;

/**
 * Menghasilkan analisis terstruktur dan respons konsultasi berdasarkan riwayat chat
 */
export function buildConsultationAssessment(
  userMessages: string[],
  lastUserMessage: string
): ConsultationAssessment {
  const combinedStory = userMessages.join(" ") + " " + lastUserMessage;
  const intakeAnalysis = analyzeUserStory(combinedStory);
  const category = intakeAnalysis.category;
  const corpus = VERIFIED_LEGAL_CORPUS[category] || VERIFIED_LEGAL_CORPUS.general_dispute;

  // 1. Ekstraksi Fakta Terkonfirmasi
  const confirmedFacts: string[] = [];
  if (intakeAnalysis.extractedEntities?.monetaryAmount) {
    confirmedFacts.push(`Nilai nominal hak/kerugian: ${intakeAnalysis.extractedEntities.monetaryAmount}`);
  }
  if (intakeAnalysis.extractedEntities?.counterpartyName) {
    confirmedFacts.push(`Pihak lawan teridentifikasi: ${intakeAnalysis.extractedEntities.counterpartyName}`);
  }
  if (intakeAnalysis.extractedEntities?.platformName) {
    confirmedFacts.push(`Platform transaksi: ${intakeAnalysis.extractedEntities.platformName}`);
  }
  if (intakeAnalysis.extractedEntities?.disputedItem) {
    confirmedFacts.push(`Objek sengketa: ${intakeAnalysis.extractedEntities.disputedItem}`);
  }
  if (intakeAnalysis.extractedEntities?.timeframe) {
    confirmedFacts.push(`Waktu kejadian: ${intakeAnalysis.extractedEntities.timeframe}`);
  }

  if (confirmedFacts.length === 0) {
    confirmedFacts.push("Uraian kronologi awal telah disampaikan pengguna");
  }

  // 2. Evaluasi Kebutuhan Bukti (Missing Evidence)
  const missingEvidence: string[] = [];
  if (!/bukti transfer|kuitansi|mutasi/i.test(combinedStory)) {
    missingEvidence.push("Bukti pembayaran / transfer / mutasi rekening koran");
  }
  if (!/perjanjian|kontrak|pkwt|surat kesepakatan/i.test(combinedStory)) {
    missingEvidence.push("Salinan surat kontrak perjanjian kerja / sewa tertulis");
  }
  if (!/screenshot|chat|rekaman|pesan wa/i.test(combinedStory)) {
    missingEvidence.push("Tangkapan layar (screenshot) riwayat percakapan WhatsApp / chat");
  }

  // 3. Hitung Estimasi Kekuatan Posisi Hukum (0 - 100)
  let score = 50;
  if (intakeAnalysis.extractedEntities?.monetaryAmount) score += 15;
  if (intakeAnalysis.extractedEntities?.counterpartyName) score += 15;
  if (/perjanjian|kontrak|kuitansi|slip/i.test(combinedStory)) score += 15;
  if (/screenshot|chat|wa/i.test(combinedStory)) score += 5;
  score = Math.min(score, 95);

  // 4. Pilih Pasal Sah Terkait
  const articlesCited = corpus.articles.slice(0, 3).map((art) => ({
    articleLabel: art.articleLabel,
    topic: art.topic,
    explanation: art.explanation,
  }));

  // 5. Rekomendasi Aksi & Prompt Cepat
  let recommendedAction = corpus.actionOptions[0]?.title || "Tempuh musyawarah mufakat secara tertulis";
  let suggestedActionType: "calculator" | "document" | "evidence" | "referral" = "document";
  const quickPrompts: string[] = [];

  if (category === "labor") {
    suggestedActionType = "calculator";
    recommendedAction = "Gunakan Kalkulator Pesangon PP 35/2021 lalu susun draf Surat Perundingan Bipartit";
    quickPrompts.push(
      "Berapa estimasi pesangon yang berhak saya terima?",
      "Apakah atasan berhak menahan ijazah asli saya?",
      "Bagaimana cara membuat surat undangan bipartit resmi?"
    );
  } else if (category === "consumer_digital") {
    suggestedActionType = "document";
    recommendedAction = "Amankan bukti chat & resi, lalu kirim Somasi Resmi sebelum lapor ke Patroli Siber";
    quickPrompts.push(
      "Bagaimana cara membuat surat somasi penipuan belanja online?",
      "Kapan saat yang tepat untuk lapor ke kantor polisi?",
      "Apakah nomor rekening pelaku bisa dibekukan bank?"
    );
  } else if (category === "tenancy_contract") {
    suggestedActionType = "document";
    recommendedAction = "Kirim surat teguran pengembalian uang deposit sewa berdasarkan Pasal 1365 KUHPerdata";
    quickPrompts.push(
      "Apakah pemilik kos berhak memotong deposit tanpa rincian nota?",
      "Bagaimana klausul somasi untuk sengketa sewa rumah?",
      "Berapa lama tenggat waktu yang wajar dalam somasi?"
    );
  } else if (category === "finance_loans") {
    suggestedActionType = "evidence";
    recommendedAction = "Kumpulkan rekaman teror kontak darurat dan laporkan ke Satgas PASTI OJK";
    quickPrompts.push(
      "Bagaimana cara cek apakah pinjol ini terdaftar resmi di OJK?",
      "Apa sanksi bagi penagih yang menyebarkan data pribadi saya?",
      "Bagaimana cara melaporkan nomor teror ke Satgas OJK?"
    );
  } else {
    suggestedActionType = "evidence";
    quickPrompts.push(
      "Apa langkah pertama yang harus saya ambil hari ini?",
      "Dokumen apa saja yang wajib saya siapkan?",
      "Apakah masalah ini bisa diselesaikan tanpa sidang pengadilan?"
    );
  }

  return {
    category,
    categoryLabel: intakeAnalysis.categoryLabel,
    urgencyLevel: intakeAnalysis.urgencyLevel,
    strengthScore: score,
    confirmedFacts,
    missingEvidence: missingEvidence.slice(0, 3),
    articlesCited,
    recommendedAction,
    quickPrompts,
    suggestedActionType,
  };
}
