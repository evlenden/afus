import { writeFile as fsWriteFile, mkdir, realpath, lstat } from "node:fs/promises";
import { dirname, relative, isAbsolute, join, sep } from "node:path";
import { resolveInsideCwd } from "./pathSafety.js";

export type WriteFileArgs = { cwd: string; path: string; content?: string; lines?: string[] };

function contentFromArgs(args: WriteFileArgs) {
  if (typeof args.content === "string") return args.content;
  if (Array.isArray(args.lines) && args.lines.every((line) => typeof line === "string")) return `${args.lines.join("\n")}\n`;
  throw new Error("write_file content must be a string or lines must be a string array");
}

async function ensureParentDirsWithoutFollowingSymlinks(cwd: string, target: string) {
  const relativeParent = relative(cwd, dirname(target));
  if (!relativeParent || relativeParent === ".") return;

  let current = cwd;
  for (const part of relativeParent.split(sep)) {
    current = join(current, part);
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) throw new Error("write_file parent path contains a symlink; symlink writes are not allowed");
      if (!stat.isDirectory()) throw new Error("write_file parent path is not a directory");
    } catch (error: any) {
      if (error?.code !== "ENOENT") throw error;
      await mkdir(current);
    }
  }
}

async function assertRealParentInsideCwd(cwd: string, target: string) {
  const [realRoot, realParent] = await Promise.all([realpath(cwd), realpath(dirname(target))]);
  const parentRelative = relative(realRoot, realParent);
  if (parentRelative.startsWith("..") || isAbsolute(parentRelative)) {
    throw new Error("write_file target parent resolves outside repository; symlink escapes are not allowed");
  }
}

async function assertTargetIsNotSymlink(target: string) {
  try {
    const stat = await lstat(target);
    if (stat.isSymbolicLink()) throw new Error("write_file target is a symlink; symlink writes are not allowed");
  } catch (error: any) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
}

export async function writeFile(args: WriteFileArgs) {
  const content = contentFromArgs(args);
  const target = resolveInsideCwd(args.cwd, args.path);
  await ensureParentDirsWithoutFollowingSymlinks(args.cwd, target);
  await assertRealParentInsideCwd(args.cwd, target);
  await assertTargetIsNotSymlink(target);
  await fsWriteFile(target, content, "utf8");
  return { path: args.path, bytes: Buffer.byteLength(content, "utf8") };
}
