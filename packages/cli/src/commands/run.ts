import { startAgentLoop } from "@afus/agent";
import { loadConfig } from "@afus/privacy";
import pc from "picocolors";
import prompts from "prompts";

export async function runCommand(taskArg?: string) {
  const task = taskArg || (await prompts({ type: "text", name: "task", message: ">" })).task;
  if (!task) return;
  const config = loadConfig();
  console.log(pc.bold("Afus v0.1"));
  console.log(`Model: ${config.local.model} via ${config.local.provider}`);
  console.log("Mode: local-first");
  console.log(pc.dim("Tool loop enabled. Commands/edits/cloud escalation require configured permissions and approvals."));
  const result = await startAgentLoop(task, config);
  console.log(result.message);
  console.log(pc.dim(`Session saved: ${result.session.id}`));
}
