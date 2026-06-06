import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSession, loadSession, saveSession } from "./sessionStore.js";

describe("sessionStore", () => {
  it("persists and reloads a session in .afus/sessions", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-session-"));
    const session = createSession("fix test");
    session.steps = 3;
    session.messages.push({ role: "assistant", content: "done" });

    const saved = await saveSession(cwd, session);
    const loaded = await loadSession(cwd, saved.id);

    expect(saved.id).toMatch(/^sess_/);
    expect(loaded?.task).toBe("fix test");
    expect(loaded?.steps).toBe(3);
    expect(loaded?.messages.at(-1)?.content).toBe("done");
  });

  it("rejects traversal session ids on save and load", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-session-safe-"));
    const session = createSession("safe");
    session.id = "../escape";

    await expect(saveSession(cwd, session)).rejects.toThrow(/Invalid session id/);
    await expect(loadSession(cwd, "../escape")).rejects.toThrow(/Invalid session id/);
  });

  it("redacts secrets and writes session files with private permissions", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-session-redact-"));
    const session = createSession("API_KEY=abc123456");
    session.messages.push({ role: "user", content: "Observation from read_file: DATABASE_URL=postgres://u:***@localhost/db" });
    session.localAttempts.push("TOKEN=abc123456");
    session.localAttempts.push("PASSWORD='quoted-secret'");

    await saveSession(cwd, session);
    const sessionFile = path.join(cwd, ".afus", "sessions", `${session.id}.json`);
    const raw = await fs.readFile(sessionFile, "utf8");
    const stat = await fs.stat(sessionFile);

    expect(raw).not.toContain("abc123456");
    expect(raw).not.toContain("quoted-secret");
    expect(raw).not.toContain("postgres://u:***@localhost/db");
    expect(stat.mode & 0o077).toBe(0);
  });
});
