import { buildContext } from "@afus/context";
import { AnthropicProvider } from "@afus/providers";
import { buildPacket, formatFullPacketReview, formatPacketPreview, type AfusConfig } from "@afus/privacy";
import { createLocalProvider, localProviderUnavailableMessage } from "./providerFactory.js";
import { createSession, saveSession, saveAudit, type AfusSession } from "@afus/storage";
import { availableTools, previewPatch, toolRegistry, type ToolName } from "@afus/tools";
import { parseModelAction } from "./action.js";
import { confirmPermission, type PermissionKind } from "./permissions.js";
import { isStuck } from "./stuckDetector.js";

export type LocalChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type LocalProvider = {
  isReachable(): Promise<boolean>;
  chat(messages: LocalChatMessage[], temperature?: number): Promise<string>;
};
export type AgentLoopOptions = {
  provider?: LocalProvider;
  maxSteps?: number;
  approve?: (kind: PermissionKind, summary: string, config: AfusConfig) => Promise<boolean>;
  persistSession?: boolean;
  session?: AfusSession;
  cloudAsk?: (packet: Awaited<ReturnType<typeof buildPacket>>) => Promise<string>;
  cloudTimeoutMs?: number;
};

export const systemPrompt = `You are Afus, a local-first coding agent.
You solve coding tasks by using tools.
Do not guess file contents.
Read files before editing them.
Prefer apply_patch over write_file.
For new single-file demos, write_file is acceptable when a unified diff would be fragile.
When using write_file for multiline HTML/JS, prefer args.lines as a string array instead of one escaped content string.
After editing, run the relevant tests.
If stuck, call build_packet. Only call ask_cloud after the user has approved the packet preview.
Return only valid JSON actions with shape {"type":"tool_call","tool":"read_file","args":{"path":"..."},"reason":"..."} or {"type":"final_answer","message":"..."}.`;

const toolPermission: Record<string, PermissionKind> = {
  read_file: "read",
  list_files: "read",
  search_text: "read",
  git_diff: "read",
  build_packet: "read",
  apply_patch: "edit",
  write_file: "edit",
  run_command: "bash",
  ask_cloud: "cloud"
};

async function persistIfNeeded(cwd: string, session: AfusSession, options: AgentLoopOptions) {
  if (options.persistSession ?? true) await saveSession(cwd, session);
}

function looksLikeMalformedAction(content: string) {
  return /\b(tool_call|final_answer|request_escalation|read_file|list_files|search_text|git_diff|apply_patch|run_command|write_file|ask_cloud|build_packet)\b|"(?:type|tool|args)"\s*:/.test(content);
}

const actionLikeValues = new Set([
  "tool_call",
  "final_answer",
  "request_escalation",
  "read_file",
  "list_files",
  "search_text",
  "git_diff",
  "apply_patch",
  "run_command",
  "write_file",
  "ask_cloud",
  "build_packet"
]);

function sanitizeCloudJsonString(value: string): string {
  const fragmentSanitized = sanitizeEmbeddedCloudJson(value);
  return fragmentSanitized
    .replace(/"type"\s*:\s*"(tool_call|final_answer|request_escalation|read_file|list_files|search_text|git_diff|apply_patch|run_command|write_file|ask_cloud|build_packet)"/g, '"type":"cloud_advisory_$1"')
    .replace(/"tool"\s*:\s*"(run_command|apply_patch|write_file|read_file|list_files|search_text|git_diff|ask_cloud|build_packet)"/g, '"tool":"cloud_advisory_$1"');
}

function sanitizeCloudJsonValue(value: unknown): unknown {
  if (typeof value === "string") return sanitizeCloudJsonString(value);
  if (Array.isArray(value)) return value.map(sanitizeCloudJsonValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => {
    if ((key === "type" || key === "tool") && typeof entry === "string" && actionLikeValues.has(entry)) {
      return [key, `cloud_advisory_${entry}`];
    }
    return [key, sanitizeCloudJsonValue(entry)];
  }));
}

function parseCloudJsonCandidate(candidate: string): unknown {
  try {
    return JSON.parse(candidate);
  } catch (firstError) {
    if (!candidate.includes('\\"')) throw firstError;
    return JSON.parse(candidate.replaceAll('\\"', '"'));
  }
}

function sanitizeCloudJsonCandidate(candidate: string) {
  return JSON.stringify(sanitizeCloudJsonValue(parseCloudJsonCandidate(candidate)));
}

function findJsonFragmentEnd(text: string, start: number): number | undefined {
  const opening = text[start];
  const closing = opening === "{" ? "}" : opening === "[" ? "]" : undefined;
  if (!closing) return undefined;
  const stack = [closing];
  let inString = false;
  let escaped = false;
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === "{") stack.push("}");
    else if (char === "[") stack.push("]");
    else if (char === stack.at(-1)) {
      stack.pop();
      if (stack.length === 0) return index + 1;
    }
  }
  return undefined;
}

