import prompts from "prompts";
import type { AfusConfig } from "@afus/privacy";

export type PermissionKind = "read" | "edit" | "bash" | "cloud";
export type PermissionDecision = { allowed: boolean; requiresApproval: boolean; reason?: string };

function globToRegExp(glob: string) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*");
  return new RegExp(`^${escaped}$`);
}

function normalizeCommand(command: string) {
  return command.trim().replace(/\s+/g, " ");
}

function matchesAny(command: string, patterns: string[]) {
  return patterns.some((glob) => globToRegExp(glob).test(command));
}

const dangerousCommandPatterns: RegExp[] = [
  /(^|[;&|]\s*)sudo(\s|$)/,
  /(^|[;&|]\s*)rm\s+[^;&|]*-(?:[^;&|\s]*r[^;&|\s]*f|[^;&|\s]*f[^;&|\s]*r)\b/,
  /\bcurl\b[^|;&]*\|\s*(?:sh|bash)\b/,
  /\bwget\b[^|;&]*\|\s*(?:sh|bash)\b/,
  /(^|[;&|]\s*)chmod\s+[^;&|]*(?:777|\+s)\b/,
  /(^|[;&|]\s*)chown\s+[^;&|]*\s+\//
];

const mutatingCommandPatterns: RegExp[] = [
  /(^|[;&|]\s*)(?:touch|mkdir|mv|cp|rm|rmdir|install)\b/,
  /(^|[;&|]\s*)(?:npm|pnpm|yarn|bun)\s+(?:install|add|remove|update|link|unlink)\b/,
  /(^|[;&|]\s*)git\s+(?:checkout|switch|merge|rebase|reset|clean|commit|push|pull|fetch|apply)\b/,
  /(^|[;&|]\s*)python(?:3)?\s+[^;&|]*(?:write|edit|patch|generate|migrate|seed)[^;&|]*\.py\b/,
  /(^|[^>])>\s*\S+/,
  />>\s*\S+/,
  /(^|[;&|]\s*)tee\s+(?:-a\s+)?\S+/
];

function hasDangerousRm(command: string) {
  for (const segment of command.split(/[;&|]+/).map((part) => part.trim())) {
    const match = segment.match(/^rm\s+(.+)$/);
    if (!match) continue;
    const args = match[1].split(/\s+/).map((arg) => arg.replace(/^['"]|['"]$/g, ""));
    const hasRecursive = args.some((arg) => arg === "-r" || arg === "-R" || arg === "--recursive" || /^-[^-]*[rR]/.test(arg));
    const hasForce = args.some((arg) => arg === "-f" || arg === "--force" || /^-[^-]*f/.test(arg));
    if (hasRecursive && hasForce) return true;
  }
  return false;
}

function hasDangerousPattern(command: string) {
  return hasDangerousRm(command) || dangerousCommandPatterns.some((pattern) => pattern.test(command));
}

function hasMutatingPattern(command: string) {
  return mutatingCommandPatterns.some((pattern) => pattern.test(command));
}

export function checkCommandPermission(command: string, config: AfusConfig): PermissionDecision {
  const normalized = normalizeCommand(command);
  if (!normalized) return { allowed: false, requiresApproval: false, reason: "Empty command" };

  if (hasDangerousPattern(normalized)) {
    return { allowed: false, requiresApproval: false, reason: "Command matches built-in dangerous pattern" };
  }
  if (matchesAny(normalized, config.permissions.bash.deny)) {
    return { allowed: false, requiresApproval: false, reason: "Command matches deny rule" };
  }
  if (matchesAny(normalized, config.permissions.bash.allow)) {
    return { allowed: true, requiresApproval: false, reason: "Command matches allow rule" };
  }
  if (hasMutatingPattern(normalized)) {
    return { allowed: false, requiresApproval: true, reason: "Command may modify files or system state" };
  }
  if (config.permissions.bash.default === "allow") {
    return { allowed: true, requiresApproval: false, reason: "Allowed by default" };
  }
  if (config.permissions.bash.default === "ask") {
    return { allowed: false, requiresApproval: true, reason: "Needs user approval" };
  }
  return { allowed: false, requiresApproval: false, reason: "Denied by default" };
}

export async function confirmPermission(kind: PermissionKind, summary: string, config: AfusConfig) {
  if (kind === "read" && config.permissions.read.default === "allow") return true;
  if (kind === "edit" && config.permissions.edit.default === "allow") return true;
  if (kind === "bash") {
    const commandDecision = checkCommandPermission(summary, config);
    if (commandDecision.allowed) return true;
    if (!commandDecision.requiresApproval) return false;
  }
  const response = await prompts({ type: "confirm", name: "ok", message: `Allow ${kind}: ${summary}?`, initial: false });
  return Boolean(response.ok);
}
