import { afterEach, describe, expect, it, vi } from "vitest";
import { AnthropicChatProvider, GeminiChatProvider, OpenAICompatibleProvider } from "./openaiCompatible.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

describe("OpenAICompatibleProvider", () => {
  it("calls OpenAI-compatible chat completions and returns assistant content", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.openai.test/v1/chat/completions");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({ "content-type": "application/json", authorization: "Bearer sk-test" });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      expect(JSON.parse(String(init?.body))).toEqual({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: "say hi" }],
        temperature: 0.2,
        max_tokens: 1024,
        stream: false,
        response_format: { type: "json_object" }
      });
      return { ok: true, json: async () => ({ choices: [{ message: { content: "hi" } }] }) } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new OpenAICompatibleProvider("https://api.openai.test/v1", "gpt-4o-mini", "sk-test");

    await expect(provider.chat([{ role: "user", content: "say hi" }], 0.2)).resolves.toBe("hi");
  });

  it("normalizes trailing slashes before appending OpenAI-compatible paths", async () => {
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.openai.test/v1/models");
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return { ok: true } as Response;
    }) as unknown as typeof fetch;

    const provider = new OpenAICompatibleProvider("https://api.openai.test/v1/", "gpt-4o-mini", "sk-test");

    await expect(provider.isReachable()).resolves.toBe(true);
  });
});

describe("AnthropicChatProvider", () => {
  it("checks Anthropic models endpoint for reachability", async () => {
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.anthropic.com/v1/models");
      expect(init?.headers).toEqual({ "x-api-key": "anthropic-test", "anthropic-version": "2023-06-01" });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return { ok: true } as Response;
    }) as unknown as typeof fetch;

    const provider = new AnthropicChatProvider("https://api.anthropic.com/v1", "claude-3-5-haiku-latest", "anthropic-test");

    await expect(provider.isReachable()).resolves.toBe(true);
  });

  it("calls Anthropic messages API and returns text content", async () => {
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.anthropic.com/v1/messages");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({
        "content-type": "application/json",
        "x-api-key": "anthropic-test",
        "anthropic-version": "2023-06-01"
      });
      expect(JSON.parse(String(init?.body))).toEqual({
        model: "claude-3-5-haiku-latest",
        max_tokens: 1024,
        temperature: 0.1,
        system: "system prompt",
        messages: [{ role: "user", content: "say hi" }]
      });
      return { ok: true, json: async () => ({ content: [{ type: "text", text: "hi" }] }) } as Response;
    }) as unknown as typeof fetch;

    const provider = new AnthropicChatProvider("https://api.anthropic.com/v1", "claude-3-5-haiku-latest", "anthropic-test");

    await expect(provider.chat([{ role: "system", content: "system prompt" }, { role: "user", content: "say hi" }])).resolves.toBe("hi");
  });
});

describe("GeminiChatProvider", () => {
  it("checks Gemini model endpoint for reachability without putting the key in the URL", async () => {
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite");
      expect(init?.headers).toEqual({ "x-goog-api-key": "gemini-test" });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return { ok: true } as Response;
    }) as unknown as typeof fetch;

    const provider = new GeminiChatProvider("https://generativelanguage.googleapis.com/v1beta", "gemini-2.5-flash-lite", "gemini-test");

    await expect(provider.isReachable()).resolves.toBe(true);
  });

  it("calls Gemini generateContent and returns text content", async () => {
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({ "content-type": "application/json", "x-goog-api-key": "gemini-test" });
      expect(JSON.parse(String(init?.body))).toEqual({
        generationConfig: { temperature: 0.3, maxOutputTokens: 1024, responseMimeType: "application/json" },
        systemInstruction: { parts: [{ text: "system prompt" }] },
        contents: [{ role: "user", parts: [{ text: "say hi" }] }]
      });
      return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "hi" }] } }] }) } as Response;
    }) as unknown as typeof fetch;

    const provider = new GeminiChatProvider("https://generativelanguage.googleapis.com/v1beta", "gemini-2.5-flash-lite", "gemini-test");

    await expect(provider.chat([{ role: "system", content: "system prompt" }, { role: "user", content: "say hi" }], 0.3)).resolves.toBe("hi");
  });
});
