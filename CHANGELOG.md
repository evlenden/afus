# Changelog

All notable changes to Afus are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Afus uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- End-to-end acceptance suite: read-only, HTML demo, bug-fix, and untrusted-mode scenarios.
- Bug-fix acceptance scenario now executes `node --test math.test.mjs` and asserts exit code 0; a string-only fake fix that leaves the computation broken is correctly rejected.
- OSS governance docs: SECURITY.md, CONTRIBUTING.md, CHANGELOG.md.
- `ossReadiness` tests now require SECURITY.md, CONTRIBUTING.md, and CHANGELOG.md.
- Limitations doc updated: command filtering is documented as defense-in-depth, not an OS sandbox; `better-sqlite3` native addon/prebuild/compilation requirements documented for Alpine and ARM.
- Phase-two safety and demo validation.
- Privacy hardening and packaging readiness.
- Centralized model provider registry (`packages/providers/src/registry.ts`).
- Support for hosted API model providers (OpenAI-compatible, Anthropic, Gemini).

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
- SQLite audit trail (`better-sqlite3`) for cloud escalation metadata.
- Secret scanning and redaction before cloud packets are built.
- `afus init`, `afus doctor`, `afus run`, `afus acceptance suite` CLI commands.
- Session transcripts and audit rows stored with private file permissions.
