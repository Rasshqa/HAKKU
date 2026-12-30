import { VERIFIED_LEGAL_CORPUS } from "../legal/corpus";

export interface PiiScrubResult {
  scrubbed: string;
  redactedCount: number;
  redactedTypes: string[];
}

const PII_PATTERNS: Array<{ type: string; pattern: RegExp; replacement: string }> = [
  { type: "secret", pattern: /\b(?:bearer|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|cvv|cvc|kode keamanan)\b["\s:=]+[^\s,;"}]+/gi, replacement: "[RAHASIA_DISAMARKAN]" },
  { type: "identity", pattern: /\b(?:nama ibu kandung|nama ayah|nama korban|nama pelapor|nama pemohon|nama tergugat|nama penggugat|tempat tanggal lahir|tanggal lahir|ttl|alamat ktp|alamat lengkap|alamat sekarang|berkediaman di|tinggal di)\b\s*[:=]?\s*[^,;!?\n"{}]+/gi, replacement: "[IDENTITAS_DISAMARKAN]" },
  { type: "email", pattern: /[\w%+.-]{1,100}\s+(?:at|arroba)\s+[\w-]+(?:\s+dot\s+[\w-]+)+/gi, replacement: "[EMAIL_DISAMARKAN]" },
  { type: "secret", pattern: /\b(?:otp|pin|kode verifikasi)\s*[:=#-]?\s*\d(?:[\s.-]*\d){3,}\b/gi, replacement: "[RAHASIA_DISAMARKAN]" },
  { type: "email", pattern: /(?<![\w%+.-])[\w%+-]+(?:\s*\.\s*[\w%+-]+){0,20}\s*(?:@|\[at\]|\(at\))\s*[\w-]+(?:\s*(?:\.|\[dot\]|\(dot\))\s*[\w-]+)+/gi, replacement: "[EMAIL_DISAMARKAN]" },
  { type: "identity", pattern: /\b(?:nama saya adalah|saya bernama|nama saya|nama lengkap|tinggal di|beralamat di|berdomisili di|tempat tinggal|alamat surel|nama pemegang rekening)\s*[:=]?\s*[^,;!?\n"{}]{2,240}/gi, replacement: "[IDENTITAS_DISAMARKAN]" },
  { type: "identifier", pattern: /\b(?:nik|npwp|ktp|kk|bpjs|norek|rek(?:ening)?|telepon|ponsel|hp|wa)\b\s*[:=#.-]?\s*(?=\+?[\d\s()._\/–—-]*[_\/–—\n])\+?\d(?:[\s()._\/–—-]*\d){5,}\b/gi, replacement: "[IDENTITAS_DISAMARKAN]" },
  { type: "identifier", pattern: /(?<!\d)(?=\d(?:[ \t().-]*\d){0,19}[ \t().-]*[\r\n_\/–—])\d(?:[\s()._\/–—-]*\d){8,}/gi, replacement: "[IDENTITAS_DISAMARKAN]" },
  {
    type: "secret",
    pattern: /\b(?:otp|pin|password|kata sandi|kode verifikasi|token akses)(?:\s*[:=#-]\s*|\s+)[^,;\s]{4,120}/gi,
    replacement: "[RAHASIA_DISAMARKAN]",
  },
  {
    type: "structured_identity",
    pattern: /("(?:nama|nama_lengkap|alamat|alamat_lengkap|judul_perkara|pemilik|penerima|no_rekening|no_hp|nik|npwp|rekening|recipientName|caseTitle|fullName|address|email|accountNumber)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi,
    replacement: '$1"[IDENTITAS_DISAMARKAN]"',
  },
  {
    type: "case_code",
    pattern: /\b(?:HK|HAKKU)-\d{4}-[A-Z0-9]{4,20}\b/gi,
    replacement: "[KODE_KASUS]",
  },
  {
    type: "identity",
    pattern: /\b(?:nama(?: saya| lengkap| pihak| klien)?|alamat(?: saya| rumah| domisili)?|domisili|pemilik akun|penerima|pengirim|atas nama|a\.n\.|jalan|jl\.)(?:\s*[:=]\s*|\s+)[^,;!?\n"{}]{2,240}/gi,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
  {
    type: "identity",
    pattern: /\b(?:KTP|KK|nomor kartu|paspor)\s*[:=#-]?\s*(?:[A-Z]\s*)?\d(?:[ .-]*\d){5,19}\b/gi,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
  {
    type: "phone",
    pattern: /(?:\+?62[ .-]?(?:\(0\))?|0)[ .-]?8[1-9](?:[ .-]?\d){7,12}\b/g,
    replacement: "[NOMOR_HP_DISAMARKAN]",
  },
  {
    type: "npwp",
    pattern: /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g,
    replacement: "[NPWP_DISAMARKAN]",
  },
  {
    type: "nik",
    pattern: /\b\d{16}\b/g,
    replacement: "[NIK_DISAMARKAN]",
  },
  {
    type: "identifier",
    pattern: /\b(?:\d[ -]?){14,17}\d\b/g,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
  {
    type: "email",
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: "[EMAIL_DISAMARKAN]",
  },
  {
    type: "phone",
    pattern: /(?:\+62|62|0)8[1-9][0-9\-\s]{7,13}\b/g,
    replacement: "[NOMOR_HP_DISAMARKAN]",
  },
  {
    type: "bank_account",
    pattern:
      /\b((?:rekening|rek\.?|no\.?\s*rek|bca|bri|bni|mandiri|bsi|cimb|danamon)\s*[:#-]?\s*)\d[\d .-]{7,18}\d\b/gi,
    replacement: "$1[REKENING_DISAMARKAN]",
  },
  {
    type: "identity",
    pattern: /\b(?:nik|npwp|nomor rekening|rek\.?|nomor rek\.?)\s*[:=#-]?\s*\d[\d. -]{5,23}\d\b/gi,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
  {
    type: "identifier",
    pattern: /\b(?:no\.?\s*(?:rek(?:ening)?|hp|telp)|norek|rekening|nik|npwp|ktp|kk|iban|bca|bni|bri|mandiri|bsi|cimb|danamon)\b\s*[:=#.-]?\s*(?:\+?62\s*)?(?:\d[ ().-]?){6,21}\d\b/gi,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
  { type: "identity", pattern: /\b(?:nomor\s+)?(?:bpjs|nokk|no\s*kk|npwp|nik|ktp|rekening|norek|no\.?\s*rek|no\.?\s*hp|whatsapp|telepon|ponsel|wa|hp)\b\s*(?:saya|adalah)?\s*[:=#.-]?\s*\+?\d(?:[\s()._\/–—-]*\d){3,}/gi, replacement: "[IDENTITAS_DISAMARKAN]" },
  // Mask grouped identifiers before the final contiguous digit fallback.
  {
    type: "identifier",
    pattern: /\d(?:[ \t\u00a0.()-]{0,3}\d){8,}/g,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
  {
    type: "identifier",
    pattern: /\b(?:iban|swift|bic)\s*[:=-]?\s*[a-z]{2}[a-z0-9]{6,32}\b/gi,
    replacement: "[IDENTITAS_DISAMARKAN]",
  },
];

/**
 * Menyamar/redaksi data pribadi sensitif (NIK, NPWP, email, nomor HP, rekening)
 * sebelum teks dikirim ke penyedia LLM eksternal sesuai prinsip minimisasi data
 * UU Pelindungan Data Pribadi (UU No. 27 Tahun 2022 Pasal 16 & Pasal 56).
 */
export function scrubPiiForLlm(input: string): PiiScrubResult {
  let scrubbed = input.normalize("NFKC").replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "");
  scrubbed = scrubbed.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16));
  let redactedCount = 0;
  const redactedTypes = new Set<string>();

  for (const { type, pattern, replacement } of PII_PATTERNS) {
    const matches = scrubbed.match(pattern);
    if (matches && matches.length > 0) {
      redactedCount += matches.length;
      redactedTypes.add(type);
      scrubbed = scrubbed.replace(pattern, replacement);
    }
  }

  return {
    scrubbed,
    redactedCount,
    redactedTypes: Array.from(redactedTypes),
  };
}

/**
 * Membungkus input pengguna dengan delimiter eksplisit untuk mengurangi risiko
 * prompt injection pada panggilan LLM.
 */
export function wrapUserInputForPrompt(label: string, text: string): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeText = text.replace(/<\/?user_input[^>]*>/gi, "");
  return `<user_input label="${safeLabel}">\n${safeText}\n</user_input>`;
}

export interface CitationVerificationResult {
  matchedCorpusIds: string[];
  unmatchedArticles: string[];
  deprecatedWarnings: string[];
}

const DEPRECATED_CITATION_CHECKS: Array<{ pattern: RegExp; warning: string }> = [
  {
    pattern: /\b(?:pasal\s*184\s*kuhap|kuhap\s*pasal\s*184)\b/i,
    warning: "Periksa tanggal proses dan aturan peralihan. Alat bukti diatur di Pasal 235 UU 20/2025 untuk perkara yang tunduk pada KUHAP baru.",
  },
  {
    pattern: /\bpasal\s*378\s*kuhp\b/i,
    warning:
      "Catatan Pembaruan Hukum: Pasal 378 KUHP lama telah digantikan oleh Pasal 492 UU No. 1 Tahun 2023 (KUHP Baru, berlaku efektif 2 Januari 2026).",
  },
  {
    pattern: /\bpasal\s*372\s*kuhp\b/i,
    warning:
      "Catatan Pembaruan Hukum: Pasal 372 KUHP lama telah digantikan oleh Pasal 486 UU No. 1 Tahun 2023 (KUHP Baru, berlaku efektif 2 Januari 2026).",
  },
  {
    pattern: /\bpojk\s*(?:no\.?\s*)?10\s*\/?\s*pojk\.?05\s*\/?\s*2022\b/i,
    warning:
      "Catatan Pembaruan Hukum: POJK No. 10/POJK.05/2022 telah dicabut dan digantikan oleh POJK No. 40 Tahun 2024 tentang LPBBTI.",
  },
];

/**
 * Menemukan label rujukan dari korpus lokal tanpa menilai penafsiran
 * serta menandai rujukan peraturan lama yang telah dicabut/diperbarui.
 */
export function verifyCitationsAgainstCorpus(text: string): CitationVerificationResult {
  const normalized = text.toLowerCase();
  const matchedCorpusIds: string[] = [];

  for (const law of Object.values(VERIFIED_LEGAL_CORPUS)) {
    const tokens = [
      law.title.toLowerCase(),
      ...law.articles.map((a) => a.articleLabel.toLowerCase()).filter(label => /\b(?:uu|pp|kuhp|pojk|permen)/.test(label)),
    ];
    if (tokens.some((token) => token.length > 4 && normalized.includes(token))) {
      matchedCorpusIds.push(law.id);
    }
  }

  // A matching law title cannot vouch for an unrelated article in the same answer.
  const unmatchedArticles = new Set<string>();
  for (const clause of normalized.split(/[;!?\n]|\.\s+(?!\d)/)) {
    const labels = Object.values(VERIFIED_LEGAL_CORPUS).flatMap(law =>
      law.articles.map(article => article.articleLabel.toLowerCase())
        .filter(label => clause.includes(label)));
    for (const [reference] of clause.matchAll(/\bpasal\s*\d+[a-z]*\b/gi)) {
      if (!labels.some(label => [...label.matchAll(/\bpasal\s*\d+[a-z]*\b/gi)]
          .some(([known]) => known === reference))) unmatchedArticles.add(reference);
    }
  }
  const deprecatedWarnings: string[] = [];
  for (const check of DEPRECATED_CITATION_CHECKS) {
    if (check.pattern.test(text)) {
      deprecatedWarnings.push(check.warning);
    }
  }

  return {
    matchedCorpusIds,
    unmatchedArticles: [...unmatchedArticles],
    deprecatedWarnings,
  };
}

// Provider prose may include an invented instrument without any numbered article.
export function hasGeneratedCitation(text: string): boolean {
  const plain = text.normalize("NFKC").replace(/[*_\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "");
  return /\b(?:(?:secara|demi)\s+hukum|(?:menurut|berdasarkan)\s+(?:ketetapan|putusan|surat|konstitusi|yurisprudensi)|(?:wajib|harus)\s+(?:membayar|mengganti|menyerahkan|dipidana)|(?:terbukti|otomatis)\s+(?:bersalah|sah|melanggar|berhak)|(?:terancam|diancam|dijatuhi)\s+(?:hukuman|pidana|denda)|(?:batal|tidak sah)\s+demi|(?:peraturan|regulasi|hukum)\s+(?:menyatakan|mengatur|menentukan)|(?:pasal|ayat|uu|pp)\s*[:.-]?\s*\d+[a-z]*|u[\s.]+u|p[\s.]+p|(?:pasal|uu|pp)\d+\w*|peraturan\s+\w+|permen\w*|pergub|perwali|perbup|perkap|perkaba\w*|keputusan\s+\w+|putusan|klausul\s+\d+|jo\.\s*pasal|(?:menurut|berdasarkan|sesuai)\s+(?:ketentuan|hukum|aturan|regulasi)|(?:hukum|aturan|regulasi)\s+(?:mewajibkan|melarang|menjamin|menetapkan)|(?:pasti|dijamin)\s+(?:menang|berhasil|berhak)|https?:\/\/|pasal|ayat|uu(?:d)?|undang[- ]undang|pp|perda|sema|surat\s+edaran|keppres|inpres|skep|kepmen\w*|yurisprudensi|pojk|perpu|perppu|perpres|perma|kuh(?:ap|p(?:erdata)?))\b/i.test(plain);
}

export function filterLegalReply(text: string, permittedLabels?: readonly string[]) {
  const lines = text.split("\n");
  const kept = lines.filter(line => {
    if (!hasGeneratedCitation(line)) return true;
    const normalized = line.normalize("NFKC").replace(/[*_\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "");
    // When the caller supplies the server's category labels, accept only a
    // verbatim label on its own line, never a title plus generated commentary.
    if (permittedLabels) return permittedLabels.includes(line.trim());
    const check = verifyCitationsAgainstCorpus(normalized);
    if (!check.matchedCorpusIds.length || check.unmatchedArticles.length) return false;
    let rest = normalized.toLowerCase();
    for (const source of Object.values(VERIFIED_LEGAL_CORPUS)) {
      for (const label of [source.title, ...source.articles.map(article => article.articleLabel)]) {
        rest = rest.replaceAll(label.toLowerCase(), "");
      }
    }
    // An exact label establishes identity only. A model can attach a
    // fabricated holding or a different subsection to a genuine label.
    return !/[\p{L}\p{N}]/u.test(rest);
  });
  return { text: kept.join("\n").trim(), omitted: lines.length !== kept.length };
}
