export type SessionMessage = { role: string; content: string }; export type AfusSession = { task: string; messages: SessionMessage[]; steps: number; done: boolean; localAttempts: string[] };
export function createSession(task: string): AfusSession { return { task, messages: [{ role: "user", content: task }], steps: 0, done: false, localAttempts: [] }; }
