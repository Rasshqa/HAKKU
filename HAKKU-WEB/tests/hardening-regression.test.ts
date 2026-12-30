import { CaseSubmissionSchema } from "../src/modules/db/types";
import { matchesReceipt } from "../src/modules/ai/receipt";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { agentDeadlineDate, deadlineDate, formatDeadlineDate, matchesDeadline } from "../src/modules/legal/deadline";
import { documentFactsMatch, hasSingleCaseCode, localIntents, executeAgentIntents, extractActionIntentsFromReply, SeveranceSchema, supportsCalculation } from "../src/modules/ai/actions";
import { buildConsultationAssessment } from "../src/modules/ai/consultation";
import { prepareConversation } from "../src/lib/ai-guard";
import { filterLegalReply, scrubPiiForLlm } from "../src/modules/ai/privacy";
import { readBoundedJson } from "../src/lib/security";
import { logServerErrorSafely } from "../src/lib/security";
import { scrubToolJson, callOpenAICompatibleWithTools } from "../src/modules/ai/openai-compatible";
import { validToolArguments, runHakkiAgentOrchestrator } from "../src/modules/ai/agent-orchestrator";

const vectors = JSON.parse(readFileSync("../docs/deadline-fixtures.json","utf8"));
for (const {id, start, days, working, months, expected} of vectors) {
  test("civil deadline " + id, () => {
    assert.equal(deadlineDate(start, days, working, months)?.toISOString().slice(0,10), expected);
  });
}

test("agent deadlines match civil calculator and require an unambiguous date", () => {
  const kinds: Record<string,string> = {bipartite:"bipartite_30d",phi_phk:"phk_lawsuit_1y",somasi:"somasi_14d",bpsk:"consumer_bpsk",somasi_7d:"somasi_7d",police_report:"police_report"};
  for (const {id,start,expected} of vectors) {
    if (kinds[id]) assert.equal(agentDeadlineDate(kinds[id],start)?.toISOString().slice(0,10),expected);
  }
  assert.equal(matchesDeadline("bipartite_30d","bipartit 2026-01-01 atau 2026-02-01"),false);
  assert.equal(matchesDeadline("somasi_7d","somasi 7 hari atau 14 hari"),false);
  assert.equal(deadlineDate("2025-12-31", 21, true), null);
  assert.equal(deadlineDate("2027-12-31", 21, true), null);
  assert.equal(matchesDeadline("consumer_bpsk","Saya kirim gugatan ke BPSK 2026-08-18"),false);
  assert.equal(matchesDeadline("consumer_bpsk","Gugatan diterima BPSK 2026-08-18"),true);
  assert.equal(matchesDeadline("bipartite_30d","Tanggal PHK 2026-01-02, bipartit belum dimulai."),false);
  assert.equal(deadlineDate("0000-01-01",7),null);
  assert.equal(deadlineDate("9999-12-31",1),null);
  assert.equal(deadlineDate("9999-07-01",0,false,12),null);
  assert.equal(deadlineDate("2026-12-31",1,false,3),null);
  assert.equal(formatDeadlineDate("constructor","2027-01-01"),null);
  assert.match(formatDeadlineDate("somasi_7d","2026-12-25")!, /contoh pengingat/);
  assert.match(formatDeadlineDate("police_report","2026-12-25")!, /contoh pengingat/);
});

test("deadlines require a real, explicit civil date", () => {
  for (const date of ["", "invalid", "2026-02-29", "2026-04-31", "2027-01-01T02:00"]) {
    assert.equal(deadlineDate(date, 30, true), null);
  }
  assert.equal(formatDeadlineDate("bipartite_30d"), null);
  assert.equal(deadlineDate("2026-08-14", 1, true)?.toISOString().slice(0,10), "2026-08-18");
  assert.equal(deadlineDate("2026-08-14", 1)?.toISOString().slice(0,10), "2026-08-15");
  assert.match(formatDeadlineDate("phk_lawsuit_1y", "2024-02-29")!, /28 Februari 2025/);
});

