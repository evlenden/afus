import fs from "node:fs/promises";
import { resolveInsideCwd } from "./pathSafety.js";

export async function readFile(args: { path: string; cwd?: string; startLine?: number; endLine?: number }) {
  const filePath = args.cwd ? resolveInsideCwd(args.cwd, args.path) : args.path;
  const content = await fs.readFile(filePath, "utf8");
  const lines = content.split(/\r?\n/);
  const start = Math.max((args.startLine ?? 1) - 1, 0);
  const end = args.endLine ?? lines.length;
  return {
    path: args.path,
    content: lines.slice(start, end).join("\n"),
    startLine: start + 1,
    endLine: Math.min(end, lines.length)
  };
}
