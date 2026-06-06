# Afus Architecture

Afus is a local-first coding agent built as a TypeScript monorepo.

## Packages

- `@afus/cli` — Commander-based user interface for `afus init`, `doctor`, `run`, `chat`, `packet`, `audit`, and `acceptance`.
- `@afus/agent` — agent loop, action parsing, permission gating, cloud handoff flow, and acceptance harnesses.
- `@afus/tools` — bounded repository tools for reads, search, patching, file writes, and command execution.
- `@afus/privacy` — config, redaction, cloud packet building, packet previews, and untrusted-mode defaults.
- `@afus/providers` — local and hosted model provider adapters.
- `@afus/context` — repo map and context selection.
- `@afus/storage` — sessions and audit logs.

## Control flow

1. Afus loads `.afus.yml`.
2. The local provider generates JSON actions.
3. The agent validates actions and applies permission checks.
4. Tools operate inside the trusted repository boundary.
5. If local work gets stuck, Afus builds a redacted cloud packet.
6. Cloud escalation requires full-payload review and explicit approval.
7. Sessions and audit metadata are stored locally with private permissions.

## Acceptance flow

`afus acceptance suite` creates temporary fixture repos and verifies read-only, HTML-demo, bug-fix, and untrusted-mode behavior without requiring cloud calls.
