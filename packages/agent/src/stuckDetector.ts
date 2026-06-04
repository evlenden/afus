import type { AfusSession } from "@afus/storage";

export function isStuck(session: AfusSession) {
  const recent = session.messages.slice(-6).map((message) => message.content).join("\n").toLowerCase();
  const sameFailureTwice = /exitCode[^\n]*[1-9]/i.test(recent) && session.localAttempts.length >= 2;
  return session.steps >= 12 || sameFailureTwice || recent.includes("request_escalation") || recent.includes("stuck");
}
