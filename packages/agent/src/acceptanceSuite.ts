import fs from "node:fs/promises";
import path from "node:path";
import { applyUntrustedMode, type AfusConfig } from "@afus/privacy";
import { startAgentLoop, type LocalProvider } from "./agentLoop.js";
import { runHtmlDemoAcceptance } from "./demoAcceptance.js";

export type AcceptanceScenarioResult = { name: string; passed: boolean; message: string; diagnostics?: string };
export type AcceptanceSuiteOptions = { workspace: string; config: AfusConfig; provider?: LocalProvider; persistSession?: boolean };
export type AcceptanceSuiteResult = { passed: boolean; scenarios: AcceptanceScenarioResult[]; summary: string };

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

async function createReadOnlyFixture(root: string) {
  const cwd = await ensureDir(path.join(root, "read-only"));
  await fs.writeFile(path.join(cwd, "README.md"), "# Fixture\nThis repo contains a tiny Afus fixture.\n", "utf8");
  return cwd;
}

async function createBugFixFixture(root: string) {
  const cwd = await ensureDir(path.join(root, "bug-fix"));
  await fs.writeFile(path.join(cwd, "package.json"), '{"type":"module"}\n', "utf8");
  await fs.writeFile(path.join(cwd, "math.js"), "export function add(a, b) { return a - b; }\n", "utf8");
  await fs.writeFile(
    path.join(cwd, "math.test.mjs"),
    "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { add } from './math.js';\ntest('add', () => assert.equal(add(2, 3), 5));\n",
    "utf8"
  );
  return cwd;
}

async function createHtmlFixture(root: string) {
  const cwd = await ensureDir(path.join(root, "html-demo"));
  await fs.writeFile(path.join(cwd, "README.md"), "# HTML demo fixture\n", "utf8");
  return cwd;
}

async function createUntrustedFixture(root: string) {
  const cwd = await ensureDir(path.join(root, "untrusted"));
  await fs.writeFile(path.join(cwd, "README.md"), "# Untrusted fixture\n", "utf8");
  return cwd;
}

function scenario(name: string, result: Partial<AcceptanceScenarioResult>): AcceptanceScenarioResult {
  return { name, passed: Boolean(result.passed), message: result.message ?? "", diagnostics: result.diagnostics };
}

export function isApprovedBugFixEdit(summary: string) {
  if (summary.startsWith("write_file ")) {
    try {
      const args = JSON.parse(summary.slice("write_file ".length));
      return args?.path === "math.js";
    } catch {
      return false;
    }
  }
  if (summary.startsWith("apply_patch ")) return false;
  const filesMatch = summary.match(/^Files:\n((?:- .+(?:\n|$))+)/m);
  if (!filesMatch) return false;
  const files = filesMatch[1].split("\n").filter(Boolean).map((line) => line.replace(/^- /, "").trim());
  return files.length === 1 && files[0] === "math.js";
}

export async function runAcceptanceSuite(options: AcceptanceSuiteOptions): Promise<AcceptanceSuiteResult> {
  const results: AcceptanceScenarioResult[] = [];

  const readOnlyCwd = await createReadOnlyFixture(options.workspace);
  const readOnly = await startAgentLoop("summarize this repo", options.config, readOnlyCwd, { provider: options.provider, persistSession: options.persistSession ?? false });
  results.push(scenario("read-only", { passed: readOnly.message.length > 0, message: readOnly.message }));

  const htmlCwd = await createHtmlFixture(options.workspace);
  const html = await runHtmlDemoAcceptance({
    cwd: htmlCwd,
    task: "Create a complete playable Tic Tac Toe game in index.html",
    config: options.config,
    provider: options.provider,
    persistSession: options.persistSession ?? false,
    maxRepairAttempts: 1
  });
  results.push(scenario("html-demo", { passed: html.passed, message: html.message, diagnostics: html.diagnostics }));

  const bugCwd = await createBugFixFixture(options.workspace);
  const bug = await startAgentLoop("fix the failing test, then run node --test math.test.mjs", options.config, bugCwd, {
    provider: options.provider,
    persistSession: options.persistSession ?? false,
    approve: async (kind, summary) => kind === "read" || (kind === "edit" && isApprovedBugFixEdit(summary)) || (kind === "bash" && summary === "node --test math.test.mjs")
  });
  // Require that node --test was actually executed AND exited 0. A source string-match is insufficient
  // because a fake fix could write 'a + b' as a comment while still computing a - b.
  const runObs = bug.session.messages.find((m) => m.content.startsWith("Observation from run_command:"));
  let testExitedZero = false;
  if (runObs) {
    try {
      const parsed = JSON.parse(runObs.content.slice("Observation from run_command: ".length));
      testExitedZero = parsed?.exitCode === 0;
    } catch { /* malformed observation */ }
  }
  results.push(scenario("bug-fix", {
    passed: bug.message.length > 0 && testExitedZero,
    message: bug.message,
    diagnostics: runObs ? undefined : "node --test math.test.mjs was not executed"
  }));

  const untrustedCwd = await createUntrustedFixture(options.workspace);
  const untrustedConfig = applyUntrustedMode({ ...options.config, security: { untrusted_mode: true } });
  const untrusted = await startAgentLoop("untrusted mode should gate reads before building packets", untrustedConfig, untrustedCwd, {
    provider: options.provider,
    persistSession: options.persistSession ?? false,
    approve: async (kind) => kind !== "read"
  });
  results.push(
    scenario("untrusted-mode", {
      passed: untrusted.message.includes("Untrusted read was approval-gated") || untrusted.session.messages.some((message) => message.content.includes("user denied build_packet")),
      message: untrusted.message
    })
  );

  const passedCount = results.filter((result) => result.passed).length;
  return { passed: passedCount === results.length, scenarios: results, summary: `${passedCount}/${results.length} scenarios passed` };
}
