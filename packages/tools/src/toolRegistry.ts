import { applyPatch } from "./applyPatch.js";
import { gitDiff } from "./gitDiff.js";
import { listFiles } from "./listFiles.js";
import { readFile } from "./readFile.js";
import { runCommand } from "./runCommand.js";
import { searchText } from "./searchText.js";
import { writeFile } from "./writeFile.js";

export type ToolName = "read_file" | "list_files" | "search_text" | "git_diff" | "apply_patch" | "run_command" | "write_file" | "build_packet" | "ask_cloud";

export const availableTools = [
  { name: "read_file", description: "Read a UTF-8 text file or line range." },
  { name: "list_files", description: "List repository files matching glob patterns." },
  { name: "search_text", description: "Search repository text using ripgrep or fallback scanning." },
  { name: "git_diff", description: "Return current git diff." },
  { name: "apply_patch", description: "Apply a unified diff with git apply." },
  { name: "run_command", description: "Run a shell command after permission approval." },
  { name: "write_file", description: "Write a UTF-8 text file inside the repository. Args: {path, content} or {path, lines}. Prefer lines:string[] for multiline HTML/JS to avoid JSON escaping errors." },
  { name: "build_packet", description: "Build a privacy-reviewed cloud packet proposal." },
  { name: "ask_cloud", description: "Send an approved packet to cloud; runtime must enforce preview and approval first." }
] as const;

export const toolRegistry = {
  async run(tool: ToolName, args: any) {
    switch (tool) {
      case "read_file": return readFile(args);
      case "list_files": return listFiles(args);
      case "search_text": return searchText(args);
      case "git_diff": return gitDiff(args);
      case "apply_patch": return applyPatch(args);
      case "run_command": return runCommand(args);
      case "write_file": return writeFile(args);
      case "build_packet": throw new Error("build_packet is handled by the agent runtime so privacy config can be applied");
      case "ask_cloud": throw new Error("ask_cloud is handled by the agent runtime and requires explicit packet approval");
      default: throw new Error(`Unknown tool ${tool}`);
    }
  }
};
