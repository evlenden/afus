# Contributing to Afus

Thanks for helping build Afus.

## Development loop

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

## Required standards

- Follow TDD for behavior changes: write the failing test first, then implement.
- Do not hardcode API keys or credentials.
- Do not add provider URLs that embed credentials.
- Any feature that can send repo/task context remotely must require explicit user opt-in and review.
- Any filesystem read/write must stay inside the project boundary after resolving real paths.
- Any command execution change needs tests for denial, approval, timeout, and output bounds.

## Adding a model provider

Use `packages/providers/src/registry.ts` as the extension point:

1. Implement the provider against `ChatProvider`.
2. Add a `ProviderSpec` entry with aliases, default base URL, auth env names, and remote opt-in metadata.
3. Add mocked request/response tests.
4. Update docs with a secret-safe `apiKeyFile` example.

## Pull request checklist

- [ ] Tests added or updated
- [ ] `pnpm test` passes
- [ ] `pnpm typecheck` passes
- [ ] `pnpm lint` passes
- [ ] `pnpm build` passes
- [ ] Privacy/security implications documented
