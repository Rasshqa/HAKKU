import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { MockAIProvider } from "../src/modules/ai/mock";
import { GeminiAIProvider } from "../src/modules/ai/gemini";
import {
  DEFAULT_NINE_ROUTER_BASE_URL,
  DEFAULT_NINE_ROUTER_MODEL,
  extractJsonFromLlmOutput,
  normalizeOpenAIBaseUrl,
  OpenAICompatibleAIProvider,
} from "../src/modules/ai/openai-compatible";
import {
  getAIProvider,
  resetAIProviderCache,
  resolveActiveAIConfig,
} from "../src/modules/ai/factory";
import { IntakeRequestSchema, IntakeAnalysisResultSchema } from "../src/modules/ai/types";

describe("AI Engine: Validation & Provider Abstraction", () => {
  beforeEach(() => {
    resetAIProviderCache();
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_BASE_URL;
    delete process.env.LLM_MODEL_NAME;
    delete process.env.GEMINI_API_KEY;
    delete process.env.NINE_ROUTER_API_KEY;
    delete process.env.NINE_ROUTER_BASE_URL;
    delete process.env.NINE_ROUTER_MODEL;
  });

  it("IntakeRequestSchema harus menolak input cerita kosong atau terlalu pendek", () => {
    const invalidShort = { story: "halo" };
    const resultShort = IntakeRequestSchema.safeParse(invalidShort);
    assert.equal(resultShort.success, false);

    const valid = { story: "Gaji saya sudah 3 bulan belum dibayarkan oleh perusahaan." };
    const resultValid = IntakeRequestSchema.safeParse(valid);
    assert.equal(resultValid.success, true);
  });

  it("MockAIProvider harus menghasilkan output yang 100% valid sesuai skema Zod", async () => {
    const provider = new MockAIProvider();
    const result = await provider.analyzeIntake(
      "Saya ditipu saat belanja online barang elektronik dan penjual kabur."
    );

    assert.equal(result.category, "consumer_digital");
    assert.equal(result.urgencyLevel, "normal");
    assert.ok(result.suggestedQuestions.length >= 2);

    const schemaValidation = IntakeAnalysisResultSchema.safeParse(result);
    assert.equal(schemaValidation.success, true);
  });

  it("GeminiAIProvider harus melakukan fallback aman ke rule engine bila API Key tidak valid", async () => {
    const gemini = new GeminiAIProvider("your_api_key_here", "gemini-2.0-flash");
    const result = await gemini.analyzeIntake(
      "Uang sewa kamar kos saya tidak dikembalikan padahal kunci sudah diserahkan."
    );

    assert.equal(result.category, "tenancy_contract");
    assert.ok(result.suggestedQuestions.length >= 2);
  });

  it("OpenAICompatibleAIProvider (9router) harus fallback aman bila API Key kosong", async () => {
    const nineRouter = new OpenAICompatibleAIProvider(
      DEFAULT_NINE_ROUTER_BASE_URL,
      "your_api_key_here",
      DEFAULT_NINE_ROUTER_MODEL
    );
    const result = await nineRouter.analyzeIntake(
      "Saya di-PHK sepihak tanpa pesangon setelah bekerja 3 tahun."
    );

    assert.equal(result.category, "labor");
    assert.ok(result.suggestedQuestions.length >= 2);
  });

  it("normalizeOpenAIBaseUrl dan extractJsonFromLlmOutput harus memproses URL & fenced JSON dengan benar", () => {
    assert.equal(
      normalizeOpenAIBaseUrl("https://ai.hakku.biz.id/"),
      "https://ai.hakku.biz.id/v1"
    );
    assert.equal(
      normalizeOpenAIBaseUrl("https://ai.hakku.biz.id/v1/chat/completions"),
      "https://ai.hakku.biz.id/v1"
    );
    assert.equal(
      extractJsonFromLlmOutput("```json\n{\"category\":\"labor\"}\n```"),
      '{"category":"labor"}'
    );
  });

  it("Factory harus memilih Mock, Gemini, atau 9router (Eris-Kiro) sesuai konfigurasi env", () => {
    process.env.LLM_PROVIDER = "mock";
    const defaultProvider = getAIProvider();
    assert.equal(defaultProvider.name, "mock-rules-engine");

    resetAIProviderCache();
    process.env.LLM_PROVIDER = "gemini";
    process.env.LLM_API_KEY = "test_key_123";
    const geminiProvider = getAIProvider();
    assert.equal(geminiProvider.name, "google-gemini");

    resetAIProviderCache();
    process.env.LLM_PROVIDER = "9router";
    process.env.LLM_API_KEY = "sk-9router-test";
    process.env.GEMINI_API_KEY = "AIza-fallback-test";
    delete process.env.HAKKU_ALLOW_GEMINI_FALLBACK;
    assert.equal(resolveActiveAIConfig().geminiFallbackApiKey, "");
    process.env.HAKKU_ALLOW_GEMINI_FALLBACK = "true";
    const nineRouterProvider = getAIProvider();
    const nineRouterCfg = resolveActiveAIConfig();
    assert.equal(nineRouterProvider.name, "9router");
    assert.equal(nineRouterCfg.baseUrl, "https://ai.hakku.biz.id/v1");
    assert.equal(nineRouterCfg.modelName, "Eris-Kiro");
    assert.equal(nineRouterCfg.geminiFallbackApiKey, "AIza-fallback-test");
    delete process.env.HAKKU_ALLOW_GEMINI_FALLBACK;
    assert.equal(nineRouterCfg.geminiFallbackModelName, "gemini-2.5-flash");
  });
});

it("does not silently forward data to another provider after a configuration typo", t => {
  const original = process.env;
  process.env = {...original,LLM_PROVIDER:"gemni",GEMINI_API_KEY:"demo",NINE_ROUTER_API_KEY:"demo"};
  t.after(()=>{process.env = original;});
  assert.equal(resolveActiveAIConfig().provider,"mock");
  assert.equal(resolveActiveAIConfig().geminiFallbackApiKey,"");
});
