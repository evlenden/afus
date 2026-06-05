import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { once } from "node:events";
import { startAgentLoop, type AfusSession } from "@afus/agent";
import { renderAssistantMessage, renderChatIntro, renderError, renderHelp, renderPromptLabel, renderThinking, renderUserTurn } from "./chatUi.js";
import { ensureProjectConfig } from "./projectConfig.js";

export async function chatCommand(initialTask?: string) {
  const { config, created } = ensureProjectConfig();
  let session: AfusSession | undefined;

  if (created) console.log("Created .afus.yml and .afusignore for this project.\n");
  console.log(renderChatIntro({ model: config.local.model, provider: config.local.provider, cwd: process.cwd() }));

  async function runAsk(task: string, options: { echoUser: boolean; abortOnError: boolean }) {
    const trimmed = task.trim();
    if (!trimmed) return true;
    if (options.echoUser) console.log(renderUserTurn(trimmed));
    const startedAt = Date.now();
    console.log(renderThinking(trimmed));
    try {
      const beforeSteps = session?.steps ?? 0;
      const result = await startAgentLoop(trimmed, config, process.cwd(), { session });
      session = result.session;
      const turnSteps = session.steps - beforeSteps;
      console.log(`\n${renderAssistantMessage({ message: result.message, sessionId: session.id, elapsedMs: Date.now() - startedAt, steps: turnSteps })}`);
      return true;
    } catch (error) {
      console.error(`\n${renderError(error)}`);
      process.exitCode = 1;
      return !options.abortOnError;
    }
  }

  const interactive = Boolean(input.isTTY);

  if (initialTask) {
    const ok = await runAsk(initialTask, { echoUser: true, abortOnError: !interactive });
    if (!ok) return;
  }

  if (!input.isTTY) {
    input.resume();
    const chunks: Buffer[] = [];
    input.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    await once(input, "end");
    for (const line of Buffer.concat(chunks).toString("utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed === "/exit" || trimmed === "/quit") break;
      if (trimmed === "/help") {
        console.log(renderUserTurn(trimmed));
        console.log(renderHelp());
        continue;
      }
      const ok = await runAsk(trimmed, { echoUser: true, abortOnError: true });
      if (!ok) break;
    }
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    while (true) {
      const answer = await rl.question(`\n${renderPromptLabel()}`);
      const trimmed = answer.trim();
      if (trimmed === "/exit" || trimmed === "/quit") break;
      if (trimmed === "/help") {
        console.log(renderHelp());
        continue;
      }
      await runAsk(trimmed, { echoUser: false, abortOnError: false });
    }
  } finally {
    rl.close();
  }
}
