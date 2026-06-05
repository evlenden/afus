export type LlamaCppChatMessage = { role: "system" | "user" | "assistant"; content: string };

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function timeoutSignal(timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => clearTimeout(timeout) };
}

function parseTimeoutMs(env: NodeJS.ProcessEnv, fallback = 30000) {
  const raw = env.LLAMA_CPP_TIMEOUT_MS ?? env.LLAMA_SERVER_TIMEOUT_MS;
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export class LlamaCppProvider {
  public baseUrl: string;

  constructor(
    baseUrl = process.env.LLAMA_CPP_BASE_URL ?? process.env.LLAMA_SERVER_URL ?? "http://127.0.0.1:8081",
    public model: string,
    public apiKey = process.env.LLAMA_CPP_API_KEY ?? process.env.LLAMA_SERVER_API_KEY,
    env: NodeJS.ProcessEnv = process.env,
    public timeoutMs = parseTimeoutMs(env)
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
        body: JSON.stringify({ model: this.model, messages, stream: false, temperature, response_format: { type: "json_object" } })
      });
      if (!response.ok) throw new Error(`llama.cpp error ${response.status}`);
      const json: any = await response.json();
      return json.choices?.[0]?.message?.content ?? "";
    } finally {
      timeout.clear();
    }
  }
}
