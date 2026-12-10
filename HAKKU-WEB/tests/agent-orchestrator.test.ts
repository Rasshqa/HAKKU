import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HAKKU_AGENT_TOOLS,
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
      "Saya di-PHK efisiensi, gaji 6 juta masa kerja 4 tahun. Tolong hitung pesangon saya dan siapkan surat bipartit ke PT Maju Jaya.";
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
});
