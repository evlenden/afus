import fs from "node:fs/promises";
import path from "node:path";
import { repoMap } from "./repoMap.js";
import { selectFilesForPacket } from "./fileSelector.js";

export async function buildContext(cwd: string, explicit: string[] = []) {
  const files = await repoMap(cwd);
  const candidates = Array.from(new Set([...files, ...explicit]));
  const fileSizes: Record<string, number> = {};
  await Promise.all(
    candidates.map(async (file) => {
      try {
        fileSizes[file] = (await fs.stat(path.join(cwd, file))).size;
      } catch {
        fileSizes[file] = 0;
      }
    })
  );
  return selectFilesForPacket(files, explicit, { fileSizes });
}
