import Anthropic from "@anthropic-ai/sdk";

export class AnthropicProvider {
  client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  constructor(public model: string) {}

  async ask(packet: unknown) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
    const msg = await this.client.messages.create({
      model: this.model,
      max_tokens: 2048,
      messages: [{ role: "user", content: JSON.stringify(packet, null, 2) }]
    });
    return msg.content.map((part: any) => (part.type === "text" ? part.text : "")).join("\n");
  }
}
