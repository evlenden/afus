import prompts from "prompts";
import type { AfusConfig } from "@afus/privacy";

export type PermissionKind = "read" | "edit" | "bash" | "cloud";
export type PermissionDecision = { allowed: boolean; reason?: string };

function globToRegExp(glob: string) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*");
  return new RegExp(`^${escaped}$`);
}

export function checkCommandPermission(command: string, config: AfusConfig): PermissionDecision {
  if (config.permissions.bash.deny.some((glob) => globToRegExp(glob).test(command))) {
    return { allowed: false, reason: "Command matches deny rule" };
  }
  if (config.permissions.bash.allow.some((glob) => globToRegExp(glob).test(command))) {
    return { allowed: true, reason: "Command matches allow rule" };
  }
  return {
    allowed: config.permissions.bash.default === "allow",
    reason: config.permissions.bash.default === "ask" ? "Needs user approval" : "Denied by default"
  };
}

export async function confirmPermission(kind: PermissionKind, summary: string, config: AfusConfig) {
  if (kind === "read" && config.permissions.read.default === "allow") return true;
  if (kind === "edit" && config.permissions.edit.default === "allow") return true;
  if (kind === "bash") {
    const commandDecision = checkCommandPermission(summary, config);
    if (commandDecision.allowed) return true;
    if (commandDecision.reason !== "Needs user approval") return false;
  }
  const response = await prompts({ type: "confirm", name: "ok", message: `Allow ${kind}: ${summary}?`, initial: false });
  return Boolean(response.ok);
}
