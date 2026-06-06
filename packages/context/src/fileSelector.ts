export type FileSelectionOptions = {
  maxFiles?: number;
  maxFileBytes?: number;
  fileSizes?: Record<string, number>;
};

const DEFAULT_MAX_FILES = 12;
const DEFAULT_MAX_FILE_BYTES = 1_000_000;

function isIgnoredPath(file: string) {
  return /(^|\/)(node_modules|dist|build|coverage|\.git)(\/|$)/.test(file) || /\.(lock|log|sqlite|db|png|jpg|jpeg|gif|webp|mp4|zip|tar|gz)$/i.test(file);
}

function scoreFile(file: string) {
  let score = 0;
  if (/package\.json|pyproject\.toml|Cargo\.toml|go\.mod|README\.md|AGENTS\.md|CLAUDE\.md$/i.test(file)) score += 40;
  if (/(^|\/)(test|tests|spec|__tests__)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/i.test(file)) score += 35;
  if (/auth|session|login|permission|privacy|security|config|provider|agent|tool/i.test(file)) score += 30;
  if (/\.(ts|tsx|js|jsx|py|go|rs|md|json|yaml|yml)$/i.test(file)) score += 10;
  score -= file.split("/").length;
  return score;
}

export function selectFilesForPacket(files: string[], explicit: string[] = [], options: FileSelectionOptions = {}) {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const selected: string[] = [];
  const seen = new Set<string>();

  const add = (file: string) => {
    if (seen.has(file) || isIgnoredPath(file)) return;
    if ((options.fileSizes?.[file] ?? 0) > maxFileBytes) return;
    seen.add(file);
    selected.push(file);
  };

  for (const file of explicit) add(file);
  files
    .filter((file) => !seen.has(file) && !isIgnoredPath(file) && (options.fileSizes?.[file] ?? 0) <= maxFileBytes)
    .sort((a, b) => scoreFile(b) - scoreFile(a) || a.localeCompare(b))
    .forEach(add);

  return selected.slice(0, maxFiles);
}
