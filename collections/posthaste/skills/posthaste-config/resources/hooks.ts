import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export interface HooksConfig {
  /** Program and arguments that run after each logged event. */
  after_event?: string[];
}

/** A program that hangs must not stop the next network for long. */
export const HOOK_TIMEOUT_MS = 10_000;

const expandHome = (value: string) =>
  value.startsWith("~/") ? join(homedir(), value.slice(2)) : value;

/** Validate the `[hooks]` table of the global configuration. */
export function validateHooks(
  value: unknown,
): asserts value is HooksConfig | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid hooks configuration: expected a table.");
  }
  const config = value as Record<string, unknown>;
  for (const key of Object.keys(config)) {
    if (key !== "after_event") throw new Error(`Unknown hooks key: ${key}`);
  }
  const argv = config.after_event;
  if (argv === undefined) return;
  if (
    !Array.isArray(argv) ||
    argv.length === 0 ||
    argv.some(
      (arg) => typeof arg !== "string" || !arg.trim() || arg.includes("\0"),
    )
  ) {
    throw new Error(
      "Invalid hooks.after_event: expected a non-empty array of non-empty arguments.",
    );
  }
  // A relative path would select a program from the current project.
  const program = expandHome(argv[0] as string);
  if (/[\\/]/u.test(program) && !isAbsolute(program)) {
    throw new Error(
      "Invalid hooks.after_event: the program must be a name in PATH, or a path that starts with / or ~/.",
    );
  }
}

/**
 * Run the configured program with one event as a JSON line on standard input.
 * Resolves to a warning, or to undefined when the program succeeded. It never
 * rejects: the event is already in the log, and a hook must not change the
 * result of publishing.
 */
export function runEventHook(
  argv: readonly string[] | undefined,
  event: unknown,
  timeoutMs = HOOK_TIMEOUT_MS,
): Promise<string | undefined> {
  const [program, ...args] = (argv ?? []).map(expandHome);
  if (!program) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const warn = (reason: string) =>
      resolve(
        `Warning: the hooks.after_event program ${reason}. The posted log is not affected.`,
      );
    try {
      // The output is dropped: it could end up in the JSON result. The home
      // folder keeps the program away from files of the current project.
      const child = spawn(program, args, {
        cwd: homedir(),
        shell: false,
        stdio: ["pipe", "ignore", "ignore"],
      });
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        warn(`did not end in ${timeoutMs / 1000} seconds and was stopped`);
      }, timeoutMs);
      child.once("error", () => {
        clearTimeout(timer);
        warn("could not start");
      });
      child.once("exit", (code, signal) => {
        clearTimeout(timer);
        if (code === 0) resolve(undefined);
        else warn(`failed (${signal ?? `exit code ${code}`})`);
      });
      // A program may end without reading its input.
      child.stdin.on("error", () => undefined);
      child.stdin.end(`${JSON.stringify(event)}\n`);
    } catch {
      warn("could not start");
    }
  });
}
