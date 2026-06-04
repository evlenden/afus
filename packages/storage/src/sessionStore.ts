import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export type SessionMessage = { role: string; content: string };
export type AfusSession = {
  id: string;
  task: string;
  messages: SessionMessage[];
  steps: number;
  done: boolean;
  localAttempts: string[];
  createdAt: string;
  updatedAt: string;
};

export function createSession(task: string): AfusSession {
  const now = new Date().toISOString();
  return {
    id: `sess_${crypto.randomUUID()}`,
    task,
    messages: [{ role: "user", content: task }],
    steps: 0,
    done: false,
    localAttempts: [],
    createdAt: now,
    updatedAt: now
  };
}

function sessionsDir(cwd: string) {
  return path.join(cwd, ".afus", "sessions");
}

function assertValidSessionId(id: string) {
  if (!/^sess_[A-Za-z0-9_-]+$/.test(id)) throw new Error(`Invalid session id: ${id}`);
}

export async function saveSession(cwd: string, session: AfusSession) {
  assertValidSessionId(session.id);
  session.updatedAt = new Date().toISOString();
  const dir = sessionsDir(cwd);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${session.id}.json`), JSON.stringify(session, null, 2));
  return session;
}

export async function loadSession(cwd: string, id: string): Promise<AfusSession | undefined> {
  assertValidSessionId(id);
  try {
    const content = await fs.readFile(path.join(sessionsDir(cwd), `${id}.json`), "utf8");
    return JSON.parse(content) as AfusSession;
  } catch (error: any) {
    if (error?.code === "ENOENT") return undefined;
    throw error;
  }
}