test("formal tools reject ungrounded fields, invalid ranges and missing domains", () => {
  const valid = (name:string,args:unknown) => validToolArguments(name, JSON.stringify(args));
  assert.equal(valid("schedule_legal_reminder", {title:"Demo",daysFromNow:1}),true);
  for (const daysFromNow of [0, 366, 2.5, "7"]) {
    assert.equal(valid("schedule_legal_reminder", {title:"Demo",daysFromNow}),false);
  }
  assert.equal(valid("analyze_contract",{clauseExcerpt:"Syarat kerja dalam kontrak berlaku."}),false);
  assert.equal(valid("check_deadline",{deadlineKind:"somasi_7d",eventDateIso:"2026-02-29"}),false);
  assert.equal(valid("prepare_legal_document",{documentType:"bipartite_request",recipientName:"A".repeat(121)}),false);
  assert.equal(valid("query_user_cases",{userId:"other"}),false);
  const story = "Siapkan surat bipartit untuk PT Contoh.";
  const card = (recipientName:string) => executeAgentIntents(
    [{type:"prepare_document",documentType:"bipartite_request", recipientName}],
    {assessment:buildConsultationAssessment([],story),lastUserMessage:story});
  assert.equal(card("PT Contoh").length,1);
  assert.equal(card("PT Karangan").length,0);
});

test("do not invent, contradict or coerce calculation inputs", () => {
  const facts = SeveranceSchema.parse({
    type: "calculate_severance", employmentType: "pkwtt", terminationReason: "efficiency_loss",
    monthlySalary: 6000000, yearsOfService: 4, monthsOfService: 0,
  });
  const valid = "Hitung pesangon PKWTT efisiensi karena merugi, gaji 6 juta termasuk tunjangan tetap masa kerja 4 tahun.";
  assert.ok(supportsCalculation(valid, facts));
  assert.ok(supportsCalculation(valid.replace("termasuk tunjangan tetap", "tanpa tunjangan"), facts));
  for (const input of ["Hitung biaya rumah 6 juta", "Hitung pesangon gaji 6 juta",
    valid.replace("6 juta","6,000,000"), valid.replace("6 juta","6..000.000"),
    valid.replace("4 tahun","4,5 tahun"), valid.replace("4 tahun","4-5 tahun"),
    valid.replace("gaji","gaji pokok"), valid.replace("gaji","gaji bersih"),valid + " Sisa kontrak 3 bulan",
    valid + " Perusahaan tutup.", valid + " Ditambah 6 bulan.", valid + " Masa tambahan 3 hari.", valid + " Gaji 8 juta", valid + " atau PKWT", valid.replace("4 tahun","5 tahun"), valid.replace(" termasuk tunjangan tetap",""), valid.replace("termasuk tunjangan tetap","pokok saja"), valid + " Tunjangan tetap 1 juta",
    valid.replace("merugi","mencegah kerugian")]) {
    assert.equal(supportsCalculation(input, facts), false);
  }
  for (const value of [undefined, null, -2, 1.5, 75, "1"]) {
    assert.equal(SeveranceSchema.safeParse({...facts, yearsOfService:value}).success, false);
  }
});

test("hybrid actions cannot fabricate a date or include a story in a document URL", () => {
  const story = "Tolong siapkan surat bipartit dan cek batas waktu bipartit. Penerima PT Sintetis, Kronologi rahasia contoh.";
  const { intents } = extractActionIntentsFromReply(`[[HAKKU_ACTIONS]]
    [{"type":"check_deadline","deadlineKind":"bipartite_30d","eventDateIso":"2026-12-24"},
    {"type":"prepare_document","documentType":"bipartite_request","recipientName":"PT Sintetis","summary":"Kronologi rahasia contoh"}]
    [[/HAKKU_ACTIONS]]`);
  const cards = executeAgentIntents(intents, {
    assessment:buildConsultationAssessment([],story), lastUserMessage:story,
  });
  assert.deepEqual(cards.map(c => c.webHref), ["/dokumen"]);
});

