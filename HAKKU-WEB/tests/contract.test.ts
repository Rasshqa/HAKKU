import { enhanceContractAuditWithAI } from "../src/modules/contract/ai-enhancer";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  analyzeContractClauses,
  SAMPLE_CONTRACTS,
} from "../src/modules/contract/analyzer";

describe("Contract Red-Flag Scanner: Pemeriksa Klausul Kontrak Berbahaya", () => {
  it("harus mendeteksi klausul masa percobaan (probation) dan penahanan ijazah pada kontrak PKWT", () => {
    const samplePkwt = SAMPLE_CONTRACTS.pkwt_labor;
    assert.ok(samplePkwt);

    const result = analyzeContractClauses("pkwt_labor", samplePkwt.text);
    assert.equal(result.contractType, "pkwt_labor");
    assert.equal(result.overallRisk, "high_risk");
    assert.ok(result.highRiskCount >= 2);
    const diploma = result.findings.find(f => f.id === "rule-pkwt-diploma-withholding");
    assert.ok(diploma && diploma.legalBasis.includes("M/5/HK.04.00/IV/2025"));
    assert.match(diploma.explanation, /pengecualian/);
    assert.ok(
      result.findings.some(
        (f) => f.id === "rule-pkwt-probation" && f.severity === "high_risk"
      )
    );
    assert.ok(
      result.findings.some(
        (f) => f.id === "rule-pkwt-diploma-withholding" && f.severity === "high_risk"
      )
    );
  });

  it("harus mendeteksi klausul pemotongan deposit sepihak dan kerusakan struktur pada perjanjian sewa", () => {
    const sampleTenancy = SAMPLE_CONTRACTS.tenancy_lease;
    assert.ok(sampleTenancy);

    const result = analyzeContractClauses("tenancy_lease", sampleTenancy.text);
    assert.ok(result.findings.some((f) => f.id === "rule-tenancy-arbitrary-deposit"));
    assert.ok(result.findings.some((f) => f.id === "rule-tenancy-structural-repair"));
  });

  it("harus mendeteksi akses kontak/galeri ilegal dan klausul eksonerasi pada syarat layanan pinjaman", () => {
    const sampleLoan = SAMPLE_CONTRACTS.loan_service;
    assert.ok(sampleLoan);

    const result = analyzeContractClauses("loan_service", sampleLoan.text);
    assert.ok(result.findings.some((f) => f.id === "rule-loan-contact-scraping"));
    assert.ok(result.findings.some((f) => f.id === "rule-consumer-exoneration"));
  });

  it("harus memberikan status safe apabila teks kontrak bersih dari klausul berbahaya", () => {
    const cleanText =
      "PASAL 1: Para Pihak sepakat melaksanakan perjanjian kerja waktu tertentu selama 12 bulan dengan hak kompensasi penuh sesuai PP No. 35 Tahun 2021 dan didaftarkan dalam program BPJS Ketenagakerjaan serta diselesaikan secara musyawarah untuk mufakat.";
    const result = analyzeContractClauses("pkwt_labor", cleanText);
    assert.equal(result.overallRisk, "safe");
    assert.equal(result.highRiskCount, 0);
    assert.equal(result.warningCount, 0);
  });
});

it("AI findings must quote the submitted contract and cannot invent authority", async t => {
  const text = "Penyewa menyerahkan kunci setiap hari Jumat sebelum jam kerja berakhir.";
  const baseline = analyzeContractClauses("tenancy_lease", text);
  const previous = {...process.env};
  const config = { LLM_PROVIDER:"9router", NINE_ROUTER_API_KEY:"synthetic", NINE_ROUTER_BASE_URL:"https://provider.example.test" };
  Object.assign(process.env, config);
  t.after(() => {
    for (const key of Object.keys(config)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  const item = {
    title:"Penyerahan kunci", clauseExcerpt:text, severity:"warning",
    explanation:"Periksa jadwal pengembalian kunci.", recommendedRevision:"Sepakati waktu bersama.",
    legalBasis:"Pasal 9999",
  };
  let findings = [{...item, clauseExcerpt:"Klausul karangan penyedia"}];
  t.mock.method(globalThis, "fetch", async () => Response.json({
    choices:[{message:{content:JSON.stringify({findings,summaryText:"Pasti sah menurut Pasal 9999"})}}],
  }));
  assert.equal(await enhanceContractAuditWithAI("tenancy_lease", text, baseline), baseline);
  findings = [item, {...item, title:"Pasal 9999"}];
  const result = await enhanceContractAuditWithAI("tenancy_lease", text, baseline);
  assert.equal(result.findings.filter(f => f.id.startsWith("ai_clause_")).length, 1);
  assert.doesNotMatch(JSON.stringify(result), /9999/);
});

it("separates fixed-term compensation, employment waivers and civil negotiations", () => {
  const indefinite = analyzeContractClauses("pkwt_labor","PKWTT dengan masa percobaan tanpa uang kompensasi. Pekerja dilarang mengajukan tuntutan hukum.");
  assert.equal(indefinite.findings.length,1);
  assert.match(indefinite.findings[0].legalBasis,/UU 2\/2004/);
  const fixed = analyzeContractClauses("pkwt_labor","PKWT tanpa uang kompensasi dan denda penalti lima kali gaji.");
  assert.match(JSON.stringify(fixed),/tenaga kerja asing/);
  assert.doesNotMatch(JSON.stringify(fixed),/30 hari|Batal Demi Hukum/);
  const lease = analyzeContractClauses("tenancy_lease","Diselesaikan secara musyawarah.");
  assert.doesNotMatch(JSON.stringify(lease),/UU No. 2 Tahun 2004|Sesuai Regulasi/);
});
