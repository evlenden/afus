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
});
