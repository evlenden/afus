import { describe, expect, it } from "vitest";
import { renderAssistantMessage, renderChatIntro, renderPromptLabel, renderUserTurn } from "./chatUi.js";

describe("Claude-style chat UI", () => {
  it("renders a compact terminal intro with model, provider, cwd, and shortcut hints", () => {
    const text = renderChatIntro({ model: "Qwen2.5-Coder.gguf", provider: "llama.cpp", cwd: "/repo/project", color: false });

    expect(text).toContain("✻ Afus Code");
    expect(text).toContain("Qwen2.5-Coder.gguf via llama.cpp");
    expect(text).toContain("/repo/project");
    expect(text).toContain("/help");
    expect(text).toContain("/exit");
    expect(text).not.toContain("Afus v0.1");
  });

  it("renders user turns and assistant responses as Claude Code-like transcript blocks", () => {
    expect(renderPromptLabel({ color: false })).toBe("│ > ");
    expect(renderUserTurn("Create index.html", { color: false })).toContain("│ > Create index.html");

    const response = renderAssistantMessage(
      {
        message: "Created index.html\nRun it in a browser.",
        sessionId: "sess_123",
        elapsedMs: 1234,
        steps: 3
      },
      { color: false }
    );

    expect(response).toContain("● Created index.html");
    expect(response).toContain("  Run it in a browser.");
    expect(response).toContain("sess_123");
    expect(response).toContain("3 steps");
    expect(response).toContain("1.2s");
  });
});
