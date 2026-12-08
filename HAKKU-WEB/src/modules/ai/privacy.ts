import { VERIFIED_LEGAL_CORPUS } from "../legal/corpus";

export interface PiiScrubResult {
  scrubbed: string;
  redactedCount: number;
  redactedTypes: string[];
}

const PII_PATTERNS: Array<{ type: string; pattern: RegExp; replacement: string }> = [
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
      /\b((?:rekening|rek\.?|no\.?\s*rek|bca|bri|bni|mandiri|bsi|cimb|danamon)\s*[:#-]?\s*)\d[\d\s-]{8,17}\d\b/gi,
    replacement: "$1[REKENING_DISAMARKAN]",
  },
];

/**
 * Menyamar/redaksi data pribadi sensitif (NIK, NPWP, email, nomor HP, rekening)
 * sebelum teks dikirim ke penyedia LLM eksternal sesuai prinsip minimisasi data
 * UU Pelindungan Data Pribadi (UU No. 27 Tahun 2022 Pasal 16 & Pasal 56).
 */
export function scrubPiiForLlm(input: string): PiiScrubResult {
  let scrubbed = input;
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
  deprecatedWarnings: string[];
}

const DEPRECATED_CITATION_CHECKS: Array<{ pattern: RegExp; warning: string }> = [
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
 * Memverifikasi kutipan hukum dari keluaran AI terhadap korpus JDIH resmi
 * serta menandai rujukan peraturan lama yang telah dicabut/diperbarui.
 */
export function verifyCitationsAgainstCorpus(text: string): CitationVerificationResult {
  const normalized = text.toLowerCase();
  const matchedCorpusIds: string[] = [];

  for (const law of Object.values(VERIFIED_LEGAL_CORPUS)) {
    const tokens = [
      law.title.toLowerCase(),
      ...law.articles.map((a) => a.articleLabel.toLowerCase()),
    ];
    if (tokens.some((token) => token.length > 4 && normalized.includes(token))) {
      matchedCorpusIds.push(law.id);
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
    deprecatedWarnings,
  };
}
