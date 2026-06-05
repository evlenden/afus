import { describe, expect, it } from "vitest";
import { parseModelAction } from "./action.js";

describe("parseModelAction", () => {
  it("parses tool calls", () => {
    expect(parseModelAction('{"type":"tool_call","tool":"read_file","args":{"path":"a.ts"}}')).toEqual({
      type: "tool_call",
      tool: "read_file",
      args: { path: "a.ts" }
    });
  });

  it("parses fenced json actions emitted by local models", () => {
    expect(parseModelAction('```json\n{"type":"final_answer","message":"done"}\n```')).toEqual({
      type: "final_answer",
      message: "done"
    });
  });

  it("normalizes direct tool-shaped actions into tool calls", () => {
    expect(parseModelAction('{"type":"write_file","args":{"path":"index.html","content":"hi"}}')).toEqual({
      type: "tool_call",
      tool: "write_file",
      args: { path: "index.html", content: "hi" }
    });
  });

  it("repairs invalid backslash escapes common in local model JSON strings", () => {
    expect(parseModelAction(`{"type":"final_answer","message":"it\\'s done"}`)).toEqual({
      type: "final_answer",
      message: "it's done"
    });
  });

  it("rejects null or array tool args", () => {
    expect(() => parseModelAction('{"type":"tool_call","tool":"read_file","args":null}')).toThrow(/Invalid model action/);
    expect(() => parseModelAction('{"type":"tool_call","tool":"read_file","args":[]}')).toThrow(/Invalid model action/);
  });

  it("rejects non-json", () => {
    expect(() => parseModelAction("hello")).toThrow(/JSON/);
  });
});
