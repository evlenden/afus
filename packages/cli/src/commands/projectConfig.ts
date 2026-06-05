import fs from "node:fs";
import path from "node:path";
import { DEFAULT_CONFIG, DEFAULT_IGNORE, loadConfig, type AfusConfig } from "@afus/privacy";

export type EnsuredProjectConfig = {
  config: AfusConfig;
  created: boolean;
};

export function ensureProjectConfig(cwd = process.cwd()): EnsuredProjectConfig {
  const configFile = path.join(cwd, ".afus.yml");
  const ignoreFile = path.join(cwd, ".afusignore");
  const created = !fs.existsSync(configFile);

  if (created) fs.writeFileSync(configFile, DEFAULT_CONFIG, { flag: "wx" });
  if (!fs.existsSync(ignoreFile)) fs.writeFileSync(ignoreFile, DEFAULT_IGNORE, { flag: "wx" });

  return { config: loadConfig(cwd), created };
}
