export type FinalAnswerAction = { type: "final_answer"; message: string };
export type ToolCallAction = {
  type: "tool_call";
  tool: string;
  args: Record<string, unknown>;
  reason?: string;
};
export type EscalationAction = { type: "request_escalation"; reason: string };
export type ModelAction = FinalAnswerAction | ToolCallAction | EscalationAction;

const knownToolNames = new Set([
  "read_file",
  "list_files",
  "search_text",
  "git_diff",
  "apply_patch",
  "run_command",
  "write_file",
  "build_packet",
  "ask_cloud"
]);

function extractJsonObject(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return candidate.startsWith("{") ? candidate : candidate.match(/\{[\s\S]*\}/)?.[0];
}

function parseJsonWithRepair(jsonText: string) {
  try {
    return JSON.parse(jsonText) as Partial<ModelAction>;
  } catch (error) {
    if (!(error instanceof SyntaxError) || !/Bad escaped character/.test(error.message)) throw error;
    const repaired = jsonText.replace(/\\([^"\\/bfnrtu])/g, "$1");
    return JSON.parse(repaired) as Partial<ModelAction>;
  }
}

function isPlainArgs(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function parseModelAction(raw: string): ModelAction {
  const jsonText = extractJsonObject(raw);
  if (!jsonText) throw new Error("Model did not return a JSON object");
  const parsed = parseJsonWithRepair(jsonText);
  if (parsed.type === "final_answer" && typeof (parsed as any).message === "string") return parsed as FinalAnswerAction;
  if (parsed.type === "request_escalation" && typeof (parsed as any).reason === "string") return parsed as EscalationAction;
  if (parsed.type === "tool_call" && typeof (parsed as any).tool === "string" && isPlainArgs((parsed as any).args)) return parsed as ToolCallAction;
  if (typeof parsed.type === "string" && knownToolNames.has(parsed.type) && isPlainArgs((parsed as any).args)) {
    return { type: "tool_call", tool: parsed.type, args: (parsed as any).args };
  }
  throw new Error(`Invalid model action: ${jsonText}`);
}
