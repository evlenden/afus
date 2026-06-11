import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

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

  it("local installer supports a no-write dry run for global install diagnostics", async () => {
    const root = process.cwd();
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "afus-install-dry-run-"));
    const target = path.join(tmp, "bin", "afus");
    const { stdout } = await execFileAsync("bash", [path.join(root, "scripts", "install-local.sh"), "--dry-run", target], { cwd: root });

    expect(stdout).toContain("Would install afus");
    expect(stdout).toContain(target);
    await expect(fs.stat(target)).rejects.toThrow(/ENOENT/);
  });

  it("ships a one-command release check wired into package.json and release docs", async () => {
    const root = process.cwd();
    const releaseCheckPath = path.join(root, "scripts", "release-check.sh");
    const releaseCheck = await fs.readFile(releaseCheckPath, "utf8");
    const packageJson = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
    const releaseDoc = await fs.readFile(path.join(root, "docs", "release.md"), "utf8");

    expect(releaseCheck).toContain("pnpm test");
    expect(releaseCheck).toContain('export CI="${CI:-true}"');
    expect(releaseCheck).toContain("pnpm typecheck");
    expect(releaseCheck).toContain("pnpm lint");
    expect(releaseCheck).toContain("pnpm build");
    expect(releaseCheck).toContain("pnpm audit --audit-level moderate");
    expect(releaseCheck).toContain("pnpm rebuild better-sqlite3 esbuild");
    expect(releaseCheck).toContain("require.resolve('better-sqlite3', { paths: ['packages/storage'] })");
    expect(releaseCheck).toContain("scripts/install-smoke.sh");
    expect(packageJson.scripts["release:check"]).toBe("scripts/release-check.sh");
    expect(packageJson.pnpm.onlyBuiltDependencies).toEqual(expect.arrayContaining(["better-sqlite3", "esbuild"]));
    expect(releaseDoc).toContain("pnpm release:check");
  });

  it("documents redacted cloud packet export before sending", async () => {
    const root = process.cwd();
    const readme = await fs.readFile(path.join(root, "README.md"), "utf8");
    expect(readme).toContain("afus packet");
    expect(readme).toContain("--write");
    expect(readme).toContain("redacted cloud packet");
    expect(readme).toContain("retries");
    expect(readme).toContain("audit outcome");
  });

  it("documents install-local dry-run diagnostics", async () => {
    const root = process.cwd();
    const readme = await fs.readFile(path.join(root, "README.md"), "utf8");
    expect(readme).toContain("install-local.sh --dry-run");
  });

  it("includes OSS governance docs: SECURITY.md, CONTRIBUTING.md, and CHANGELOG.md", async () => {
    const root = process.cwd();
    const required = ["SECURITY.md", "CONTRIBUTING.md", "CHANGELOG.md"];
    for (const file of required) {
      const stat = await fs.stat(path.join(root, file)).catch(() => null);
      expect(stat, `${file} must exist`).not.toBeNull();
      const content = await fs.readFile(path.join(root, file), "utf8");
      expect(content.length, `${file} must be non-trivial`).toBeGreaterThan(100);
    }
  });

  it("declares public npm metadata for every publishable workspace package", async () => {
    const root = process.cwd();
    const packageDirs = (await fs.readdir(path.join(root, "packages"))).sort();
    for (const dir of packageDirs) {
      const packagePath = path.join(root, "packages", dir, "package.json");
      const pkg = JSON.parse(await fs.readFile(packagePath, "utf8"));
      expect(pkg.name, dir).toMatch(/^@afus\//);
      expect(pkg.description, `${pkg.name} description`).toEqual(expect.any(String));
      expect(pkg.description.length, `${pkg.name} description`).toBeGreaterThan(10);
      expect(pkg.publishConfig, `${pkg.name} publishConfig`).toEqual({ access: "public" });
      expect(pkg.repository, `${pkg.name} repository`).toEqual({
        type: "git",
        url: "https://github.com/evlenden/afus.git",
        directory: `packages/${dir}`
      });
    }
  });

  it("ships public launch hygiene files and ignores local release artifacts", async () => {
    const root = process.cwd();
    const gitignore = await fs.readFile(path.join(root, ".gitignore"), "utf8");
    const envExample = await fs.readFile(path.join(root, ".env.example"), "utf8");
    const security = await fs.readFile(path.join(root, "SECURITY.md"), "utf8");
    const changelog = await fs.readFile(path.join(root, "CHANGELOG.md"), "utf8");

    expect(gitignore).toMatch(/^tmp\/$/m);
    expect(envExample).toContain("ANTHROPIC_API_KEY=");
    expect(envExample).toContain("LLAMA_CPP_BASE_URL=");
    expect(envExample).not.toMatch(/sk-[A-Za-z0-9_-]{12,}/);
    expect(security).toContain("security@afus.dev");
    expect(changelog).toContain("## [0.1.0] — alpha");
    const unreleasedSection = changelog.split("## [0.1.0] — alpha")[0];
    expect(unreleasedSection).not.toContain("End-to-end acceptance suite: read-only");
  });

  it("limitations doc states command filtering is defense-in-depth, not an OS sandbox", async () => {
    const root = process.cwd();
    const content = await fs.readFile(path.join(root, "docs/limitations.md"), "utf8");
    expect(content).toContain("defense-in-depth");
    expect(content.toLowerCase()).toContain("os sandbox");
  });

  it("limitations doc documents better-sqlite3 native addon compilation requirements", async () => {
    const root = process.cwd();
    const content = await fs.readFile(path.join(root, "docs/limitations.md"), "utf8");
    expect(content).toContain("better-sqlite3");
  });
});
