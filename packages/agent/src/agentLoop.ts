import { buildContext } from "@afus/context";
import { AnthropicProvider } from "@afus/providers";
import { buildPacket, formatPacketPreview, type AfusConfig } from "@afus/privacy";
import { createSession } from "@afus/storage";
import { availableTools, toolRegistry, type ToolName } from "@afus/tools";
import { parseModelAction } from "./action.js";
import { confirmPermission } from "./permissions.js";
import { isStuck } from "./stuckDetector.js";

export const systemPrompt = `You are Afus, a local-first coding agent.
You solve coding tasks by using tools.
Do not guess file contents.
Read files before editing them.
Prefer apply_patch over write_file.
After editing, run the relevant tests.
If stuck, call build_packet. Only call ask_cloud after the user has approved the packet preview.
Return only valid JSON actions with shape {"type":"tool_call","tool":"read_file","args":{"path":"..."},"reason":"..."} or {"type":"final_answer","message":"..."}.`;

const toolPermission: Record<string, "read" | "edit" | "bash" | "cloud"> = {
  read_file: "read", list_files: "read", search_text: "read", git_diff: "read", build_packet: "read",
  apply_patch: "edit", run_command: "bash", ask_cloud: "cloud"
};

export async function startAgentLoop(task: string, config: AfusConfig, cwd = process.cwd()) {
  const session = createSession(task);
  const provider = new (await import("@afus/providers")).OllamaProvider(undefined, config.local.model);
  const reachable = await provider.isReachable();
  if (!reachable) return { session, message: "Ollama is not reachable. Run afus doctor for setup details." };
  let lastPacket: Awaited<ReturnType<typeof buildPacket>> | undefined;

  while (!session.done && session.steps < 12) {
    session.steps += 1;
    const content = await provider.chat([
      { role: "system", content: `${systemPrompt}\nAvailable tools: ${JSON.stringify(availableTools)}` },
      ...session.messages.map((message) => ({ role: message.role === "assistant" ? "assistant" as const : "user" as const, content: message.content }))
    ], config.local.temperature);
    let action;
    try { action = parseModelAction(content); } catch (error: any) {
      session.messages.push({ role: "user", content: `Observation: invalid JSON action: ${error.message}` });
      continue;
    }
    if (action.type === "final_answer") {
      session.done = true;
      session.messages.push({ role: "assistant", content: action.message });
      return { session, message: action.message };
    }
    if (action.type === "request_escalation") break;

    const permissionKind = toolPermission[action.tool];
    if (!permissionKind) { session.messages.push({ role: "user", content: `Observation: unknown tool ${action.tool}` }); continue; }
    if (action.tool === "build_packet") {
      const files = await buildContext(cwd, Array.isArray(action.args.files) ? action.args.files.map(String) : []);
      lastPacket = await buildPacket({ cwd, config, task, files, localAttempts: session.localAttempts });
      session.messages.push({ role: "user", content: `Observation from build_packet:\n${formatPacketPreview(lastPacket)}` });
      continue;
    }
    if (action.tool === "ask_cloud") {
      if (!lastPacket) { session.messages.push({ role: "user", content: "Observation: build_packet must run before ask_cloud" }); continue; }
      if (lastPacket.overBudget) { session.messages.push({ role: "user", content: "Observation: packet is over budget; ask_cloud blocked" }); continue; }
      const allowed = await confirmPermission("cloud", formatPacketPreview(lastPacket), config);
      if (!allowed) { session.messages.push({ role: "user", content: "Observation: user denied cloud escalation" }); continue; }
      const answer = await new AnthropicProvider(config.cloud.model).ask(lastPacket);
      session.messages.push({ role: "user", content: `Observation from ask_cloud: ${answer}` });
      continue;
    }
    const summary = action.tool === "run_command" ? String(action.args.command ?? "") : `${action.tool} ${JSON.stringify(action.args)}`;
    const allowed = await confirmPermission(permissionKind, summary, config);
    if (!allowed) { session.messages.push({ role: "user", content: `Observation: user denied ${action.tool}` }); continue; }
    const safeArgs = { ...action.args };
    delete (safeArgs as Record<string, unknown>).cwd;
    const result = await toolRegistry.run(action.tool as ToolName, { ...safeArgs, cwd });
    if (action.tool === "run_command" || action.tool === "apply_patch") session.localAttempts.push(JSON.stringify(result).slice(0, 1000));
    session.messages.push({ role: "user", content: `Observation from ${action.tool}: ${JSON.stringify(result).slice(0, 6000)}` });
    if (isStuck(session)) break;
  }

  const files = await buildContext(cwd);
  const packet = await buildPacket({ cwd, config, task, files, localAttempts: session.localAttempts });
  return { session, message: `Local agent stopped or got stuck.\n\n${formatPacketPreview(packet)}\n\nRun afus packet to review/edit the packet before any cloud escalation.` };
}
