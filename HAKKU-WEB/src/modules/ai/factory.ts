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
  geminiFallbackApiKey: string;
  geminiFallbackModelName: string;
}

export function resolveGeminiModelName(rawModelName?: string): string {
  const cleaned = (
    rawModelName ||
    process.env.GEMINI_MODEL_NAME ||
    process.env.LLM_MODEL_NAME ||
    ""
  ).trim();
  if (!cleaned || cleaned === "gemini-3.8-flash" || cleaned === DEFAULT_NINE_ROUTER_MODEL) {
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
  const dedicatedGeminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const fallbackKey = process.env.HAKKU_ALLOW_GEMINI_FALLBACK === "true" ? dedicatedGeminiKey : "";
  const geminiApiKey = (
    dedicatedGeminiKey ||
    process.env.LLM_API_KEY ||
    ""
  ).trim();
  const geminiFallbackModelName = resolveGeminiModelName(
    process.env.GEMINI_MODEL_NAME || DEFAULT_GEMINI_MODEL
  );

  // An invalid provider name must never switch data processing to another account.
  if (providerEnv === "mock" || !["", "gemini", "9router", "openai", "openai-compatible"].includes(providerEnv)) {
    return {
      provider: "mock",
      baseUrl: "",
      apiKey: "",
      modelName: "mock-rules-engine",
      geminiFallbackApiKey: "",
      geminiFallbackModelName,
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
      geminiFallbackApiKey: fallbackKey,
      geminiFallbackModelName,
    };
  }

  if (providerEnv === "gemini") {
    return {
      provider: "gemini",
      baseUrl: "",
      apiKey: geminiApiKey,
      modelName: resolveGeminiModelName(),
      geminiFallbackApiKey: geminiApiKey,
      geminiFallbackModelName,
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
      geminiFallbackApiKey: fallbackKey,
      geminiFallbackModelName,
    };
  }

  if (Boolean(geminiApiKey)) {
    return {
      provider: "gemini",
      baseUrl: "",
      apiKey: geminiApiKey,
      modelName: resolveGeminiModelName(),
      geminiFallbackApiKey: geminiApiKey,
      geminiFallbackModelName,
    };
  }

  return {
    provider: "mock",
    baseUrl: "",
    apiKey: "",
    modelName: "mock-rules-engine",
    geminiFallbackApiKey: "",
    geminiFallbackModelName,
  };
}

export function getAIProvider(): AIProvider {
  if (cachedProvider) {
    return cachedProvider;
  }

  const config = resolveActiveAIConfig();

  if (config.provider === "9router") {
    const secondaryFallback: AIProvider =
      config.geminiFallbackApiKey &&
      config.geminiFallbackApiKey !== "your_api_key_here"
        ? new GeminiAIProvider(
            config.geminiFallbackApiKey,
            config.geminiFallbackModelName
          )
        : new MockAIProvider();

    cachedProvider = new OpenAICompatibleAIProvider(
      config.baseUrl,
      config.apiKey,
      config.modelName,
      secondaryFallback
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
