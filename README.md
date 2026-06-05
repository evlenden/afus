# Afus

Afus ("hand" in Kabyle/Amazigh) is a local-first CLI coding agent with privacy-reviewed cloud escalation.

## MVP goals

- Local model via llama.cpp by default, tuned for underpowered VPS deployments.
- Repo inspection, search, diffs, safe patching, and approved command execution.
- No silent cloud fallback.
- Minimal cloud packets reviewed by the user before sending.
- SQLite audit trail for cloud escalation metadata.

## Quickstart

```bash
pnpm install
pnpm build
./scripts/install-local.sh           # installs /usr/local/bin/afus
# If replacing an existing Afus shim: ./scripts/install-local.sh --force
# If /usr/local/bin is not writable: ./scripts/install-local.sh ~/.local/bin/afus
afus --help
llama-server -m /opt/models/qwen2.5-coder-3b/Qwen2.5-Coder-3B-Instruct-Q5_K_M.gguf -c 4096 --host 127.0.0.1 --port 8081
# If llama-server was started with --api-key/--api-key-file, export LLAMA_CPP_API_KEY before running Afus.
afus init
afus doctor
afus run "fix the failing auth test"
```

Generated per-repo files:

- `.afus.yml` — model, privacy, permission, and context config.
- `.afusignore` — files Afus must exclude from cloud packets.
