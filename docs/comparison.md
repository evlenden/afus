# Afus Compared

Afus is not trying to replace every coding assistant. It focuses on local-first operation and explicit privacy review.

## Afus vs cloud-first agents

Cloud-first tools are often stronger models by default. Afus is better when repository privacy, local auditability, and explicit cloud escalation matter more than raw model capability.

## Afus vs generic Ollama wrappers

Afus has repo-aware tools, permission gates, redaction, sessions, audit logs, acceptance harnesses, and llama.cpp defaults for small VPS deployments.

## Afus vs Claude Code/Codex-style CLIs

Those tools are excellent general coding agents. Afus is intentionally smaller and more inspectable, with a design goal of making every read, write, shell command, and cloud packet reviewable.

## Best use cases

- local-first coding on private repos
- underpowered VPS agents using llama.cpp
- audit-friendly cloud escalation
- OSS experimentation around safe coding-agent tools
