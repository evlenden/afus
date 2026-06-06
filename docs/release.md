# Afus Release Guide

Afus releases should be boring and reproducible.

## Pre-release checklist

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm audit --audit-level moderate
for pkg in packages/*; do
  if [ -f "$pkg/package.json" ]; then
    (cd "$pkg" && npm pack --dry-run)
  fi
done
scripts/install-smoke.sh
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
