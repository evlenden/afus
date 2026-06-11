import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { latestAudit, saveAudit, saveAuditRecord, updateAuditOutcome } from "./auditLog.js";
import { openAfusDb } from "./sqlite.js";

describe("auditLog", () => {
  it("stores redacted metadata and writes the audit database with private permissions", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-audit-"));
    saveAudit(cwd, {
      provider: "anthropic",
      model: "claude-sonnet",
      taskSummary: "Fix API_KEY=super-secret",
      packet: { task: "Fix API_KEY=[REDACTED]" },
      included: ["README.md"],
      redactions: { env_secret: 1 },
      tokenEstimate: 42,
      approved: true
    });

    const audit = latestAudit(cwd) as { task_summary: string; approved: number };
    const stat = await fs.stat(path.join(cwd, ".afus", "audit.sqlite"));
    expect(audit.task_summary).toBe("Fix API_KEY=[REDACTED]");
    expect(audit.approved).toBe(1);
    expect(stat.mode & 0o077).toBe(0);
  });

  it("updates only one cloud audit row by audit id after a send attempt without storing raw response text", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-audit-"));
    const entry = {
      provider: "anthropic",
      model: "claude-sonnet",
      taskSummary: "Fix test",
      packet: { task: "Fix test" },
      included: ["README.md"],
      redactions: {},
      tokenEstimate: 12,
      approved: true
    };
    const first = saveAuditRecord(cwd, entry);
    const second = saveAuditRecord(cwd, entry);

    updateAuditOutcome(cwd, second.id, { status: "sent", response: "cloud answer with sk-live-abcdef1234567890abcdef" });

    const db = openAfusDb(cwd);
    const rows = db.prepare(`SELECT id, status, response_hash, error, completed_at FROM cloud_audit ORDER BY id ASC`).all() as Array<{ id: number; status: string; response_hash: string | null; error: string | null; completed_at: string | null }>;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: first.id, status: "pending", response_hash: null, completed_at: null });
    expect(rows[1].id).toBe(second.id);
    expect(rows[1].status).toBe("sent");
    expect(rows[1].response_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(rows[1].error).toBeNull();
    expect(rows[1].completed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(JSON.stringify(rows)).not.toContain("sk-live");
  });

  it("migrates legacy unapproved audit rows to cancelled status", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-audit-"));
    const dbDir = path.join(cwd, ".afus");
    await fs.mkdir(dbDir, { recursive: true });
    const legacy = openAfusDb(cwd);
    legacy.prepare(`UPDATE cloud_audit SET status = 'pending' WHERE 1 = 1`).run();
    legacy.prepare(`INSERT INTO cloud_audit (timestamp, provider, model, task_summary, packet_hash, included, redactions, token_estimate, approved, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      new Date().toISOString(), "anthropic", "claude", "Denied", "hash", "[]", "{}", 1, 0, "pending"
    );

    const reopened = openAfusDb(cwd);
    const row = reopened.prepare(`SELECT approved, status FROM cloud_audit WHERE packet_hash = ?`).get("hash") as { approved: number; status: string };
    expect(row).toEqual({ approved: 0, status: "cancelled" });
  });
});
