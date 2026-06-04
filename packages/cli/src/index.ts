#!/usr/bin/env node
import { Command } from "commander";
import { auditCommand } from "./commands/audit.js";
import { doctorCommand } from "./commands/doctor.js";
import { initCommand } from "./commands/init.js";
import { packetCommand } from "./commands/packet.js";
import { runCommand } from "./commands/run.js";

const program = new Command();
program.name("afus").description("Local-first coding agent with privacy-reviewed cloud escalation").version("0.1.0");
program.command("init").description("Create .afus.yml and .afusignore").action(initCommand);
program.command("doctor").description("Check Afus local setup").action(doctorCommand);
program.command("run").argument("[task...]", "coding task").description("Run a local-first coding session").action((task: string[]) => runCommand(task.join(" ")));
program.command("packet").description("Build a cloud escalation packet without sending it").option("--files <files...>").option("--error <error>").option("--from <command>").option("--send", "send after explicit approval and save audit metadata").action(packetCommand);
program.command("audit").description("Inspect audit log").argument("[subcommand]").argument("[target]").action(auditCommand);
if (process.argv.length <= 2) program.help();
program.parse(process.argv);
