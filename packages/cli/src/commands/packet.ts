import prompts from "prompts";
import { buildContext } from "@afus/context";
import { AnthropicProvider } from "@afus/providers";
import { buildPacket, formatPacketPreview, loadConfig } from "@afus/privacy";
import { saveAudit } from "@afus/storage";
import { runCommand as runShell } from "@afus/tools";

export async function packetCommand(opts: { files?: string[]; error?: string; from?: string; send?: boolean }) {
  const cwd = process.cwd();
  const config = loadConfig(cwd);
  let error = opts.error;

  if (opts.from) {
    const result = await runShell({ cwd, command: opts.from });
    error = [result.stdout, result.stderr].filter(Boolean).join("\n");
  }

  const files = opts.files?.length ? opts.files : await buildContext(cwd);
  const packet = await buildPacket({ cwd, config, task: "Manual packet build", files, error, localAttempts: opts.from ? [`Ran ${opts.from}`] : [] });
  console.log(formatPacketPreview(packet));

  if (!opts.send) return;
  if (packet.overBudget) throw new Error("Refusing to send cloud packet because it exceeds context.max_cloud_tokens after trimming.");
  const approval = await prompts({ type: "confirm", name: "ok", message: `Send this reviewed packet to ${config.cloud.provider}/${config.cloud.model}?`, initial: false });
  const packetHash = saveAudit(cwd, {
    provider: config.cloud.provider,
    model: config.cloud.model,
    taskSummary: packet.task,
    packet,
    included: packet.snippets.map((snippet) => snippet.path),
    redactions: packet.redactions,
    tokenEstimate: packet.tokenEstimate,
    approved: Boolean(approval.ok)
  });
  if (!approval.ok) {
    console.log(`Cancelled. Audit metadata saved with packet hash ${packetHash}.`);
    return;
  }
  if (config.cloud.provider !== "anthropic") throw new Error(`Cloud provider ${config.cloud.provider} not implemented yet`);
  const answer = await new AnthropicProvider(config.cloud.model).ask(packet);
  console.log(answer);
  console.log(`Audit metadata saved with packet hash ${packetHash}.`);
}
