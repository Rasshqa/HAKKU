import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  executeAgentIntents,
  extractActionIntentsFromReply,
} from "../src/modules/ai/actions";
import { buildConsultationAssessment } from "../src/modules/ai/consultation";

describe("Agentic Hakki: Action Extraction & Deterministic Execution", () => {
  it("memisahkan teks bersih dan memvalidasi blok [[HAKKU_ACTIONS]]", () => {
    const raw = `Hak pesangon Anda dilindungi PP No. 35/2021.

[[HAKKU_ACTIONS]]
[
  {"type":"calculate_severance","employmentType":"pkwtt","terminationReason":"efficiency_loss","monthlySalary":6000000,"yearsOfService":4,"monthsOfService":0},
  {"type":"prepare_document","documentType":"bipartite_request","recipientName":"PT Maju Jaya"}
]
[[/HAKKU_ACTIONS]]`;

    const { cleanReply, intents } = extractActionIntentsFromReply(raw);
    assert.equal(cleanReply, "Hak pesangon Anda dilindungi PP No. 35/2021.");
    assert.equal(intents.length, 2);
    assert.equal(intents[0].type, "calculate_severance");
    assert.equal(intents[1].type, "prepare_document");
  });

  it("tetap aman jika blok JSON rusak atau terpotong", () => {
    const broken = `Ini jawaban hukum.\n[[HAKKU_ACTIONS]]\n[{"type":"calculate_severance"`;
    const { cleanReply, intents } = extractActionIntentsFromReply(broken);
    assert.equal(cleanReply, "Ini jawaban hukum.");
    assert.equal(intents.length, 0);
  });

  it("menjalankan kalkulator pesangon secara deterministik dan membatasi maks 2 kartu", () => {
    const assessment = buildConsultationAssessment(
      [],
      "Saya di-PHK PKWTT efisiensi karena perusahaan mengalami kerugian, gaji 6 juta termasuk tunjangan tetap masa kerja 4 tahun. Hitung pesangon dan cari rujukan Disnaker."
    );
    const cards = executeAgentIntents(
      [
        {
          type: "calculate_severance",
          employmentType: "pkwtt",
          terminationReason: "efficiency_loss",
          monthlySalary: 6000000,
          yearsOfService: 4,
          monthsOfService: 0,
        },
        {
          type: "prepare_document",
          documentType: "bipartite_request",
          recipientName: "PT Maju",
        },
        {
          type: "find_legal_aid",
          keyword: "Disnaker",
        },
      ],
      {
        assessment,
        lastUserMessage: "Saya di-PHK PKWTT efisiensi karena perusahaan mengalami kerugian, gaji 6 juta termasuk tunjangan tetap masa kerja 4 tahun. Hitung pesangon dan cari rujukan Disnaker.",
      }
    );

    assert.equal(cards.length, 2);
    assert.equal(cards[1].type, "find_legal_aid");
    assert.equal(cards[0].type, "calculate_severance");
    assert.ok(cards[0].webHref === "/kalkulator");
    assert.ok(cards[0].metrics && cards[0].metrics[0].value.includes("Rp"));
  });

  it("memblokir open_case jika kode kasus bukan milik user yang sedang login", () => {
    const assessment = buildConsultationAssessment([], "Cek kasus saya");
    const cards = executeAgentIntents(
      [{ type: "open_case", caseCode: "HK-2026-9999" }],
      {
        assessment,
        lastUserMessage: "Cek kasus HK-2026-9999",
        userCases: [
          {
            caseCode: "HK-2026-1111",
            title: "Kasus Milik Sendiri",
            category: "labor",
            categoryLabel: "Ketenagakerjaan & PHK",
            status: "active",
          },
        ],
      }
    );

    assert.equal(cards.length, 0);
  });
});

it("checks relevance and required evidence before materializing a tool card", () => {
  const lastUserMessage = "Tolong audit bukti transaksi saya";
  const assessment = buildConsultationAssessment([],lastUserMessage);
  const cards = executeAgentIntents([
    {type:"emergency_alert",reason:"Karangan"},
    {type:"find_legal_aid",keyword:"LBH"},
    {type:"open_evidence",focusNote:"Pasal 9999",suggestedItems:["Karangan"]},
  ],{assessment,lastUserMessage});
  assert.deepEqual(cards.map(card=>card.type),["open_evidence"]);
  assert.doesNotMatch(JSON.stringify(cards),/Karangan|9999/);
});
