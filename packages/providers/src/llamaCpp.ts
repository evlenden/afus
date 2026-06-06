export type LlamaCppChatMessage = { role: "system" | "user" | "assistant"; content: string };

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function timeoutSignal(timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => clearTimeout(timeout) };
}

function parseTimeoutMs(env: NodeJS.ProcessEnv, fallback = 600000) {
  const raw = env.LLAMA_CPP_TIMEOUT_MS ?? env.LLAMA_SERVER_TIMEOUT_MS;
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseMaxTokens(env: NodeJS.ProcessEnv, fallback = 2048) {
  const raw = env.LLAMA_CPP_MAX_TOKENS ?? env.LLAMA_SERVER_MAX_TOKENS;
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function extractLikelyCompleteAction(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)?.[1]?.trim();
  const candidate = fenced ?? trimmed;
  if (!candidate.includes('"type"')) return undefined;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < candidate.length; index += 1) {
    const char = candidate[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    if (depth === 0 && candidate.slice(0, index + 1).trim().startsWith("{") && /"type"\s*:\s*"(?:tool_call|final_answer)"/.test(candidate.slice(0, index + 1))) {
      const complete = candidate.slice(0, index + 1).trim();
      try {
        JSON.parse(complete);
        return fenced ? `\`\`\`json\n${complete}\n\`\`\`` : complete;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

async function readStreamingContent(response: Response) {
  if (!response.body) {
    const json: any = await response.json();
    return json.choices?.[0]?.message?.content ?? "";
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = done ? "" : (lines.pop() ?? "");

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice("data:".length).trim();
      if (!payload || payload === "[DONE]") continue;
      const json = JSON.parse(payload);
      content += json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content ?? "";
      const completeAction = extractLikelyCompleteAction(content);
      if (completeAction) {
        await reader.cancel();
        return completeAction;
      }
    }

    if (done) break;
  }

  return content;
}

export class LlamaCppProvider {
  public baseUrl: string;

  constructor(
    baseUrl = process.env.LLAMA_CPP_BASE_URL ?? process.env.LLAMA_SERVER_URL ?? "http://127.0.0.1:8081",
    public model: string,
    public apiKey = process.env.LLAMA_CPP_API_KEY ?? process.env.LLAMA_SERVER_API_KEY,
    env: NodeJS.ProcessEnv = process.env,
    public timeoutMs = parseTimeoutMs(env),
    public maxTokens = parseMaxTokens(env)
  ) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  private headers() {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;
    return headers;
  }

  async isReachable() {
    const timeout = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/v1/models`, { headers: this.headers(), signal: timeout.signal });
      return response.ok;
    } catch {
      return false;
    } finally {
      timeout.clear();
    }
  }

  async chat(messages: LlamaCppChatMessage[], temperature = 0.1) {
    const timeout = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        signal: timeout.signal,
        body: JSON.stringify({ model: this.model, messages, stream: true, temperature, max_tokens: this.maxTokens, response_format: { type: "json_object" } })
      });
      if (!response.ok) throw new Error(`llama.cpp error ${response.status}`);
      return await readStreamingContent(response);
    } catch (error) {
      if ((error as Error).name === "AbortError") throw new Error(`llama.cpp request timed out after ${this.timeoutMs}ms`);
      throw error;
    } finally {
      timeout.clear();
    }
  }
}
