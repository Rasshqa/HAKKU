import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HAKKU_AGENT_TOOLS,
  isToolRelevantToUserRequest,
  runHakkiAgentOrchestrator,
} from "../src/modules/ai/agent-orchestrator";
import { buildConsultationAssessment } from "../src/modules/ai/consultation";

describe("Agentic Hakki: 4 Prinsip Agentic AI (Orchestrator, Tools, Plan, HITL)", () => {
  it("mendaftarkan formal OpenAI tool schemas untuk tool baca dan mutasi", () => {
    const names = HAKKU_AGENT_TOOLS.map((t) => t.function.name);
    assert.ok(names.includes("query_user_cases"));
    assert.ok(names.includes("calculate_severance"));
    assert.ok(names.includes("analyze_contract"));
    assert.ok(names.includes("check_deadline"));
    assert.ok(names.includes("find_legal_aid"));
    assert.ok(names.includes("create_case_record"));
    assert.ok(names.includes("update_case_status"));
    assert.ok(names.includes("prepare_legal_document"));
    assert.ok(names.includes("schedule_legal_reminder"));
    assert.ok(names.includes("trigger_emergency_protocol"));
  });

  it("memecah tugas, mengeksekusi read-only tool otomatis, dan menahan aksi sensitif di Gerbang Persetujuan (HITL)", async () => {
    const userMessage =
      "Saya di-PHK PKWTT efisiensi karena perusahaan mengalami kerugian, gaji 6 juta termasuk tunjangan tetap masa kerja 4 tahun. Hitung pesangon. Tolong hitung pesangon saya dan siapkan surat bipartit ke PT Maju Jaya.";
    const assessment = buildConsultationAssessment([], userMessage);

    const result = await runHakkiAgentOrchestrator({
      provider: "mock",
      model: "rule-engine",
      messages: [{ role: "user", content: userMessage }],
      maxOutputTokens: 600,
      assessment,
      lastUserMessage: userMessage,
      userCases: [],
      fallbackGenerateReply: async () => `Estimasi hak Anda sudah dihitung dan draf surat bipartit siap disusun setelah Anda setujui.

[[HAKKU_ACTIONS]]
[
  {"type":"calculate_severance","employmentType":"pkwtt","terminationReason":"efficiency_loss","monthlySalary":6000000,"yearsOfService":4,"monthsOfService":0},
  {"type":"prepare_document","documentType":"bipartite_request","recipientName":"PT Maju Jaya","summary":"Permohonan perundingan bipartit pesangon PHK"}
]
[[/HAKKU_ACTIONS]]`,
    });

    // Prinsip 1 & 3: Task Decomposition & Plan terbentuk
    assert.ok(result.plan.steps.length >= 3);
    assert.ok(result.plan.completedSteps >= 2);
    assert.equal(result.plan.pendingApprovalCount, 1);

    // Prinsip 2: Tool read-only (calculate_severance) dieksekusi langsung
    const calcCard = result.actions.find((a) => a.type === "calculate_severance");
    assert.ok(calcCard, "Kartu kalkulator PP 35/2021 harus dieksekusi otomatis");

    // Prinsip 4: Dokumen hukum ditahan di Human-in-the-Loop Approval Gate
    assert.equal(result.approvalGates.length, 1);
    assert.equal(result.approvalGates[0].toolName, "prepare_legal_document");
    assert.equal(result.approvalGates[0].status, "pending");
    assert.ok(
      result.approvalGates[0].parameters.some((p) => p.value === "PT Maju Jaya")
    );
  });

  it("menahan aksi simpan kasus baru ke DB di gerbang persetujuan manusia", async () => {
    const userMessage = "Tolong simpan kasus PHK saya ke Kasus Saya.";
    const assessment = buildConsultationAssessment([], userMessage);

    const result = await runHakkiAgentOrchestrator({
      provider: "mock",
      model: "rule-engine",
      messages: [{ role: "user", content: userMessage }],
      maxOutputTokens: 600,
      assessment,
      lastUserMessage: userMessage,
      userCases: [],
      fallbackGenerateReply: async () => `Saya siapkan ringkasan perkara Anda. Setujui kartu di bawah untuk menyimpannya ke Kasus Saya.

[[HAKKU_ACTIONS]]
[{"type":"save_case_proposal","title":"Sengketa PHK Efisiensi","summary":"Pekerja di-PHK tanpa pembayaran pesangon sesuai PP 35/2021."}]
[[/HAKKU_ACTIONS]]`,
    });

    assert.equal(result.approvalGates.length, 1);
    assert.equal(result.approvalGates[0].toolName, "create_case_record");
    assert.equal(result.approvalGates[0].status, "pending");
    assert.equal(
      result.plan.steps.some(
        (s) => s.toolName === "create_case_record" && s.status === "awaiting_approval"
      ),
      true
    );
  });

  it("memicu gerbang persetujuan darurat otomatis saat urgensi keselamatan terdeteksi", async () => {
    const userMessage = "Saya sedang mengalami KDRT dan diancam dengan pisau sekarang juga!";
    const assessment = buildConsultationAssessment([], userMessage);

    const result = await runHakkiAgentOrchestrator({
      provider: "mock",
      model: "rule-engine",
      messages: [{ role: "user", content: userMessage }],
      maxOutputTokens: 600,
      assessment,
      lastUserMessage: userMessage,
      userCases: [],
      fallbackGenerateReply: async () =>
        "Prioritaskan keselamatan diri Anda sekarang. Segera hubungi Polri 110 atau SAPA 129.",
    });

    const emergencyGate = result.approvalGates.find(
      (g) => g.toolName === "trigger_emergency_protocol"
    );
    assert.ok(emergencyGate, "Harus ada gerbang persetujuan protokol darurat");
    assert.equal(emergencyGate?.riskLevel, "high");
    assert.equal(emergencyGate?.phone, "110");
  });

  it("TIDAK memicu kartu perangkat atau panel Alur Agen pada sapaan dan konsultasi awal biasa (anti tool-spam)", async () => {
    const userMessage =
      "Saya baru saja diberhentikan sepihak oleh atasan, sebenarnya apa saja hak saya menurut hukum?";
    const assessment = buildConsultationAssessment([], userMessage);

    const result = await runHakkiAgentOrchestrator({
      provider: "mock",
      model: "rule-engine",
      messages: [{ role: "user", content: userMessage }],
      maxOutputTokens: 600,
      assessment,
      lastUserMessage: userMessage,
      userCases: [],
      // Simulasi LLM yang terlalu agresif mencoba menyisipkan kartu perangkat walau tidak diminta
      fallbackGenerateReply: async () => `Secara hukum, PHK sepihak tanpa alasan sah tidak dibenarkan berdasarkan PP No. 35/2021.

[[HAKKU_ACTIONS]]
[
  {"type":"prepare_document","documentType":"bipartite_request"},
  {"type":"find_legal_aid","keyword":"Disnaker"}
]
[[/HAKKU_ACTIONS]]`,
    });

    assert.equal(
      result.actions.length,
      0,
      "Konsultasi awal tanpa permintaan perangkat tidak boleh menampilkan kartu redirect perangkat"
    );
    assert.equal(
      result.approvalGates.length,
      0,
      "Tidak boleh memunculkan gerbang surat jika pengguna belum meminta dibuatkan surat"
    );
    assert.equal(
      result.plan.steps.length,
      0,
      "Panel Alur Agen tidak boleh muncul dengan langkah semu jika tidak ada tool nyata yang dijalankan"
    );
    assert.ok(result.reply.includes("PP No. 35/2021"));
  });

  it("isToolRelevantToUserRequest menyaring pemanggilan tool secara presisi sesuai maksud pengguna", () => {
    const generalMsg = "Halo Hakki, apa itu wanprestasi dalam perjanjian?";
    const generalAssess = buildConsultationAssessment([], generalMsg);
    assert.equal(isToolRelevantToUserRequest("prepare_legal_document", generalMsg, generalAssess), false);
    assert.equal(isToolRelevantToUserRequest("calculate_severance", generalMsg, generalAssess), false);
    assert.equal(isToolRelevantToUserRequest("find_legal_aid", generalMsg, generalAssess), false);
    assert.equal(isToolRelevantToUserRequest("create_case_record", generalMsg, generalAssess), false);
    assert.equal(isToolRelevantToUserRequest("check_deadline", generalMsg, generalAssess), false);

    const explicitDocMsg = "Tolong buatkan surat somasi untuk pemilik kos saya.";
    const docAssess = buildConsultationAssessment([], explicitDocMsg);
    assert.equal(isToolRelevantToUserRequest("prepare_legal_document", explicitDocMsg, docAssess), true);
    assert.equal(isToolRelevantToUserRequest("calculate_severance", explicitDocMsg, docAssess), false);

    const explicitLbhMsg = "Saya butuh bantuan hukum, tolong carikan kontak LBH atau Disnaker.";
    const lbhAssess = buildConsultationAssessment([], explicitLbhMsg);
    assert.equal(isToolRelevantToUserRequest("find_legal_aid", explicitLbhMsg, lbhAssess), true);
  });
});

