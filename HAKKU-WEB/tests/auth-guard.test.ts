import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { getServerSessionUser } from "../src/lib/auth/server";

describe("Auth Guard: Proteksi Akses Fitur Berbasis AI", () => {
  it("harus menolak akses jika tidak ada cookie session yang valid (unauthenticated)", async () => {
    const unauthenticatedReq = new NextRequest("http://localhost:3000/api/consultation/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Halo, saya butuh konsultasi hukum" }],
      }),
    });

    const user = await getServerSessionUser(unauthenticatedReq);
    assert.equal(user, null, "Pengguna tanpa cookie session harus bernilai null");
  });

  it("denies anonymous requests before processing private records or paid tools", async () => {
    const origin = "https://www.hakku.biz.id";
    const invoke = (path:string, method:string, body: object = {}) => new NextRequest(origin+"/api/"+path, {
      method, headers: {origin,"content-type":"application/json",authorization:"Bearer invalid"},
      body: method === "GET" ? undefined : JSON.stringify(body),
    });
    const archive = await import("../src/app/api/cases/route");
    const detail = await import("../src/app/api/cases/[idOrCode]/route");
    const checklist = await import("../src/app/api/cases/[idOrCode]/checklist/route");
    const execute = await import("../src/app/api/agent/execute/route");
    const chat = await import("../src/app/api/consultation/chat/route");
    const intake = await import("../src/app/api/intake/analyze/route");
    const evidence = await import("../src/app/api/evidence/audit/route");
    const session = await import("../src/app/api/auth/session/route");
    const anonymous = await session.GET(invoke("auth/session", "GET"));
    assert.deepEqual(await anonymous.json(), { data: null });
    assert.match(anonymous.headers.get("Cache-Control") ?? "", /no-store/);
    const context = {params:Promise.resolve({idOrCode:"HK-2026-0001"})};
    const path = "cases/HK-2026-0001";
    const results = await Promise.all([
      archive.GET(invoke("cases","GET")), archive.POST(invoke("cases","POST")),
      detail.GET(invoke(path,"GET"), context), detail.PATCH(invoke(path,"PATCH"),context),
      detail.DELETE(invoke(path,"DELETE"),context),
      checklist.PATCH(invoke(path+"/checklist","PATCH"),context),
      execute.POST(invoke("agent/execute","POST")),
      chat.POST(invoke("consultation/chat","POST")),
      intake.POST(invoke("intake/analyze","POST")),
      evidence.POST(invoke("evidence/audit", "POST", {
        caseTitle: "Sengketa sintetis", includeSearchGrounding: true,
      })),
    ]);
    for (const response of results) {
      assert.equal(response.status,401);
      assert.doesNotMatch(await response.text(),/HK-2026-0001|userId|caseRecord/);
    }
  });
});
