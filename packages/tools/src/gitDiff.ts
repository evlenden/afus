import { simpleGit } from "simple-git";

export async function gitDiff(args: { cwd: string }) {
  return { diff: await simpleGit(args.cwd).diff() };
}
