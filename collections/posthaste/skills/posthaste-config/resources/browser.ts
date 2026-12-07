// cspell:ignore rundll
import { spawn } from "node:child_process";
import { platform } from "node:os";
import type { ResolvedPosthasteConfig } from "./config.ts";

export interface BrowserConfig {
  launcher?: string[];
  default?: string;
}

/** Validate before substitution; URL and profile values remain single arguments. */
export function validateBrowserConfig(
  value: unknown,
): asserts value is BrowserConfig | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid browser configuration: expected a table.");
  }
  const config = value as Record<string, unknown>;
  for (const key of Object.keys(config)) {
    if (!["launcher", "default"].includes(key))
      throw new Error(`Unknown browser key: ${key}`);
  }
  if (
    config.default !== undefined &&
    (typeof config.default !== "string" ||
      !config.default.trim() ||
      config.default.includes("\0"))
  ) {
    throw new Error(
      "Invalid browser.default: expected a non-empty profile string.",
    );
  }
  if (config.launcher === undefined) return;
  if (
    !Array.isArray(config.launcher) ||
    config.launcher.length === 0 ||
    config.launcher.some(
      (arg) => typeof arg !== "string" || !arg.trim() || arg.includes("\0"),
    )
  ) {
    throw new Error(
      "Invalid browser.launcher: expected a non-empty array of non-empty arguments.",
    );
  }
  const argv = config.launcher as string[];
  if (/[{}]/u.test(argv[0] ?? ""))
    throw new Error("browser.launcher command cannot contain placeholders.");
  if (!argv.some((arg) => arg.includes("{url}")))
    throw new Error("browser.launcher requires {url}.");
  for (const arg of argv) {
    if (/[{}]/u.test(arg.replaceAll("{url}", "").replaceAll("{browser}", ""))) {
      throw new Error(
        "browser.launcher supports only {browser} and {url} placeholders.",
      );
    }
  }
}

export function browserCommand(
  config: Pick<ResolvedPosthasteConfig, "browser" | "networks">,
  network: string,
  url: string,
  os = platform(),
): string[] {
  validateBrowserConfig(config.browser);
  if (url.includes("\0"))
    throw new Error("Browser URL contains a null character.");
  const launcher = config.browser?.launcher;
  if (!launcher) {
    return os === "darwin"
      ? ["open", url]
      : os === "win32"
        ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  }
  const profile = config.networks[network]?.browser ?? config.browser?.default;
  if (launcher.some((arg) => arg.includes("{browser}")) && !profile) {
    throw new Error(
      `No browser profile for ${network}; set networks.${network}.browser or browser.default.`,
    );
  }
  return launcher.map((arg) =>
    arg.replace(/\{(browser|url)\}/gu, (_, name: string) =>
      name === "url" ? url : (profile ?? ""),
    ),
  );
}

/** Await the launcher exit status. Never retry a configured failure in another profile. */
export async function openBrowser(
  url: string,
  config: Pick<ResolvedPosthasteConfig, "browser" | "networks">,
  network: string,
): Promise<void> {
  const [command, ...args] = browserCommand(config, network, url);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command as string, args, {
      shell: false,
      stdio: "ignore",
    });
    child.once("error", () =>
      reject(
        new Error(
          "Browser launcher could not start; check browser.launcher and PATH, or use --no-open.",
        ),
      ),
    );
    child.once("close", (code, signal) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(
            `Browser launcher failed (${signal ?? code}); check the launcher configuration.`,
          ),
        );
    });
  });
}
