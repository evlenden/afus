export type HtmlDemoKind = "tic-tac-toe";
export type HtmlDemoValidationResult = { passed: boolean; checks: string[]; failures: string[]; diagnostics: string };

function extractScripts(html: string) {
  return Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)).map((match) => match[1]);
}

function validateTicTacToe(html: string): HtmlDemoValidationResult {
  const checks: string[] = [];
  const failures: string[] = [];

  if (/tic\s*tac\s*toe/i.test(html)) checks.push("title mentions Tic Tac Toe");
  else failures.push("missing Tic Tac Toe title/text");

  const cellElements = html.match(/<(?:button|div)[^>]*class=['\"][^'\"]*\bcell\b[^'\"]*['\"][^>]*>/gi) ?? [];
  const dataIndexes = new Set(Array.from(html.matchAll(/data-index=['\"]([0-8])['\"]/gi)).map((match) => match[1]));
  const ambiguousCellIds = cellElements.filter((element) => /\bid=['\"]0[0-8]['\"]/i.test(element));
  if (cellElements.length === 9 && dataIndexes.size === 9) checks.push("9 cells found");
  else failures.push(`expected exactly 9 playable cells with data-index 0-8, found ${cellElements.length} cells and ${dataIndexes.size} indexes`);
  if (ambiguousCellIds.length > 0) failures.push("ambiguous cell ids found; use data-index 0-8 instead of ids like 00/01");

  if (/\b(winner|winning|wins|checkWin|winningCombos?)\b/i.test(html) && /\bdraw\b/i.test(html)) checks.push("win/draw logic found");
  else failures.push("missing win/draw logic");

  if (/<button[^>]*(?:id=['\"]reset['\"]|onclick=['\"][^'\"]*reset)|resetGame|addEventListener\(['\"]click['\"][^)]*reset/is.test(html)) checks.push("reset control found");
  else failures.push("missing reset control");

  if (/addEventListener\(['\"]click|onclick=/i.test(html)) checks.push("click handlers found");
  else failures.push("missing click handlers");

  const scripts = extractScripts(html);
  if (scripts.length === 0) failures.push("missing script tag");
  for (const script of scripts) {
    try {
      new Function(script);
    } catch (error: any) {
      failures.push(`script syntax error: ${error.message}`);
    }
  }
  if (scripts.length > 0 && !failures.some((failure) => failure.startsWith("script syntax error"))) checks.push("script syntax valid");

  return { passed: failures.length === 0, checks, failures, diagnostics: [...checks, ...failures].join("; ") };
}

export function validateHtmlDemoArtifact(html: string, options: { kind: HtmlDemoKind }): HtmlDemoValidationResult {
  switch (options.kind) {
    case "tic-tac-toe":
      return validateTicTacToe(html);
    default:
      throw new Error(`Unsupported HTML demo kind ${(options as any).kind}`);
  }
}
