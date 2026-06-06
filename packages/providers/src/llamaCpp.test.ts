import { afterEach, describe, expect, it, vi } from "vitest";
import { LlamaCppProvider } from "./llamaCpp.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

describe("LlamaCppProvider", () => {
  it("checks llama-server reachability through the OpenAI-compatible models endpoint", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe("http://127.0.0.1:8081/v1/models");
      return { ok: true } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new LlamaCppProvider(undefined, "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf");

    await expect(provider.isReachable()).resolves.toBe(true);
  });

  it("returns assistant content from llama-server chat completions", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("http://llama.local:8080/v1/chat/completions");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({ "content-type": "application/json" });
      expect(JSON.parse(String(init?.body))).toEqual({
        model: "qwen-coder.gguf",
        messages: [{ role: "user", content: "say hi" }],
        stream: true,
        temperature: 0.2,
        max_tokens: 2048,
        response_format: { type: "json_object" }
      });
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: "hi" } }] })
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf");

    await expect(provider.chat([{ role: "user", content: "say hi" }], 0.2)).resolves.toBe("hi");
  });

  it("normalizes a trailing slash on the llama-server base URL", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe("http://llama.local:8080/v1/models");
      return { ok: true } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new LlamaCppProvider("http://llama.local:8080/", "qwen-coder.gguf");

    await expect(provider.isReachable()).resolves.toBe(true);
  });

  it("uses LLAMA_CPP_TIMEOUT_MS for slow underpowered local servers", () => {
    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf", undefined, { LLAMA_CPP_TIMEOUT_MS: "90000" });

    expect(provider.timeoutMs).toBe(90000);
  });

  it("allows llama.cpp max tokens to be tuned for underpowered servers", () => {
    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf", undefined, { LLAMA_CPP_MAX_TOKENS: "384" });

    expect(provider.maxTokens).toBe(384);
  });

  it("sends bearer auth when llama-server is protected by an API key", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toEqual({ "content-type": "application/json", authorization: "Bearer local-secret" });
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: "authorized" } }] })
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf", "local-secret");

    await expect(provider.chat([{ role: "user", content: "say hi" }], 0.2)).resolves.toBe("authorized");
  });

  it("reads streamed llama-server chat chunks to avoid underpowered-server header timeouts", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"he"}}]}\n'));
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"llo"}}]}\n'));
        controller.enqueue(new TextEncoder().encode("data: [DONE]\n"));
        controller.close();
      }
    });
    globalThis.fetch = vi.fn(async () => ({ ok: true, body: stream } as Response)) as unknown as typeof fetch;

    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf");

    await expect(provider.chat([{ role: "user", content: "say hi" }])).resolves.toBe("hello");
  });

  it("stops streamed reading once a complete JSON action is available", async () => {
    let cancelled = false;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"```json\\n{\\\"type\\\":\\\"final_answer\\\",\\\"message\\\":\\\"done\\\"}\\n```"}}]}\n'));
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":" trailing tokens"}}]}\n'));
      },
      cancel() {
        cancelled = true;
      }
    });
    globalThis.fetch = vi.fn(async () => ({ ok: true, body: stream } as Response)) as unknown as typeof fetch;

    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf");

    await expect(provider.chat([{ role: "user", content: "say hi" }])).resolves.toBe('```json\n{"type":"final_answer","message":"done"}\n```');
    expect(cancelled).toBe(true);
  });

  it("uses abort signals so stalled llama-server requests do not hang indefinitely", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return { ok: true, json: async () => ({ choices: [{ message: { content: "ok" } }] }) } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf");

    await expect(provider.chat([{ role: "user", content: "say hi" }])).resolves.toBe("ok");
  });

  it("uses a default max_tokens of at least 2048 to support full-length coding responses", () => {
    const provider = new LlamaCppProvider("http://llama.local:8080", "qwen-coder.gguf");
    expect(provider.maxTokens).toBeGreaterThanOrEqual(2048);
  });
});
