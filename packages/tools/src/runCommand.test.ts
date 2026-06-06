import { describe, expect, it } from "vitest";
import { runCommand } from "./runCommand.js";

describe("runCommand", () => {
  it("caps stdout/stderr and reports truncation", async () => {
    const result = await runCommand({ cwd: process.cwd(), command: "node -e \"process.stdout.write('A'.repeat(200)); process.stderr.write('B'.repeat(200))\"", maxOutputBytes: 32 });

    expect(result.stdout.length).toBeLessThan(80);
    expect(result.stderr.length).toBeLessThan(80);
    expect(result.stdout).toContain("[TRUNCATED");
    expect(result.stderr).toContain("[TRUNCATED");
    expect(result.truncated).toBe(true);
  });

  it("marks timed out commands and kills them", async () => {
    const result = await runCommand({ cwd: process.cwd(), command: "node -e \"setTimeout(()=>{}, 5000)\"", timeoutMs: 100 });

    expect(result.timedOut).toBe(true);
    expect(result.exitCode).toBeNull();
  });
});
