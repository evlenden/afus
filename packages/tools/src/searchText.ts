import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { listFiles } from "./listFiles.js";
import { assertRealPathInsideCwd } from "./pathSafety.js";

const MAX_MATCHES = 1000;
const MAX_FILE_BYTES = 512 * 1024;

export async function searchText(args: { cwd: string; query: string; glob?: string }) {
  const rg = await new Promise<string | null>((resolve) => {
    const rgArgs = ["--line-number", "--no-heading", "--no-follow", "--max-count", String(MAX_MATCHES)];
    if (args.glob) rgArgs.push("--glob", args.glob);
    rgArgs.push(args.query);
    const proc = spawn("rg", rgArgs, { cwd: args.cwd });
    let out = "";
    proc.stdout.on("data", (data) => {
      out += data;
      if (out.length > 256_000) proc.kill("SIGTERM");
    });
    proc.on("error", () => resolve(null));
    proc.on("close", () => resolve(out));
  });

  if (rg !== null && rg.trim()) return { matches: rg.trim().split("\n").slice(0, MAX_MATCHES), truncated: rg.trim().split("\n").length > MAX_MATCHES };

  const { files, truncated } = await listFiles({ cwd: args.cwd, patterns: args.glob ? [args.glob] : ["**/*"], limit: MAX_MATCHES });
  const matches: string[] = [];
  for (const file of files) {
    try {
      const fullPath = path.join(args.cwd, file);
      const safePath = await assertRealPathInsideCwd(args.cwd, fullPath, file);
      const stat = await fs.stat(safePath);
      if (stat.size > MAX_FILE_BYTES) continue;
      const txt = await fs.readFile(safePath, "utf8");
      txt.split(/\r?\n/).forEach((line, index) => {
        if (line.includes(args.query) && matches.length < MAX_MATCHES) matches.push(`${file}:${index + 1}:${line}`);
      });
    } catch {}
  }
  return { matches, truncated: truncated || matches.length >= MAX_MATCHES };
}
