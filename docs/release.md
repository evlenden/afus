# Afus Release Guide

Afus releases should be boring and reproducible.

## Pre-release checklist

```bash
pnpm release:check
```

`pnpm release:check` runs the full local release gate:

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm audit --audit-level moderate
for pkg in packages/*; do
  if [ -f "$pkg/package.json" ]; then
    (cd "$pkg" && npm pack --dry-run --json)
  fi
done
scripts/install-smoke.sh
git diff --check
```

## Versioning

- Patch: fixes, docs, test-only changes.
- Minor: new commands, providers, or acceptance scenarios.
- Major: breaking config/CLI/package API changes.

## Publish order

Publish leaf packages before dependents:

1. `@afus/providers`
2. `@afus/storage`
3. `@afus/tools`
4. `@afus/privacy`
5. `@afus/context`
6. `@afus/agent`
7. `@afus/cli`

## Install smoke

The release gate must install the packed CLI into a temp prefix and run `afus --help` before publishing.

## Pre-release notes for public alpha

- Confirm `docs/limitations.md` prominently states that command filtering is defense-in-depth, not an OS sandbox.
- Confirm `docs/limitations.md` documents `better-sqlite3` native addon compilation requirements for Alpine Linux and ARM targets.
- Confirm SECURITY.md, CONTRIBUTING.md, and CHANGELOG.md are present and non-trivial.
- Confirm `afus acceptance suite` passes 4/4 scenarios including the bug-fix scenario with an actual `node --test math.test.mjs` exit-code check.
