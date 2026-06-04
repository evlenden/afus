import fs from "node:fs";
import path from "node:path";
import ignore from "ignore";
import type { AfusConfig } from "./config.js";

export function createIgnoreMatcher(cwd: string, config: AfusConfig) {
  const ig = ignore().add(config.privacy.never_send ?? []);
  const afusIgnore = path.join(cwd, ".afusignore");
  if (fs.existsSync(afusIgnore)) ig.add(fs.readFileSync(afusIgnore, "utf8"));
  return (filePath: string) => ig.ignores(filePath.replaceAll("\\", "/"));
}
