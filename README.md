# Afus

Afus ("hand" in Kabyle/Amazigh) is a local-first CLI coding agent with privacy-reviewed cloud escalation.

## MVP goals

- Local model via llama.cpp by default, tuned for underpowered VPS deployments.
- Optional hosted API providers for flexible testing: OpenAI-compatible APIs, OpenAI, Anthropic, and Gemini.
- Repo inspection, search, diffs, safe patching, and approved command execution.
- No silent cloud fallback.
- Minimal cloud packets reviewed by the user before sending.
- SQLite audit trail for cloud escalation metadata.

## Quickstart

```bash
pnpm install
pnpm build
./scripts/install-local.sh --dry-run ~/.local/bin/afus  # preview global wrapper path without writing
./scripts/install-local.sh           # installs /usr/local/bin/afus
# If replacing an existing Afus shim: ./scripts/install-local.sh --force
# If /usr/local/bin is not writable: ./scripts/install-local.sh ~/.local/bin/afus
afus --help
llama-server -m /opt/models/qwen2.5-coder-3b/Qwen2.5-Coder-3B-Instruct-Q5_K_M.gguf -c 4096 --host 127.0.0.1 --port 8081
# If llama-server was started with --api-key/--api-key-file, export LLAMA_CPP_API_KEY before running Afus.
afus init
afus doctor
afus run "fix the failing auth test"
# Optional product smoke:
afus acceptance suite
```

## Hosted API provider testing

Afus can use a hosted API as the `local` provider for testing or when the current machine is too slow. Because repo/task context leaves the machine, remote endpoints require an explicit opt-in:

```yaml
local:
  provider: openai-compatible
  baseUrl: https://openrouter.ai/api/v1
  model: qwen/qwen-2.5-coder-7b-instruct
  apiKeyFile: /root/.openrouter-key
  allowRemote: true
  temperature: 0.1
  maxTokens: 1024
```

Supported provider values:

- `llama.cpp`, `llamacpp`, `llama-cpp` — local OpenAI-compatible llama-server.
- `ollama` — local Ollama.
- `openai-compatible` / `openai` — OpenAI-style `/chat/completions` APIs such as OpenAI, OpenRouter, Together, Fireworks, and similar providers.
- `anthropic` / `claude` — Anthropic Messages API, e.g. small Haiku models.
- `gemini` / `google` / `google-gemini` — Google Gemini `generateContent`, e.g. Gemini Flash/Flash Lite.

Prefer `apiKeyFile` over `apiKey` so secrets are not stored in `.afus.yml`.

## Adding another provider

Provider metadata is centralized in `packages/providers/src/registry.ts`; see `docs/provider-extension.md` and `packages/providers/templates/mockProvider.ts` for the contributor guide and mock template. To add a provider:

1. Implement the `ChatProvider` contract from `packages/providers/src/types.ts`.
2. Register one `ProviderSpec` with canonical id, aliases, default base URL, API-key env vars, remote opt-in behavior, and constructor.
3. Add request-shape tests plus provider-factory tests. Remote providers must require `allowRemote: true` and must never put secrets in URLs or errors.

Generated per-repo files:

- `.afus.yml` — provider, privacy, permission, and context settings.
- `.afusignore` — files never included in cloud packets.
- `.afus/sessions/*.json` — local session transcripts; obvious secrets are redacted before persistence and files are written with private permissions.
- `.afus/audit.sqlite` — cloud packet metadata/audit rows.

Security notes:

- **Command filtering is defense-in-depth, not an OS sandbox.** Afus gates shell commands through configurable allow/deny lists and approval prompts. Approved commands still execute on the host with the same OS privileges as the `afus` process — there is no container, seccomp, chroot, or process-isolation boundary. For higher-assurance workloads, run Afus inside a container or VM. See `docs/limitations.md` for details.
- Cloud packet summary previews are compact; send flows must show the full redacted packet review before approval.
- Filesystem reads/search/list/packet snippets refuse symlink escapes outside the repository boundary.
- `afus packet --from` is routed through the same bash permission checks as agent-triggered commands.
- `afus packet --files src/index.ts --error "test failure" --write .afus/cloud-packet.json` writes the full redacted cloud packet to a repo-local JSON file without sending it, so you can inspect or share the exact payload safely before `--send`.
- `afus packet --send` retries one transient cloud failure, times out stalled sends, and records the audit outcome as `sent`, `failed`, or `cancelled` without storing raw cloud response text.
- Command execution caps captured output and marks timeout results.
- Enable `security.untrusted_mode: true` for unfamiliar repositories; see `docs/threat-model.md`.
- HTML demo acceptance includes deterministic Tic Tac Toe artifact validation for cell indexes, click handlers, win/draw logic, reset controls, and script syntax.
- `afus acceptance suite` runs read-only, HTML-demo, bug-fix, and untrusted-mode fixture scenarios.
- See `docs/architecture.md`, `docs/release.md`, `docs/comparison.md`, `docs/limitations.md`, and `docs/github-issues.md` for OSS launch context.

## Native addon: better-sqlite3

Afus uses `better-sqlite3` for the local audit trail. It is a native Node.js addon that requires compilation or a matching prebuilt binary.

- **Alpine Linux**: Alpine uses musl libc; glibc prebuilts do not work. Install build tools (`apk add python3 make g++`) so `node-gyp` can compile from source, or use a glibc-based image.
- **ARM / Apple Silicon**: prebuilts are available for common arm64 targets; if none matches, build tools must be present for source compilation.
- See `docs/limitations.md` for full platform requirements.
