import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildContext } from "./contextBuilder.js";

describe("buildContext", () => {
  it("applies size filtering to explicit files outside the default repo-map patterns", async () => {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-context-builder-"));
    await fs.writeFile(path.join(cwd, "package.json"), "{}\n");
    await fs.mkdir(path.join(cwd, "notes"));
    await fs.writeFile(path.join(cwd, "notes", "large.txt"), "x".repeat(1_100_000));

    const selected = await buildContext(cwd, ["notes/large.txt"]);

    expect(selected).not.toContain("notes/large.txt");
    expect(selected).toContain("package.json");
  });
});
