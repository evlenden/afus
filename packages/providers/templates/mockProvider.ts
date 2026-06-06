import type { ChatMessage, ChatProvider } from "@afus/providers";

export class MockProvider implements ChatProvider {
  constructor(private readonly responses: string[]) {}

  async isReachable() {
    return true;
  }

  async chat(_messages: ChatMessage[]) {
    const response = this.responses.shift();
    if (!response) return JSON.stringify({ type: "final_answer", message: "No scripted response left" });
    return response;
  }
}
