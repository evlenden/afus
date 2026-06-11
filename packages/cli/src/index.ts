#!/usr/bin/env node
import { Command } from "commander";
import { acceptanceCommand } from "./commands/acceptance.js";
import { auditCommand } from "./commands/audit.js";
import { chatCommand } from "./commands/chat.js";
import { doctorCommand } from "./commands/doctor.js";
import { initCommand } from "./commands/init.js";
import { packetCommand } from "./commands/packet.js";
import { runCommand } from "./commands/run.js";

const program = new Command();
program.name("afus").description("Local-first coding agent with privacy-reviewed cloud escalation").version("0.1.0");
program.command("init").description("Create .afus.yml and .afusignore").action(initCommand);
program.command("doctor").description("Check Afus local setup").action(doctorCommand);
program.command("run").argument("[task...]", "coding task").description("Run a local-first coding session").action((task: string[]) => runCommand(task.join(" ")));
program.command("chat").argument("[task...]", "optional first ask").description("Open a Claude-style interactive Afus session").action((task: string[]) => chatCommand(task.join(" ")));
program.command("acceptance").description("Run Afus acceptance demos").argument("[kind]").option("--file <file>", "target file", "index.html").option("--repairs <count>", "repair attempts", "1").option("--workspace <dir>", "acceptance suite workspace", ".afus/acceptance").action(acceptanceCommand);
program.command("packet").description("Build a cloud escalation packet without sending it").option("--files <files...>").option("--error <error>").option("--from <command>").option("--write <path>", "write the full redacted packet JSON to a repo-local path without sending").option("--send", "send after explicit approval and save audit metadata").action(packetCommand);
program.command("audit").description("Inspect audit log").argument("[subcommand]").argument("[target]").action(auditCommand);
if (process.argv.length <= 2) program.help();
program.parse(process.argv);
