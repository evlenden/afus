import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ensureProjectConfig } from "./projectConfig.js";

const tmpDirs: string[] = [];

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "afus-config-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("ensureProjectConfig", () => {
  it("bootstraps default Afus config files in a fresh directory before chat/run load config", () => {
    const cwd = makeTempProject();

    const result = ensureProjectConfig(cwd);

    expect(result.created).toBe(true);
    expect(fs.existsSync(path.join(cwd, ".afus.yml"))).toBe(true);
    expect(fs.existsSync(path.join(cwd, ".afusignore"))).toBe(true);
    expect(result.config.local.provider).toBe("llama.cpp");
    expect(result.config.local.baseUrl).toBe("http://127.0.0.1:8081");
  });

  it("loads existing config without overwriting project files", () => {
    const cwd = makeTempProject();
    const configFile = path.join(cwd, ".afus.yml");
    fs.writeFileSync(configFile, `local:\n  provider: llama.cpp\n  baseUrl: http://127.0.0.1:8081\n  model: custom.gguf\ncloud:\n  provider: anthropic\n  model: claude-sonnet\n  mode: manual_only\nprivacy:\n  require_confirmation: true\n  audit_cloud_calls: true\n  never_send: []\npermissions:\n  read:\n    default: allow\n  edit:\n    default: ask\n  bash:\n    default: ask\n    allow: []\n    deny: []\ncontext:\n  max_cloud_tokens: 12000\n  include_git_diff: true\n  include_test_output: true\n  include_local_attempts: true\n`);

    const result = ensureProjectConfig(cwd);

    expect(result.created).toBe(false);
    expect(result.config.local.model).toBe("custom.gguf");
    expect(fs.existsSync(path.join(cwd, ".afusignore"))).toBe(true);
  });
});
