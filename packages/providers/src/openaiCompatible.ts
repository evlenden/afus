export type ApiChatMessage = { role: "system" | "user" | "assistant"; content: string };

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function providerHeaders(apiKey: string) {
  return { "content-type": "application/json", authorization: `Bearer ${apiKey}` };
}

function throwIfMissingApiKey(apiKey: string, provider: string) {
  if (!apiKey) throw new Error(`${provider} API key is required; set local.apiKeyFile or local.apiKey`);
}

export class OpenAICompatibleProvider {
  public baseUrl: string;

  constructor(baseUrl: string, public model: string, public apiKey: string, public maxTokens = 1024) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async isReachable() {
    if (!this.apiKey) return false;
    try {
      const response = await fetch(`${this.baseUrl}/models`, { headers: providerHeaders(this.apiKey) });
      return response.ok;
    } catch {
      return false;
    }
  }

  async chat(messages: ApiChatMessage[], temperature = 0.1) {
    throwIfMissingApiKey(this.apiKey, "OpenAI-compatible");
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: providerHeaders(this.apiKey),
      body: JSON.stringify({ model: this.model, messages, temperature, max_tokens: this.maxTokens, stream: false, response_format: { type: "json_object" } })
    });
    if (!response.ok) throw new Error(`OpenAI-compatible error ${response.status}`);
    const json: any = await response.json();
    return json.choices?.[0]?.message?.content ?? "";
  }
}

export class AnthropicChatProvider {
  public baseUrl: string;

  constructor(baseUrl: string, public model: string, public apiKey: string, public maxTokens = 1024) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async isReachable() {
    if (!this.apiKey) return false;
    try {
      const response = await fetch(`${this.baseUrl}/models`, { headers: { "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" } });
      return response.ok;
    } catch {
      return false;
    }
  }

  async chat(messages: ApiChatMessage[], temperature = 0.1) {
    throwIfMissingApiKey(this.apiKey, "Anthropic");
    const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
    const chatMessages = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({ role: message.role === "assistant" ? "assistant" : "user", content: message.content }));
    const response = await fetch(`${this.baseUrl}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: this.model, max_tokens: this.maxTokens, temperature, ...(system ? { system } : {}), messages: chatMessages })
    });
    if (!response.ok) throw new Error(`Anthropic error ${response.status}`);
    const json: any = await response.json();
    return json.content?.map((part: any) => (part.type === "text" ? part.text : "")).join("\n") ?? "";
  }
}

export class GeminiChatProvider {
  public baseUrl: string;

  constructor(baseUrl: string, public model: string, public apiKey: string, public maxTokens = 1024) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async isReachable() {
    if (!this.apiKey) return false;
    try {
      const response = await fetch(`${this.baseUrl}/models/${encodeURIComponent(this.model)}`, { headers: { "x-goog-api-key": this.apiKey } });
      return response.ok;
    } catch {
      return false;
    }
  }

  async chat(messages: ApiChatMessage[], temperature = 0.1) {
    throwIfMissingApiKey(this.apiKey, "Gemini");
    const systemText = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
    const contents = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({ role: message.role === "assistant" ? "model" : "user", parts: [{ text: message.content }] }));
    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify({
        generationConfig: { temperature, maxOutputTokens: this.maxTokens, responseMimeType: "application/json" },
        ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
        contents
      })
    });
    if (!response.ok) throw new Error(`Gemini error ${response.status}`);
    const json: any = await response.json();
    return json.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? "").join("") ?? "";
  }
}
