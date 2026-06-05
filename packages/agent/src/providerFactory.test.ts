import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AfusConfigSchema } from "@afus/privacy";
import { AnthropicChatProvider, GeminiChatProvider, LlamaCppProvider, OllamaProvider, OpenAICompatibleProvider } from "@afus/providers";
import { createLocalProvider, localProviderUnavailableMessage } from "./providerFactory.js";

describe("createLocalProvider", () => {
  it("creates a llama.cpp provider when local.provider is llama.cpp", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "http://127.0.0.1:8081", apiKey: "secret", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(createLocalProvider(config)).toBeInstanceOf(LlamaCppProvider);
    expect(localProviderUnavailableMessage(config)).toContain("llama.cpp is not reachable");
  });

  it("keeps Ollama as a supported provider for existing configs", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "ollama", model: "qwen2.5-coder:7b", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(createLocalProvider(config)).toBeInstanceOf(OllamaProvider);
    expect(localProviderUnavailableMessage(config)).toContain("Ollama is not reachable");
  });

  it("reads llama.cpp API keys from apiKeyFile without storing the secret in config", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "afus-key-"));
    const keyPath = path.join(dir, "llama.key");
    fs.writeFileSync(keyPath, "file-secret\n");
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "http://127.0.0.1:8081", apiKeyFile: keyPath, temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    const provider = createLocalProvider(config) as LlamaCppProvider;
    expect(provider.apiKey).toBe("file-secret");
  });

  it("rejects remote local-provider URLs unless explicitly allowed", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "https://llm.example.com:8081", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(() => createLocalProvider(config)).toThrow("refusing remote local provider URL");
  });

  it("allows remote local-provider URLs when allowRemote is true", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "https://llm.example.com:8081", allowRemote: true, temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(createLocalProvider(config)).toBeInstanceOf(LlamaCppProvider);
  });

  it("rejects 0.0.0.0 as a local provider destination unless remote URLs are allowed", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "http://0.0.0.0:8081", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(() => createLocalProvider(config)).toThrow("refusing remote local provider URL");
  });

  it("accepts IPv6 loopback provider URLs", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "http://[::1]:8081", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(createLocalProvider(config)).toBeInstanceOf(LlamaCppProvider);
  });

  it("creates an OpenAI-compatible API provider when remote use is explicitly allowed", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "openai-compatible", model: "qwen/qwen-2.5-coder-7b-instruct", baseUrl: "https://openrouter.ai/api/v1", apiKey: "remote-key", allowRemote: true, temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(createLocalProvider(config)).toBeInstanceOf(OpenAICompatibleProvider);
  });

  it("creates Anthropic and Gemini API providers with explicit remote opt-in", () => {
    const base = {
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" as const },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" as const }, edit: { default: "ask" as const }, bash: { default: "ask" as const, allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    };
    const anthropic = AfusConfigSchema.parse({ ...base, local: { provider: "anthropic", model: "claude-3-5-haiku-latest", apiKey: "remote-key", allowRemote: true, temperature: 0.1, maxTokens: 512 } });
    const gemini = AfusConfigSchema.parse({ ...base, local: { provider: "gemini", model: "gemini-2.5-flash-lite", apiKey: "remote-key", allowRemote: true, temperature: 0.1 } });

    const anthropicProvider = createLocalProvider(anthropic) as AnthropicChatProvider;
    expect(anthropicProvider).toBeInstanceOf(AnthropicChatProvider);
    expect(anthropicProvider.maxTokens).toBe(512);
    expect(createLocalProvider(gemini)).toBeInstanceOf(GeminiChatProvider);
  });

  it("refuses hosted API providers unless allowRemote is true", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "openai", model: "gpt-4o-mini", apiKey: "remote-key", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(() => createLocalProvider(config)).toThrow("provider openai-compatible requires local.allowRemote: true");
  });

  it("rejects unsupported provider URL protocols", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "openai-compatible", model: "gpt-4o-mini", baseUrl: "ftp://api.example.com/v1", apiKey: "remote-key", allowRemote: true, temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(() => createLocalProvider(config)).toThrow("local provider URL must use http or https");
  });

  it("refuses hosted API providers on loopback unless allowRemote explicitly documents the remote-service risk", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "anthropic", model: "claude-3-5-haiku-latest", baseUrl: "http://127.0.0.1:8787/v1", apiKey: "remote-key", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(() => createLocalProvider(config)).toThrow("provider anthropic requires local.allowRemote: true");
  });

  it("redacts query strings from remote provider errors", () => {
    const config = AfusConfigSchema.parse({
      local: { provider: "llama.cpp", model: "gpt-4o-mini", baseUrl: "https://api.example.com/v1?key=secret-token", apiKey: "remote-key", temperature: 0.1 },
      cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
      privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
      permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
      context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
    });

    expect(() => createLocalProvider(config)).toThrow("https://api.example.com/v1");
    expect(() => createLocalProvider(config)).not.toThrow("secret-token");
  });
});