test("structured privacy filter retains JSON shape and removes identifiers without labels", t => {
  const sample = { nested:[{recipientName:"Warga Uji",alamat:"Rumah Sintetis",caseCode:"HK-2027-ABCDEF",
    summary:"Nama saya:Warga Uji, alamat saya:Rumah Sintetis, +62 812.5555.1111",
    nik:1234567890123456, days:21}] };
  const clean = scrubToolJson(JSON.stringify(sample));
  assert.doesNotMatch(scrubPiiForLlm("OTP:512678, password: latihan-rahasia, 12345678\u200B90123456").scrubbed,/512678|latihan-rahasia|12345678/);
  assert.doesNotMatch(clean, /Warga|Rumah|812|123456|ABCDEF/);
  assert.equal(JSON.parse(clean).nested[0].days, 21);
  assert.doesNotMatch(scrubToolJson(JSON.stringify({full_name:"Demo Name",account_number:"12345678",case_title:"Secret string"})), /Demo Name|12345678|Secret string/);
  assert.equal(scrubToolJson('{"name":"Warga"'), "{}");
  const logs: unknown[] = [];
  t.mock.method(console, "error", (...values: unknown[]) => logs.push(values));
  logServerErrorSafely("synthetic", {name:"Warga", code:"Rumah", message:"812"});
  assert.deepEqual(logs, [["[synthetic] Error"]]);
});

test("provider boundary redacts system, tool output and assistant arguments", async t => {
  const sample = "Nama saya Warga Sintetis, alamat rumah Jalan Merah, 1234567890123456, rekening 1234567890, 12.345.678.9-123.456, demo@example.test, 081234567890";
  const inspect = (s:string) => assert.doesNotMatch(s,/Warga Sintetis|Jalan Merah|1234567890|demo@example|08123456|12\.345\.678/);
  inspect(scrubPiiForLlm(sample).scrubbed);
  const fallbackContext = JSON.stringify({confirmedFacts:[sample],assessment:{fullName:"Warga Sintetis"},caseTitle:"Jalan Merah",toolResults:[{address:"Jalan Merah"}]});
  inspect(scrubPiiForLlm(fallbackContext).scrubbed);
  const unstructured = scrubPiiForLlm("Nama lengkap:Warga Sintetis, alamat domisili:Jl. Merah, 0812 555 9999, HK-2027-ABCDEF").scrubbed;
  assert.doesNotMatch(unstructured,/Warga|Merah|0812|ABCDEF/);
  let count = 0;
  t.mock.method(globalThis,"fetch",async (_url: string, opts: RequestInit) => {
    count++;
    inspect(String(opts.body));
    return Response.json({choices:[{message:{content:"ok"}}]});
  });
  const response = await callOpenAICompatibleWithTools({
    baseUrl:"https://provider.example.test/v1", model:"synthetic", apiKey:"test",
    messages:[{role:"system",content:sample},
      {role:"assistant",content:sample,tool_calls:[{id:"x",type:"function",function:{name:"query_user_cases",arguments:JSON.stringify({summary:sample})}}]},
      {role:"tool",tool_call_id:"x",content:JSON.stringify({title:sample})}],
  });
  assert.equal(response?.content,"ok");
  assert.equal(count,1);
});

