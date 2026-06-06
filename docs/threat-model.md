# Threat Model

Afus is a local-first coding agent that can read repository files, write patches, run commands, and optionally escalate a redacted packet to a cloud model after approval.

## Primary assets

- Source code and private repository context
- Secrets in files, environment variables, sessions, and audit logs
- Local filesystem outside the selected repository
- User approval intent for edits, shell commands, and cloud escalation

## Trust boundaries

1. **Repository boundary** — tools must not read/write through path traversal or symlink escapes.
2. **Model boundary** — local model output is untrusted and must be parsed/permission-gated.
3. **Cloud boundary** — repo context must not leave the machine without full-payload review and approval.
4. **Shell boundary** — command execution requires permission checks, bounded output, and process cleanup.

## Untrusted-repo mode

Set in `.afus.yml`:

```yaml
security:
  untrusted_mode: true
```

Effects:

- read default becomes `ask`
- edit default remains `ask`
- shell default becomes `deny`
- bash allow-list is cleared
- local provider remote URLs remain disabled

Use this when opening unfamiliar repos, generated archives, customer code, or bug repros from third parties.

## Non-goals for current MVP

- OS-level sandboxing of shell commands
- Perfect secret detection
- Full browser automation for every generated UI

These are planned hardening areas; do not treat Afus as a sandbox.
