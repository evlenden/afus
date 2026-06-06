import { describe, expect, it } from "vitest";
import { formatFullPacketReview, formatPacketPreview } from "./packetPreview.js";
import type { CloudPacket } from "./packetBuilder.js";

function packet(): CloudPacket {
  return {
    task: "Fix auth bug",
    error: "test failed with auth error",
    snippets: [{ path: "src/auth.ts", content: "export const secret = '[REDACTED]';\nexport const bug = true;" }],
    excluded: [".env"],
    gitDiff: "diff --git a/src/auth.ts b/src/auth.ts\n+bug\n",
    localAttempts: ["pnpm test failed"],
    redactions: { env_secret: 1 },
    tokenEstimate: 100,
    overBudget: false,
    truncated: [],
    question: "Please diagnose."
  };
}

describe("packet preview", () => {
  it("keeps summary preview compact but offers full payload review with exact content", () => {
    const p = packet();

    expect(formatPacketPreview(p)).not.toContain("export const bug");
    const review = formatFullPacketReview(p);

    expect(review).toContain("Fix auth bug");
    expect(review).toContain("test failed with auth error");
    expect(review).toContain("src/auth.ts");
    expect(review).toContain("export const bug = true");
    expect(review).toContain("diff --git");
    expect(review).toContain("pnpm test failed");
  });
});