test("AI outage preserves local clarification with no fabricated tool", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("Unavailable", {status:503}));
  const text = "Hitung pesangon saya, gaji 6 juta.";
  const result = await runHakkiAgentOrchestrator({
    provider:"9router",baseUrl:"https://provider.example.test/v1",apiKey:"test",model:"mock",
    messages:[{role:"user",content:text}],assessment:buildConsultationAssessment([], text),
    maxOutputTokens:400,lastUserMessage:text,userCases:[],
    fallbackGenerateReply:async () => "Pesangon Rp 100 juta",
  });
  assert.equal(result.actions.length,0);
  assert.equal(result.approvalGates.length,0);
  assert.match(result.reply,/PKWT/);
  assert.doesNotMatch(result.reply,/100 juta/);
});

test("streamed JSON uses actual UTF-8 bytes", async () => {
  const req = () => new Request("https://example.test",{method:"POST",body:'"é"'});
  assert.equal(await readBoundedJson(req(),3),null);
  assert.equal(await readBoundedJson(req(),4),"é");
});

test("offline consultation preserves explicit calculations and a save decision", async () => {
  const text = "Saya di-PHK PKWTT efisiensi karena perusahaan mengalami kerugian, upah 6 juta termasuk tunjangan tetap masa kerja 4 tahun. Hitung pesangon. Tolong simpan kasus PHK saya.";
  const run = (message: string) => runHakkiAgentOrchestrator({
    provider: "mock", model: "local", messages: [{role:"user", content:message}],
    assessment: buildConsultationAssessment([], message), maxOutputTokens: 400,
    lastUserMessage: message, userCases: [], fallbackGenerateReply: async () => "Panduan awal",
  });
  const result = await run(text);
  assert.equal(result.actions[0]?.type, "calculate_severance");
  assert.equal(result.approvalGates[0]?.toolName, "create_case_record");
  assert.equal((await run("Jangan simpan kasus ini.")).approvalGates.length, 0);
  assert.equal((await run("Hitung tenggat bipartit sejak 2026-12-24.")).actions[0]?.type, "check_deadline");
});

test("calculator API rejects a mismatched contract, partial years and zero wages", async () => {
  const { NextRequest } = await import("next/server");
  const { POST } = await import("../src/app/api/calculator/route");
  const submit = (fields: Record<string,unknown>) => POST(new NextRequest("http://localhost/api/calculator", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({employmentType:"pkwtt", terminationReason:"efficiency_loss",
      monthlySalary:6000000, yearsOfService:4, monthsOfService:0, ...fields})
  }));
  assert.equal((await submit({})).status, 200);
  for (const fields of [{employmentType:"pkwt"}, {yearsOfService:1.2}, {monthlySalary:0}, {monthlySalary:5000000.1},
    {unusedLeaveDays:1.2}, {unpaidWagesMonths:2.5}, {remainingContractMonths:4},
    {employmentType:"pkwt", terminationReason:"pkwt_early_employer",remainingContractMonths:0}]) {
    assert.equal((await submit(fields)).status,400);
  }
});

test("evidence imports drop extra fields and bound the number of exhibits", async () => {
  const { EvidenceAuditInputSchema } = await import("../src/modules/evidence/schema");
  const input = {caseTitle:"Perkara simulasi", unexpected:"ignored"};
  assert.equal(Object.hasOwn(EvidenceAuditInputSchema.parse(input),"unexpected"),false);
  assert.equal(EvidenceAuditInputSchema.safeParse({...input, events:Array(51).fill({
    id:"x",date:"2026-01-01",eventTitle:"Contoh"
  })}).success, false);
});

test("a failed mobile bearer must not select the browser account", async () => {
  const { NextRequest } = await import("next/server");
  const { getServerSessionUser } = await import("../src/lib/auth/server");
  const { createSessionToken, SESSION_COOKIE_NAME } = await import("../src/lib/auth/session");
  const request = new NextRequest("http://localhost/", {headers:{Authorization:"Bearer invalid"}});
  request.cookies.set(SESSION_COOKIE_NAME,await createSessionToken({
    id:crypto.randomUUID(),name:"Synthetic",email:"test@example.test",
  }));
  assert.equal(await getServerSessionUser(request),null);
});

