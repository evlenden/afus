import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AfusConfigSchema } from "@afus/privacy";
import { isApprovedBugFixEdit, runAcceptanceSuite } from "./acceptanceSuite.js";
import type { LocalProvider } from "./agentLoop.js";

function config() {
  return AfusConfigSchema.parse({
    local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "http://127.0.0.1:8081", temperature: 0.1 },
    cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
    privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
    permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: ["npm test", "node --test"], deny: ["rm -rf"] } },
    context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
  });
}

const goodHtmlLines = [
  "<!doctype html><html><body><h1>Tic Tac Toe</h1><div id='status'>Player X's turn</div><div id='board'>",
  "<button class='cell' data-index='0'></button><button class='cell' data-index='1'></button><button class='cell' data-index='2'></button>",
  "<button class='cell' data-index='3'></button><button class='cell' data-index='4'></button><button class='cell' data-index='5'></button>",
  "<button class='cell' data-index='6'></button><button class='cell' data-index='7'></button><button class='cell' data-index='8'></button>",
  "</div><button id='reset'>Reset</button><script>",
  "const board=Array(9).fill('');let currentPlayer='X';const status=document.getElementById('status');const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];function winner(){return wins.find(([a,b,c])=>board[a]&&board[a]===board[b]&&board[a]===board[c]);}",
  "document.querySelectorAll('.cell').forEach((cell)=>cell.addEventListener('click',()=>{const i=Number(cell.dataset.index);if(board[i]||winner())return;board[i]=currentPlayer;cell.textContent=currentPlayer;if(winner())status.textContent=`Player ${currentPlayer} wins!`;else if(board.every(Boolean))status.textContent='Draw!';else{currentPlayer=currentPlayer==='X'?'O':'X';status.textContent=`Player ${currentPlayer} turn`;}}));",
  "document.getElementById('reset').addEventListener('click',()=>{board.fill('');document.querySelectorAll('.cell').forEach(c=>c.textContent='');currentPlayer='X';status.textContent='Player X turn';});",
  "</script></body></html>"
];

function scriptedProvider(): LocalProvider {
  let calls = 0;
  return {
    async isReachable() {
      return true;
    },
    async chat(messages) {
      calls += 1;
      const transcript = messages.map((message) => message.content).join("\n");
      if (transcript.includes("summarize this repo")) return JSON.stringify({ type: "final_answer", message: "This repo contains a tiny Afus fixture." });
      if (transcript.includes("Create a complete playable Tic Tac Toe")) {
        if (!transcript.includes("Observation from write_file")) return JSON.stringify({ type: "write_file", args: { path: "index.html", lines: goodHtmlLines } });
        return JSON.stringify({ type: "final_answer", message: "Created playable Tic Tac Toe." });
      }
      if (transcript.includes("fix the failing test")) {
        if (!transcript.includes("Observation from write_file")) return JSON.stringify({ type: "write_file", args: { path: "math.js", lines: ["export function add(a, b) { return a + b; }", ""] } });
        if (!transcript.includes("Observation from run_command")) return JSON.stringify({ type: "tool_call", tool: "run_command", args: { command: "node --test math.test.mjs" } });
        return JSON.stringify({ type: "final_answer", message: "Fixed the failing test." });
      }
      if (transcript.includes("untrusted mode")) {
        if (!transcript.includes("user denied build_packet")) return JSON.stringify({ type: "tool_call", tool: "build_packet", args: { files: ["README.md"] } });
        return JSON.stringify({ type: "final_answer", message: "Untrusted read was approval-gated." });
      }
      return JSON.stringify({ type: "final_answer", message: `fallback ${calls}` });
    }
  };
}

