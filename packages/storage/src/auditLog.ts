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

export function saveAudit(cwd: string, entry: AuditEntry) {
  const db = openAfusDb(cwd);
  const packetHash = crypto.createHash("sha256").update(JSON.stringify(entry.packet)).digest("hex");
  db.prepare(`INSERT INTO cloud_audit (timestamp, provider, model, task_summary, packet_hash, included, redactions, token_estimate, approved) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    new Date().toISOString(),
    entry.provider,
    entry.model,
    entry.taskSummary,
    packetHash,
    JSON.stringify(entry.included),
    JSON.stringify(entry.redactions),
    entry.tokenEstimate,
    entry.approved ? 1 : 0
  );
  return packetHash;
}

export function listAudits(cwd: string, limit = 20) {
  const db = openAfusDb(cwd);
  return db.prepare(`SELECT * FROM cloud_audit ORDER BY id DESC LIMIT ?`).all(limit);
}

export function latestAudit(cwd: string) {
  const db = openAfusDb(cwd);
  return db.prepare(`SELECT * FROM cloud_audit ORDER BY id DESC LIMIT 1`).get();
}
