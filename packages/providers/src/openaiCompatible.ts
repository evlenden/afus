import { jsonHeaders, normalizeBaseUrl, throwIfMissingApiKey, timeoutSignal } from "./http.js";
import { ProviderHttpError, type ChatMessage, type ChatProvider } from "./types.js";

export type ApiChatMessage = ChatMessage;

export class OpenAICompatibleProvider implements ChatProvider {
  public baseUrl: string;

  constructor(baseUrl: string, public model: string, public apiKey: string, public maxTokens = 1024, public timeoutMs = 120000) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async isReachable() {
    if (!this.apiKey) return false;
    const { signal, clear } = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/models`, { headers: jsonHeaders(this.apiKey), signal });
      return response.ok;
    } catch {
      return false;
    } finally {
      clear();
    }
  }

  async chat(messages: ChatMessage[], temperature = 0.1) {
    throwIfMissingApiKey(this.apiKey, "OpenAI-compatible");
    const { signal, clear } = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        signal,
        headers: jsonHeaders(this.apiKey),
        body: JSON.stringify({ model: this.model, messages, temperature, max_tokens: this.maxTokens, stream: false, response_format: { type: "json_object" } })
      });
      if (!response.ok) throw new ProviderHttpError("OpenAI-compatible", response.status);
      const json: any = await response.json();
      return json.choices?.[0]?.message?.content ?? "";
    } finally {
      clear();
    }
  }
}

export class AnthropicChatProvider implements ChatProvider {
  public baseUrl: string;

  constructor(baseUrl: string, public model: string, public apiKey: string, public maxTokens = 1024, public timeoutMs = 120000) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async isReachable() {
    if (!this.apiKey) return false;
    const { signal, clear } = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/models`, { headers: { "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" }, signal });
      return response.ok;
    } catch {
      return false;
    } finally {
      clear();
    }
  }

  async chat(messages: ChatMessage[], temperature = 0.1) {
    throwIfMissingApiKey(this.apiKey, "Anthropic");
    const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
    const chatMessages = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({ role: message.role === "assistant" ? "assistant" : "user", content: message.content }));
    const { signal, clear } = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: this.model, max_tokens: this.maxTokens, temperature, ...(system ? { system } : {}), messages: chatMessages })
      });
      if (!response.ok) throw new ProviderHttpError("Anthropic", response.status);
      const json: any = await response.json();
      return json.content?.map((part: any) => (part.type === "text" ? part.text : "")).join("\n") ?? "";
    } finally {
      clear();
    }
  }
}

export class GeminiChatProvider implements ChatProvider {
  public baseUrl: string;

  constructor(baseUrl: string, public model: string, public apiKey: string, public maxTokens = 1024, public timeoutMs = 120000) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async isReachable() {
    if (!this.apiKey) return false;
    const { signal, clear } = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}/models/${encodeURIComponent(this.model)}`, { headers: { "x-goog-api-key": this.apiKey }, signal });
      return response.ok;
    } catch {
      return false;
    } finally {
      clear();
    }
  }

  async chat(messages: ChatMessage[], temperature = 0.1) {
    throwIfMissingApiKey(this.apiKey, "Gemini");
    const systemText = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
    const contents = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({ role: message.role === "assistant" ? "model" : "user", parts: [{ text: message.content }] }));
    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;
    const { signal, clear } = timeoutSignal(this.timeoutMs);
    try {
      const response = await fetch(url, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          generationConfig: { temperature, maxOutputTokens: this.maxTokens, responseMimeType: "application/json" },
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          contents
        })
      });
      if (!response.ok) throw new ProviderHttpError("Gemini", response.status);
      const json: any = await response.json();
      return json.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? "").join("") ?? "";
    } finally {
      clear();
    }
  }
}
