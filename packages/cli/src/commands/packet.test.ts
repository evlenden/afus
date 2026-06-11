import { mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ensurePacketFromCommandAllowed, packetCommand, sendCloudPacketWithRetry } from "./packet.js";
import { AfusConfigSchema, DEFAULT_CONFIG } from "@afus/privacy";
import YAML from "yaml";

const config = AfusConfigSchema.parse(YAML.parse(DEFAULT_CONFIG));

describe("packet command", () => {
  it("gates --from commands through bash permissions", async () => {
    const approve = vi.fn(async () => true);

    await expect(ensurePacketFromCommandAllowed("rm -rf node_modules", config, approve)).rejects.toThrow(/not allowed|dangerous/i);
    expect(approve).not.toHaveBeenCalled();

    await expect(ensurePacketFromCommandAllowed("npm test", config, approve)).resolves.toBe(true);
    expect(approve).not.toHaveBeenCalled();

    await expect(ensurePacketFromCommandAllowed("node script.js", config, approve)).resolves.toBe(true);
    expect(approve).toHaveBeenCalledWith("bash", "node script.js", config);
  });

  it("writes a full redacted cloud packet JSON to a repo-local file without sending", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "afus-packet-write-"));
    await writeFile(path.join(cwd, ".afus.yml"), DEFAULT_CONFIG);
    await writeFile(path.join(cwd, "secret.txt"), "token = sk-live-1234567890abcdef\n");
    const originalCwd = process.cwd();
    const logs: string[] = [];
    const originalLog = console.log;
    try {
      process.chdir(cwd);
      console.log = (message?: unknown) => { logs.push(String(message)); };
      await packetCommand({ files: ["secret.txt"], error: "Bearer sk-live-abcdef1234567890abcdef", write: ".afus/cloud-packet.json" });
    } finally {
      console.log = originalLog;
      process.chdir(originalCwd);
    }

    const exported = JSON.parse(await readFile(path.join(cwd, ".afus", "cloud-packet.json"), "utf8"));
    expect(exported.error).toContain("[REDACTED:");
    expect(exported.snippets[0].content).toContain("[REDACTED:");
    expect(JSON.stringify(exported)).not.toContain("sk-live-1234567890abcdef");
    expect(JSON.stringify(exported)).not.toContain("sk-live-abcdef1234567890abcdef");
    expect(logs.join("\n")).toContain("Wrote redacted cloud packet");
    expect(logs.join("\n")).not.toContain("Cloud packet FULL REVIEW");
  });

  it("rejects packet export paths outside the repository", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "afus-packet-write-"));
    await writeFile(path.join(cwd, ".afus.yml"), DEFAULT_CONFIG);
    await writeFile(path.join(cwd, "file.txt"), "hello\n");
    const originalCwd = process.cwd();
    try {
      process.chdir(cwd);
      await expect(packetCommand({ files: ["file.txt"], write: "../cloud-packet.json" })).rejects.toThrow(/inside the current project/i);
      await expect(packetCommand({ files: ["file.txt"], write: path.join(os.tmpdir(), "cloud-packet.json") })).rejects.toThrow(/inside the current project/i);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("rejects packet export through symlinked parent directories", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "afus-packet-write-"));
    const outside = await mkdtemp(path.join(os.tmpdir(), "afus-packet-outside-"));
    await writeFile(path.join(cwd, ".afus.yml"), DEFAULT_CONFIG);
    await writeFile(path.join(cwd, "file.txt"), "hello\n");
    await symlink(outside, path.join(cwd, "linked-outside"));
    const originalCwd = process.cwd();
    try {
      process.chdir(cwd);
      await expect(packetCommand({ files: ["file.txt"], write: "linked-outside/cloud-packet.json" })).rejects.toThrow(/symlink|inside the current project/i);
      await expect(readFile(path.join(outside, "cloud-packet.json"), "utf8")).rejects.toThrow(/ENOENT/);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("retries transient cloud send failures before returning an answer", async () => {
    const ask = vi.fn()
      .mockRejectedValueOnce(new Error("rate limited"))
      .mockResolvedValueOnce("cloud answer");

    await expect(sendCloudPacketWithRetry({ task: "fix" }, ask, { retries: 1, timeoutMs: 100 })).resolves.toBe("cloud answer");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("times out stalled cloud sends without retrying a possibly in-flight request", async () => {
    const ask = vi.fn(() => new Promise<string>(() => {}));

    await expect(sendCloudPacketWithRetry({ task: "fix" }, ask, { retries: 3, timeoutMs: 5 })).rejects.toThrow(/timed out/i);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
