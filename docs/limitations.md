# Afus Limitations

Afus is early software.

## Current limitations

### Command filtering is defense-in-depth, not an OS sandbox

Afus filters shell commands through a configurable permission system (allow/deny lists, approval gates). This is a **defense-in-depth** layer — it is **not** an OS sandbox. Shell commands that are approved still execute on the host with the same privileges as the `afus` process. There is no process isolation, no seccomp filter, no container boundary, and no chroot. If an approved command is destructive, it can damage the host filesystem.

For higher-assurance workloads, run Afus inside a container, VM, or other OS-level sandbox. The `security.untrusted_mode` option applies stricter defaults (bash deny-all, read/edit require approval) but still does not provide OS-level isolation.

### Other current limitations

- Secret detection is best-effort and cannot guarantee perfect redaction.
- The lightweight browser validator simulates common HTML interactions but is not a full browser engine.
- Local small models can emit malformed JSON actions; Afus repairs/rejects some formats but cannot guarantee perfect model behavior.
- Cloud escalation requires human approval, but users must still inspect the full packet carefully.
- Package publishing is not automated yet.

## Native addon: better-sqlite3

Afus uses [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) for the local audit trail. `better-sqlite3` is a native Node.js addon and must be compiled or matched to a prebuilt binary for your platform.

### Installation requirements

- **Node.js 22+** — required by Afus; verify with `node --version`.
- **Build tools** — on systems without a prebuilt binary, `node-gyp` must compile the addon:
  - Debian/Ubuntu: `apt-get install -y python3 make g++`
  - Alpine Linux: `apk add python3 make g++` (Alpine uses musl libc; prebuilts for glibc do **not** work on Alpine)
  - macOS: Xcode Command Line Tools (`xcode-select --install`)
  - Windows: `npm install --global windows-build-tools` or Visual Studio Build Tools

### Alpine Linux

Alpine uses musl libc. The official `better-sqlite3` prebuilts are compiled against glibc and will fail to load on Alpine. You must compile from source:

```sh
apk add python3 make g++ sqlite-dev
pnpm install   # node-gyp will rebuild better-sqlite3
```

Alternatively, use a glibc-based container image (e.g. `node:22` rather than `node:22-alpine`).

### ARM / Apple Silicon

`better-sqlite3` provides prebuilts for common ARM64 targets (Linux arm64, macOS arm64 / Apple Silicon). If no prebuilt matches, `pnpm install` will compile from source — ensure build tools are present.

## Planned improvements

- Optional Playwright screenshot/video validation.
- Better cost estimation for hosted providers.
- More fixture-based acceptance scenarios.
- Stronger structured-output retries for local models.
- Optional containerized shell sandboxing.
