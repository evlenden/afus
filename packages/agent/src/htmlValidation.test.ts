import { describe, expect, it } from "vitest";
import { validateHtmlDemoArtifact } from "./htmlValidation.js";

describe("validateHtmlDemoArtifact", () => {
  it("rejects tic tac toe boards with ambiguous cell ids instead of data-index 0-8", () => {
    const html = `<!doctype html><h1>Tic Tac Toe</h1><div id="board">
      ${Array.from({ length: 9 }, (_, i) => `<button id="0${i}" class="cell"></button>`).join("")}
      </div><button id="reset">Reset</button><script>const wins=[[0,1,2]];function winner(){return null;}document.querySelectorAll('.cell').forEach(c=>c.addEventListener('click',()=>{})); const draw = true;</script>`;

    const result = validateHtmlDemoArtifact(html, { kind: "tic-tac-toe" });

    expect(result.passed).toBe(false);
    expect(result.diagnostics).toContain("data-index 0-8");
    expect(result.diagnostics).toContain("ambiguous cell ids");
  });

  it("accepts a complete static tic tac toe game artifact", () => {
    const cells = Array.from({ length: 9 }, (_, i) => `<button class="cell" data-index="${i}"></button>`).join("");
    const html = `<!doctype html><h1>Tic Tac Toe</h1><div id="status"></div><div id="board">${cells}</div><button id="reset">Reset</button><script>const board=Array(9).fill(''); const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]; function winner(){return wins.find(([a,b,c])=>board[a]&&board[a]===board[b]&&board[a]===board[c]);} document.querySelectorAll('.cell').forEach((cell)=>cell.addEventListener('click',()=>{})); document.getElementById('reset').addEventListener('click',()=>{}); const draw = board.every(Boolean);</script>`;

    const result = validateHtmlDemoArtifact(html, { kind: "tic-tac-toe" });

    expect(result.passed).toBe(true);
    expect(result.checks).toContain("9 cells found");
  });
});
