import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readFile } from "./readFile.js";

async function makeCwd() {
  return await fs.mkdtemp(path.join(os.tmpdir(), "afus-read-file-"));
}

describe("readFile", () => {
  it("reads files inside the repository", async () => {
    const cwd = await makeCwd();
    await fs.writeFile(path.join(cwd, "README.md"), "one\ntwo\nthree\n");

    const result = await readFile({ cwd, path: "README.md", startLine: 2, endLine: 3 });

    expect(result).toEqual({ path: "README.md", content: "two\nthree", startLine: 2, endLine: 3 });
  });

  it("rejects symlink reads that escape the repository", async () => {
    const cwd = await makeCwd();
    const outside = await makeCwd();
    const outsideFile = path.join(outside, "secret.txt");
    await fs.writeFile(outsideFile, "API_KEY=abc123456\n");
    await fs.symlink(outsideFile, path.join(cwd, "secret-link.txt"));

    await expect(readFile({ cwd, path: "secret-link.txt" })).rejects.toThrow(/symlink|outside repository/i);
  });
});
