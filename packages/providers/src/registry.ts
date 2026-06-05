import { AnthropicChatProvider, GeminiChatProvider, OpenAICompatibleProvider } from "./openaiCompatible.js";
import { LlamaCppProvider } from "./llamaCpp.js";
import { OllamaProvider } from "./ollama.js";
import type { ChatProvider } from "./types.js";

export type ProviderId = "llama.cpp" | "ollama" | "openai-compatible" | "anthropic" | "gemini";

export type ProviderRuntimeConfig = {
  baseUrl: string;
  model: string;
  apiKey?: string;
  maxTokens?: number;
};

export type ProviderSpec = {
  id: ProviderId;
  aliases: string[];
  defaultBaseUrl: () => string;
  apiKeyEnvNames: string[];
  requiresRemoteOptIn: boolean;
  unavailableMessage: (baseUrl: string) => string;
  create: (config: ProviderRuntimeConfig) => ChatProvider;
};

const specs: ProviderSpec[] = [
  {
    id: "llama.cpp",
    aliases: ["llamacpp", "llama-cpp"],
    defaultBaseUrl: () => process.env.LLAMA_CPP_BASE_URL ?? process.env.LLAMA_SERVER_URL ?? "http://127.0.0.1:8081",
    apiKeyEnvNames: ["LLAMA_CPP_API_KEY", "LLAMA_SERVER_API_KEY"],
    requiresRemoteOptIn: false,
    unavailableMessage: (baseUrl) => `llama.cpp is not reachable at ${baseUrl}. Start llama-server or run afus doctor for setup details.`,
    create: ({ baseUrl, model, apiKey }) => new LlamaCppProvider(baseUrl, model, apiKey)
  },
  {
    id: "ollama",
    aliases: [],
    defaultBaseUrl: () => process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434",
    apiKeyEnvNames: [],
    requiresRemoteOptIn: false,
    unavailableMessage: (baseUrl) => `Ollama is not reachable at ${baseUrl}. Run afus doctor for setup details.`,
    create: ({ baseUrl, model }) => new OllamaProvider(baseUrl, model)
  },
  {
    id: "openai-compatible",
    aliases: ["openai", "openai_compatible"],
    defaultBaseUrl: () => process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
    apiKeyEnvNames: ["OPENAI_API_KEY"],
    requiresRemoteOptIn: true,
    unavailableMessage: (baseUrl) => `OpenAI-compatible provider is not reachable at ${baseUrl}. Check local.apiKeyFile/local.apiKey and allowRemote.`,
    create: ({ baseUrl, model, apiKey = "", maxTokens }) => new OpenAICompatibleProvider(baseUrl, model, apiKey, maxTokens)
  },
  {
    id: "anthropic",
    aliases: ["claude"],
    defaultBaseUrl: () => process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com/v1",
    apiKeyEnvNames: ["ANTHROPIC_API_KEY"],
    requiresRemoteOptIn: true,
    unavailableMessage: () => "Anthropic provider is not reachable. Check local.apiKeyFile/local.apiKey and allowRemote.",
    create: ({ baseUrl, model, apiKey = "", maxTokens }) => new AnthropicChatProvider(baseUrl, model, apiKey, maxTokens)
  },
  {
    id: "gemini",
    aliases: ["google", "google-gemini"],
    defaultBaseUrl: () => process.env.GEMINI_BASE_URL ?? process.env.GOOGLE_GENERATIVE_AI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta",
    apiKeyEnvNames: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    requiresRemoteOptIn: true,
    unavailableMessage: () => "Gemini provider is not reachable. Check local.apiKeyFile/local.apiKey and allowRemote.",
    create: ({ baseUrl, model, apiKey = "", maxTokens }) => new GeminiChatProvider(baseUrl, model, apiKey, maxTokens)
  }
];

export function listProviderSpecs() {
  return [...specs];
}

export function normalizeProviderId(rawProvider: string) {
  const provider = rawProvider.toLowerCase();
  return specs.find((spec) => spec.id === provider || spec.aliases.includes(provider))?.id;
}

export function getProviderSpec(rawProvider: string) {
  const provider = rawProvider.toLowerCase();
  return specs.find((spec) => spec.id === provider || spec.aliases.includes(provider));
}
