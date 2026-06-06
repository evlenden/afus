import type { CloudPacket } from "./packetBuilder.js";

export function formatPacketPreview(packet: CloudPacket): string {
  const redactions = Object.entries(packet.redactions).map(([kind, count]) => `- ${count} ${kind}`).join("\n") || "- none";
  const snippets = packet.snippets.map((snippet) => `- ${snippet.path} (${snippet.content.split("\n").length} lines${snippet.truncated ? ", truncated" : ""})`).join("\n") || "- none";
  const excluded = packet.excluded.map((file) => `- ${file}`).join("\n") || "- none";
  const truncated = packet.truncated.map((item) => `- ${item}`).join("\n") || "- none";
  return [
    "Cloud packet summary preview (not the full payload):",
    "Included:",
    "- Task",
    packet.error ? "- Error/test output" : undefined,
    snippets,
    packet.gitDiff ? "- Current git diff" : undefined,
    "- Summary of local attempts",
    "Excluded:",
    excluded,
    "Redacted:",
    redactions,
    "Truncated:",
    truncated,
    `Estimated cloud tokens: ${packet.tokenEstimate}`,
    packet.overBudget ? "WARNING: packet remains over configured max_cloud_tokens; sending is blocked." : undefined
  ].filter(Boolean).join("\n");
}

export function formatFullPacketReview(packet: CloudPacket): string {
  const snippets = packet.snippets.map((snippet) => [
    `--- ${snippet.path}${snippet.truncated ? " (truncated)" : ""} ---`,
    snippet.content
  ].join("\n")).join("\n\n") || "- none";
  return [
    "Cloud packet FULL REVIEW — exact redacted payload that will be sent:",
    "## Task",
    packet.task,
    packet.error ? "## Error/test output" : undefined,
    packet.error,
    "## Snippets",
    snippets,
    packet.gitDiff ? "## Git diff" : undefined,
    packet.gitDiff,
    "## Local attempts",
    packet.localAttempts.length ? packet.localAttempts.map((attempt) => `- ${attempt}`).join("\n") : "- none",
    "## Question",
    packet.question,
    "## Redaction counts",
    Object.entries(packet.redactions).map(([kind, count]) => `- ${kind}: ${count}`).join("\n") || "- none",
    `## Estimated cloud tokens\n${packet.tokenEstimate}`
  ].filter((part) => part !== undefined && part !== "").join("\n");
}
