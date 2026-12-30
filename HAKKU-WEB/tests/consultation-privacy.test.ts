import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/session";
import { POST } from "../src/app/api/consultation/chat/route";

test("chat withholds adjacent unsupported claims and asks locally about conflicting facts", async t => {
  const original = process.env;
  process.env = { ...original, LLM_PROVIDER: "9router", NINE_ROUTER_API_KEY: "synthetic",
    NINE_ROUTER_BASE_URL: "https://provider.example.test", DATABASE_URL: "" };
  t.after(() => { process.env = original; });
  const outbound: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    outbound.push(String(init.body));
    return Response.json({ choices: [{message: {content: "Pergub 999/2099\nAnda otomatis mendapat hadiah."}}] });
  });
  const origin = "https://www.hakku.biz.id";
  const token = await createSessionToken({id:crypto.randomUUID(),name:"Demo",email:"demo@example.test"});
  async function chat(...messages: string[]) {
    const request = new NextRequest(origin + "/api/consultation/chat", {
      method:"POST", headers:{origin,"content-type":"application/json"},
      body:JSON.stringify({messages:messages.map(content => ({role:"user",content}))}),
    });
    request.cookies.set(SESSION_COOKIE_NAME,token);
    const response = await POST(request);
    assert.equal(response.status,200);
    return (await response.json()).data;
  }
  const first = await chat("Saya bernama Warga Uji, gaji belum dibayar. Nomor 0812/3456/7812.");
  assert.equal(outbound.length,1);
  assert.doesNotMatch(outbound[0],/Warga Uji|7812/);
  assert.doesNotMatch(first.reply,/999|hadiah/);
  assert.match(first.reply,/disembunyikan/);
  assert.deepEqual(first.groundingSources,[]);
  const second = await chat("Gaji 7 juta", "Hitung pesangon pensiun PKWTT gaji 6 juta tanpa tunjangan, masa kerja 3 tahun");
  assert.equal(outbound.length,1);
  assert.match(second.reply,/Saya konfirmasi/);
  assert.equal(second.privacyMeta.modelUsed,"rule-engine");
  assert.deepEqual(second.approvalGates,[]);
});
