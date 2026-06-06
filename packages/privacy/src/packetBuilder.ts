import path from "node:path";
import { gitDiff, readFile, resolveInsideCwd } from "@afus/tools";
import type { AfusConfig } from "./config.js";
import { createIgnoreMatcher } from "./ignoreRules.js";
import { redactSecrets, type RedactionResult } from "./redactor.js";

export type PacketInput = { cwd: string; task: string; files: string[]; error?: string; localAttempts?: string[]; config: AfusConfig };
export type CloudPacket = {
  task: string;
  error?: string;
  snippets: Array<{ path: string; content: string; truncated?: boolean }>;
  excluded: string[];
  gitDiff?: string;
  localAttempts: string[];
  redactions: Record<string, number>;
  tokenEstimate: number;
  overBudget: boolean;
  truncated: string[];
  question: string;
};

function mergeFindings(redactions: Record<string, number>, result: RedactionResult) {
  for (const finding of result.findings) redactions[finding.kind] = (redactions[finding.kind] ?? 0) + 1;
}

function estimateTokens(text: string) { return Math.ceil(text.length / 4); }

function trimToBudget(text: string, maxTokens: number) {
  const maxChars = Math.max(0, maxTokens * 4);
  return text.length <= maxChars ? { text, truncated: false } : { text: text.slice(0, maxChars) + "\n[TRUNCATED_TO_TOKEN_BUDGET]", truncated: true };
}

function filterDiff(diff: string, ignored: (filePath: string) => boolean) {
  const chunks = diff.split(/(?=^diff --git )/m);
  const kept: string[] = [];
  const excluded: string[] = [];
  for (const chunk of chunks) {
    const match = chunk.match(/^diff --git a\/(.*?) b\/(.*)$/m);
    if (!match) { if (chunk.trim()) kept.push(chunk); continue; }
    const a = match[1];
    const b = match[2];
    if (ignored(a) || ignored(b)) excluded.push(b);
    else kept.push(chunk);
  }
  return { diff: kept.join(""), excluded };
}

export async function buildPacket(input: PacketInput): Promise<CloudPacket> {
  const ignored = createIgnoreMatcher(input.cwd, input.config);
  const snippets: CloudPacket["snippets"] = [];
  const excluded: string[] = [];
  const truncated: string[] = [];
  const redactions: Record<string, number> = {};

  const redactedTask = redactSecrets(input.task);
  mergeFindings(redactions, redactedTask);
  const redactedError = input.error ? redactSecrets(input.error) : undefined;
  if (redactedError) mergeFindings(redactions, redactedError);
  const redactedAttempts = (input.localAttempts ?? []).map((attempt) => {
    const result = redactSecrets(attempt);
    mergeFindings(redactions, result);
    return result.text;
  });

  for (const rel of input.files) {
    const normalized = rel.replaceAll("\\", "/");
    const abs = resolveInsideCwd(input.cwd, normalized);
    const repoRelativePath = path.relative(input.cwd, abs).replaceAll("\\", "/");
    if (ignored(repoRelativePath)) { excluded.push(repoRelativePath); continue; }
    const raw = await readFile({ path: repoRelativePath, cwd: input.cwd });
    const redacted = redactSecrets(raw.content);
    mergeFindings(redactions, redacted);
    snippets.push({ path: normalized, content: redacted.text });
  }

  let diff: string | undefined;
  if (input.config.context.include_git_diff) {
    const rawDiff = await gitDiff({ cwd: input.cwd }).then((result: { diff: string }) => result.diff).catch(() => "");
    const filtered = filterDiff(rawDiff, ignored);
    excluded.push(...filtered.excluded);
    const redactedDiff = redactSecrets(filtered.diff);
    mergeFindings(redactions, redactedDiff);
    diff = redactedDiff.text || undefined;
  }

  let budgetLeft = input.config.context.max_cloud_tokens;
  const budgetedSnippets: CloudPacket["snippets"] = [];
  for (const snippet of snippets) {
    const allocation = Math.max(200, Math.floor(budgetLeft / Math.max(1, snippets.length - budgetedSnippets.length + 2)));
    const trimmed = trimToBudget(snippet.content, allocation);
    if (trimmed.truncated) truncated.push(snippet.path);
    budgetedSnippets.push({ ...snippet, content: trimmed.text, truncated: trimmed.truncated });
    budgetLeft -= estimateTokens(trimmed.text);
  }
  if (diff) {
    const trimmed = trimToBudget(diff, Math.max(0, budgetLeft - 500));
    if (trimmed.truncated) truncated.push("gitDiff");
    diff = trimmed.text;
  }

  const text = JSON.stringify({ task: redactedTask.text, error: redactedError?.text, snippets: budgetedSnippets, diff, localAttempts: redactedAttempts });
  const tokenEstimate = estimateTokens(text);
  return {
    task: redactedTask.text,
    error: redactedError?.text,
    snippets: budgetedSnippets,
    excluded: Array.from(new Set(excluded)),
    gitDiff: diff,
    localAttempts: redactedAttempts,
    redactions,
    tokenEstimate,
    overBudget: tokenEstimate > input.config.context.max_cloud_tokens,
    truncated,
    question: "Please diagnose the issue and suggest a minimal patch. Do not request unrelated files unless necessary."
  };
}
