import { describe, expect, it } from "vitest";
import { AfusConfigSchema } from "@afus/privacy";
import { LlamaCppProvider, OllamaProvider } from "@afus/providers";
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
});
