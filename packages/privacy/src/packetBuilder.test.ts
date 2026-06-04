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
});
