import { AIProvider } from "./types";
import { GeminiAIProvider } from "./gemini";
import { MockAIProvider } from "./mock";

let cachedProvider: AIProvider | null = null;

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export function resolveGeminiModelName(rawModelName?: string): string {
  const cleaned = (rawModelName || process.env.LLM_MODEL_NAME || "").trim();
  if (!cleaned || cleaned === "gemini-3.8-flash") {
    return DEFAULT_GEMINI_MODEL;
  }
  return cleaned;
}

export function getAIProvider(): AIProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.LLM_API_KEY || "").trim();
  const providerEnv = (process.env.LLM_PROVIDER || "").toLowerCase().trim();
  const modelName = resolveGeminiModelName();

  if (providerEnv === "mock") {
    cachedProvider = new MockAIProvider();
  } else if (providerEnv === "gemini" || Boolean(apiKey)) {
    cachedProvider = new GeminiAIProvider(apiKey, modelName);
  } else {
    cachedProvider = new MockAIProvider();
  }

  return cachedProvider;
}

export function resetAIProviderCache(): void {
  cachedProvider = null;
}