it("blocks conflicting user facts before either provider or tool execution", async () => {
  const query = "Hitung pesangon PKWTT pensiun, gaji 6 juta tanpa tunjangan, masa kerja 3 tahun";
  for (const [prior, current] of [
    ["Gaji 7 juta", query], ["PKWT", query], ["Masa kerja 2 tahun", query],
    ["Saya resign", query], ["", "Simpan kasus yang tadi"],
    ["Bipartit 2026-01-01", "Hitung tenggat bipartit 2026-02-02"],
    ["Kepada PT Satu", "Buat somasi kepada PT Dua"],
    ["Kasus HK-2026-1234", "Tutup kasus HK-2026-5678"],
  ]) {
    const assessment = buildConsultationAssessment([prior], current);
    const result = await runHakkiAgentOrchestrator({
      provider:"mock", model:"test", messages:[], lastUserMessage:current,
      maxOutputTokens:500, userCases:[], assessment,
      fallbackGenerateReply: async () => assert.fail("unexpected provider call"),
    });
    assert.match(result.reply,/Saya konfirmasi/);
    assert.deepEqual(result.actions,[]);
    assert.deepEqual(result.approvalGates,[]);
  }
  assert.equal(buildConsultationAssessment(["Gaji 7 juta"], "Saya konfirmasi: " + query).needsConfirmation,false);
  assert.equal(buildConsultationAssessment(["Gaji Rp6.000.000"],query).needsConfirmation,false);
});
