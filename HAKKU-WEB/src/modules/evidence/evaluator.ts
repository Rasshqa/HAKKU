import {
  EvidenceAuditInput,
  EvidenceAuditEvaluation,
  EvidenceItem,
  EvidenceType,
} from "./types";

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  digital_transaction: "Bukti Transaksi Finansial (Mutasi / Bukti Transfer)",
  digital_communication: "Komunikasi Elektronik (Chat WhatsApp / Email / Rekaman)",
  written_contract: "Dokumen Tertulis (Kontrak / Kuitansi / Perjanjian)",
  identity_document: "Identitas Pihak Lawan (KTP / Rekening / Profil)",
  witness_testimony: "Keterangan Saksi (Saksi Mata / Rekan Kerja)",
  audio_visual: "Bukti Audio-Visual (Foto / Video / CCTV)",
};

import { formatRupiah } from "@/lib/formatters";
export { formatRupiah };

/**
 * Menghitung skor kesiapan pembuktian hukum (0 - 100) dan mengidentifikasi celah bukti
 * Berdasarkan standar pembuktian Pasal 235 UU 20/2025 (cek aturan peralihan) jo. Pasal 5-6 UU ITE No. 1/2024
 */
export function evaluateEvidenceReadiness(
  input: EvidenceAuditInput
): EvidenceAuditEvaluation {
  let score = 0;
  const strengths: string[] = [];
  const missingCriticalItems: string[] = [];
  const criminal = input.category === "criminal_safety";
  const statutoryLegalBasis = [
    "Dokumen elektronik: Pasal 5 dan 6 UU ITE sebagaimana diubah dengan UU 1/2024. Periksa keaslian dan cara memperoleh bukti.",
  ];
  if (criminal) {
    statutoryLegalBasis.push("Pasal 235 UU 20/2025. Periksa tahap perkara pada 2 Januari 2026 menurut aturan peralihan Pasal 361. Menurut Pasal 235 ayat (3)–(5), hakim menilai autentikasi dan cara perolehan bukti. Simpan berkas asli dan riwayat perolehannya.");
  } else if (["tenancy_contract", "general_dispute", "consumer_digital"].includes(input.category)) {
    statutoryLegalBasis.push("Pasal 1866 KUHPerdata untuk pembuktian perdata.");
  }
  const proceduralAdvice: string[] = [];

  const availableEvidences = input.evidences.filter((e) => e.isAvailable);

  // 1. Uji Bukti Finansial / Transaksi Kerugian (30 poin)
  const hasTransactionProof = availableEvidences.some(
    (e) => e.type === "digital_transaction" || e.type === "written_contract"
  );
  if (hasTransactionProof) {
    score += 30;
    strengths.push(
      "Anda menandai bukti transaksi atau kontrak sebagai tersedia."
    );
  } else {
    missingCriticalItems.push(
      "Belum ada bukti transaksi resmi (mutasi bank / struk transfer / bukti bayar / kontrak tertulis)."
    );
  }

  // 2. Uji Bukti Jejak Komunikasi / Hubungan Hukum (25 poin)
  const hasCommunicationProof = availableEvidences.some(
    (e) => e.type === "digital_communication" || e.type === "audio_visual"
  );
  if (hasCommunicationProof) {
    score += 25;
    strengths.push(
      "Tersedia rekaman jejak komunikasi digital (chat WhatsApp/email) untuk menelusuri isi kesepakatan."
    );
  } else {
    missingCriticalItems.push(
      "Tangkapan layar (screenshot) percakapan atau surat korespondensi yang membuktikan adanya kesepakatan belum dilampirkan."
    );
  }

  // 3. Uji Identitas Pihak Terlapor / Lawan (20 poin)
  const hasCounterpartyProof = availableEvidences.some(
    (e) => e.type === "identity_document"
  );
  const hasCounterpartyDetails =
    Boolean(input.reportedPartyName.trim()) &&
    Boolean(
      (input.reportedPartyContact && input.reportedPartyContact.trim()) ||
        (input.reportedPartyDetails && input.reportedPartyDetails.trim())
    );

  if (hasCounterpartyProof || hasCounterpartyDetails) {
    score += 20;
    strengths.push(
      "Identitas pihak terlapor (nama, nomor kontak, nomor rekening) teridentifikasi."
    );
  } else {
    missingCriticalItems.push(
      "Identitas pihak terlapor masih minim. Cantumkan nomor rekening bank, nomor kontak WhatsApp, atau tautan profil toko/pelaku."
    );
  }

  // 4. Uji Kronologi Waktu Berurutan (25 poin)
  if (input.events.length >= 2) {
    score += 15;
    strengths.push(
      `Tersusun ${input.events.length} rangkaian peristiwa berurutan tanggal.`
    );

    const eventsWithEvidence = input.events.filter(
      (ev) => ev.associatedEvidenceCodes?.some(code => availableEvidences.some(item => item.code === code))
    );
    if (eventsWithEvidence.length > 0) {
      score += 10;
      strengths.push(
        "Ada peristiwa yang ditautkan ke bukti tersedia."
      );
    } else {
      proceduralAdvice.push(
        "Tautkan setiap peristiwa dalam kronologi dengan kode bukti yang mendukung agar penegak hukum/mediator mudah memeriksa."
      );
    }
  } else {
    missingCriticalItems.push(
      "Kronologi kejadian masih terlalu singkat. Minimal cantumkan 2 tahapan waktu (misal: saat awal transaksi dan saat pihak lawan mulai mengingkari janji)."
    );
  }

  // Klasifikasi Level Kesiapan
  let readinessLevel: "ready_for_filing" | "needs_more_evidence" | "insufficient";
  let readinessLabel: string;
  let readinessColor: string;

  if (score >= 75) {
    readinessLevel = "ready_for_filing";
    readinessLabel = "Banyak unsur berkas tercatat. Periksa keaslian dan kelengkapannya.";
    readinessColor = "text-[#1B365D] bg-[#E8EEF5] border-[#1B365D]/25";
    proceduralAdvice.push(
      "Cocokkan dokumen asli dengan syarat instansi tujuan. Minta bantuan LBH bila perlu."
    );
  } else if (score >= 50) {
    readinessLevel = "needs_more_evidence";
    readinessLabel = "Kesiapan Menengah (Perlu Tambahan Bukti Pendukung)";
    readinessColor = "text-amber-800 bg-amber-50 border-amber-300";
    proceduralAdvice.push(
      "Lengkapi poin bukti yang masih kurang di atas bila aman."
    );
  } else {
    readinessLevel = "insufficient";
    readinessLabel = "Masih banyak bagian berkas yang perlu dilengkapi";
    readinessColor = "text-rose-800 bg-rose-50 border-rose-300";
    proceduralAdvice.push(
      "Utamakan keselamatan. Mintalah bantuan segera jika terancam. Simpan bukti yang tersedia bila aman."
    );
  }

  if (input.category === "consumer_digital") {
    statutoryLegalBasis.push("UU 8/1999 jika transaksi termasuk sengketa konsumen.");
  } else if (input.category === "labor") {
    statutoryLegalBasis.push("UU 2/2004 tentang Penyelesaian Perselisihan Hubungan Industrial.");
  }

  // Format Dokumen Resmi Laporan Pengaduan & Matriks Bukti
  const formattedReportText = generateFormalReportText(input, availableEvidences);

  return {
    readinessScore: score,
    readinessLevel,
    readinessLabel,
    readinessColor,
    strengths,
    missingCriticalItems,
    statutoryLegalBasis,
    proceduralAdvice,
    formattedReportText,
  };
}

