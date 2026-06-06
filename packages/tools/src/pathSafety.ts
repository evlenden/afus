import fs from "node:fs/promises";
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

export async function assertRealPathInsideCwd(cwd: string, targetPath: string, requestedPath = targetPath) {
  const rootReal = await fs.realpath(cwd);
  const stat = await fs.lstat(targetPath);
  if (stat.isSymbolicLink()) throw new Error(`Refusing to follow symlink path outside repository boundary: ${requestedPath}`);
  const targetReal = await fs.realpath(targetPath);
  const relative = path.relative(rootReal, targetReal);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`Resolved path escapes repository root: ${requestedPath}`);
  }
  return targetReal;
}
