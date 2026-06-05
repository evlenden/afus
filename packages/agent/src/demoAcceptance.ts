import fs from "node:fs/promises";
import type { AfusConfig } from "@afus/privacy";
import { resolveInsideCwd } from "@afus/tools";
import { startAgentLoop, type LocalProvider } from "./agentLoop.js";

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

function extractScripts(html: string) {
  return Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)).map((match) => match[1]);
}

function validateTicTacToeHtml(html: string) {
  const diagnostics: string[] = [];
  const failures: string[] = [];

  if (/tic\s*tac\s*toe/i.test(html)) diagnostics.push("title mentions Tic Tac Toe");
  else failures.push("missing Tic Tac Toe title/text");

  const cellElements = html.match(/<(?:button|div)[^>]*class=['\"][^'\"]*\bcell\b[^'\"]*['\"][^>]*>/gi) ?? [];
  const dataIndexes = new Set(Array.from(html.matchAll(/data-index=['\"]([0-8])['\"]/gi)).map((match) => match[1]));
  if (cellElements.length === 9 && dataIndexes.size === 9) diagnostics.push("9 cells found");
  else failures.push(`expected exactly 9 playable cells with data-index 0-8, found ${cellElements.length} cells and ${dataIndexes.size} indexes`);

  if (/\b(winner|winning|wins|checkWin|winningCombos?)\b/i.test(html) && /\bdraw\b/i.test(html)) diagnostics.push("win/draw logic found");
  else failures.push("missing win/draw logic");

  if (/<button[^>]*(?:id=['\"]reset['\"]|onclick=['\"][^'\"]*reset)|resetGame|addEventListener\(['\"]click['\"][^)]*reset/is.test(html)) diagnostics.push("reset control found");
  else failures.push("missing reset control");

  if (/addEventListener\(['\"]click|onclick=/i.test(html)) diagnostics.push("click handlers found");
  else failures.push("missing click handlers");

  const scripts = extractScripts(html);
  if (scripts.length === 0) failures.push("missing script tag");
  for (const script of scripts) {
    try {
      new Function(script);
    } catch (error: any) {
      failures.push(`script syntax error: ${error.message}`);
    }
  }
  if (scripts.length > 0 && !failures.some((failure) => failure.startsWith("script syntax error"))) diagnostics.push("script syntax valid");

  return { passed: failures.length === 0, diagnostics: [...diagnostics, ...failures].join("; ") };
}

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

  const validation = validateTicTacToeHtml(html);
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
