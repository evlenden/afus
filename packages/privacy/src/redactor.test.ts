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
