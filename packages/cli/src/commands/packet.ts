import { lstat, mkdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import prompts from "prompts";
import { buildContext } from "@afus/context";
import { AnthropicProvider } from "@afus/providers";
import { buildPacket, formatFullPacketReview, formatPacketPreview, loadConfig, type AfusConfig } from "@afus/privacy";
import { saveAuditRecord, updateAuditOutcome } from "@afus/storage";
import { resolveInsideCwd, runCommand as runShell } from "@afus/tools";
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

async function ensureExportParentInsideCwd(cwd: string, target: string) {
  const relativeParent = path.relative(cwd, path.dirname(target));
  let current = cwd;
  if (relativeParent && relativeParent !== ".") {
    for (const part of relativeParent.split(path.sep)) {
      current = path.join(current, part);
      try {
        const stat = await lstat(current);
        if (stat.isSymbolicLink()) throw new Error("Packet export parent path contains a symlink; symlink exports are not allowed");
        if (!stat.isDirectory()) throw new Error("Packet export parent path is not a directory");
      } catch (error: any) {
        if (error?.code !== "ENOENT") throw error;
        await mkdir(current);
      }
    }
  }
  const [realRoot, realParent] = await Promise.all([realpath(cwd), realpath(path.dirname(target))]);
  const parentRelative = path.relative(realRoot, realParent);
  if (parentRelative.startsWith("..") || path.isAbsolute(parentRelative)) {
    throw new Error("Packet export target parent resolves outside the current project; symlink escapes are not allowed");
  }
}

async function assertExportTargetIsNotSymlink(target: string) {
  try {
    const stat = await lstat(target);
    if (stat.isSymbolicLink()) throw new Error("Packet export target is a symlink; symlink exports are not allowed");
  } catch (error: any) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
}

export async function writePacketExport(cwd: string, destination: string, packet: unknown) {
  let abs: string;
  try {
    abs = resolveInsideCwd(cwd, destination.replaceAll("\\", "/"));
  } catch (error) {
    throw new Error(`Packet export path must stay inside the current project: ${(error as Error).message}`);
  }
  await ensureExportParentInsideCwd(cwd, abs);
  await assertExportTargetIsNotSymlink(abs);
  await writeFile(abs, `${JSON.stringify(packet, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  return path.relative(cwd, abs).replaceAll("\\", "/");
}

export type CloudAsk = (packet: unknown) => Promise<string>;
export type CloudSendOptions = { retries?: number; timeoutMs?: number };

class CloudSendTimeoutError extends Error {
  constructor(attempt: number, timeoutMs: number) {
    super(`Cloud send attempt ${attempt} timed out after ${timeoutMs}ms; not retrying because the provider request may still be in flight`);
    this.name = "CloudSendTimeoutError";
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, attempt: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new CloudSendTimeoutError(attempt, timeoutMs)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => { if (timer) clearTimeout(timer); });
}

export async function sendCloudPacketWithRetry(packet: unknown, ask: CloudAsk, options: CloudSendOptions = {}) {
  const retries = options.retries ?? 1;
  const timeoutMs = options.timeoutMs ?? 60_000;
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
    try {
      return await withTimeout(ask(packet), timeoutMs, attempt);
    } catch (error) {
      lastError = error;
      if (error instanceof CloudSendTimeoutError) break;
      if (attempt > retries) break;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function packetCommand(opts: { files?: string[]; error?: string; from?: string; send?: boolean; write?: string }) {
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

  if (opts.write) {
    const written = await writePacketExport(cwd, opts.write, packet);
    console.log(`Wrote redacted cloud packet to ${written}. Review it before sharing or sending.`);
  }

  if (!opts.send) return;
  if (packet.overBudget) throw new Error("Refusing to send cloud packet because it exceeds context.max_cloud_tokens after trimming.");
  console.log(formatFullPacketReview(packet));
  const approval = await prompts({ type: "confirm", name: "ok", message: `Send the full reviewed packet above to ${config.cloud.provider}/${config.cloud.model}?`, initial: false });
  let auditRecord: { id: number; packetHash: string } | undefined;
  if (config.privacy.audit_cloud_calls) {
    auditRecord = saveAuditRecord(cwd, {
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
    if (auditRecord) updateAuditOutcome(cwd, auditRecord.id, { status: "cancelled" });
    console.log(auditRecord ? `Cancelled. Audit metadata saved with packet hash ${auditRecord.packetHash}.` : "Cancelled.");
    return;
  }
  try {
    if (config.cloud.provider !== "anthropic") throw new Error(`Cloud provider ${config.cloud.provider} not implemented yet`);
    const provider = new AnthropicProvider(config.cloud.model);
    const answer = await sendCloudPacketWithRetry(packet, (payload) => provider.ask(payload));
    if (auditRecord) updateAuditOutcome(cwd, auditRecord.id, { status: "sent", response: answer });
    console.log(answer);
    if (auditRecord) console.log(`Audit metadata saved with packet hash ${auditRecord.packetHash}.`);
  } catch (error) {
    if (auditRecord) updateAuditOutcome(cwd, auditRecord.id, { status: "failed", error: (error as Error).message });
    throw error;
  }
}
