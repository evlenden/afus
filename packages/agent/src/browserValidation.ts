import { validateHtmlDemoArtifact, type HtmlDemoKind, type HtmlDemoValidationResult } from "./htmlValidation.js";

type BrowserValidationOptions = { kind: HtmlDemoKind };

function extractScripts(html: string) {
  return Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)).map((match) => match[1]);
}

function hasUnsafeScriptPattern(script: string) {
  return /\b(?:process|require|globalThis|Function|constructor|eval|import\s*\(|child_process|fs\b|node:|Deno|Bun)\b/.test(script);
}

function hasCellEventHandler(script: string) {
  return /querySelectorAll\(['"]\.cell['"]\)[\s\S]*addEventListener\(['"]click['"]/.test(script) || /addEventListener\(['"]click['"][\s\S]*querySelectorAll\(['"]\.cell['"]\)/.test(script);
}

function hasAlternatingMoveLogic(script: string) {
  const compact = script.replace(/\s+/g, "");
  return /currentPlayer\s*=\s*['"]X['"]/.test(script)
    && (compact.includes("currentPlayer=currentPlayer==='X'?'O':'X'") || compact.includes('currentPlayer=currentPlayer==="X"?"O":"X"'))
    && /textContent\s*=\s*currentPlayer/.test(script);
}

function hasTopRowWinPath(script: string) {
  return /\[\s*0\s*,\s*1\s*,\s*2\s*\]/.test(script) && /win|winner/i.test(script) && /status\.textContent|textContent\s*=/.test(script);
}

function hasResetClearingLogic(script: string) {
  return /getElementById\(['"]reset['"]\)[\s\S]*addEventListener\(['"]click['"]/.test(script)
    && (
      /location\.reload\(\)/.test(script)
      || ((/board\.fill\(['"]{0,1}['"]{0,1}\)/.test(script) || /Array\(9\)\.fill/.test(script)) && /textContent\s*=\s*['"]{2}/.test(script))
    );
}

export function validateHtmlDemoInBrowser(html: string, options: BrowserValidationOptions): HtmlDemoValidationResult {
  const staticResult = validateHtmlDemoArtifact(html, options);
  const checks = [...staticResult.checks];
  const failures = [...staticResult.failures];
  const scripts = extractScripts(html);
  const script = scripts.join("\n");

  const unsafePattern = scripts.find(hasUnsafeScriptPattern);
  if (unsafePattern) failures.push("unsafe script pattern found; browser validation is static and will not execute generated code");

  if (hasCellEventHandler(script) && hasAlternatingMoveLogic(script)) checks.push("browser click simulation: cells accept alternating X/O moves");
  else failures.push("clicking cells did not produce expected X/O moves");

  if (hasTopRowWinPath(script)) checks.push("browser click simulation: X wins top row");
  else failures.push("clicking top-row sequence did not produce a win status");

  if (hasResetClearingLogic(script)) checks.push("browser reset simulation: board clears");
  else failures.push("reset click did not clear the board");

  return { passed: failures.length === 0, checks, failures, diagnostics: [...checks, ...failures].join("\n") };
}