function sanitizeEmbeddedCloudJson(answer: string): string {
  let result = "";
  let index = 0;
  while (index < answer.length) {
    const char = answer[index];
    if (char !== "{" && char !== "[") {
      result += char;
      index += 1;
      continue;
    }
    const end = findJsonFragmentEnd(answer, index);
    if (!end) {
      result += char;
      index += 1;
      continue;
    }
    const fragment = answer.slice(index, end);
    try {
      result += sanitizeCloudJsonCandidate(fragment);
      index = end;
    } catch {
      result += char;
      index += 1;
    }
  }
  return result;
}

function sanitizeCloudResponse(answer: string): string {
  // Neutralize action-type and tool-name keys so cloud responses containing
  // action-shaped JSON cannot be ingested by the local model as executable instructions.
  const trimmed = answer.trim();
  const candidates = [trimmed];
  if (trimmed.includes('\\"')) candidates.push(trimmed.replaceAll('\\"', '"'));
  for (const candidate of candidates) {
    if (!candidate.startsWith("{") && !candidate.startsWith("[")) continue;
    try {
      return sanitizeCloudJsonCandidate(candidate);
    } catch {
      // Fall back to embedded-fragment and regex neutralization for non-JSON cloud prose.
    }
  }
  const fragmentSanitized = sanitizeEmbeddedCloudJson(answer);
  return fragmentSanitized
    .replace(/"type"\s*:\s*"(tool_call|final_answer|request_escalation|read_file|list_files|search_text|git_diff|apply_patch|run_command|write_file|ask_cloud|build_packet)"/g, '"type":"cloud_advisory_$1"')
    .replace(/"tool"\s*:\s*"(run_command|apply_patch|write_file|read_file|list_files|search_text|git_diff|ask_cloud|build_packet)"/g, '"tool":"cloud_advisory_$1"');
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
        timer.unref?.();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function startAgentLoop(task: string, config: AfusConfig, cwd = process.cwd(), options: AgentLoopOptions = {}) {
  const session = options.session ?? createSession(task);
  if (options.session) {
    session.done = false;
    session.messages.push({ role: "user", content: task });
  }
  const provider = options.provider ?? createLocalProvider(config);
  const approve = options.approve ?? confirmPermission;
  const maxSteps = options.maxSteps ?? 12;
  const reachable = await provider.isReachable();
  if (!reachable) {
    await persistIfNeeded(cwd, session, options);
    return { session, message: localProviderUnavailableMessage(config) };
  }
  let lastPacket: Awaited<ReturnType<typeof buildPacket>> | undefined;

  let turnSteps = 0;
  while (!session.done && turnSteps < maxSteps) {
    turnSteps += 1;
    session.steps += 1;
    const content = await provider.chat(
      [
        { role: "system", content: `${systemPrompt}\nAvailable tools: ${JSON.stringify(availableTools)}` },
        ...session.messages.map((message) => ({
          role: message.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: message.content
        }))
      ],
      config.local.temperature
    );
    let action;
    try {
      action = parseModelAction(content);
    } catch (error: any) {
      const hasToolObservation = session.messages.some((message) => message.content.startsWith("Observation from "));
      if (hasToolObservation && content.trim() && !looksLikeMalformedAction(content)) {
        session.done = true;
        session.messages.push({ role: "assistant", content: content.trim() });
        await persistIfNeeded(cwd, session, options);
        return { session, message: content.trim() };
      }
      session.messages.push({ role: "user", content: `Observation: invalid JSON action: ${error.message}` });
      await persistIfNeeded(cwd, session, options);
      continue;
    }
    if (action.type === "final_answer") {
      session.done = true;
      session.messages.push({ role: "assistant", content: action.message });
      await persistIfNeeded(cwd, session, options);
      return { session, message: action.message };
    }
    if (action.type === "request_escalation") break;

    const permissionKind = toolPermission[action.tool];
    if (!permissionKind) {
      session.messages.push({ role: "user", content: `Observation: unknown tool ${action.tool}` });
      await persistIfNeeded(cwd, session, options);
      continue;
    }
    if (action.tool === "build_packet") {
      if (config.permissions.read.default !== "allow") {
        const safeArgs = { ...action.args };
        delete (safeArgs as Record<string, unknown>).cwd;
        const allowed = await approve("read", `build_packet ${JSON.stringify(safeArgs)}`, config);
        if (!allowed) {
          session.messages.push({ role: "user", content: "Observation: user denied build_packet" });
          await persistIfNeeded(cwd, session, options);
          continue;
        }
      }
      const files = await buildContext(cwd, Array.isArray(action.args.files) ? action.args.files.map(String) : []);
      lastPacket = await buildPacket({ cwd, config, task, files, localAttempts: session.localAttempts });
      session.messages.push({ role: "user", content: `Observation from build_packet:\n${formatPacketPreview(lastPacket)}` });
      await persistIfNeeded(cwd, session, options);
      continue;
    }
    if (action.tool === "ask_cloud") {
      if (!lastPacket) {
        session.messages.push({ role: "user", content: "Observation: build_packet must run before ask_cloud" });
        continue;
      }
      if (lastPacket.overBudget) {
        session.messages.push({ role: "user", content: "Observation: packet is over budget; ask_cloud blocked" });
        continue;
      }
      const allowed = await approve("cloud", `${formatPacketPreview(lastPacket)}\n\n${formatFullPacketReview(lastPacket)}`, config);
      let packetHash: string | undefined;
      if (config.privacy.audit_cloud_calls) {
        packetHash = saveAudit(cwd, {
          provider: config.cloud.provider,
          model: config.cloud.model,
          taskSummary: lastPacket.task,
          packet: lastPacket,
          included: lastPacket.snippets.map((snippet) => snippet.path),
          redactions: lastPacket.redactions,
          tokenEstimate: lastPacket.tokenEstimate,
          approved: allowed
        });
      }
      if (!allowed) {
        session.messages.push({ role: "user", content: packetHash ? `Observation: user denied cloud escalation; audit metadata saved with packet hash ${packetHash}` : "Observation: user denied cloud escalation" });
        continue;
      }
      try {
        const answer = await withTimeout((options.cloudAsk ?? ((packet) => new AnthropicProvider(config.cloud.model).ask(packet)))(lastPacket), options.cloudTimeoutMs ?? 120000, "cloud escalation");
        session.messages.push({ role: "user", content: `Observation from ask_cloud: ${sanitizeCloudResponse(answer)}` });
      } catch (error: any) {
        session.messages.push({ role: "user", content: `Observation from ask_cloud: ${error.message}` });
      }
      await persistIfNeeded(cwd, session, options);
      continue;
    }

    const safeArgs = { ...action.args };
    delete (safeArgs as Record<string, unknown>).cwd;
    const summary = action.tool === "run_command" ? String(safeArgs.command ?? "") : `${action.tool} ${JSON.stringify(safeArgs)}`;

    if (action.tool === "apply_patch") {
      try {
        const preview = await previewPatch({ cwd, patch: String(safeArgs.patch ?? "") });
        const previewSummary = `${preview.summary}\n\nFiles:\n${preview.files.map((file) => `- ${file}`).join("\n")}\n\n${preview.stderr ? `git apply --check stderr:\n${preview.stderr}` : "git apply --check passed."}`;
        if (!preview.ok) {
          session.messages.push({ role: "user", content: `Observation from apply_patch preview: ${previewSummary}` });
          await persistIfNeeded(cwd, session, options);
          continue;
        }
        const allowed = await approve("edit", previewSummary, config);
        if (!allowed) {
          session.messages.push({ role: "user", content: "Observation: user denied apply_patch" });
          await persistIfNeeded(cwd, session, options);
          continue;
        }
      } catch (error: any) {
        session.messages.push({ role: "user", content: `Observation from apply_patch preview: ${error.message}` });
        await persistIfNeeded(cwd, session, options);
        continue;
      }
    } else {
      const allowed = await approve(permissionKind, summary, config);
      if (!allowed) {
        session.messages.push({ role: "user", content: `Observation: user denied ${action.tool}` });
        await persistIfNeeded(cwd, session, options);
        continue;
      }
    }
    try {
      const result = await toolRegistry.run(action.tool as ToolName, { ...safeArgs, cwd });
      if (action.tool === "run_command" || action.tool === "apply_patch") session.localAttempts.push(JSON.stringify(result).slice(0, 1000));
      session.messages.push({ role: "user", content: `Observation from ${action.tool}: ${JSON.stringify(result).slice(0, 6000)}` });
    } catch (error: any) {
      session.messages.push({ role: "user", content: `Observation from ${action.tool}: ${error.message}` });
    }
    await persistIfNeeded(cwd, session, options);
    if (isStuck(session)) break;
  }

  if (config.permissions.read.default !== "allow") {
    const allowed = await approve("read", "build_packet fallback after local agent stopped", config);
    if (!allowed) {
      await persistIfNeeded(cwd, session, options);
      return {
        session,
        message: "Local agent stopped or got stuck.\n\nPacket build requires read approval and was denied. Run afus packet to review/edit the packet manually before any cloud escalation."
      };
    }
  }
  const files = await buildContext(cwd);
  const packet = await buildPacket({ cwd, config, task, files, localAttempts: session.localAttempts });
  await persistIfNeeded(cwd, session, options);
  return {
    session,
    message: `Local agent stopped or got stuck.\n\n${formatPacketPreview(packet)}\n\nRun afus packet to review/edit the packet before any cloud escalation.`
  };
}
