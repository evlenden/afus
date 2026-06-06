import prompts from "prompts";
import { buildContext } from "@afus/context";
import { AnthropicProvider } from "@afus/providers";
import { buildPacket, formatFullPacketReview, formatPacketPreview, loadConfig, type AfusConfig } from "@afus/privacy";
import { saveAudit } from "@afus/storage";
import { runCommand as runShell } from "@afus/tools";
import { checkCommandPermission, confirmPermission, type PermissionKind } from "@afus/agent";

export async function ensurePacketFromCommandAllowed(
  command: string,
  config: AfusConfig,
  approve: (kind: PermissionKind, summary: string, config: AfusConfig) => Promise<boolean> = confirmPermission
) {
  const decision = checkCommandPermission(command, config);
  if (decision.allowed) return true;
  if (!decision.requiresApproval) throw new Error(`--from command is not allowed: ${decision.reason ?? "permission denied"}`);
  const allowed = await approve("bash", command, config);
  if (!allowed) throw new Error("--from command was denied by user");
  return true;
}

export async function packetCommand(opts: { files?: string[]; error?: string; from?: string; send?: boolean }) {
  const cwd = process.cwd();
  const config = loadConfig(cwd);
  let error = opts.error;

  if (opts.from) {
    await ensurePacketFromCommandAllowed(opts.from, config);
    const result = await runShell({ cwd, command: opts.from });
    error = [result.stdout, result.stderr].filter(Boolean).join("\n");
  }

  const files = opts.files?.length ? opts.files : await buildContext(cwd);
  const packet = await buildPacket({ cwd, config, task: "Manual packet build", files, error, localAttempts: opts.from ? [`Ran ${opts.from}`] : [] });
  console.log(formatPacketPreview(packet));

  if (!opts.send) return;
  if (packet.overBudget) throw new Error("Refusing to send cloud packet because it exceeds context.max_cloud_tokens after trimming.");
  console.log(formatFullPacketReview(packet));
  const approval = await prompts({ type: "confirm", name: "ok", message: `Send the full reviewed packet above to ${config.cloud.provider}/${config.cloud.model}?`, initial: false });
  let packetHash: string | undefined;
  if (config.privacy.audit_cloud_calls) {
    packetHash = saveAudit(cwd, {
      provider: config.cloud.provider,
      model: config.cloud.model,
      taskSummary: packet.task,
      packet,
      included: packet.snippets.map((snippet) => snippet.path),
      redactions: packet.redactions,
      tokenEstimate: packet.tokenEstimate,
      approved: Boolean(approval.ok)
    });
  }
  if (!approval.ok) {
    console.log(packetHash ? `Cancelled. Audit metadata saved with packet hash ${packetHash}.` : "Cancelled.");
    return;
  }
  if (config.cloud.provider !== "anthropic") throw new Error(`Cloud provider ${config.cloud.provider} not implemented yet`);
  const answer = await new AnthropicProvider(config.cloud.model).ask(packet);
  console.log(answer);
  if (packetHash) console.log(`Audit metadata saved with packet hash ${packetHash}.`);
}
