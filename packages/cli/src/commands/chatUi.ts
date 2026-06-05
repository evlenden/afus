import pc from "picocolors";

export type ChatUiOptions = { color?: boolean };

type IntroInput = {
  model: string;
  provider: string;
  cwd: string;
  color?: boolean;
};

type AssistantInput = {
  message: string;
  sessionId: string;
  elapsedMs: number;
  steps: number;
};

function colors(enabled = true) {
  return enabled
    ? pc
    : {
        bold: (value: string) => value,
        dim: (value: string) => value,
        cyan: (value: string) => value,
        green: (value: string) => value,
        yellow: (value: string) => value,
        magenta: (value: string) => value,
        red: (value: string) => value
      };
}

function formatDuration(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function indentContinuation(message: string) {
  const lines = message.split(/\r?\n/);
  return lines.map((line, index) => (index === 0 ? line : `  ${line}`)).join("\n");
}

export function renderChatIntro(input: IntroInput) {
  const c = colors(input.color ?? true);
  return [
    `${c.magenta("✻")} ${c.bold("Afus Code")}`,
    c.dim("  Local-first coding agent"),
    "",
    `${c.dim("Model")}   ${input.model} via ${input.provider}`,
    `${c.dim("Project")} ${input.cwd}`,
    "",
    `${c.dim("Tips")}    ${c.cyan("/help")} for commands · ${c.cyan("/exit")} to quit · asks keep this session context`
  ].join("\n");
}

export function renderPromptLabel(options: ChatUiOptions = {}) {
  const c = colors(options.color ?? true);
  return `${c.dim("│")} ${c.cyan(">")} `;
}

export function renderUserTurn(task: string, options: ChatUiOptions = {}) {
  return `${renderPromptLabel(options)}${task}`;
}

export function renderAssistantMessage(input: AssistantInput, options: ChatUiOptions = {}) {
  const c = colors(options.color ?? true);
  const message = indentContinuation(input.message.trim() || "Done.");
  const meta = `${input.sessionId} · ${input.steps} ${input.steps === 1 ? "step" : "steps"} · ${formatDuration(input.elapsedMs)}`;
  return [`${c.green("●")} ${message}`, c.dim(`  ${meta}`)].join("\n");
}

export function renderThinking(task: string, options: ChatUiOptions = {}) {
  const c = colors(options.color ?? true);
  return `${c.yellow("✻")} ${c.dim("Working on")} ${task}`;
}

export function renderHelp(options: ChatUiOptions = {}) {
  const c = colors(options.color ?? true);
  return [
    c.bold("Afus chat commands"),
    `${c.cyan("/help")}   Show this help`,
    `${c.cyan("/exit")}   Leave the chat`,
    `${c.cyan("/quit")}   Leave the chat`,
    "",
    "Type a coding ask to continue the same local-first session."
  ].join("\n");
}

export function renderError(error: unknown, options: ChatUiOptions = {}) {
  const c = colors(options.color ?? true);
  const message = error instanceof Error ? error.message : String(error);
  return `${c.red("✗")} ${message}`;
}
