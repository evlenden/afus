import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { listFiles } from "./listFiles.js";

export async function searchText(args: { cwd: string; query: string; glob?: string }) {
  const rg = await new Promise<string | null>((resolve) => {
    const rgArgs = ["--line-number", "--no-heading"];
    if (args.glob) rgArgs.push("--glob", args.glob);
    rgArgs.push(args.query);
    const proc = spawn("rg", rgArgs, { cwd: args.cwd });
    let out = "";
    proc.stdout.on("data", (data) => (out += data));
    proc.on("error", () => resolve(null));
    proc.on("close", () => resolve(out));
  });

  if (rg !== null && rg.trim()) return { matches: rg.trim().split("\n") };

  const { files } = await listFiles({ cwd: args.cwd, patterns: args.glob ? [args.glob] : ["**/*"] });
  const matches: string[] = [];
  for (const file of files.slice(0, 1000)) {
    try {
      const txt = await fs.readFile(path.join(args.cwd, file), "utf8");
      txt.split(/\r?\n/).forEach((line, index) => {
        if (line.includes(args.query)) matches.push(`${file}:${index + 1}:${line}`);
      });
    } catch {}
  }
  return { matches };
}
