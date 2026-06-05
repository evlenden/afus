import fs from "node:fs";
import { spawnSync } from "node:child_process";
import pc from "picocolors";
import { loadConfig } from "@afus/privacy";
import { createLocalProvider } from "@afus/agent";
import { openAfusDb } from "@afus/storage";

function line(ok: boolean, label: string, detail = "") {
  console.log(`${ok ? pc.green("✓") : pc.red("✗")} ${label}${detail ? ` ${pc.dim(detail)}` : ""}`);
}

export async function doctorCommand() {
  const nodeOk = Number(process.versions.node.split(".")[0]) >= 20;
  line(nodeOk, `Node ${process.version}`);
  line(spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { stdio: "ignore" }).status === 0, "Git repo detected");
  let cfg: any;
  try {
    cfg = loadConfig();
    line(true, "Config file valid");
  } catch (e: any) {
    line(false, "Config file valid", e.message);
  }
  if (cfg) {
    const provider = createLocalProvider(cfg);
    line(await provider.isReachable(), `${cfg.local.provider} reachable`, cfg.local.baseUrl ?? cfg.local.model);
    line(Boolean(process.env.ANTHROPIC_API_KEY) || cfg.cloud.provider !== "anthropic", "Anthropic API key available if configured");
  }
  try {
    openAfusDb();
    line(true, "SQLite audit DB available");
  } catch (e: any) {
    line(false, "SQLite audit DB available", e.message);
  }
  line(fs.existsSync(".afusignore"), ".afusignore present");
}
