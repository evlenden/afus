import path from "node:path";

export function resolveInsideCwd(cwd: string, requestedPath: string) {
  if (path.isAbsolute(requestedPath)) throw new Error(`Absolute paths are not allowed: ${requestedPath}`);
  const root = path.resolve(cwd);
  const resolved = path.resolve(root, requestedPath);
  const relative = path.relative(root, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Path escapes repository root: ${requestedPath}`);
  }
  return resolved;
}
