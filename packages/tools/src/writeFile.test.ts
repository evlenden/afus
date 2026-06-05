import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { writeFile } from "./writeFile.js";

async function makeCwd() {
  return await fs.mkdtemp(path.join(os.tmpdir(), "afus-write-file-"));
}

describe("writeFile", () => {
  it("writes UTF-8 content inside the repository", async () => {
    const cwd = await makeCwd();

    const result = await writeFile({ cwd, path: "src/index.html", content: "<h1>Tic Tac Toe</h1>\n" });
    const content = await fs.readFile(path.join(cwd, "src", "index.html"), "utf8");

    expect(result).toEqual({ path: "src/index.html", bytes: 21 });
    expect(content).toBe("<h1>Tic Tac Toe</h1>\n");
  });

  it("rejects path traversal and absolute paths", async () => {
    const cwd = await makeCwd();

    await expect(writeFile({ cwd, path: "../escape.txt", content: "no" })).rejects.toThrow(/escapes repository root/);
    await expect(writeFile({ cwd, path: "/tmp/escape.txt", content: "no" })).rejects.toThrow(/Absolute paths are not allowed/);
  });

  it("rejects writes through symlinked directories that escape the repository", async () => {
    const cwd = await makeCwd();
    const outside = await makeCwd();
    await fs.symlink(outside, path.join(cwd, "linked"), "dir");

    await expect(writeFile({ cwd, path: "linked/escape.txt", content: "no" })).rejects.toThrow(/symlink|outside repository/i);
  });

  it("does not create directories outside the repository before rejecting symlink escapes", async () => {
    const cwd = await makeCwd();
    const outside = await makeCwd();
    await fs.symlink(outside, path.join(cwd, "linked"), "dir");

    await expect(writeFile({ cwd, path: "linked/newdir/escape.txt", content: "no" })).rejects.toThrow(/symlink|outside repository/i);
    await expect(fs.lstat(path.join(outside, "newdir"))).rejects.toThrow(/ENOENT/);
  });

  it("rejects writes through existing symlink files", async () => {
    const cwd = await makeCwd();
    const outside = await makeCwd();
    const outsideFile = path.join(outside, "escape.txt");
    await fs.writeFile(outsideFile, "outside\n");
    await fs.symlink(outsideFile, path.join(cwd, "link.txt"));

    await expect(writeFile({ cwd, path: "link.txt", content: "no" })).rejects.toThrow(/symlink/i);
    await expect(fs.readFile(outsideFile, "utf8")).resolves.toBe("outside\n");
  });

  it("writes line arrays as newline-terminated text for local models", async () => {
    const cwd = await makeCwd();

    const result = await writeFile({ cwd, path: "index.html", lines: ["<!doctype html>", "<h1>Tic Tac Toe</h1>"] });
    const content = await fs.readFile(path.join(cwd, "index.html"), "utf8");

    expect(result).toEqual({ path: "index.html", bytes: 37 });
    expect(content).toBe("<!doctype html>\n<h1>Tic Tac Toe</h1>\n");
  });

  it("rejects non-string content with an actionable error", async () => {
    const cwd = await makeCwd();

    await expect(writeFile({ cwd, path: "index.html", content: undefined as unknown as string })).rejects.toThrow(/content must be a string/);
  });
});
