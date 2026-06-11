# Changelog

All notable changes to Afus are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Afus uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

No unreleased changes yet.

## [0.1.0] — alpha

Initial public alpha release.

### Added
- Local-first CLI coding agent powered by llama.cpp (llama-server).
- Optional hosted API providers: OpenAI-compatible, Anthropic, Gemini.
- Repo inspection, search, diffs, safe patching, and approved command execution.
- Permission system: read / edit / bash / cloud gates with configurable allow/deny lists.
- Command filtering as a defense-in-depth layer (not an OS sandbox — shell commands run on the host after approval).
- Untrusted-repo mode: stricter defaults, disables allow-lists, denies bash by default.
- Privacy-reviewed cloud escalation: user must approve packet before any context leaves the machine.
- Redacted cloud packet export with `afus packet --write` for review before sending.
- Cloud send retry/timeout handling with audit outcome tracking.
- SQLite audit trail (`better-sqlite3`) for cloud escalation metadata.
- Secret scanning and redaction before cloud packets are built.
- `afus init`, `afus doctor`, `afus run`, `afus packet`, and `afus acceptance suite` CLI commands.
- Session transcripts and audit rows stored with private file permissions.
- End-to-end acceptance suite: read-only, HTML demo, bug-fix, and untrusted-mode scenarios.
- Bug-fix acceptance scenario executes `node --test math.test.mjs` and asserts exit code 0.
- OSS governance docs: SECURITY.md, CONTRIBUTING.md, CHANGELOG.md.
- Release readiness automation via `pnpm release:check`.
- Limitations doc covering command filtering, OS sandbox boundaries, and `better-sqlite3` native addon requirements.
- Phase-two safety and demo validation.
- Privacy hardening and packaging readiness.
- Centralized model provider registry (`packages/providers/src/registry.ts`).
- Support for hosted API model providers (OpenAI-compatible, Anthropic, Gemini).
- Public npm metadata for all publishable `@afus/*` workspace packages.