test("shared native and fallback context removes assistant history and identifiers before compression", async () => {
  const {AI_BUDGET_LIMITS} = await import("../src/lib/ai-guard");
  const before = "a".repeat(AI_BUDGET_LIMITS.maxOlderChatChars - 9);
  const turns = prepareConversation([
    {role:"system",content:"Pengguna Rahasia"},
    {role:"assistant",content:"Nama Tanpa Label"},
    {role:"user",content:before+" demo@example.test"},
    {role:"user",content:"Alamat saya:Rumah Sintetis, perkara upah"},
    {role:"user",content:"HK-2027-ABCDEF tagihan upah"},
  ], 4);
  assert.equal(turns.length,3);
  assert.equal(turns.reduce((n,v)=>n+v.redactedCount,0),3);
  const fallback = turns.map(t=>({role:t.message.role,parts:[{text:t.message.content}]}));
  assert.doesNotMatch(JSON.stringify(fallback),/Pengguna Rahasia|Tanpa Label|demo@|Sintetis|ABCDEF/);
  assert.match(JSON.stringify(fallback),/tagihan upah/);
});

test("synthetic intake text is scrubbed before a Gemini request is formed",async t => {
  const { GeminiAIProvider } = await import("../src/modules/ai/gemini");
  const bodies:string[] = [];
  t.mock.method(globalThis,"fetch",async (request: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(request instanceof Request ? await request.clone().text() : String(init?.body));
    return Response.json({candidates:[{content:{parts:[{text:"{}"}]}}]});
  });
  await new GeminiAIProvider("synthetic-test-only").analyzeIntake(
    "Upah saya terlambat, alamat saya:Jalan Merah, nik 1234567890123456, demo@example.test"
  );
  assert.equal(bodies.length,1);
  assert.doesNotMatch(bodies[0], /Jalan Merah|1234567890|demo@example/);
  assert.match(bodies[0],/terlambat/);
});

test("web and mobile require the same decision receipts", () => {
  const fixtures = JSON.parse(readFileSync("../docs/approval-fixtures.json", "utf8"));
  for (const {toolName, result, valid} of fixtures) {
    const gate = {id: "test", toolName};
    const data = {gateId: gate.id, toolName, status: "approved", result};
    assert.equal(matchesReceipt(gate, "approve", data), valid, toolName);
    assert.equal(matchesReceipt(gate, "reject", data), false);
  }
});

test("require an explicit template, recipient, amount and single archive reference", () => {
  const message = "Siapkan somasi untuk PT Contoh, tuntutan Rp 2500000.";
  const draft = {documentType:"somasi_warning", recipientName:"PT Contoh", claimAmount:"Rp 2500000"};
  assert.equal(documentFactsMatch(message, draft), true);
  assert.equal(documentFactsMatch(message, {...draft, documentType:"bpsk_complaint"}), false);
  assert.equal(documentFactsMatch(message, {...draft, recipientName:"PT"}), false);
  assert.equal(documentFactsMatch(message, {...draft, claimAmount:"2500"}), false);
  assert.equal(hasSingleCaseCode("HK-2026-12345", "HK-2026-1234"), false);
  assert.equal(hasSingleCaseCode("HK-2026-1234 dan HK-2026-1235", "HK-2026-1234"), false);
  for (const qualifier of ["Andaikan", "Ralat", "Mungkin", "Anggap saja"]) {
    assert.deepEqual(localIntents(qualifier + " hitung pesangon PKWTT efisiensi karena merugi, gaji 6 juta termasuk tunjangan tetap masa kerja 4 tahun."), []);
  }
});

