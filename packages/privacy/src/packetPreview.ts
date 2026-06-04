import type { CloudPacket } from "./packetBuilder.js";

export function formatPacketPreview(packet: CloudPacket): string {
  const redactions = Object.entries(packet.redactions).map(([kind, count]) => `- ${count} ${kind}`).join("\n") || "- none";
  const snippets = packet.snippets.map((snippet) => `- ${snippet.path} (${snippet.content.split("\n").length} lines${snippet.truncated ? ", truncated" : ""})`).join("\n") || "- none";
  const excluded = packet.excluded.map((file) => `- ${file}`).join("\n") || "- none";
  const truncated = packet.truncated.map((item) => `- ${item}`).join("\n") || "- none";
  return [
    "Cloud packet proposal:",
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
