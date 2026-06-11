import crypto from "node:crypto";
import { openAfusDb } from "./sqlite.js";

export type AuditEntry = {
  provider: string;
  model: string;
  taskSummary: string;
  packet: unknown;
  included: string[];
  redactions: Record<string, number>;
  tokenEstimate: number;
  approved: boolean;
};

export type AuditOutcome = { status: "sent"; response: string } | { status: "failed"; error: string } | { status: "cancelled" };

const auditSecretPatterns: RegExp[] = [
  /\b(?:API_KEY|TOKEN|SECRET|PASSWORD|PRIVATE_KEY)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"']+)/gi,
  /(?:postgres|postgresql|mysql|mongodb|redis):\/\/[^\s"']+/gi,
  /sk-[A-Za-z0-9_-]{16,}/g,
  /gh[pousr]_[A-Za-z0-9_]{20,}/g
];

function redactAuditText(text: string) {
  let redacted = text;
  for (const pattern of auditSecretPatterns) {
    redacted = redacted.replace(pattern, (match) => {
      const eq = match.indexOf("=");
      if (eq > 0) return `${match.slice(0, eq + 1)}[REDACTED]`;
      return "[REDACTED:secret]";
    });
  }
  return redacted;
}

export function saveAuditRecord(cwd: string, entry: AuditEntry) {
  const db = openAfusDb(cwd);
  const safeTaskSummary = redactAuditText(entry.taskSummary);
  const packetHash = crypto.createHash("sha256").update(JSON.stringify(entry.packet)).digest("hex");
  const status = entry.approved ? "pending" : "cancelled";
  const result = db.prepare(`INSERT INTO cloud_audit (timestamp, provider, model, task_summary, packet_hash, included, redactions, token_estimate, approved, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    new Date().toISOString(),
    entry.provider,
    entry.model,
    safeTaskSummary,
    packetHash,
    JSON.stringify(entry.included),
    JSON.stringify(entry.redactions),
    entry.tokenEstimate,
    entry.approved ? 1 : 0,
    status
  );
  return { id: Number(result.lastInsertRowid), packetHash };
}

export function saveAudit(cwd: string, entry: AuditEntry) {
  return saveAuditRecord(cwd, entry).packetHash;
}

export function updateAuditOutcome(cwd: string, auditId: number, outcome: AuditOutcome) {
  const db = openAfusDb(cwd);
  const completedAt = new Date().toISOString();
  if (outcome.status === "sent") {
    const responseHash = crypto.createHash("sha256").update(outcome.response).digest("hex");
    db.prepare(`UPDATE cloud_audit SET status = ?, response_hash = ?, error = NULL, completed_at = ? WHERE id = ?`).run("sent", responseHash, completedAt, auditId);
    return;
  }
  if (outcome.status === "failed") {
    db.prepare(`UPDATE cloud_audit SET status = ?, response_hash = NULL, error = ?, completed_at = ? WHERE id = ?`).run("failed", redactAuditText(outcome.error), completedAt, auditId);
    return;
  }
  db.prepare(`UPDATE cloud_audit SET status = ?, response_hash = NULL, error = NULL, completed_at = ? WHERE id = ?`).run("cancelled", completedAt, auditId);
}

export function listAudits(cwd: string, limit = 20) {
  const db = openAfusDb(cwd);
  return db.prepare(`SELECT * FROM cloud_audit ORDER BY id DESC LIMIT ?`).all(limit);
}

export function latestAudit(cwd: string) {
  const db = openAfusDb(cwd);
  return db.prepare(`SELECT * FROM cloud_audit ORDER BY id DESC LIMIT 1`).get();
}
