import { describe, expect, it } from "vitest";
import { getProviderSpec, listProviderSpecs, normalizeProviderId } from "./registry.js";

describe("provider registry", () => {
  it("normalizes aliases to canonical provider ids", () => {
    expect(normalizeProviderId("llama-cpp")).toBe("llama.cpp");
    expect(normalizeProviderId("openai_compatible")).toBe("openai-compatible");
    expect(normalizeProviderId("claude")).toBe("anthropic");
    expect(normalizeProviderId("google-gemini")).toBe("gemini");
  });

  it("exposes provider metadata needed by config/factory/docs", () => {
    const specs = listProviderSpecs();
    expect(specs.map((spec) => spec.id)).toEqual(["llama.cpp", "ollama", "openai-compatible", "anthropic", "gemini"]);
    expect(getProviderSpec("openai")?.defaultBaseUrl()).toBe("https://api.openai.com/v1");
    expect(getProviderSpec("anthropic")?.apiKeyEnvNames).toContain("ANTHROPIC_API_KEY");
    expect(getProviderSpec("gemini")?.requiresRemoteOptIn).toBe(true);
    expect(getProviderSpec("ollama")?.requiresRemoteOptIn).toBe(false);
  });
});
