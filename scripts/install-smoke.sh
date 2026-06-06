#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
PREFIX="$TMP/prefix"
TARBALLS="$TMP/tarballs"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

cd "$ROOT"
pnpm build
mkdir -p "$PREFIX" "$TARBALLS"

# Pack every workspace package using pnpm so workspace:* dependencies are rewritten
# to concrete package versions in the tarball metadata.
for pkg in providers storage tools privacy context agent cli; do
  (cd "packages/$pkg" && pnpm pack --pack-destination "$TARBALLS" >/dev/null)
done

# Validate real npm installability of the packed packages, not only monorepo deployability.
npm install --prefix "$PREFIX" "$TARBALLS"/*.tgz --ignore-scripts >/dev/null
# Smoke goal: afus --help must run from the installed tarball bin.
"$PREFIX/node_modules/.bin/afus" --help >/dev/null
echo "Afus install smoke passed"
