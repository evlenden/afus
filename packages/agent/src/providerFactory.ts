import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AfusConfig } from "@afus/privacy";
import { getProviderSpec } from "@afus/providers";
import type { LocalProvider } from "./agentLoop.js";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const ALLOWED_PROVIDER_PROTOCOLS = new Set(["http:", "https:"]);

function providerSpec(config: AfusConfig) {
  const spec = getProviderSpec(config.local.provider);
  if (!spec) throw new Error(`Unsupported local provider: ${config.local.provider}`);
  return spec;
}

function defaultBaseUrl(config: AfusConfig) {
  return config.local.baseUrl ?? providerSpec(config).defaultBaseUrl();
}

function normalizedHostname(parsed: URL) {
  return parsed.hostname.replace(/^\[(.*)\]$/, "$1").toLowerCase();
}

function assertLocalProviderUrlAllowed(config: AfusConfig) {
  const rawUrl = defaultBaseUrl(config);
  const spec = providerSpec(config);
  const parsed = new URL(rawUrl);
  if (!ALLOWED_PROVIDER_PROTOCOLS.has(parsed.protocol)) throw new Error("local provider URL must use http or https");
  if (parsed.username || parsed.password) throw new Error("local provider URL must not contain embedded credentials; use apiKey or environment variables instead");
  if (spec.requiresRemoteOptIn && !config.local.allowRemote) {
    throw new Error(`provider ${spec.id} requires local.allowRemote: true because repo context may leave this machine`);
  }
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
  for (const envName of providerSpec(config).apiKeyEnvNames) {
    const value = process.env[envName];
    if (value) return value;
  }
  return undefined;
}

export function createLocalProvider(config: AfusConfig): LocalProvider {
  const spec = providerSpec(config);
  const baseUrl = assertLocalProviderUrlAllowed(config);
  return spec.create({ baseUrl, model: config.local.model, apiKey: localApiKey(config), maxTokens: config.local.maxTokens }) as LocalProvider;
}

export function localProviderUnavailableMessage(config: AfusConfig) {
  const spec = providerSpec(config);
  return spec.unavailableMessage(redactUrl(defaultBaseUrl(config)));
}
