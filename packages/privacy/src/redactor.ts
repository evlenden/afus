import { scanSecrets, type SecretFinding } from "./secretScanner.js";
export type RedactionResult = { text: string; findings: SecretFinding[] };
export function redactSecrets(text: string): RedactionResult {
  const findings = scanSecrets(text);
  let out = ""; let last = 0;
  for (const f of findings) {
    if (f.start < last) {
      // Overlapping or contained finding — extend coverage but don't emit a new marker.
      if (f.end > last) last = f.end;
      continue;
    }
    out += text.slice(last, f.start) + `[REDACTED:${f.kind}]`;
    last = f.end;
  }
  out += text.slice(last);
  return { text: out, findings };
}
