import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { latestAudit, saveAudit } from "./auditLog.js";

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
});
