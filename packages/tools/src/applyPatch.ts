import { spawn } from "node:child_process";
import { resolveInsideCwd } from "./pathSafety.js";

export type PatchResult = { ok: boolean; stdout: string; stderr: string; files: string[]; summary: string };

function stripPatchPrefix(filePath: string) {
  if (filePath === "/dev/null") return filePath;
  return filePath.replace(/^[ab]\//, "");
}

function parsePathToken(line: string) {
  const token = line.split(/\s+/)[1];
  if (!token) return undefined;
  return stripPatchPrefix(token);
}

export function getPatchTargetFiles(patch: string) {
  const files = new Set<string>();
  for (const line of patch.split(/\r?\n/)) {
    if (line.startsWith("diff --git ")) {
      const parts = line.split(/\s+/);
      for (const token of parts.slice(2, 4)) {
        const file = stripPatchPrefix(token);
        if (file && file !== "/dev/null") files.add(file);
      }
      continue;
    }
    if (line.startsWith("+++ ") || line.startsWith("--- ")) {
      const file = parsePathToken(line);
      if (file && file !== "/dev/null") files.add(file);
    }
  }
  return [...files].sort();
}

function validatePatchTargets(cwd: string, patch: string) {
  const files = getPatchTargetFiles(patch);
  if (files.length === 0) throw new Error("Patch has no target files");
  for (const file of files) {
    if (file.startsWith("-") || file.includes("\0")) throw new Error(`Unsafe patch path: ${file}`);
    if (file.startsWith("/")) throw new Error(`Unsafe patch path: absolute path not allowed: ${file}`);
    if (file.split("/").some((part) => part === "..")) throw new Error(`Unsafe patch path: path traversal not allowed: ${file}`);
    resolveInsideCwd(cwd, file);
  }
  return files;
}

function runGitApply(cwd: string, patch: string, args: string[]) {
  return new Promise<{ exitCode: number | null; stdout: string; stderr: string }>((resolve) => {
    const p = spawn("git", ["apply", ...args], { cwd });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (data) => (stdout += data));
    p.stderr.on("data", (data) => (stderr += data));
    p.on("error", (error) => resolve({ exitCode: 1, stdout, stderr: stderr + error.message }));
    p.on("close", (code) => resolve({ exitCode: code, stdout, stderr }));
    p.stdin.end(patch);
  });
}

function summarize(files: string[], ok: boolean, mode: "preview" | "apply") {
  const action = mode === "preview" ? "Patch preview" : "Patch apply";
  const status = ok ? "ok" : "failed";
  return `${action} ${status}: ${files.length} file(s): ${files.join(", ")}`;
}

export async function previewPatch(args: { cwd: string; patch: string }): Promise<PatchResult> {
  const files = validatePatchTargets(args.cwd, args.patch);
  const result = await runGitApply(args.cwd, args.patch, ["--check", "--whitespace=fix"]);
  const ok = result.exitCode === 0;
  return { ok, stdout: result.stdout, stderr: result.stderr, files, summary: summarize(files, ok, "preview") };
}

export async function applyPatch(args: { cwd: string; patch: string }): Promise<PatchResult> {
  const files = validatePatchTargets(args.cwd, args.patch);
  const result = await runGitApply(args.cwd, args.patch, ["--whitespace=fix"]);
  const ok = result.exitCode === 0;
  return { ok, stdout: result.stdout, stderr: result.stderr, files, summary: summarize(files, ok, "apply") };
}
