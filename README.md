# Afus

Afus ("hand" in Kabyle/Amazigh) is a local-first CLI coding agent with privacy-reviewed cloud escalation.

## MVP goals

- Local model via Ollama by default.
- Repo inspection, search, diffs, safe patching, and approved command execution.
- No silent cloud fallback.
- Minimal cloud packets reviewed by the user before sending.
- SQLite audit trail for cloud escalation metadata.

## Quickstart

```bash
pnpm install
pnpm build
pnpm afus init
pnpm afus doctor
pnpm afus run "fix the failing auth test"
```

Generated per-repo files:

- `.afus.yml` — model, privacy, permission, and context config.
- `.afusignore` — files Afus must exclude from cloud packets.
