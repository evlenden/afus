#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export CI="${CI:-true}"

echo "== Afus release check =="
echo "Node: $(node --version)"
echo "pnpm: $(pnpm --version)"

pnpm install --frozen-lockfile
pnpm rebuild better-sqlite3 esbuild
node -e "require(require.resolve('better-sqlite3', { paths: ['packages/storage'] })); console.log('better-sqlite3 native binding OK')"
pnpm test
pnpm typecheck
pnpm lint
pnpm build
pnpm audit --audit-level moderate

for pkg in packages/*; do
  if [ -f "$pkg/package.json" ]; then
    echo "PACK DRY RUN $pkg"
    (cd "$pkg" && npm pack --dry-run --json) >/dev/null
  fi
done

scripts/install-smoke.sh

git diff --check
git status --short --untracked-files=all

echo "Afus release check passed"