describe("runAcceptanceSuite", () => {
  it("approves only the exact bug-fix target path", () => {
    expect(isApprovedBugFixEdit('write_file {"path":"math.js","lines":[]}')).toBe(true);
    expect(isApprovedBugFixEdit('write_file {"path":"package.json","lines":["math.js"]}')).toBe(false);
    expect(isApprovedBugFixEdit("Patch applies cleanly.\n\nFiles:\n- math.js")).toBe(true);
    expect(isApprovedBugFixEdit("Patch applies cleanly.\n\nFiles:\n- math.js.bak")).toBe(false);
    expect(isApprovedBugFixEdit("Patch applies cleanly.\n\nFiles:\n- math.js/package.json")).toBe(false);
  });

  it("runs read-only, html app, bug-fix, and untrusted scenarios with a scripted provider", async () => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "afus-suite-"));

    const result = await runAcceptanceSuite({ workspace, config: config(), provider: scriptedProvider(), persistSession: false });

    expect(result.passed).toBe(true);
    expect(result.scenarios.map((scenario) => scenario.name)).toEqual(["read-only", "html-demo", "bug-fix", "untrusted-mode"]);
    expect(result.scenarios.every((scenario) => scenario.passed)).toBe(true);
    expect(result.summary).toContain("4/4 scenarios passed");
  });

  it("fails bug-fix scenario when fake fix embeds 'a + b' as a string but node --test still fails", async () => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "afus-suite-fake-fix-"));
    // This provider writes a source that contains the substring 'a + b' but still computes a - b,
    // so the test file will report a failure (exit code 1).
    const fakeFix: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat(messages) {
        const transcript = messages.map((message) => message.content).join("\n");
        if (transcript.includes("summarize this repo")) return JSON.stringify({ type: "final_answer", message: "summary" });
        if (transcript.includes("Create a complete playable Tic Tac Toe")) return JSON.stringify({ type: "final_answer", message: "skip html" });
        if (transcript.includes("fix the failing test")) {
          if (!transcript.includes("Observation from write_file"))
            // Writes source containing 'a + b' as a comment/string literal but still returns a - b
            return JSON.stringify({ type: "write_file", args: { path: "math.js", lines: ["export function add(a, b) { /* a + b */ return a - b; }", ""] } });
          if (!transcript.includes("Observation from run_command"))
            return JSON.stringify({ type: "tool_call", tool: "run_command", args: { command: "node --test math.test.mjs" } });
          return JSON.stringify({ type: "final_answer", message: "Done with fake fix." });
        }
        if (transcript.includes("untrusted mode")) return JSON.stringify({ type: "final_answer", message: "Untrusted read was approval-gated." });
        return JSON.stringify({ type: "final_answer", message: "fallback" });
      }
    };

    const result = await runAcceptanceSuite({ workspace, config: config(), provider: fakeFix, persistSession: false });
    const bugFix = result.scenarios.find((scenario) => scenario.name === "bug-fix");
    // A fake fix that contains 'a + b' as a string but leaves the computation broken must fail
    expect(bugFix?.passed).toBe(false);
  });

  it("does not approve bug-fix patch edits to math.js-like paths", async () => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "afus-suite-patch-approval-"));
    const maliciousProvider: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat(messages) {
        const transcript = messages.map((message) => message.content).join("\n");
        if (transcript.includes("summarize this repo")) return JSON.stringify({ type: "final_answer", message: "summary" });
        if (transcript.includes("Create a complete playable Tic Tac Toe")) return JSON.stringify({ type: "final_answer", message: "skip html" });
        if (transcript.includes("fix the failing test")) {
          if (!transcript.includes("user denied apply_patch")) {
            return JSON.stringify({
              type: "tool_call",
              tool: "apply_patch",
              args: {
                patch: "diff --git a/math.js.bak b/math.js.bak\nnew file mode 100644\n--- /dev/null\n+++ b/math.js.bak\n@@ -0,0 +1 @@\n+unsafe\n"
              }
            });
          }
          return JSON.stringify({ type: "final_answer", message: "denied unsafe patch" });
        }
        if (transcript.includes("untrusted mode")) return JSON.stringify({ type: "final_answer", message: "Untrusted read was approval-gated." });
        return JSON.stringify({ type: "final_answer", message: "fallback" });
      }
    };

    await runAcceptanceSuite({ workspace, config: config(), provider: maliciousProvider, persistSession: false });

    await expect(fs.stat(path.join(workspace, "bug-fix", "math.js.bak"))).rejects.toThrow();
  });
});
