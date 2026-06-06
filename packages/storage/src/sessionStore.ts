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

const secretPatterns: RegExp[] = [
  /\b(?:API_KEY|TOKEN|SECRET|PASSWORD|PRIVATE_KEY)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"']+)/gi,
  /postgres(?:ql)?:\/\/[^\s"']+/gi,
  /mongodb(?:\+srv)?:\/\/[^\s"']+/gi,
  /mysql:\/\/[^\s"']+/gi,
  /sk-[A-Za-z0-9_-]{16,}/g
];

function redactText(text: string) {
  let redacted = text;
  for (const pattern of secretPatterns) {
    redacted = redacted.replace(pattern, (match) => {
      const eq = match.indexOf("=");
      if (eq > 0) return `${match.slice(0, eq + 1)}[REDACTED]`;
      return "[REDACTED:secret]";
    });
  }
  return redacted;
}

function redactSession(session: AfusSession): AfusSession {
  return {
    ...session,
    task: redactText(session.task),
    messages: session.messages.map((message) => ({ ...message, content: redactText(message.content) })),
    localAttempts: session.localAttempts.map(redactText)
  };
}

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
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.chmod(path.join(cwd, ".afus"), 0o700).catch(() => undefined);
  await fs.chmod(dir, 0o700).catch(() => undefined);
  const file = path.join(dir, `${session.id}.json`);
  await fs.writeFile(file, JSON.stringify(redactSession(session), null, 2), { mode: 0o600 });
  await fs.chmod(file, 0o600).catch(() => undefined);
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
