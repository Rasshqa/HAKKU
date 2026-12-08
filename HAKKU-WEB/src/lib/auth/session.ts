export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image?: string;
}

export interface SessionPayload extends SessionUser {
  exp: number;
}

export interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
  callbackUrl: string;
  exp: number;
}

export const SESSION_COOKIE_NAME = "hakku_session";
export const OAUTH_STATE_COOKIE_NAME = "hakku_oauth_state";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 hari
export const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 menit

function getSessionSecret(): string {
  const envSecret =
    process.env.AUTH_SECRET?.trim() ||
    process.env.NEON_AUTH_COOKIE_SECRET?.trim();

  if (!envSecret && process.env.NODE_ENV === "production") {
    throw new Error(
      "FATAL SECURITY ERROR: AUTH_SECRET environment variable is missing in production."
    );
  }

  return envSecret || "fallback_test_secret_min_32_chars_only_for_dev!";
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(getSessionSecret());
  return crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signPayload<T extends object>(payload: T): Promise<string> {
  const encoded = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify(payload))
  );
  const key = await importHmacKey();
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encoded)
  );
  const sigEncoded = bytesToBase64Url(new Uint8Array(signature));
  return `${encoded}.${sigEncoded}`;
}

async function verifyPayload<T extends { exp?: number }>(
  token: string | undefined
): Promise<T | null> {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sigEncoded] = parts;
  if (!encoded || !sigEncoded) return null;

  try {
    const key = await importHmacKey();
    const sigBytes = base64UrlToBytes(sigEncoded);
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      new TextEncoder().encode(encoded)
    );
    if (!valid) return null;

    const json = new TextDecoder().decode(base64UrlToBytes(encoded));
    const parsed = JSON.parse(json) as T;
    if (
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  const payload: SessionPayload = {
    id: user.id,
    name: user.name,
    email: user.email,
    ...(user.image ? { image: user.image } : {}),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  return signPayload(payload);
}

export async function verifySessionToken(
  token: string | undefined
): Promise<SessionUser | null> {
  const payload = await verifyPayload<SessionPayload>(token);
  if (!payload || !payload.id || !payload.email) return null;
  return {
    id: payload.id,
    name: payload.name || payload.email.split("@")[0],
    email: payload.email,
    image: payload.image,
  };
}

export async function createOAuthStateToken(
  state: string,
  codeVerifier: string,
  callbackUrl: string
): Promise<string> {
  const payload: OAuthStatePayload = {
    state,
    codeVerifier,
    callbackUrl,
    exp: Math.floor(Date.now() / 1000) + OAUTH_STATE_TTL_SECONDS,
  };
  return signPayload(payload);
}

export async function verifyOAuthStateToken(
  token: string | undefined
): Promise<OAuthStatePayload | null> {
  const payload = await verifyPayload<OAuthStatePayload>(token);
  if (!payload || !payload.state || !payload.codeVerifier) return null;
  return payload;
}

export function generateRandomUrlSafeString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function createPkceChallenge(codeVerifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier)
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

export function sanitizeCallbackPath(raw: string | null | undefined): string {
  if (!raw) return "/akun";
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return "/akun";
}

export function getCanonicalOrigin(requestUrl: string): string {
  const parsed = new URL(requestUrl);
  let origin = parsed.origin;
  if (origin === "https://hakku.biz.id") {
    origin = "https://www.hakku.biz.id";
  }
  return origin;
}
