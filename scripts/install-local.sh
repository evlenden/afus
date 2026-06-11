#!/usr/bin/env bash
set -euo pipefail

force=0
dry_run=0
bin_path="${AFUS_INSTALL_BIN:-/usr/local/bin/afus}"
positional_seen=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --force)
      force=1
      shift
      ;;
    --dry-run)
      dry_run=1
      shift
      ;;
    -h|--help)
      cat <<'USAGE'
Usage: ./scripts/install-local.sh [--force] [--dry-run] [BIN_PATH]

Installs an `afus` wrapper. Defaults to /usr/local/bin/afus.
Run `pnpm build` first; this script does not run package scripts with elevated privileges.
Use --dry-run to validate paths and print what would be installed without writing files.
If /usr/local/bin is not writable, pass a user-writable path such as ~/.local/bin/afus.
USAGE
      exit 0
      ;;
    *)
      if [ "$positional_seen" -ne 0 ]; then
        echo "error: only one BIN_PATH argument is allowed" >&2
        exit 1
      fi
      bin_path="$1"
      positional_seen=1
      shift
      ;;
  esac
done

if [ -z "$bin_path" ]; then
  echo "error: install path is empty" >&2
  exit 1
fi

case "$bin_path" in
  */*)
    ;;
  *)
    echo "error: BIN_PATH must include a directory, for example /usr/local/bin/afus or ./bin/afus" >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
AFUS_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
TARGET="$AFUS_ROOT/packages/cli/dist/index.js"

if ! command -v node >/dev/null 2>&1; then
  echo "error: node is required but was not found in PATH" >&2
  exit 1
fi

bin_dir="$(dirname -- "$bin_path")"
bin_name="$(basename -- "$bin_path")"

if [ "$dry_run" -eq 1 ]; then
  if [ -d "$bin_dir" ]; then
    bin_dir_abs="$(cd -- "$bin_dir" && pwd -P)"
  else
    parent_dir="$(dirname -- "$bin_dir")"
    parent_abs="$(cd -- "$parent_dir" 2>/dev/null && pwd -P || pwd -P)"
    bin_dir_abs="$parent_abs/$(basename -- "$bin_dir")"
  fi
  candidate="$bin_dir_abs/$bin_name"
  echo "Would install afus -> $candidate"
  echo "Wrapper target: $TARGET"
  if [ -f "$TARGET" ]; then
    echo "Built CLI: present"
  else
    echo "Built CLI: missing; run 'pnpm build' before a real install"
  fi
  exit 0
fi

if [ ! -f "$TARGET" ]; then
  echo "error: built CLI not found at $TARGET" >&2
  echo "Run 'pnpm build' from $AFUS_ROOT, then rerun this installer." >&2
  exit 1
fi

install -d -- "$bin_dir"
bin_dir_abs="$(cd -- "$bin_dir" && pwd -P)"
bin_path="$bin_dir_abs/$bin_name"

if [ -L "$bin_path" ]; then
  echo "error: refusing to overwrite symlink destination: $bin_path" >&2
  exit 1
fi

if [ -e "$bin_path" ] && [ "$force" -ne 1 ]; then
  echo "error: $bin_path already exists; rerun with --force to replace it" >&2
  exit 1
fi

printf -v quoted_target '%q' "$TARGET"
tmp_file="$(mktemp --tmpdir="$bin_dir" .afus.XXXXXX)"
trap 'rm -f -- "$tmp_file"' EXIT

cat > "$tmp_file" <<EOF
#!/usr/bin/env bash
set -euo pipefail
exec node $quoted_target "\$@"
EOF

chmod 755 "$tmp_file"
mv -f -- "$tmp_file" "$bin_path"
trap - EXIT

echo "Installed afus -> $bin_path"
"$bin_path" --version
"$bin_path" --help >/dev/null

installed_abs="$bin_path"
case ":${PATH:-}:" in
  *":$bin_dir_abs:"*)
    resolved="$(command -v afus || true)"
    if [ "$resolved" = "$installed_abs" ] || [ "$resolved" = "$bin_path" ]; then
      echo "Verified: afus resolves to $resolved"
    else
      echo "warning: afus resolves to ${resolved:-nothing}, not $installed_abs" >&2
      echo "Run this install directly as: $bin_path" >&2
    fi
    ;;
  *)
    echo "warning: $bin_dir_abs is not on PATH for this shell" >&2
    echo "Add it with: export PATH=\"$bin_dir_abs:\$PATH\"" >&2
    echo "Until then, run Afus as: $bin_path" >&2
    ;;
esac
