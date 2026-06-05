import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { once } from "node:events";
import { startAgentLoop, type AfusSession } from "@afus/agent";
import { loadConfig } from "@afus/privacy";
import pc from "picocolors";

export async function chatCommand(initialTask?: string) {
  const config = loadConfig();
  let session: AfusSession | undefined;

  console.log(pc.bold("Afus v0.1"));
  console.log(`Model: ${config.local.model} via ${config.local.provider}`);
  console.log("Mode: local-first interactive session");
  console.log(pc.dim("Type /exit or /quit to leave. Each ask keeps the same Afus session context."));

  async function runAsk(task: string) {
    const trimmed = task.trim();
    if (!trimmed) return;
    const result = await startAgentLoop(trimmed, config, process.cwd(), { session });
    session = result.session;
    console.log(`\n${pc.green("Afus:")} ${result.message}`);
    console.log(pc.dim(`Session: ${session.id}`));
  }

  if (initialTask) await runAsk(initialTask);

  if (!input.isTTY) {
    input.resume();
    const chunks: Buffer[] = [];
    input.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    await once(input, "end");
    for (const line of Buffer.concat(chunks).toString("utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed === "/exit" || trimmed === "/quit") break;
      await runAsk(trimmed);
    }
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    while (true) {
      const answer = await rl.question(`\n${pc.cyan("afus>")} `);
      const trimmed = answer.trim();
      if (trimmed === "/exit" || trimmed === "/quit") break;
      if (trimmed === "/help") {
        console.log("Commands: /help, /exit, /quit. Otherwise type a coding ask and Afus keeps this session context.");
        continue;
      }
      await runAsk(trimmed);
    }
  } finally {
    rl.close();
  }
}
