"use client";

export interface ClientSessionUser {
  id: string;
  name: string;
  email: string;
  image?: string;
}

export interface ClientSessionResponse {
  data: { user: ClientSessionUser } | null;
}

async function getSession(): Promise<ClientSessionResponse> {
  try {
    const res = await fetch("/api/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return { data: null };
    return (await res.json()) as ClientSessionResponse;
  } catch {
    return { data: null };
  }
}

async function signOut(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
  });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("hakku-auth-change"));
  }
}

export const authClient = {
  getSession,
  signOut,
};

/**
 * Memulai alur autentikasi Google OAuth langsung via Google Cloud Console (tanpa perantara neon.tech).
 * Mendukung domain produksi www.hakku.biz.id, hakku.biz.id, maupun localhost development.
 */
export async function signInWithGoogle(callbackUrl?: string) {
  let safePath = "/akun";

  if (callbackUrl) {
    if (callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")) {
      safePath = callbackUrl;
    } else if (typeof window !== "undefined") {
      try {
        const parsed = new URL(callbackUrl);
        if (parsed.origin === window.location.origin) {
          safePath = `${parsed.pathname}${parsed.search}`;
        }
      } catch {
        safePath = "/akun";
      }
    }
  }

  const authUrl = `/api/auth/google?callbackUrl=${encodeURIComponent(safePath)}`;

  if (typeof window !== "undefined") {
    window.location.href = authUrl;
  }

  return { data: { url: authUrl }, error: null };
}
