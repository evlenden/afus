export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = { role: ChatRole; content: string };

export interface ChatProvider {
  isReachable(): Promise<boolean>;
  chat(messages: ChatMessage[], temperature?: number): Promise<string>;
}

export class ProviderHttpError extends Error {
  constructor(public provider: string, public status: number) {
    super(`${provider} error ${status}`);
    this.name = "ProviderHttpError";
  }
}
