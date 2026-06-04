import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AfusConfigSchema } from "@afus/privacy";
import { startAgentLoop } from "./agentLoop.js";

const config = AfusConfigSchema.parse({
  local: { provider: "fake", model: "fake", temperature: 0.1 },
  cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
  privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [".env*"] },
  permissions: { read: { default: "allow" }, edit: { default: "deny" }, bash: { default: "deny", allow: [], deny: [] } },
  context: { max_cloud_tokens: 12000, include_git_diff: false, include_test_output: true, include_local_attempts: true }
});

describe("startAgentLoop", () => {
  it("executes model JSON tool calls and returns final answer with observations", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-loop-"));
    await fs.writeFile(path.join(cwd, "target.txt"), "hello from repo\n");

    const calls: string[] = [];
    const provider = {
      async isReachable() {
        return true;
      },
      async chat(messages: Array<{ role: string; content: string }>) {
        calls.push(messages.map((message) => message.content).join("\n"));
        if (calls.length === 1) {
          return JSON.stringify({ type: "tool_call", tool: "read_file", args: { path: "target.txt" }, reason: "inspect file" });
        }
        return JSON.stringify({ type: "final_answer", message: "Read the file successfully." });
      }
    };

    const result = await startAgentLoop("inspect target", config, cwd, { provider });

    expect(result.message).toBe("Read the file successfully.");
    expect(result.session.done).toBe(true);
    expect(result.session.steps).toBe(2);
    expect(calls[1]).toContain("hello from repo");
  });

  it("ignores model-supplied cwd overrides when dispatching tools", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-loop-safe-"));
    await fs.writeFile(path.join(cwd, "etc-hostname"), "repo file\n");
    const provider = {
      async isReachable() {
        return true;
      },
      async chat() {
        return JSON.stringify({ type: "tool_call", tool: "read_file", args: { cwd: "/", path: "etc/hostname" } });
      }
    };

    const result = await startAgentLoop("try escape", config, cwd, { provider, maxSteps: 1 });

    expect(JSON.stringify(result.session.messages)).toContain("/tmp/afus-loop-safe-");
    expect(JSON.stringify(result.session.messages)).not.toContain("open '/etc/hostname'");
  });
});
