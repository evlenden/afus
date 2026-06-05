import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AfusConfig } from "@afus/privacy";
import { AnthropicChatProvider, GeminiChatProvider, LlamaCppProvider, OllamaProvider, OpenAICompatibleProvider } from "@afus/providers";
import type { LocalProvider } from "./agentLoop.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function providerId(config: AfusConfig) {
  return config.local.provider.toLowerCase();
}

function defaultBaseUrl(config: AfusConfig) {
  if (config.local.baseUrl) return config.local.baseUrl;
  const provider = providerId(config);
  if (["llama.cpp", "llamacpp", "llama-cpp"].includes(provider)) return process.env.LLAMA_CPP_BASE_URL ?? process.env.LLAMA_SERVER_URL ?? "http://127.0.0.1:8081";
  if (provider === "ollama") return process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434";
  if (["openai", "openai-compatible", "openai_compatible"].includes(provider)) return process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  if (["anthropic", "claude"].includes(provider)) return process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com/v1";
  if (["gemini", "google", "google-gemini"].includes(provider)) return process.env.GEMINI_BASE_URL ?? process.env.GOOGLE_GENERATIVE_AI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta";
  return process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434";
}

function normalizedHostname(parsed: URL) {
  return parsed.hostname.replace(/^\[(.*)\]$/, "$1").toLowerCase();
}

function assertLocalProviderUrlAllowed(config: AfusConfig) {
  const rawUrl = defaultBaseUrl(config);
  const parsed = new URL(rawUrl);
  if (parsed.username || parsed.password) throw new Error("local provider URL must not contain embedded credentials; use apiKey or environment variables instead");
  if (!config.local.allowRemote && !LOOPBACK_HOSTS.has(normalizedHostname(parsed))) {
    throw new Error(`refusing remote local provider URL ${redactUrl(rawUrl)}; set local.allowRemote: true only if you accept sending repo context to that endpoint`);
  }
  return rawUrl;
}

function redactUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return "<invalid-url>";
  }
}

function resolveApiKeyFile(filePath: string) {
  return filePath.startsWith("~/") ? path.join(os.homedir(), filePath.slice(2)) : filePath;
}

function localApiKey(config: AfusConfig) {
  if (config.local.apiKey) return config.local.apiKey;
  if (config.local.apiKeyFile) {
    try {
      return fs.readFileSync(resolveApiKeyFile(config.local.apiKeyFile), "utf8").trim();
    } catch (error) {
      throw new Error(`could not read local provider apiKeyFile ${config.local.apiKeyFile}: ${(error as Error).message}`);
    }
  }
  const provider = providerId(config);
  if (["llama.cpp", "llamacpp", "llama-cpp"].includes(provider)) return process.env.LLAMA_CPP_API_KEY ?? process.env.LLAMA_SERVER_API_KEY;
  if (["openai", "openai-compatible", "openai_compatible"].includes(provider)) return process.env.OPENAI_API_KEY;
  if (["anthropic", "claude"].includes(provider)) return process.env.ANTHROPIC_API_KEY;
  if (["gemini", "google", "google-gemini"].includes(provider)) return process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  return undefined;
}

export function createLocalProvider(config: AfusConfig): LocalProvider {
  const baseUrl = assertLocalProviderUrlAllowed(config);
  const provider = providerId(config);
  switch (provider) {
    case "llama.cpp":
    case "llamacpp":
    case "llama-cpp":
      return new LlamaCppProvider(baseUrl, config.local.model, localApiKey(config));
    case "ollama":
      return new OllamaProvider(baseUrl, config.local.model);
    case "openai":
    case "openai-compatible":
    case "openai_compatible":
      return new OpenAICompatibleProvider(baseUrl, config.local.model, localApiKey(config) ?? "", config.local.maxTokens);
    case "anthropic":
    case "claude":
      return new AnthropicChatProvider(baseUrl, config.local.model, localApiKey(config) ?? "", config.local.maxTokens);
    case "gemini":
    case "google":
    case "google-gemini":
      return new GeminiChatProvider(baseUrl, config.local.model, localApiKey(config) ?? "", config.local.maxTokens);
    default:
      throw new Error(`Unsupported local provider: ${config.local.provider}`);
  }
}

export function localProviderUnavailableMessage(config: AfusConfig) {
  const provider = providerId(config);
  switch (provider) {
    case "llama.cpp":
    case "llamacpp":
    case "llama-cpp":
      return `llama.cpp is not reachable at ${redactUrl(defaultBaseUrl(config))}. Start llama-server or run afus doctor for setup details.`;
    case "ollama":
      return `Ollama is not reachable at ${redactUrl(defaultBaseUrl(config))}. Run afus doctor for setup details.`;
    case "openai":
    case "openai-compatible":
    case "openai_compatible":
      return `OpenAI-compatible provider is not reachable at ${redactUrl(defaultBaseUrl(config))}. Check local.apiKeyFile/local.apiKey and allowRemote.`;
    case "anthropic":
    case "claude":
      return "Anthropic provider is not reachable. Check local.apiKeyFile/local.apiKey and allowRemote.";
    case "gemini":
    case "google":
    case "google-gemini":
      return "Gemini provider is not reachable. Check local.apiKeyFile/local.apiKey and allowRemote.";
    default:
      return `Local provider ${config.local.provider} is not reachable. Run afus doctor for setup details.`;
  }
}
