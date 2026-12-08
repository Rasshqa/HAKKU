import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createOAuthStateToken,
  createPkceChallenge,
  createSessionToken,
  generateRandomUrlSafeString,
  getCanonicalOrigin,
  sanitizeCallbackPath,
  verifyOAuthStateToken,
  verifySessionToken,
} from "../src/lib/auth/session";

describe("Direct Google OAuth & Signed Session Security", () => {
  it("creates and verifies HMAC-SHA256 signed session tokens", async () => {
    const token = await createSessionToken({
      id: "google_12345",
      name: "Budi Santoso",
      email: "budi@example.com",
      image: "https://lh3.googleusercontent.com/a/example",
    });

    const verified = await verifySessionToken(token);
    assert.ok(verified);
    assert.equal(verified.id, "google_12345");
    assert.equal(verified.email, "budi@example.com");
    assert.equal(verified.name, "Budi Santoso");
  });

  it("rejects tampered or malformed session tokens", async () => {
    const token = await createSessionToken({
      id: "google_12345",
      name: "Budi",
      email: "budi@example.com",
    });

    const [payload, sig] = token.split(".");
    const tampered = `${payload}x.${sig}`;
    assert.equal(await verifySessionToken(tampered), null);
    assert.equal(await verifySessionToken("invalid"), null);
    assert.equal(await verifySessionToken(undefined), null);
  });

  it("creates and verifies OAuth CSRF state + PKCE challenge", async () => {
    const state = generateRandomUrlSafeString(24);
    const verifier = generateRandomUrlSafeString(32);
    const challenge = await createPkceChallenge(verifier);

    assert.ok(challenge.length >= 43);
    assert.notEqual(challenge, verifier);

    const stateCookie = await createOAuthStateToken(
      state,
      verifier,
      "/konsultasi"
    );
    const verified = await verifyOAuthStateToken(stateCookie);
    assert.ok(verified);
    assert.equal(verified.state, state);
    assert.equal(verified.codeVerifier, verifier);
    assert.equal(verified.callbackUrl, "/konsultasi");
  });

  it("blocks open-redirect callbackUrl values", () => {
    assert.equal(sanitizeCallbackPath("/konsultasi"), "/konsultasi");
    assert.equal(sanitizeCallbackPath("https://evil.com/phish"), "/akun");
    assert.equal(sanitizeCallbackPath("//evil.com/phish"), "/akun");
    assert.equal(sanitizeCallbackPath(""), "/akun");
  });

  it("normalizes apex hakku.biz.id origin to www.hakku.biz.id", () => {
    assert.equal(
      getCanonicalOrigin("https://hakku.biz.id/api/auth/google"),
      "https://www.hakku.biz.id"
    );
    assert.equal(
      getCanonicalOrigin("http://localhost:3000/api/auth/google"),
      "http://localhost:3000"
    );
  });
});
