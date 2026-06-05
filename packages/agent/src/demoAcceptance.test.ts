import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AfusConfigSchema } from "@afus/privacy";
import { runHtmlDemoAcceptance } from "./demoAcceptance.js";
import type { LocalProvider } from "./agentLoop.js";

function config() {
  return AfusConfigSchema.parse({
    local: { provider: "llama.cpp", model: "qwen-coder.gguf", baseUrl: "http://127.0.0.1:8081", temperature: 0.1 },
    cloud: { provider: "anthropic", model: "claude-sonnet", mode: "manual_only" },
    privacy: { require_confirmation: true, audit_cloud_calls: true, never_send: [] },
    permissions: { read: { default: "allow" }, edit: { default: "ask" }, bash: { default: "ask", allow: [], deny: [] } },
    context: { max_cloud_tokens: 12000, include_git_diff: true, include_test_output: true, include_local_attempts: true }
  });
}

async function makeCwd() {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-html-demo-"));
  await fs.writeFile(path.join(cwd, "README.md"), "# demo\n", "utf8");
  return cwd;
}

describe("runHtmlDemoAcceptance", () => {
  it("rejects acceptance target files that escape the repository", async () => {
    const cwd = await makeCwd();
    const provider: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat() {
        return JSON.stringify({ type: "final_answer", message: "done" });
      }
    };

    const result = await runHtmlDemoAcceptance({
      cwd,
      task: "Validate outside file",
      config: config(),
      provider,
      file: "../outside.html",
      maxRepairAttempts: 0
    });

    expect(result.passed).toBe(false);
    expect(result.diagnostics).toContain("invalid target file");
  });

  it("does not auto-approve edits to files outside the acceptance target", async () => {
    const cwd = await makeCwd();
    const provider: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat(messages) {
        if (messages.some((message) => message.content.includes("user denied write_file"))) {
          return JSON.stringify({ type: "final_answer", message: "denied" });
        }
        return JSON.stringify({ type: "write_file", args: { path: "other.html", lines: ["<h1>wrong target</h1>"] } });
      }
    };

    const result = await runHtmlDemoAcceptance({
      cwd,
      task: "Create a playable tic tac toe game in index.html",
      config: config(),
      provider,
      maxRepairAttempts: 0
    });

    expect(result.passed).toBe(false);
    await expect(fs.readFile(path.join(cwd, "other.html"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("fails after repair attempts are exhausted", async () => {
    const cwd = await makeCwd();
    const provider: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat() {
        return JSON.stringify({
          type: "write_file",
          args: { path: "index.html", lines: ["<!doctype html>", "<title>Tic Tac Toe</title>", "<p>not a game</p>"] }
        });
      }
    };

    const result = await runHtmlDemoAcceptance({
      cwd,
      task: "Create a playable tic tac toe game in index.html",
      config: config(),
      provider,
      maxRepairAttempts: 0
    });

    expect(result.passed).toBe(false);
    expect(result.diagnostics).toContain("expected exactly 9 playable cells");
  });

  it("repairs the demo once when validation finds an incomplete tic tac toe board", async () => {
    const cwd = await makeCwd();
    let calls = 0;
    const provider: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat() {
        calls += 1;
        if (calls === 1) {
          return JSON.stringify({
            type: "write_file",
            args: {
              path: "index.html",
              lines: [
                "<!doctype html>",
                "<html><head><title>Tic Tac Toe</title></head><body>",
                "<div id='board'></div><button id='reset'>Reset</button>",
                "<script>const wins = [[0,1,2]]; function winner(){ return wins[0]; }</script>",
                "</body></html>"
              ]
            }
          });
        }
        if (calls === 2) return JSON.stringify({ type: "final_answer", message: "Created incomplete demo" });
        if (calls === 3) {
          return JSON.stringify({
            type: "write_file",
            args: {
              path: "index.html",
              lines: [
                "<!doctype html>",
                "<html><head><title>Tic Tac Toe</title></head><body>",
                "<h1>Tic Tac Toe</h1><div id='status'>Player X's turn</div><div id='board'>",
                "<button class='cell' data-index='0'></button><button class='cell' data-index='1'></button><button class='cell' data-index='2'></button>",
                "<button class='cell' data-index='3'></button><button class='cell' data-index='4'></button><button class='cell' data-index='5'></button>",
                "<button class='cell' data-index='6'></button><button class='cell' data-index='7'></button><button class='cell' data-index='8'></button>",
                "</div><button id='reset'>Reset</button>",
                "<script>const board=Array(9).fill('');let currentPlayer='X';const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];function winner(){return wins.find(([a,b,c])=>board[a]&&board[a]===board[b]&&board[a]===board[c]);}document.querySelectorAll('.cell').forEach((cell)=>cell.addEventListener('click',()=>{const i=Number(cell.dataset.index);if(board[i]||winner())return;board[i]=currentPlayer;cell.textContent=currentPlayer;if(winner())status.textContent=`Player ${currentPlayer} wins!`;else if(board.every(Boolean))status.textContent='Draw!';else{currentPlayer=currentPlayer==='X'?'O':'X';status.textContent=`Player ${currentPlayer} turn`;}}));document.getElementById('reset').addEventListener('click',()=>location.reload());</script>",
                "</body></html>"
              ]
            }
          });
        }
        return JSON.stringify({ type: "final_answer", message: "Repaired and validated index.html" });
      }
    };

    const result = await runHtmlDemoAcceptance({
      cwd,
      task: "Create a playable tic tac toe game in index.html",
      config: config(),
      provider
    });

    expect(result.passed).toBe(true);
    expect(result.diagnostics).toContain("9 cells");
    expect(result.message).toContain("Repaired and validated");
  });

  it("drives Afus to create and validate a playable tic tac toe HTML demo", async () => {
    const cwd = await makeCwd();
    let calls = 0;
    const provider: LocalProvider = {
      async isReachable() {
        return true;
      },
      async chat() {
        calls += 1;
        if (calls === 1) {
          return JSON.stringify({
            type: "write_file",
            args: {
              path: "index.html",
              lines: [
                "<!doctype html>",
                "<html><head><title>Tic Tac Toe</title></head><body>",
                "<h1>Tic Tac Toe</h1>",
                "<div id='status'>Player X's turn</div>",
                "<div id='board'>",
                "<button class='cell' data-index='0'></button><button class='cell' data-index='1'></button><button class='cell' data-index='2'></button>",
                "<button class='cell' data-index='3'></button><button class='cell' data-index='4'></button><button class='cell' data-index='5'></button>",
                "<button class='cell' data-index='6'></button><button class='cell' data-index='7'></button><button class='cell' data-index='8'></button>",
                "</div><button id='reset'>Reset</button>",
                "<script>",
                "const board = Array(9).fill('');",
                "let currentPlayer = 'X';",
                "const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];",
                "function winner(){ return wins.find(([a,b,c]) => board[a] && board[a] === board[b] && board[a] === board[c]); }",
                "function play(i, cell){ if (board[i] || winner()) return; board[i] = currentPlayer; cell.textContent = currentPlayer; if (winner()) status.textContent = `Player ${currentPlayer} wins!`; else if (board.every(Boolean)) status.textContent = 'Draw!'; else { currentPlayer = currentPlayer === 'X' ? 'O' : 'X'; status.textContent = `Player ${currentPlayer}\\'s turn`; } }",
                "document.querySelectorAll('.cell').forEach((cell) => cell.addEventListener('click', () => play(Number(cell.dataset.index), cell)));",
                "document.getElementById('reset').addEventListener('click', () => location.reload());",
                "</script></body></html>"
              ]
            }
          });
        }
        if (calls === 2) return JSON.stringify({ type: "final_answer", message: "Created and validated index.html" });
        return JSON.stringify({ type: "final_answer", message: "Created and validated index.html" });
      }
    };

    const result = await runHtmlDemoAcceptance({
      cwd,
      task: "Create a playable tic tac toe game in index.html",
      config: config(),
      provider
    });

    expect(result.passed).toBe(true);
    expect(result.file).toBe("index.html");
    expect(result.diagnostics).toContain("9 cells");
    expect(result.message).toContain("Created and validated");
  });
});
