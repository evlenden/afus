import { spawn } from "node:child_process";

export type RunCommandResult = {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  truncated: boolean;
};

function appendCapped(current: string, chunk: Buffer, maxBytes: number) {
  const text = chunk.toString("utf8");
  if (current.length >= maxBytes) return { value: current, truncated: true };
  const next = current + text;
  if (next.length <= maxBytes) return { value: next, truncated: false };
  return { value: next.slice(0, maxBytes) + `\n[TRUNCATED_TO_${maxBytes}_BYTES]`, truncated: true };
}

export async function runCommand(args: { cwd: string; command: string; timeoutMs?: number; maxOutputBytes?: number }): Promise<RunCommandResult> {
  const timeoutMs = args.timeoutMs ?? 120000;
  const maxOutputBytes = args.maxOutputBytes ?? 128_000;
  return await new Promise<RunCommandResult>((resolve) => {
    const proc = spawn(args.command, { cwd: args.cwd, shell: true, detached: true });
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let timedOut = false;
    let settled = false;

    function finish(exitCode: number | null) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve({ exitCode: timedOut ? null : exitCode, stdout, stderr, timedOut, truncated });
    }

    function killGroup(signal: NodeJS.Signals) {
      try {
        if (proc.pid) process.kill(-proc.pid, signal);
        else proc.kill(signal);
      } catch {
        try { proc.kill(signal); } catch {}
      }
    }

    const timeout = setTimeout(() => {
      timedOut = true;
      killGroup("SIGTERM");
      setTimeout(() => {
        if (!settled) {
          killGroup("SIGKILL");
          finish(null);
        }
      }, 200).unref();
    }, timeoutMs);
    timeout.unref();

    proc.stdout.on("data", (data: Buffer) => {
      const result = appendCapped(stdout, data, maxOutputBytes);
      stdout = result.value;
      truncated = truncated || result.truncated;
    });
    proc.stderr.on("data", (data: Buffer) => {
      const result = appendCapped(stderr, data, maxOutputBytes);
      stderr = result.value;
      truncated = truncated || result.truncated;
    });
    proc.on("error", (error) => {
      stderr = appendCapped(stderr, Buffer.from(error.message), maxOutputBytes).value;
      finish(null);
    });
    proc.on("close", (code) => finish(code));
  });
}
