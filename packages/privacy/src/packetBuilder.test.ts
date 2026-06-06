import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, AfusConfigSchema } from "./config.js";
import { buildPacket } from "./packetBuilder.js";
import YAML from "yaml";

const config = AfusConfigSchema.parse(YAML.parse(DEFAULT_CONFIG));

async function tempRepo() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "afus-packet-"));
  await fs.writeFile(path.join(dir, ".afusignore"), ".env\n");
  await fs.writeFile(path.join(dir, "safe.ts"), "SECRET_KEY=abc123456\nexport const x = 1;\n");
  await fs.writeFile(path.join(dir, ".env"), "TOKEN=secret\n");
  return dir;
}

describe("buildPacket", () => {
  it("redacts snippets, errors, and local attempts while excluding ignored files", async () => {
    const cwd = await tempRepo();
    const packet = await buildPacket({ cwd, config, task: "test", files: ["safe.ts", ".env"], error: "DATABASE_URL=postgres://u:p@h/db", localAttempts: ["API_KEY=abc123456"] });
    expect(packet.excluded).toContain(".env");
    expect(JSON.stringify(packet)).not.toContain("abc123456");
    expect(JSON.stringify(packet)).not.toContain("postgres://u:p@h/db");
    expect(packet.redactions.env_secret).toBeGreaterThanOrEqual(2);
    expect(packet.redactions.database_url).toBe(1);
  });

  it("rejects paths outside the repository", async () => {
    const cwd = await tempRepo();
    await expect(buildPacket({ cwd, config, task: "test", files: ["../outside"], localAttempts: [] })).rejects.toThrow(/escapes repository/);
  });

  it("rejects symlinks that resolve outside the repository", async () => {
    const cwd = await tempRepo();
    const outside = path.join(os.tmpdir(), `afus-secret-${Date.now()}.txt`);
    await fs.writeFile(outside, "API_KEY=outside-secret\n");
    await fs.symlink(outside, path.join(cwd, "leak.txt"));

    await expect(buildPacket({ cwd, config, task: "test", files: ["leak.txt"], localAttempts: [] })).rejects.toThrow(/outside repository boundary/);
  });

  it("redacts secrets from task text before packet preview, send, and audit", async () => {
    const cwd = await tempRepo();
    await fs.writeFile(path.join(cwd, "README.md"), "safe\n");

    const packet = await buildPacket({ cwd, config, task: "Fix API_KEY=super-secret-123", files: ["README.md"], localAttempts: [] });

    expect(packet.task).toBe("Fix [REDACTED:env_secret]");
    expect(JSON.stringify(packet)).not.toContain("super-secret-123");
  });

  it("redacts bearer tokens and JSON secrets from tool result snippets in localAttempts", async () => {
    const cwd = await tempRepo();
    const toolOutput = JSON.stringify({
      stdout: 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig',
      stderr: "",
      exitCode: 0
    });

    const packet = await buildPacket({ cwd, config, task: "test", files: [], localAttempts: [toolOutput] });

    expect(JSON.stringify(packet.localAttempts)).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(packet.redactions).toHaveProperty("bearer_token");
  });

  it("redacts database URLs embedded in run_command output stored as localAttempts", async () => {
    const cwd = await tempRepo();
    const toolOutput = JSON.stringify({ stdout: "Connected to postgres://admin:hunter2@prod.db/myapp", exitCode: 0 });

    const packet = await buildPacket({ cwd, config, task: "test", files: [], localAttempts: [toolOutput] });

    expect(JSON.stringify(packet.localAttempts)).not.toContain("hunter2");
    expect(packet.redactions.database_url).toBeGreaterThanOrEqual(1);
  });
});
