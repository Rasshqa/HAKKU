import { AIProvider } from "./types";
import { GeminiAIProvider } from "./gemini";
import { MockAIProvider } from "./mock";
import {
  DEFAULT_NINE_ROUTER_BASE_URL,
  DEFAULT_NINE_ROUTER_MODEL,
  normalizeOpenAIBaseUrl,
  OpenAICompatibleAIProvider,
} from "./openai-compatible";

let cachedProvider: AIProvider | null = null;

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export type ActiveAIProviderKind = "9router" | "gemini" | "mock";

export interface ActiveAIConfig {
  provider: ActiveAIProviderKind;
  baseUrl: string;
  apiKey: string;
  modelName: string;
}

export function resolveGeminiModelName(rawModelName?: string): string {
  const cleaned = (rawModelName || process.env.LLM_MODEL_NAME || "").trim();
  if (!cleaned || cleaned === "gemini-3.8-flash") {
    return DEFAULT_GEMINI_MODEL;
  }
  return cleaned;
}

export function resolveNineRouterModelName(rawModelName?: string): string {
  const cleaned = (
    rawModelName ||
    process.env.NINE_ROUTER_MODEL ||
    process.env.LLM_MODEL_NAME ||
    ""
  ).trim();
  if (!cleaned || cleaned === "gemini-3.8-flash") {
    return DEFAULT_NINE_ROUTER_MODEL;
  }
  return cleaned;
}

export function resolveActiveAIConfig(): ActiveAIConfig {
  const providerEnv = (process.env.LLM_PROVIDER || "").toLowerCase().trim();
  const nineRouterBaseUrl = (
    process.env.NINE_ROUTER_BASE_URL ||
    process.env.LLM_BASE_URL ||
    ""
  ).trim();
  const nineRouterApiKey = (
    process.env.NINE_ROUTER_API_KEY ||
    process.env.LLM_API_KEY ||
    ""
  ).trim();
  const geminiApiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.LLM_API_KEY ||
    ""
  ).trim();

  if (providerEnv === "mock") {
    return {
      provider: "mock",
      baseUrl: "",
      apiKey: "",
      modelName: "mock-rules-engine",
    };
  }

  if (
    providerEnv === "9router" ||
    providerEnv === "openai" ||
    providerEnv === "openai-compatible"
  ) {
    return {
      provider: "9router",
      baseUrl: normalizeOpenAIBaseUrl(
        nineRouterBaseUrl || DEFAULT_NINE_ROUTER_BASE_URL
      ),
      apiKey: nineRouterApiKey,
      modelName: resolveNineRouterModelName(),
    };
  }

  if (providerEnv === "gemini") {
    return {
      provider: "gemini",
      baseUrl: "",
      apiKey: geminiApiKey,
      modelName: resolveGeminiModelName(),
    };
  }

  // Auto-detect when LLM_PROVIDER is not explicitly set:
  // Prefer 9router if its base URL or dedicated API key is configured.
  if (Boolean(nineRouterBaseUrl) || Boolean(process.env.NINE_ROUTER_API_KEY?.trim())) {
    return {
      provider: "9router",
      baseUrl: normalizeOpenAIBaseUrl(
        nineRouterBaseUrl || DEFAULT_NINE_ROUTER_BASE_URL
      ),
      apiKey: nineRouterApiKey,
      modelName: resolveNineRouterModelName(),
    };
  }

  if (Boolean(geminiApiKey)) {
    return {
      provider: "gemini",
      baseUrl: "",
      apiKey: geminiApiKey,
      modelName: resolveGeminiModelName(),
    };
  }

  return {
    provider: "mock",
    baseUrl: "",
    apiKey: "",
    modelName: "mock-rules-engine",
  };
}

export function getAIProvider(): AIProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  const config = resolveActiveAIConfig();

  if (config.provider === "9router") {
    cachedProvider = new OpenAICompatibleAIProvider(
      config.baseUrl,
      config.apiKey,
      config.modelName
    );
  } else if (config.provider === "gemini") {
    cachedProvider = new GeminiAIProvider(config.apiKey, config.modelName);
  } else {
    cachedProvider = new MockAIProvider();
  }

  return cachedProvider;
}

export function resetAIProviderCache(): void {
  cachedProvider = null;
}
