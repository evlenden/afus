import { latestAudit, listAudits } from "@afus/storage";

export function auditCommand(subcommand?: string, target?: string) {
  if (subcommand === "show" && target === "latest") {
    const row = latestAudit(process.cwd());
    console.log(row ? JSON.stringify(row, null, 2) : "No cloud audit entries yet.");
    return;
  }
  if (!subcommand || subcommand === "list") {
    console.log(JSON.stringify(listAudits(process.cwd()), null, 2));
    return;
  }
  console.log("Usage: afus audit [list] | afus audit show latest");
}
