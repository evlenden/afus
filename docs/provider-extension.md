# Provider Extension Guide

Afus providers implement the shared `ChatProvider` interface from `@afus/providers` and are registered in `packages/providers/src/registry.ts`.

## Add a provider

1. Create an implementation class with:

```ts
import type { ChatMessage, ChatProvider } from "./types.js";

export class ExampleProvider implements ChatProvider {
  constructor(private readonly model: string) {}
  async isReachable() {
    return true;
  }
  async chat(messages: ChatMessage[]) {
    return JSON.stringify({ type: "final_answer", message: "ok" });
  }
}
```

2. Add a `ProviderSpec` entry in `registry.ts`:

```ts
{
  id: "example",
  aliases: ["example-ai"],
  label: "Example AI",
  defaultModel: "example-model",
  requiresRemoteOptIn: true,
  envApiKeyNames: ["EXAMPLE_API_KEY"]
}
```

3. Wire the implementation in `packages/agent/src/providerFactory.ts`.

4. Add tests for:
   - registry alias lookup
   - URL/auth validation
   - timeouts on every fetch
   - redacted error messages
   - `allowRemote: true` requirement for hosted providers

## Rules

- Never put credentials in `baseUrl`; use `apiKey`, `apiKeyFile`, or env vars.
- Hosted providers must require explicit remote opt-in.
- All HTTP calls must use `timeoutSignal()`.
- Error messages must redact query strings/fragments and secrets.
- Providers must return model text only; parsing/actions stay in `@afus/agent`.