/**
 * Menyusun naskah Laporan Kronologi Kejadian & Matriks Bukti berstandar formil Indonesia
 */
function generateFormalReportText(
  input: EvidenceAuditInput,
  evidences: EvidenceItem[]
): string {
  const lossText = input.totalLossAmount
    ? formatRupiah(input.totalLossAmount)
    : "Dalam Perhitungan / Kerugian Hak Normatif";

  const eventsFormatted = input.events
    .map((ev, i) => {
      const codes = ev.associatedEvidenceCodes?.filter(code => evidences.some(item => item.code === code));
      const evidenceTags = codes?.length ? ` [Bukti: ${codes.join(", ")}]` : "";
      return `   ${i + 1}. Tanggal: ${ev.date}${ev.time ? ` (Pukul ${ev.time})` : ""}\n      Peristiwa: ${ev.eventTitle}\n      Uraian: ${ev.description}${evidenceTags}`;
    })
    .join("\n\n");

  const evidenceTableFormatted = evidences
    .map((e) => {
      return `   • [${e.code}] ${e.title}\n     - Jenis       : ${EVIDENCE_TYPE_LABELS[e.type]}\n     - Keterangan  : ${e.description}\n     - Nilai Bukti : ${e.weight === "primary" ? "Bukti Utama" : "Bukti Pendukung"}\n     - Penyimpanan : ${e.storageLocation}`;
    })
    .join("\n\n");

const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return `LAPORAN KRONOLOGI KEJADIAN & MATRIKS ALAT BUKTI
${input.category === "criminal_safety"
    ? "Perkara pidana: Pasal 235 UU 20/2025. Periksa aturan peralihan Pasal 361 sesuai tahap perkara. Menurut Pasal 235 ayat (3)–(5), hakim menilai autentikasi dan cara perolehan bukti. Simpan berkas asli dan riwayat perolehannya."
    : "Daftar persiapan berkas. Periksa aturan pembuktian di forum yang dituju."}
Bukti elektronik: Pasal 5 UU ITE. Periksa keaslian dan cara memperolehnya.

Perihal: Laporan Kronologis Dugaan Pelanggaran Hukum / Kerugian: ${input.caseTitle}

I. IDENTITAS PELAPOR / KORBAN:
Nama Lengkap      : ${input.reporterName || "[Nama Lengkap Pelapor]"}
NIK (KTP)         : ${input.reporterNik || "[Nomor Induk Kependudukan]"}
Nomor Telepon/WA  : ${input.reporterPhone || "[Nomor Kontak Aktif]"}
Alamat Domisili   : ${input.reporterAddress || "[Alamat Tempat Tinggal Pelapor]"}

II. IDENTITAS PIHAK TERLAPOR / LAWAN:
Nama / Badan Usaha: ${input.reportedPartyName || "[Nama Pihak Terlapor / Toko / Perusahaan]"}
Kontak / Rekening : ${input.reportedPartyContact || "[Nomor Telepon / Rekening Bank Terlapor]"}
Keterangan Tambahan: ${input.reportedPartyDetails || "[Akun Media Sosial / Unit / Lokasi Lawan]"}

III. RINGKASAN KERUGIAN:
Estimasi Total Kerugian : ${lossText}
Tempat Kejadian (Locus) : ${input.incidentLocationCity || "Indonesia"}
Rentang Waktu Kejadian  : ${input.incidentDateStart} s/d ${input.incidentDateEnd || "Sekarang"}

IV. URAIAN KRONOLOGIS KEJADIAN BERURUTAN:
${eventsFormatted || "   (Belum ada rincian tanggal kejadian yang diinputkan)"}

V. MATRIKS DAFTAR ALAT BUKTI SAH YANG DILAMPIRKAN:
${evidenceTableFormatted || "   (Belum ada alat bukti yang dilampirkan)"}

VI. PERNYATAAN KEBENARAN INFORMASI:
Demikian kronologi kejadian dan daftar alat bukti ini saya susun dengan sebenar-benarnya dan beriktikad baik tanpa ada unsur rekayasa atau fitnah, untuk dijadikan bahan laporan resmi pada pihak yang berwenang (Kepolisian / Instansi Terkait / Lembaga Bantuan Hukum).


Kota: ${input.incidentLocationCity || "Jakarta"}, Tanggal: ${todayFormatted}

Pelapor / Pemohon,


(Materai Rp 10.000)


${input.reporterName || "[Nama Lengkap Pelapor]"}`;
}
