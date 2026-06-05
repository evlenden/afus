import type { ChatMessage, ChatProvider } from "./types.js";

export class OllamaProvider implements ChatProvider {
  constructor(public baseUrl = process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434", public model: string) {}

  async isReachable() {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      return response.ok;
    } catch {
      return false;
    }
  }

  async chat(messages: ChatMessage[], temperature = 0.1) {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: this.model, messages, stream: false, options: { temperature } })
    });
    if (!response.ok) throw new Error(`Ollama error ${response.status}`);
    const json: any = await response.json();
    return json.message?.content ?? "";
  }
}
