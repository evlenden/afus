import fg from "fast-glob";

export async function listFiles(args: { cwd: string; patterns?: string[]; limit?: number }) {
  const files = await fg(args.patterns ?? ["**/*"], {
    cwd: args.cwd,
    dot: true,
    onlyFiles: true,
    followSymbolicLinks: false,
    ignore: [".git/**", "node_modules/**", "dist/**", ".afus/sessions/**"]
  });
  const limit = args.limit ?? 2000;
  return { files: files.slice(0, limit), truncated: files.length > limit };
}
