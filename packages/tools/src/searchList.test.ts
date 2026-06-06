import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listFiles } from "./listFiles.js";
import { searchText } from "./searchText.js";

async function makeCwd() {
  return await fs.mkdtemp(path.join(os.tmpdir(), "afus-search-list-"));
}

describe("listFiles/searchText", () => {
  it("does not list files through symlinked directories that escape the repository", async () => {
    const cwd = await makeCwd();
    const outside = await makeCwd();
    await fs.writeFile(path.join(outside, "secret.txt"), "secret\n");
    await fs.symlink(outside, path.join(cwd, "linked"), "dir");
    await fs.writeFile(path.join(cwd, "safe.txt"), "safe\n");

    const result = await listFiles({ cwd });

    expect(result.files).toContain("safe.txt");
    expect(result.files).not.toContain("linked/secret.txt");
  });

  it("does not search through symlinked directories that escape the repository", async () => {
    const cwd = await makeCwd();
    const outside = await makeCwd();
    await fs.writeFile(path.join(outside, "secret.txt"), "SHOULD_NOT_MATCH\n");
    await fs.symlink(outside, path.join(cwd, "linked"), "dir");
    await fs.writeFile(path.join(cwd, "safe.txt"), "SHOULD_MATCH\n");

    const result = await searchText({ cwd, query: "SHOULD" });

    expect(result.matches.join("\n")).toContain("safe.txt");
    expect(result.matches.join("\n")).not.toContain("secret.txt");
    expect(result.truncated).toBe(false);
  });
});