test("redact alternate digits and hidden separators without masking payroll facts", () => {
  const safe = scrubPiiForLlm("norek: １２３４５６７８, NIK ٣١٧٤٠٥١٢٠٣٩٠٠٠٠١, w\u2060arga@example.test, gaji 6 juta").scrubbed;
  assert.doesNotMatch(safe, /1234|3174|example|３|٣/);
  assert.match(safe, /gaji 6 juta/);
  assert.doesNotMatch(scrubPiiForLlm("Tujuan 123 456 7890, SWIFT: ABCDIDJA").scrubbed, /123|7890|ABCD/);
  assert.equal(filterLegalReply("Surat Edaran 999 Tahun 2099").text, "");
  assert.equal(matchesDeadline("consumer_bpsk", "Saya menerima putusan BPSK 2026-02-03"), false);
  assert.equal(matchesDeadline("consumer_bpsk", "BPSK belum menerima gugatan 2026-02-03"), false);
  assert.equal(matchesDeadline("bipartite_30d", "Undangan bipartit dikirim 2026-02-03"), false);
  const bare = scrubPiiForLlm("Transfer ke 1234567890, gaji 6500000").scrubbed;
  assert.doesNotMatch(bare, /1234567890/);
  assert.match(bare, /6500000/);
});

test("an unsupported statute cannot borrow a matched article or survive markdown", () => {
  const clean = filterLegalReply("Simpan bukti.\n**Pasal** 9999\nUU No. 2 Tahun 2004 Pasal 3 dan UU 999/2099");
  assert.deepEqual(clean, {text: "Simpan bukti.", omitted: true});
  const label = "UU No. 2 Tahun 2004 Pasal 3";
  assert.equal(filterLegalReply(label).omitted, false);
  assert.equal(filterLegalReply(label, [label]).omitted, false);
  assert.equal(filterLegalReply(label, ["UU ITE Pasal 28"]).omitted, true);
  assert.equal(filterLegalReply(label + " menjamin kemenangan.").text, "");
  assert.equal(filterLegalReply("Peraturan Pemerintah Nomor 999 Tahun 2099").text, "");
});

test("corrections and hypothetical amounts cannot become saved facts", () => {
  const prior = "Saya transfer Rp 1.500.000 ke penjual Instagram.";
  const assessment = buildConsultationAssessment([prior], "Ralat, saya belum yakin nominalnya.");
  assert.doesNotMatch(assessment.confirmedFacts.join(" "), /1.500.000|Instagram/);
});

test("national holidays and weekend boundaries agree across both calendars", () => {
  const mobile = readFileSync("../HAKKU-MOBILE/lib/features/tools/deadline_calculator_screen.dart", "utf8");
  const calendar = mobile.split("const nationalHolidays = <String>{")[1].split("};")[0];
  const holidays = new Set(calendar.match(/\d{4}-\d{2}-\d{2}/g));
  assert.equal(holidays.size, 35);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  for (let day = Date.UTC(2026,0,1); day < Date.UTC(2028,0,1); day += 86400000) {
    const start = new Date(day);
    const next = new Date(day);
    do {
      next.setUTCDate(next.getUTCDate() + 1);
    } while (next.getUTCDay() % 6 === 0 || holidays.has(iso(next)));
    const expected = next.getUTCFullYear() === 2028 ? null : iso(next);
    const actual = deadlineDate(iso(start), 1, true);
    assert.equal(actual && iso(actual), expected, iso(start));
  }
});

test("case submissions normalize legacy categories and ignore client citations", () => {
  for (const [category, expected] of [
    ["digital_scam","consumer_digital"], ["consumer_dispute","consumer_digital"],
    ["general_civil","general_dispute"], ["other","general_dispute"], ["labor","labor"],
  ]) {
    const body = {
      factSummary: {category, categoryLabel:"Demo", originalStory:"Perkara sintetis",
        knownFacts:[], unknownFacts:[], clarifications:[], urgencyLevel:"normal"},
      checklistItems:[],
    };
    const parsed = CaseSubmissionSchema.parse(body);
    assert.equal(parsed.factSummary.category, expected);
    assert.deepEqual(CaseSubmissionSchema.parse({...body, legalSource:{id:"fabricated"}}), parsed);
  }
});

