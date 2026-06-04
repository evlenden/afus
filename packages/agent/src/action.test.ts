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

  it("rejects non-json", () => {
    expect(() => parseModelAction("hello")).toThrow(/JSON/);
  });
});
