import type { AfusConfig } from "@afus/privacy";
import { LlamaCppProvider, OllamaProvider } from "@afus/providers";
import type { LocalProvider } from "./agentLoop.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function defaultBaseUrl(config: AfusConfig) {
  if (config.local.baseUrl) return config.local.baseUrl;
  if (["llama.cpp", "llamacpp", "llama-cpp"].includes(config.local.provider)) return process.env.LLAMA_CPP_BASE_URL ?? process.env.LLAMA_SERVER_URL ?? "http://127.0.0.1:8081";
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
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return "<invalid-url>";
  }
}

export function createLocalProvider(config: AfusConfig): LocalProvider {
  const baseUrl = assertLocalProviderUrlAllowed(config);
  switch (config.local.provider) {
    case "llama.cpp":
    case "llamacpp":
    case "llama-cpp":
      return new LlamaCppProvider(baseUrl, config.local.model, config.local.apiKey);
    case "ollama":
      return new OllamaProvider(baseUrl, config.local.model);
    default:
      throw new Error(`Unsupported local provider: ${config.local.provider}`);
  }
}

export function localProviderUnavailableMessage(config: AfusConfig) {
  switch (config.local.provider) {
    case "llama.cpp":
    case "llamacpp":
    case "llama-cpp":
      return `llama.cpp is not reachable at ${redactUrl(defaultBaseUrl(config))}. Start llama-server or run afus doctor for setup details.`;
    case "ollama":
      return `Ollama is not reachable at ${redactUrl(defaultBaseUrl(config))}. Run afus doctor for setup details.`;
    default:
      return `Local provider ${config.local.provider} is not reachable. Run afus doctor for setup details.`;
  }
}