test("intake uses only classification from providers and never accepts generated helplines or facts", async t => {
  const { OpenAICompatibleAIProvider } = await import("../src/modules/ai/openai-compatible");
  const { GeminiAIProvider } = await import("../src/modules/ai/gemini");
  const content = JSON.stringify({category:"labor", urgencyLevel:"needs_attention",
    categoryLabel:"Pasal 9999", safetyWarning:{recommendedHelplines:[{contact:"55555555"}]},
    extractedEntities:{monetaryAmount:"55555555"}, suggestedQuestions:[{question:"Pasal 9999"}]});
  t.mock.method(globalThis,"fetch", async () => Response.json({
    choices:[{message:{content}}], candidates:[{content:{parts:[{text:content}]}}],
  }));
  for (const provider of [new GeminiAIProvider("test"), new OpenAICompatibleAIProvider("https://provider.example.test/v1","test")]) {
    const result = await provider.analyzeIntake("Upah belum dibayar oleh perusahaan.");
    assert.equal(result.urgencyLevel,"needs_attention");
    assert.ok(result.suggestedQuestions.length);
    assert.doesNotMatch(JSON.stringify(result), /55555555|9999/);
    const urgent = await provider.analyzeIntake("Saya dipukul dan diancam dibunuh.");
    assert.equal(urgent.urgencyLevel,"urgent_safety");
    assert.equal(urgent.safetyWarning?.recommendedHelplines[0].contact, "110");
  }
  assert.doesNotMatch(scrubToolJson('{"no_hp":"Rahasia","kode":1234567890}'), /Rahasia|1234567890/);
});

test("masks split identifiers and filters disguised authorities", () => {
  const { scrubbed } = scrubPiiForLlm("Saya bernama Warga Uji, tinggal di Melati, OTP 1 2 3 4, demo [at] mail [dot] test, 0812/3456\n7812, rek 1234_5678, upah 6 juta");
  assert.doesNotMatch(scrubbed,/Warga|Melati|1 2|demo|0812|7812|1234|5678/);
  assert.match(scrubbed,/upah 6 juta/);
  for (const claim of ["Ｐａｓａｌ999","Menurut hukum Anda pasti menang","Pergub 999/2099","U.U. 999","https://invalid.test"]) {
    assert.equal(filterLegalReply(claim).text, "");
  }
});

test("protects multi-turn fragments, secrets and family details before context trimming", () => {
  const turns = ["NIK 32104567","12348765, gaji 6 juta","CVV 489, nama ibu kandung Bunga, demo at contoh dot test","Bearer synthetic-token"].map(content => ({role:"user",content}));
  for (const limit of [3,4]) {
    const safe = JSON.stringify(prepareConversation(turns,limit));
    assert.doesNotMatch(safe,/32104567|12348765|489|Bunga|demo|synthetic-token/);
    assert.match(safe,/gaji 6 juta/);
  }
  for (const claim of ["Anda otomatis berhak.","Dia terancam pidana","Secara hukum ini sah"]) {
    assert.equal(filterLegalReply(claim).text,"");
  }
});

test("rejects ambiguous targets and non-monthly pay even for schema-valid tool inputs", () => {
  const lastUserMessage = "Cari bantuan hukum untuk saya";
  const assessment = buildConsultationAssessment([],lastUserMessage);
  assert.deepEqual(executeAgentIntents([{type:"find_legal_aid",keyword:"Disnaker"}],{assessment,lastUserMessage}),[]);
  assert.equal(documentFactsMatch("Buat somasi kepada dia", {documentType:"somasi_warning", recipientName:"dia"}),false);
  assert.deepEqual(localIntents("Hitung pesangon PKWTT pensiun, upah 6 juta tanpa tunjangan per tahun masa kerja 4 tahun"),[]);
});
