import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyPatch, previewPatch } from "./applyPatch.js";

const execFileAsync = promisify(execFile);

async function makeRepo() {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "afus-patch-"));
  await execFileAsync("git", ["init"], { cwd });
  await fs.writeFile(path.join(cwd, "hello.txt"), "hello\n");
  await execFileAsync("git", ["add", "hello.txt"], { cwd });
  await execFileAsync("git", ["-c", "user.email=afus@example.com", "-c", "user.name=Afus", "commit", "-m", "init"], { cwd });
  return cwd;
}

const validPatch = `diff --git a/hello.txt b/hello.txt
--- a/hello.txt
+++ b/hello.txt
@@ -1 +1 @@
-hello
+hello world
`;

describe("applyPatch workflow helpers", () => {
  it("previews changed files without modifying the worktree", async () => {
    const cwd = await makeRepo();

    const preview = await previewPatch({ cwd, patch: validPatch });
    const content = await fs.readFile(path.join(cwd, "hello.txt"), "utf8");

    expect(preview.ok).toBe(true);
    expect(preview.files).toEqual(["hello.txt"]);
    expect(preview.summary).toContain("hello.txt");
    expect(content).toBe("hello\n");
  });

  it("applies a previewed patch with git apply", async () => {
    const cwd = await makeRepo();

    const result = await applyPatch({ cwd, patch: validPatch });
    const content = await fs.readFile(path.join(cwd, "hello.txt"), "utf8");

    expect(result.ok).toBe(true);
    expect(result.files).toEqual(["hello.txt"]);
    expect(content).toBe("hello world\n");
  });

  it("rejects patches that target paths outside the repository", async () => {
    const cwd = await makeRepo();
    const traversalPatch = `diff --git a/hello.txt b/../escape.txt
--- a/hello.txt
+++ b/../escape.txt
@@ -1 +1 @@
-hello
+escape
`;

    await expect(previewPatch({ cwd, patch: traversalPatch })).rejects.toThrow(/escapes repository root|Unsafe patch path/);
    await expect(applyPatch({ cwd, patch: traversalPatch })).rejects.toThrow(/escapes repository root|Unsafe patch path/);
  });

  it("explicitly rejects patches with ../ path components before git apply", async () => {
    const cwd = await makeRepo();
    const deepTraversalPatch = `diff --git a/hello.txt b/../../outside.txt
--- a/hello.txt
+++ b/../../outside.txt
@@ -1 +1 @@
-hello
+outside
`;

    await expect(previewPatch({ cwd, patch: deepTraversalPatch })).rejects.toThrow(/Unsafe patch path/);
    await expect(applyPatch({ cwd, patch: deepTraversalPatch })).rejects.toThrow(/Unsafe patch path/);
  });

  it("explicitly rejects patches with absolute paths before git apply", async () => {
    const cwd = await makeRepo();
    const absolutePathPatch = `diff --git a/hello.txt b/hello.txt
--- a/hello.txt
+++ /etc/passwd
@@ -1 +1 @@
-hello
+pwned
`;

    await expect(previewPatch({ cwd, patch: absolutePathPatch })).rejects.toThrow(/Unsafe patch path/);
    await expect(applyPatch({ cwd, patch: absolutePathPatch })).rejects.toThrow(/Unsafe patch path/);
  });
});
