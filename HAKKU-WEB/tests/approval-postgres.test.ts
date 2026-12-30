import { NextRequest } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "../src/lib/auth/session";
import { POST } from "../src/app/api/agent/execute/route";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { matchesReceipt } from "../src/modules/ai/receipt";
import { stageProposals, decideProposal } from "../src/modules/db/approvals";
import { getCaseSchema, getDatabasePool } from "../src/modules/db/client";
import { PostgresCaseRepository } from "../src/modules/db/repository";
import type { AgentApprovalGate } from "../src/modules/ai/agent-orchestrator";
import { CORPUS_VERSION, caseLegalSource } from "../src/modules/legal/corpus";

test("two owners, concurrent claims, rollback, rejection and expiry", {
  skip: !process.env.HAKKU_TEST_DB || process.env.DATABASE_URL !== process.env.HAKKU_TEST_DB,
}, async t => {
  const pool = getDatabasePool()!;
  const schema = await getCaseSchema(pool);
  const owner = randomUUID();
  const other = randomUUID();
  const proposals = Array.from({length: 4}, () => ({
    id: randomUUID(), toolName: "create_case_record", payload: {title: "Perkara sintetis"}
  } satisfies Pick<AgentApprovalGate, "id" | "toolName" | "payload">));
  const [create, reject, expired, retry] = proposals;
  const input = {
    userId: owner, title: "Perkara sintetis",
    factSummary: {
      originalStory: "Kronologi perkara sintetis", category: "labor" as const,
      categoryLabel: "Tenaga kerja", urgencyLevel: "normal" as const,
      knownFacts: [], unknownFacts: [], clarifications: [],
    },
    legalSource: caseLegalSource("labor"), checklistItems: [{
      id:"synthetic",title:"Contoh",description:"Dokumen sintetis",required:true,isCompleted:false,
    }],
  };
  try {
    const { reserveAiQuota, reserveConsultationTurn } = await import("../src/lib/ai-guard");
    const checks = await Promise.all(Array.from({ length: 8 }, () => reserveAiQuota(owner)));
    assert.equal(checks.filter(Boolean).length, 6);
    const turns = await Promise.all(Array.from({ length: 17 }, () =>
      reserveConsultationTurn(owner, "session", 1, 15)));
    assert.equal(turns.filter(turn => turn <= 15).length, 15);
    assert.equal(await reserveConsultationTurn(other, "session", 1, 15), 1);
    assert.equal(await reserveConsultationTurn(owner, "next", 7, 15), 7);
    const failed = { ...create, id: randomUUID() };
    await stageProposals(owner, [...proposals, failed]);
    const failure = await decideProposal(owner, failed.id, "approve", async (_, repo) => {
      await repo.createCase(input);
      return new Response(null, {status: 422});
    });
    assert.equal(failure?.status, 422);
    assert.equal((await pool.query("SELECT status FROM public.agent_approvals WHERE id=$1", [failed.id])).rows[0].status, "pending");
    await decideProposal(owner, failed.id, "reject", async () => new Response());
    const unexpected = async () => { throw new Error("Unauthorized tool execution"); };
    assert.equal(await decideProposal(other, create.id, "approve", unexpected), null);
    await decideProposal(owner, reject.id, "reject", async () => new Response());
    assert.equal(await decideProposal(owner, reject.id, "approve", unexpected), null);
    await pool.query("UPDATE public.agent_approvals SET expires_at=now() WHERE id=$1", [expired.id]);
    assert.equal(await decideProposal(owner, expired.id, "approve", unexpected), null);
    await assert.rejects(decideProposal(owner, retry.id, "approve", async (_, repo) => {
      await repo.createCase(input);
      throw new Error("synthetic rollback");
    }), /synthetic rollback/);
    assert.equal((await new PostgresCaseRepository(owner).listCases({userId:owner})).length, 0);
    await decideProposal(owner, retry.id, "reject", async () => new Response());
    create.payload.title = "changed";
    const responses = await Promise.all([1,2,3].map(() =>
      decideProposal(owner, create.id, "approve", async (proposal, repo) => {
        assert.equal(proposal.payload.title, "Perkara sintetis");
        await repo.createCase(input);
        return new Response();
      })
    ));
    assert.equal(responses.filter(Boolean).length, 1);
    assert.throws(() => new PostgresCaseRepository(""), /Missing case owner/);
    const mine = new PostgresCaseRepository(owner);
    const theirs = new PostgresCaseRepository(other);
    const cases = await mine.listCases({userId:owner});
    assert.equal(cases.length, 1);
    const code = cases[0].caseCode;
    const archived = await mine.getCaseByCode(code);
    assert.ok(archived);
    const citation = archived.evaluation.articlesCited[0] as { sourceRevision: unknown };
    assert.deepEqual(citation.sourceRevision, {
      corpusVersion: CORPUS_VERSION,
      sourceId: input.legalSource.id,
      linkedInstrumentId: input.legalSource.linkedInstrumentId,
      instrumentIds: input.legalSource.instrumentIds,
      legalStatus: input.legalSource.legalStatus,
      verifiedAt: input.legalSource.verifiedAt,
      effectiveFrom: input.legalSource.effectiveFrom,
    });
    assert.deepEqual(await theirs.listCases({userId: owner}), []);
    const unowned = await pool.query(`UPDATE ${schema}.cases SET user_id=NULL WHERE id=$1 AND user_id=$2`, [cases[0].id, owner]);
    assert.equal(unowned.rowCount, 1);
    assert.equal(await mine.updateCaseStatus(code, "closed"), null);
    assert.equal(await mine.getCaseByCode(code), null);
    const restored = await pool.query(`UPDATE ${schema}.cases SET user_id=$1 WHERE id=$2 AND user_id IS NULL`, [owner, cases[0].id]);
    assert.equal(restored.rowCount, 1);
    const gate = {
      id:randomUUID(), toolName:"update_case_status" as const, payload:{caseCode:code,status:"closed"},
    };
    await stageProposals(owner, [gate]);
    const post = async (account:string, extra:Record<string,unknown> = {}) => {
      const request = new NextRequest("https://www.hakku.biz.id/api/agent/execute", {
        method:"POST", headers:{"content-type":"application/json","origin":"https://www.hakku.biz.id"},
        body: JSON.stringify({gateId:gate.id,decision:"approve",...extra}),
      });
      const token = await createSessionToken({id:account, name:"Demo", email:account+"@users.hakku.local"});
      request.cookies.set(SESSION_COOKIE_NAME,token);
      return POST(request);
    };
    assert.equal((await post(other)).status, 409);
    assert.equal((await post(owner,{payload:{status:"resolved"}})).status,400);
    assert.equal((await post(owner,{toolName:"create_case_record"})).status,400);
    assert.equal(await theirs.getCaseByCode(code), null);
    assert.equal(await theirs.updateCaseStatus(code, "closed"), null);
    assert.equal(await theirs.toggleChecklistItem(code, "synthetic", true), false);
    assert.equal(await theirs.deleteCase(code), false);
    assert.equal(await mine.toggleChecklistItem(code, "synthetic", true), true);
    assert.equal((await mine.getCaseByCode(code))?.caseRecord.status, "active");
    const previousClient = process.env.GOOGLE_MOBILE_CLIENT_ID;
    process.env.GOOGLE_MOBILE_CLIENT_ID = "synthetic-mobile-client";
    t.after(() => {
      if (previousClient === undefined) delete process.env.GOOGLE_MOBILE_CLIENT_ID;
      else process.env.GOOGLE_MOBILE_CLIENT_ID = previousClient;
    });
    t.mock.method(globalThis, "fetch", async (url: string) => {
      assert.equal(new URL(url).hostname, "oauth2.googleapis.com");
      return Response.json({
        iss: "https://accounts.google.com", sub: "synthetic-owner", email_verified: true,
        email: owner + "@users.hakku.local", aud: "synthetic-mobile-client",
        exp: Math.floor(Date.now() / 1000) + 300,
      });
    });
    const mobileDecision = () => POST(new NextRequest("https://www.hakku.biz.id/api/agent/execute", {
      method: "POST",
      headers: {"content-type":"application/json", authorization:"Bearer synthetic-mobile-token-owner"},
      body: JSON.stringify({gateId:gate.id, decision:"approve"}),
    }));
    const approvedResponse = await mobileDecision();
    assert.equal((await post(owner)).status, 409);
    assert.equal(approvedResponse.status,200);
    const body = await approvedResponse.json();
    assert.equal(body.success,true);
    assert.equal(matchesReceipt(gate,"approve",body.data),true);
    assert.equal(matchesReceipt(gate,"approve",null),false);
    assert.equal(matchesReceipt(gate,"reject",body.data),false);
    assert.equal(matchesReceipt(gate,"approve",{...body.data,gateId:randomUUID()}),false);
    assert.equal(matchesReceipt(gate,"approve",{...body.data,toolName:"create_case_record"}),false);
    assert.equal(body.data.gateId,gate.id);
    assert.equal(body.data.toolName,gate.toolName);
    assert.equal(body.data.status,"approved");
    assert.equal(body.data.result.newStatus,"closed");
    assert.equal(Object.hasOwn(body.data, "payload"),false);
    assert.equal((await post(owner)).status,409);
    assert.equal((await mine.getCaseByCode(code))?.caseRecord.status,"closed");
    const reminder = { id:randomUUID(),toolName:"schedule_legal_reminder" as const,
      payload: {title:"Pengingat sintetis",daysFromNow:5,note:"Demo"} };
    await stageProposals(owner,[reminder]);
    const request = new NextRequest("https://www.hakku.biz.id/api/agent/execute", {
      method:"POST", headers:{"content-type":"application/json",origin:"https://www.hakku.biz.id"},
      body:JSON.stringify({gateId:reminder.id,decision:"approve"}),
    });
    request.cookies.set(SESSION_COOKIE_NAME,await createSessionToken({
      id:owner,name:"Demo",email:owner+"@users.hakku.local",
    }));
    const reminderReply = await POST(request);
    assert.equal(reminderReply.status,200);
    const calendar = (await reminderReply.json()).data.result;
    assert.match(calendar.targetDate,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(calendar.icsContent.includes("DTSTART:" + calendar.targetDate.replaceAll("-", "") + "T020000Z"));
    const history = await pool.query(`SELECT status, payload IS NULL AS cleared,
        (executed_at IS NOT NULL) AS executed FROM public.agent_approvals WHERE user_id=$1`, [owner]);
    assert.equal(history.rows.length, 7);
    assert.ok(history.rows.every(row => row.cleared && row.executed === (row.status === "executed")));
    assert.deepEqual(history.rows.map(row => row.status).sort(),
      ["executed", "executed", "executed", "expired", "rejected", "rejected", "rejected"]);
    const events = await pool.query(`SELECT approval_id,event_type FROM public.agent_approval_events
      WHERE owner_id=$1 ORDER BY event_id`, [owner]);
    const trail = (id:string) => events.rows.filter(row => row.approval_id === id).map(row => row.event_type);
    assert.deepEqual(trail(create.id), ["pending","approved","executed"]);
    assert.deepEqual(trail(failed.id), ["pending","failed","rejected"]);
    assert.deepEqual(trail(expired.id), ["pending","expired"]);
    assert.deepEqual(trail(retry.id), ["pending","failed","rejected"]);
    assert.equal(await mine.deleteCase(code), true);
  } finally {
    await pool.query("DELETE FROM public.agent_approval_events WHERE owner_id=$1", [owner]);
    await pool.query("DELETE FROM public.agent_approvals WHERE user_id=$1", [owner]);
    await pool.query(`DELETE FROM ${schema}.users WHERE id=$1 OR email=$2`, [owner, other+"@users.hakku.local"]);
    await pool.query("DELETE FROM public.ai_usage_windows WHERE owner_id=$1", [owner]);
    await pool.query("DELETE FROM public.consultation_turns WHERE owner_id IN ($1,$2)", [owner, other]);
    await pool.end();
  }
});
