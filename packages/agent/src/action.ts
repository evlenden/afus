export type FinalAnswerAction = { type: "final_answer"; message: string };
export type ToolCallAction = {
  type: "tool_call";
  tool: string;
  args: Record<string, unknown>;
  reason?: string;
};
export type EscalationAction = { type: "request_escalation"; reason: string };
export type ModelAction = FinalAnswerAction | ToolCallAction | EscalationAction;

export function parseModelAction(raw: string): ModelAction {
  const trimmed = raw.trim();
  const jsonText = trimmed.startsWith("{") ? trimmed : trimmed.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("Model did not return a JSON object");
  const parsed = JSON.parse(jsonText) as Partial<ModelAction>;
  if (parsed.type === "final_answer" && typeof (parsed as any).message === "string") return parsed as FinalAnswerAction;
  if (parsed.type === "request_escalation" && typeof (parsed as any).reason === "string") return parsed as EscalationAction;
  if (parsed.type === "tool_call" && typeof (parsed as any).tool === "string" && typeof (parsed as any).args === "object") return parsed as ToolCallAction;
  throw new Error(`Invalid model action: ${jsonText}`);
}
