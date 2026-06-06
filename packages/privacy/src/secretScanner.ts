export type SecretFinding = { kind: string; start: number; end: number; sample: string };
const PATTERNS: Array<[string, RegExp]> = [
  ["private_key", /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ["database_url", /(?:postgres|postgresql|mysql|mongodb|redis):\/\/[^\s"']+/gi],
  ["aws_access_key", /AKIA[0-9A-Z]{16}/g],
  ["github_token", /gh[pousr]_[A-Za-z0-9_]{30,}/g],
  ["openai_key", /sk-[A-Za-z0-9_-]{20,}/g],
  ["anthropic_key", /sk-ant-[A-Za-z0-9_-]{20,}/g],
  ["jwt_like", /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g],
  ["env_secret", /[A-Z0-9_]*(?:API[_-]?KEY|SECRET|TOKEN|PASSWORD|JWT)[A-Z0-9_]*\s*=\s*[^\n]+/gi],
  ["stripe_key", /(?:sk|pk|rk)_live_[A-Za-z0-9]{24,}/g],
  ["npm_token", /npm_[A-Za-z0-9]{36}/g],
  ["pypi_token", /pypi-[A-Za-z0-9_-]{50,}/g],
  ["slack_token", /xox[bpas]-[0-9A-Za-z-]{20,}/g],
  ["bearer_token", /Authorization\s*:\s*Bearer\s+[^\s"',\n]{10,}/gi],
  ["azure_conn_str", /(?:DefaultEndpointsProtocol=https;AccountName=[^;\s"']+;AccountKey=[^;\s"']+|Endpoint=sb:\/\/[^;]+;SharedAccessKeyName=[^;]+;SharedAccessKey=[^;\s"']+)/g],
  ["json_secret", /"(?:password|secret|api_key|token|apikey|auth_token|access_token|client_secret)"\s*:\s*"[^"]{4,}"/gi],
];
export function scanSecrets(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const [kind, re] of PATTERNS) for (const m of text.matchAll(re)) findings.push({ kind, start: m.index ?? 0, end: (m.index ?? 0)+m[0].length, sample: m[0].slice(0, 16) });
  // Sort by start ascending; for equal starts put the longer match first so the container
  // is processed before nested findings and the overlap-skip logic in redactor works correctly.
  return findings.sort((a, b) => a.start - b.start || b.end - a.end);
}
