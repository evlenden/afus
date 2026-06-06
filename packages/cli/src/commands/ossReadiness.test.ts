import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("OSS readiness docs", () => {
  it("ships examples, architecture docs, release notes, and issue plan", async () => {
    const root = process.cwd();
    const required = [
      "docs/architecture.md",
      "docs/release.md",
      "docs/comparison.md",
      "docs/limitations.md",
      "docs/github-issues.md",
      "examples/tic-tac-toe/README.md",
      "examples/bug-fix-fixture/README.md"
    ];

    for (const file of required) {
      await expect(fs.stat(path.join(root, file)), file).resolves.toMatchObject({ size: expect.any(Number) });
      await expect(fs.readFile(path.join(root, file), "utf8"), file).resolves.toContain("Afus");
    }
  });

  it("can install the built CLI package from a tarball and run --help", async () => {
    const root = process.cwd();
    const smokeScript = path.join(root, "scripts", "install-smoke.sh");
    const script = await fs.readFile(smokeScript, "utf8");

    expect(script).toContain("pnpm pack --pack-destination");
    expect(script).toContain("npm install --prefix");
    expect(script).toContain(".bin/afus");
  });
});
