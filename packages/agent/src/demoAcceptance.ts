import fs from "node:fs/promises";
import type { AfusConfig } from "@afus/privacy";
import { resolveInsideCwd } from "@afus/tools";
import { startAgentLoop, type LocalProvider } from "./agentLoop.js";
import { validateHtmlDemoArtifact } from "./htmlValidation.js";
import { validateHtmlDemoInBrowser } from "./browserValidation.js";

export type HtmlDemoAcceptanceOptions = {
  cwd: string;
  task: string;
  config: AfusConfig;
  provider?: LocalProvider;
  file?: string;
  maxRepairAttempts?: number;
  persistSession?: boolean;
};

export type HtmlDemoAcceptanceResult = {
  passed: boolean;
  file: string;
  message: string;
  diagnostics: string;
};

async function readAndValidate(cwd: string, file: string, message: string): Promise<HtmlDemoAcceptanceResult> {
  let target: string;
  try {
    target = resolveInsideCwd(cwd, file);
  } catch (error: any) {
    return { passed: false, file, message, diagnostics: `invalid target file: ${error.message}` };
  }

  let html = "";
  try {
    html = await fs.readFile(target, "utf8");
  } catch (error: any) {
    return { passed: false, file, message, diagnostics: `missing ${file}: ${error.message}` };
  }

  const staticValidation = validateHtmlDemoArtifact(html, { kind: "tic-tac-toe" });
  const browserValidation = staticValidation.passed ? validateHtmlDemoInBrowser(html, { kind: "tic-tac-toe" }) : undefined;
  const validation = browserValidation ?? staticValidation;
  return { passed: validation.passed, file, message, diagnostics: validation.diagnostics };
}

function editTouchesOnlyTarget(summary: string, file: string) {
  const writeFileMatch = summary.match(/^write_file\s+(\{[\s\S]*\})$/);
  if (writeFileMatch) {
    try {
      const args = JSON.parse(writeFileMatch[1]);
      return args?.path === file;
    } catch {
      return false;
    }
  }

  const filesSection = summary.match(/Files:\n([\s\S]*?)(?:\n\n|$)/);
  if (!filesSection) return false;
  const files = filesSection[1]
    .split("\n")
    .map((line) => line.replace(/^-\s*/, "").trim())
    .filter(Boolean);
  return files.length > 0 && files.every((changedFile) => changedFile === file);
}

export async function runHtmlDemoAcceptance(options: HtmlDemoAcceptanceOptions): Promise<HtmlDemoAcceptanceResult> {
  const file = options.file ?? "index.html";
  const maxRepairAttempts = options.maxRepairAttempts ?? 1;
  let task = options.task;
  let lastResult: HtmlDemoAcceptanceResult | undefined;

  for (let attempt = 0; attempt <= maxRepairAttempts; attempt += 1) {
    const agentResult = await startAgentLoop(task, options.config, options.cwd, {
      provider: options.provider,
      approve: async (kind, summary) => kind === "read" || (kind === "edit" && editTouchesOnlyTarget(summary, file)),
      persistSession: options.persistSession ?? false
    });

    lastResult = await readAndValidate(options.cwd, file, agentResult.message);
    if (lastResult.passed) return lastResult;

    task = `${options.task}\n\nThe previous ${file} failed acceptance validation: ${lastResult.diagnostics}. Repair ${file} so it is a complete playable Tic Tac Toe game with exactly 9 clickable cells, win/draw logic, and a reset button. Use write_file with lines, then final_answer.`;
  }

  return lastResult ?? { passed: false, file, message: "Acceptance did not run", diagnostics: "no acceptance result" };
}
