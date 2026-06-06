import { describe, expect, it } from "vitest";
import { validateHtmlDemoInBrowser } from "./browserValidation.js";

const playableHtml = `<!doctype html><html><body>
<h1>Tic Tac Toe</h1><div id="status">Player X's turn</div><div id="board">
<button class="cell" data-index="0"></button><button class="cell" data-index="1"></button><button class="cell" data-index="2"></button>
<button class="cell" data-index="3"></button><button class="cell" data-index="4"></button><button class="cell" data-index="5"></button>
<button class="cell" data-index="6"></button><button class="cell" data-index="7"></button><button class="cell" data-index="8"></button>
</div><button id="reset">Reset</button>
<script>
const board = Array(9).fill('');
let currentPlayer = 'X';
const status = document.getElementById('status');
const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function winner(){ return wins.find(([a,b,c]) => board[a] && board[a] === board[b] && board[a] === board[c]); }
document.querySelectorAll('.cell').forEach((cell) => cell.addEventListener('click', () => {
  const i = Number(cell.dataset.index);
  if (board[i] || winner()) return;
  board[i] = currentPlayer;
  cell.textContent = currentPlayer;
  if (winner()) status.textContent = \`Player \${currentPlayer} wins!\`;
  else if (board.every(Boolean)) status.textContent = 'Draw!';
  else { currentPlayer = currentPlayer === 'X' ? 'O' : 'X'; status.textContent = \`Player \${currentPlayer}'s turn\`; }
}));
document.getElementById('reset').addEventListener('click', () => { board.fill(''); document.querySelectorAll('.cell').forEach(c => c.textContent=''); currentPlayer='X'; status.textContent="Player X's turn"; });
</script></body></html>`;

describe("validateHtmlDemoInBrowser", () => {
  it("simulates clicks and verifies a playable tic tac toe win/reset flow", () => {
    const result = validateHtmlDemoInBrowser(playableHtml, { kind: "tic-tac-toe" });

    expect(result.passed).toBe(true);
    expect(result.checks).toContain("browser click simulation: X wins top row");
    expect(result.checks).toContain("browser reset simulation: board clears");
  });

  it("fails when cells have static markup but no click handlers", () => {
    const html = playableHtml.replace(/document\.querySelectorAll[\s\S]*?<\/script>/, "</script>");

    const result = validateHtmlDemoInBrowser(html, { kind: "tic-tac-toe" });

    expect(result.passed).toBe(false);
    expect(result.failures.join("\n")).toContain("clicking cells did not produce expected X/O moves");
  });

  it("rejects dangerous scripts without executing generated code", () => {
    delete process.env.AFUS_BROWSER_VALIDATION_ESCAPED;
    const html = playableHtml.replace("</script>", "Array.constructor('return process')().env.AFUS_BROWSER_VALIDATION_ESCAPED='1';</script>");

    const result = validateHtmlDemoInBrowser(html, { kind: "tic-tac-toe" });

    expect(result.passed).toBe(false);
    expect(result.failures.join("\n")).toContain("unsafe script pattern");
    expect(process.env.AFUS_BROWSER_VALIDATION_ESCAPED).toBeUndefined();
  });
});
