import fg from "fast-glob";
export async function listFiles(args: { cwd: string; patterns?: string[] }) { return { files: await fg(args.patterns ?? ["**/*"], { cwd: args.cwd, dot: true, onlyFiles: true, ignore: [".git/**", "node_modules/**", "dist/**"] }) }; }
