import { describe, expect, it } from "vitest";
import { redactSecrets } from "./redactor.js";

describe("redactSecrets", () => {
  it("redacts env-style secrets", () => {
    const result = redactSecrets('SECRET_KEY=abc123456\nconsole.log("safe")');
    expect(result.text).toContain("[REDACTED:env_secret]");
    expect(result.text).not.toContain("abc123456");
    expect(result.findings).toHaveLength(1);
  });
});

describe("overlapping findings — regression", () => {
  it("does not leak text from an env_secret line when a nested key pattern ends earlier", () => {
    // env_secret matches the entire line including "trailingdata";
    // openai_key matches only "sk-aaaa1234567890abcdefgh" which ends before "trailingdata".
    // Bug: after env_secret sets last=end-of-line, processing openai_key would
    //      reset last to its shorter end, causing text.slice(last) to leak "trailingdata".
    const text = "OPENAI_API_KEY=sk-aaaa1234567890abcdefgh trailingdata\nnextline";
    const result = redactSecrets(text);
    expect(result.text).not.toContain("sk-aaaa");
    expect(result.text).not.toContain("trailingdata");
    expect(result.text).toContain("nextline");
  });

  it("emits exactly one redaction marker when two patterns match the same span", () => {
    // Both openai_key and anthropic_key match "sk-ant-aaaabbbbccccddddeeee1234" fully.
    // Bug: both findings are processed, emitting two [REDACTED:] markers and potentially
    //      corrupting surrounding non-secret text.
    const text = "key: sk-ant-aaaabbbbccccddddeeee1234";
    const result = redactSecrets(text);
    expect(result.text).not.toContain("sk-ant-");
    expect(result.text).toContain("key: ");
    const markerCount = (result.text.match(/\[REDACTED:/g) ?? []).length;
    expect(markerCount).toBe(1);
  });

  it("does not corrupt text between non-overlapping findings after an overlap is resolved", () => {
    // Ensures the gap between two real secrets is preserved when an earlier overlap is present.
    const text = "OPENAI_API_KEY=sk-aaaa1234567890abcdefgh secret\nAWS: AKIA1234567890ABCDEF done";
    const result = redactSecrets(text);
    expect(result.text).not.toContain("sk-aaaa");
    expect(result.text).not.toContain("AKIA1234567890ABCDEF");
    expect(result.text).toContain("\nAWS: ");
    expect(result.text).toContain(" done");
  });
});
