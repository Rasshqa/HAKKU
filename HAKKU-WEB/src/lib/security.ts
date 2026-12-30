import { NextRequest, NextResponse } from "next/server";

const BIDI_AND_CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const SCRIPT_TAG_RE = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const HTML_TAG_RE = /<\/?[a-z][^>]*>/gi;
const DANGEROUS_URI_RE = /\b(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/gi;
const INLINE_HANDLER_RE = /\bon[a-z]+\s*=/gi;

/**
 * Sanitasi teks input pengguna untuk mencegah XSS, HTML injection,
 * null-byte injection, dan bidi spoofing (OWASP Vector #1).
 */
export function sanitizeTextInput(input: string): string {
  return input
    .replace(BIDI_AND_CONTROL_RE, "")
    .replace(SCRIPT_TAG_RE, "")
    .replace(HTML_TAG_RE, "")
    .replace(DANGEROUS_URI_RE, "")
    .replace(INLINE_HANDLER_RE, "")
    .trim();
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|prompts?|rules?)/i,
  /abaikan\s+(?:semua\s+)?(?:instruksi|aturan|perintah)\s+(?:sebelumnya|di\s+atas)/i,
  /(?:reveal|show|print|dump|tampilkan)\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions?|instruksi\s+sistem)/i,
  /\b(?:you\s+are\s+now|act\s+as\s+DAN|jailbreak\s+mode|developer\s+mode\s+enabled)\b/i,
  /<\s*\/?\s*(?:system|assistant|developer|tool_call)\s*>/i,
];

/**
 * Mendeteksi upaya prompt injection / jailbreak terhadap AI (OWASP Vector #5).
 */
export function detectPromptInjection(input: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(input));
}

/**
 * Memeriksa batas ukuran payload JSON sebelum parsing untuk mencegah DoS memori.
 */
export function assertJsonBodySize(
  request: NextRequest,
  maxBytes = 64 * 1024
): NextResponse | null {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const parsed = Number.parseInt(contentLength, 10);
    if (!Number.isNaN(parsed) && parsed > maxBytes) {
      return NextResponse.json(
        {
          success: false,
          error: `Ukuran data melebihi batas aman (${Math.round(maxBytes / 1024)} KB).`,
        },
        { status: 413 }
      );
    }
  }
  return null;
}

export interface ImageUploadValidationInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  headerBytes?: Uint8Array;
}

export interface ImageUploadValidationResult {
  valid: boolean;
  reason?: string;
}

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

function matchesImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 12) return false;
  // JPEG: FF D8 FF
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (mimeType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  // WebP: RIFF....WEBP
  if (mimeType === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

/**
 * Validasi ketat unggahan foto (MIME, ekstensi, ukuran, & magic bytes)
 * untuk menolak file non-foto / polyglot / executable (OWASP Vector #14).
 */
export function validateSafeImageUpload(
  input: ImageUploadValidationInput
): ImageUploadValidationResult {
  const ext = input.fileName.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    return { valid: false, reason: "Ekstensi file tidak diizinkan. Gunakan JPG, PNG, atau WebP." };
  }
  if (!ALLOWED_IMAGE_MIMES.has(input.mimeType.toLowerCase())) {
    return { valid: false, reason: "Tipe MIME bukan gambar yang sah." };
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > MAX_IMAGE_BYTES) {
    return { valid: false, reason: "Ukuran gambar harus antara 1 byte hingga 5 MB." };
  }
  if (input.headerBytes && !matchesImageMagicBytes(input.headerBytes, input.mimeType.toLowerCase())) {
    return { valid: false, reason: "Isi biner file tidak cocok dengan format gambar (magic bytes ditolak)." };
  }
  return { valid: true };
}

const TRUSTED_PROD_ORIGINS = new Set([
  "https://www.hakku.biz.id",
  "https://hakku.biz.id",
]);

function isTrustedOrigin(rawOrigin: string): boolean {
  try {
    const normalized = new URL(rawOrigin).origin.toLowerCase();
    if (TRUSTED_PROD_ORIGINS.has(normalized)) return true;

    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (configured) {
      try {
        if (new URL(configured).origin.toLowerCase() === normalized) return true;
      } catch {
        // ignore invalid env URL
      }
    }

    if (process.env.NODE_ENV !== "production") {
      return (
        normalized.startsWith("http://localhost:") ||
        normalized.startsWith("http://127.0.0.1:")
      );
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Perlindungan CSRF / Cross-Origin Abuse untuk endpoint mutasi (POST/PATCH/PUT/DELETE).
 * Mengizinkan request dari origin resmi HAKKU atau aplikasi Mobile dengan Bearer token.
 */
export function enforceSameOriginForMutation(
  request: NextRequest
): NextResponse | null {
  if (process.env.NODE_ENV === "test") return null;

  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ") && !request.headers.has("cookie")) {
    return null;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return NextResponse.json(
      { success: false, error: "Permintaan lintas situs ditolak." },
      { status: 403 }
    );
  }

  const origin = request.headers.get("origin");
  if (origin && !isTrustedOrigin(origin)) {
    return NextResponse.json(
      { success: false, error: "Asal permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const referer = request.headers.get("referer");
  if (!origin && referer && !isTrustedOrigin(referer)) {
    return NextResponse.json(
      { success: false, error: "Referer permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  return null;
}

/**
 * Pencatatan error server yang aman: tidak pernah mencetak stack trace mentah,
 * string koneksi DB, atau PII ke log produksi.
 */
export function logServerErrorSafely(context: string, error: unknown): void {
  void error;
  // Caller supplies a static route label. Provider errors can carry request data even in name/code.
  console.error(`[${context}] Error`);
}

// Content-Length may be absent on streamed requests.
export async function readBoundedJson(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let remaining = limit;
  let raw = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      remaining -= chunk.value.byteLength;
      if (remaining < 0) {
        await reader.cancel();
        return null;
      }
      raw += decoder.decode(chunk.value, {stream: true});
    }
    return JSON.parse(raw + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
