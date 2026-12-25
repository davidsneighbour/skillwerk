/**
 * Posthaste doctor: check that this system and project can run Posthaste.
 *
 * The top-level imports use only Node built-ins and `readiness.ts`, so the
 * dependency checks still run when a third-party package such as smol-toml is
 * missing. Configuration, workspace, and credential checks load the Posthaste
 * modules only after smol-toml loads. Network checks reuse
 * `post-crosspost.ts --ready`. The doctor never writes files, never changes
 * permissions, never installs packages, and never prints secret values.
 */

import { spawnSync } from "node:child_process";
import { existsSync, constants as fsConstants } from "node:fs";
import { access, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// Type-only: erased at run time, so smol-toml is not loaded here.
import type { ResolvedPosthasteConfig } from "../../posthaste-config/resources/config.ts";
import { CROSSPOST_PACKAGE, type LocalCheck } from "./readiness.ts";

const RESOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const POST_CROSSPOST = join(RESOURCE_DIR, "post-crosspost.ts");
const FETCH_TIMEOUT_MS = 10_000;
const READINESS_TIMEOUT_MS = 180_000;

export type CheckStatus = "pass" | "warn" | "fail" | "skip";

export type CheckArea =
  | "dependencies"
  | "configuration"
  | "environment"
  | "workspace"
  | "credentials"
  | "version-control";

export interface DoctorCheck {
  area: CheckArea;
  name: string;
  status: CheckStatus;
  /** Safe explanation. Never contains secret values. */
  detail: string;
  /** Next steps for the user, in order. Never run them without consent. */
  actions?: string[];
}

export interface CommandResult {
  status: number | null;
  stdout: string;
}

export interface InstalledPackage {
  version?: string;
  /** Load error, when the package resolves but does not load. */
  loadError?: string;
}

export interface DoctorDeps {
  cwd: string;
  home: string;
  nodeVersion: string;
  offline: boolean;
  targetNetworks: string[];
  /** Explicitly supplied Posthaste config file from --config. */
  configPath?: string;
  run(command: string, args: string[], cwd: string): CommandResult;
  /** Undefined when the package does not resolve. */
  installedPackage(name: string): Promise<InstalledPackage | undefined>;
  /** Latest published version, or undefined when the lookup fails. */
  latestVersion(name: string): Promise<string | undefined>;
  /** Every published Node.js version, newest first, or undefined. */
  nodeReleases(): Promise<string[] | undefined>;
  /** JSON report of `post-crosspost.ts --ready`, or a failure message. */
  readiness(args: string[]): { report?: ReadinessReport; error?: string };
  /** Whether the posthaste-config skill is installed next to this skill. */
  posthasteConfigInstalled?(): boolean;
}

/**
 * The shared configuration modules of the posthaste-config skill. The
 * prepare-link and refresh-token scripts import them from the sibling skill
 * directory, so they fail when posthaste-config is not installed beside them.
 */
export const POSTHASTE_CONFIG_MODULE = new URL(
  "../../posthaste-config/resources/config.ts",
  import.meta.url,
);

export const POSTHASTE_CONFIG_INSTALL =
  "npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste/skills --skill posthaste-config --yes";

export function checkPosthasteConfig(installed: boolean): DoctorCheck {
  if (installed)
    return {
      area: "dependencies",
      name: "posthaste-config",
      status: "pass",
      detail: "The posthaste-config skill is installed next to prepare-link.",
    };
  return {
    area: "dependencies",
    name: "posthaste-config",
    status: "fail",
    detail:
      "The posthaste-config skill is not installed next to prepare-link. prepare-link and refresh-token load their configuration code from it, so their scripts stop with ERR_MODULE_NOT_FOUND.",
    actions: [
      `Install the whole Posthaste collection, or add the skill: ${POSTHASTE_CONFIG_INSTALL}`,
    ],
  };
}

/** The parts of the readiness report that the doctor uses. */
export interface ReadinessReport {
  summary?: { projectNeedsSetup?: boolean };
  networks?: {
    network: string;
    status: string;
    reasons: string[];
    actions: string[];
    warnings: string[];
    online: string;
  }[];
  localChecks?: LocalCheck[];
  onlineChecks?: string;
}

/** Compare two `MAJOR.MINOR.PATCH` versions. A leading `v` is ignored. */
export function compareVersions(left: string, right: string): number {
  const parts = (value: string) =>
    value
      .replace(/^v/u, "")
      .split(/[.+-]/u)
      .slice(0, 3)
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parts(left);
  const b = parts(right);
  for (let index = 0; index < 3; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

function major(version: string): number {
  return Number.parseInt(version.replace(/^v/u, ""), 10) || 0;
}

/**
 * Posthaste runs `.ts` files directly and uses `import.meta.main`. Type
 * stripping is on by default from Node.js 22.18.0 and 23.6.0;
 * `import.meta.main` exists from 22.18.0 and 24.2.0. Node.js 23 has no
 * `import.meta.main`, so it is not supported.
 */
export function nodeVersionSupported(version: string): boolean {
  const line = major(version);
  if (line === 22) return compareVersions(version, "22.18.0") >= 0;
  if (line === 24) return compareVersions(version, "24.2.0") >= 0;
  return line >= 25;
}

export const SUPPORTED_NODE = ">=22.18.0 <23, >=24.2.0";

export function checkNode(version: string, releases?: string[]): DoctorCheck {
  if (!nodeVersionSupported(version)) {
    return {
      area: "dependencies",
      name: "node",
      status: "fail",
      detail: `Node.js ${version} is not supported. Posthaste needs Node.js ${SUPPORTED_NODE}.`,
      actions: [
        "Install a current Node.js LTS release, for example with your Node version manager.",
      ],
    };
  }

  const newest = releases?.find((release) => major(release) === major(version));
  if (newest && compareVersions(newest, version) > 0) {
    return {
      area: "dependencies",
      name: "node",
      status: "warn",
      detail: `Node.js ${version} is supported, but ${newest.replace(/^v/u, "")} is the newest release of this line.`,
      actions: [`Update Node.js to ${newest.replace(/^v/u, "")}.`],
    };
  }

  return {
    area: "dependencies",
    name: "node",
    status: "pass",
    detail: releases
      ? `Node.js ${version} is supported and current for its release line.`
      : `Node.js ${version} is supported. The release line was not checked online.`,
  };
}

/** Check a command-line tool with `<tool> --version`. */
export function checkTool(
  deps: Pick<DoctorDeps, "run" | "cwd">,
  tool: string,
  options: { required: boolean; purpose: string; install: string },
): DoctorCheck {
  const result = deps.run(tool, ["--version"], deps.cwd);
  if (result.status === 0) {
    const version = result.stdout.trim().split(/\r?\n/u)[0] ?? "";
    return {
      area: "dependencies",
      name: tool,
      status: "pass",
      detail: `${tool} is available (${version}). ${options.purpose}`,
    };
  }

  return {
    area: "dependencies",
    name: tool,
    status: options.required ? "fail" : "warn",
    detail: `${tool} is not available. ${options.purpose}`,
    actions: [options.install],
  };
}

/** Check a package that the Posthaste scripts import. */
export function checkPackage(
  name: string,
  installed: InstalledPackage | undefined,
  latest: string | undefined,
  options: { purpose: string; install: string; checkedOnline: boolean },
): DoctorCheck {
  if (!installed) {
    return {
      area: "dependencies",
      name,
      status: "fail",
      detail: `${name} is not installed where the Posthaste scripts can import it. ${options.purpose}`,
      actions: [
        `Do not install it without consent. Give the user "${options.install}" for the project that runs Posthaste, and wait for confirmation.`,
      ],
    };
  }

  if (installed.loadError) {
    return {
      area: "dependencies",
      name,
      status: "fail",
      detail: `${name} ${installed.version ?? ""} is installed but does not load: ${installed.loadError}`,
      actions: [
        `Reinstall it with consent, for example "${options.install}", so that the binaries match this system.`,
      ],
    };
  }

  const version = installed.version ?? "unknown";
  if (latest && installed.version && compareVersions(latest, version) > 0) {
    return {
      area: "dependencies",
      name,
      status: "warn",
      detail: `${name} ${version} is installed; ${latest} is the latest release.`,
      actions: [`Update it with consent: "${options.install}@${latest}".`],
    };
  }

  return {
    area: "dependencies",
    name,
    status: "pass",
    detail: options.checkedOnline
      ? `${name} ${version} is installed and current.`
      : `${name} ${version} is installed. The latest release was not checked online.`,
  };
}

/** npx installs Crosspost on demand, so only the pinned range is checked. */
export function checkCrosspostPin(latest: string | undefined): DoctorCheck {
  const range = CROSSPOST_PACKAGE.slice(CROSSPOST_PACKAGE.lastIndexOf("@") + 1);
  const pinnedMajor = major(range.replace(/^\^/u, ""));
  if (!latest) {
    return {
      area: "dependencies",
      name: "crosspost",
      status: "pass",
      detail: `npx runs ${CROSSPOST_PACKAGE} on demand. The latest release was not checked online.`,
    };
  }

  if (major(latest) > pinnedMajor) {
    return {
      area: "dependencies",
      name: "crosspost",
      status: "warn",
      detail: `Crosspost ${latest} is a new major release outside the pinned range ${range}. npx keeps using the newest ${pinnedMajor}.x release.`,
      actions: [
        "Report it to the Posthaste maintainers, so they can test the new major release and update the pin.",
      ],
    };
  }

  return {
    area: "dependencies",
    name: "crosspost",
    status: "pass",
    detail: `npx runs ${CROSSPOST_PACKAGE}; the latest release ${latest} is in that range.`,
  };
}

/** Dotenv files hold tokens, so only the owner may read them. */
export function checkSecretFileMode(
  path: string,
  mode: number,
  label: string,
): DoctorCheck {
  if ((mode & 0o077) !== 0) {
    return {
      area: "environment",
      name: `dotenv:${label}`,
      status: "fail",
      detail: `${path} has mode ${(mode & 0o777).toString(8).padStart(3, "0")}; group or others can access the credentials in it.`,
      actions: [`Ask before changing it, then run "chmod 600 ${path}".`],
    };
  }

  return {
    area: "environment",
    name: `dotenv:${label}`,
    status: "pass",
    detail: `${path} exists and only its owner can read it.`,
  };
}

/** The user must be able to use the workspace, and no one else may write it. */
export async function checkWorkspaceDirectory(
  path: string,
  configuredPath: string,
): Promise<DoctorCheck> {
  const entry = await stat(path).catch(() => undefined);
  if (!entry?.isDirectory()) {
    return {
      area: "workspace",
      name: "workspace",
      status: "fail",
      detail: `The workspace ${configuredPath} does not exist.`,
      actions: [
        `Ask before creating it, then run "mkdir -m 700 ${configuredPath}".`,
      ],
    };
  }

  const usable = await access(
    path,
    fsConstants.R_OK | fsConstants.W_OK | fsConstants.X_OK,
  )
    .then(() => true)
    .catch(() => false);
  const mode = (entry.mode & 0o777).toString(8).padStart(3, "0");
  if (!usable) {
    return {
      area: "workspace",
      name: "workspace",
      status: "fail",
      detail: `The workspace ${configuredPath} (mode ${mode}) is not readable, writable, and searchable for the current user.`,
      actions: [`Ask before changing it, then run "chmod u+rwx ${path}".`],
    };
  }

  if ((entry.mode & 0o022) !== 0) {
    return {
      area: "workspace",
      name: "workspace",
      status: "fail",
      detail: `Group or others can write to the workspace ${configuredPath} (mode ${mode}), so they can change drafts, approvals, and posting records.`,
      actions: [`Ask before changing it, then run "chmod go-w ${path}".`],
    };
  }

  return {
    area: "workspace",
    name: "workspace",
    status: "pass",
    detail: `The workspace ${configuredPath} exists (mode ${mode}).`,
  };
}

/**
 * Check that Git ignores a credential path and does not track it. Paths
 * outside the repository of `cwd` are skipped.
 */
export function checkIgnoredSecret(
  deps: Pick<DoctorDeps, "run" | "cwd">,
  path: string,
  name: string,
): DoctorCheck {
  const inside = relative(deps.cwd, path);
  const base = { area: "version-control" as const, name };
  if (inside.startsWith("..") || isAbsolute(inside)) {
    return {
      ...base,
      status: "skip",
      detail: `${path} is outside the project, so the project repository cannot commit it.`,
    };
  }

  const repository = deps.run(
    "git",
    ["rev-parse", "--is-inside-work-tree"],
    deps.cwd,
  );
  if (repository.status !== 0) {
    return {
      ...base,
      status: "skip",
      detail:
        repository.status === null
          ? "Git is not available, so the ignore rules were not checked."
          : "The project is not a Git repository.",
    };
  }

  const tracked = deps.run("git", ["ls-files", "--", inside], deps.cwd);
  if (tracked.stdout.trim()) {
    return {
      ...base,
      status: "fail",
      detail: `Git tracks ${inside}. Its credentials can be committed and pushed.`,
      actions: [
        `Ask before changing it, then run "git rm --cached -- ${inside}", which keeps the local file. Rotate every credential in it if it was ever pushed.`,
      ],
    };
  }

  const ignored = deps.run(
    "git",
    ["check-ignore", "-q", "--", inside],
    deps.cwd,
  );
  if (ignored.status !== 0) {
    return {
      ...base,
      status: "fail",
      detail: `Git does not ignore ${inside}.`,
      actions: [`Ask before changing it, then add "${inside}" to .gitignore.`],
    };
  }

  return { ...base, status: "pass", detail: `Git ignores ${inside}.` };
}

const NETWORK_STATUS: Record<string, CheckStatus> = {
  ready: "pass",
  disabled: "skip",
  needs_setup: "fail",
  needs_reauth: "fail",
  check_failed: "fail",
};

/** Turn the readiness report into doctor checks. */
export function readinessChecks(report: ReadinessReport): DoctorCheck[] {
  const checks: DoctorCheck[] = [];
  const networks = report.networks ?? [];

  if (networks.length === 0) {
    checks.push({
      area: "credentials",
      name: "networks",
      status: "warn",
      detail:
        "No network is selected and no network has a credential variable set, so no token was checked.",
      actions: [
        'Set credentials for a network (see "/posthaste info"), or run the doctor with --to <network>.',
      ],
    });
  }

  for (const entry of networks) {
    let status = NETWORK_STATUS[entry.status] ?? "fail";
    if (status === "pass" && entry.warnings.length > 0) status = "warn";
    const online =
      entry.online === "passed"
        ? "The online check passed."
        : entry.online === "skipped" && status !== "skip"
          ? "The online check was skipped."
          : "";
    checks.push({
      area: "credentials",
      name: `network:${entry.network}`,
      status,
      detail:
        [entry.status, ...entry.reasons, ...entry.warnings, online]
          .filter(Boolean)
          .join(" ") || entry.status,
      ...(entry.actions.length > 0 ? { actions: entry.actions } : {}),
    });
  }

  for (const local of report.localChecks ?? []) {
    if (local.name === "workspace") continue;
    checks.push({
      area: "dependencies",
      name: local.name,
      status: local.ok ? "pass" : "fail",
      detail: local.detail,
    });
  }

  return checks;
}

/** Run every check. Later areas are skipped when an earlier one blocks them. */
export async function runDoctor(deps: DoctorDeps): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];
  const online = !deps.offline;

  // 1. Dependencies.
  checks.push(
    checkNode(deps.nodeVersion, online ? await deps.nodeReleases() : undefined),
  );
  checks.push(
    checkTool(deps, "npx", {
      required: true,
      purpose: "npx runs Crosspost for Mastodon, Bluesky, LinkedIn, and Nostr.",
      install: "Install npm, which ships with Node.js.",
    }),
  );
  checks.push(
    checkCrosspostPin(
      online ? await deps.latestVersion("@humanwhocodes/crosspost") : undefined,
    ),
  );
  checks.push(
    checkTool(deps, "git", {
      required: true,
      purpose:
        "Git checks that credentials and the workspace are not committed.",
      install: "Install Git with your system package manager.",
    }),
  );
  checks.push(
    checkTool(deps, "openssl", {
      required: false,
      purpose:
        "refresh-token needs it only for an https loopback redirect URI.",
      install: "Install OpenSSL with your system package manager.",
    }),
  );

  const packages = [
    {
      name: "smol-toml",
      purpose: "Every Posthaste script reads its TOML configuration with it.",
      install: "npm install --save-dev smol-toml",
    },
    {
      name: "sharp",
      purpose:
        "prepare-image.ts needs it to check and convert images for each network.",
      install: "npm install --save-dev sharp",
    },
  ];
  const loadable = new Map<string, boolean>();
  for (const entry of packages) {
    const installed = await deps.installedPackage(entry.name);
    const check = checkPackage(
      entry.name,
      installed,
      online && installed ? await deps.latestVersion(entry.name) : undefined,
      { ...entry, checkedOnline: online },
    );
    loadable.set(entry.name, Boolean(installed && !installed.loadError));
    checks.push(check);
  }
  const configInstalled = deps.posthasteConfigInstalled
    ? deps.posthasteConfigInstalled()
    : existsSync(fileURLToPath(POSTHASTE_CONFIG_MODULE));
  checks.push(checkPosthasteConfig(configInstalled));

  if (!loadable.get("smol-toml")) {
    checks.push({
      area: "configuration",
      name: "configuration",
      status: "skip",
      detail:
        "Configuration, workspace, credential, and Git checks need smol-toml. Install it, then run the doctor again.",
    });
    return checks;
  }
  if (!configInstalled) {
    checks.push({
      area: "configuration",
      name: "configuration",
      status: "skip",
      detail:
        "Configuration, workspace, credential, and Git checks need the posthaste-config skill. Install it, then run the doctor again.",
    });
    return checks;
  }

  // 2. Configuration. Load the Posthaste modules only now.
  const { resolveRuntimeConfig } = await import("./post-crosspost.ts");
  const { projectSetup } = await import(
    "../../posthaste-config/resources/config.ts"
  );
  const { inspectWorkspace } = await import(
    "../../posthaste-config/resources/workspace.ts"
  );
  let config: ResolvedPosthasteConfig;
  try {
    config = await resolveRuntimeConfig({
      explicitDotenvPath: false,
      dotenvPath: "",
      explicitLogPath: false,
      logPath: "",
      selection: [],
      ...(deps.configPath !== undefined ? { configPath: deps.configPath } : {}),
    });
  } catch (error) {
    checks.push({
      area: "configuration",
      name: "configuration",
      status: "fail",
      detail: `The Posthaste configuration does not load: ${error instanceof Error ? error.message : String(error)}`,
      actions: ['Fix the reported setting, then run "posthaste-config check".'],
    });
    return checks;
  }

  checks.push({
    area: "configuration",
    name: "configuration",
    status: config.warnings.length > 0 ? "warn" : "pass",
    detail:
      config.warnings.length > 0
        ? config.warnings.join(" ")
        : `The configuration is valid (global ${config.sources.globalConfigPresent || config.sources.skillwerkGlobalConfigPresent ? "present" : "absent"}, project ${config.sources.projectConfigPresent || config.sources.skillwerkProjectConfigPresent ? "present" : "absent"}).`,
  });
  const project = projectSetup(config);
  checks.push({
    area: "configuration",
    name: "project",
    status: project.problems.length > 0 ? "fail" : "pass",
    detail:
      project.problems.join(" ") ||
      `The project is set up; it uses ${project.credentialSource} credentials.`,
    ...(project.problems.length > 0
      ? {
          actions: [
            'Run "posthaste-config init project" and choose the credential source.',
          ],
        }
      : {}),
  });

  // 3. Environment: the dotenv files that Posthaste reads.
  const useGlobal = config.credentials.useGlobal === true;
  const globalPath = join(deps.home, ".env");
  const projectPath = join(deps.cwd, ".env");
  const selectedPath = resolve(
    deps.cwd,
    config.paths.dotenv.replace(/^~(?=$|\/)/u, deps.home),
  );
  // Same order as readDotenvWithSources. A path keeps its first label.
  const dotenvFiles = new Map<string, string>();
  for (const [path, label] of [
    ...(useGlobal ? [[globalPath, "global"]] : []),
    [projectPath, "project"],
    [selectedPath, "selected"],
  ]) {
    if (path && label && !dotenvFiles.has(path)) dotenvFiles.set(path, label);
  }
  let present = 0;
  for (const [path, label] of dotenvFiles) {
    const entry = await stat(path).catch(() => undefined);
    if (!entry?.isFile()) continue;
    present += 1;
    checks.push(checkSecretFileMode(path, entry.mode, label));
  }
  if (present === 0) {
    checks.push({
      area: "environment",
      name: "dotenv",
      status: "warn",
      detail: `No dotenv file exists (${[...dotenvFiles.keys()].join(", ")}). Credentials can only come from the process environment.`,
    });
  }

  // 4. Workspace and version control.
  const workspace = await inspectWorkspace({
    cwd: deps.cwd,
    configuredPath: config.workspace.path,
    commitAllowed: config.workspace.commit,
  });
  checks.push(
    await checkWorkspaceDirectory(workspace.path, workspace.configuredPath),
  );
  checks.push({
    area: "version-control",
    name: `ignored:${workspace.configuredPath}`,
    status: config.workspace.commit
      ? "pass"
      : workspace.git === "ignored" && workspace.trackedFiles === 0
        ? "pass"
        : workspace.git === "ignored" || workspace.git === "not-ignored"
          ? "fail"
          : "skip",
    detail: config.workspace.commit
      ? `[workspace].commit allows committing ${workspace.configuredPath}/.`
      : workspace.problems
          .filter((p) => !p.includes("does not exist"))
          .join(" ") ||
        `Git state of ${workspace.configuredPath}/ is ${workspace.git}.`,
  });
  for (const path of dotenvFiles.keys()) {
    checks.push(
      checkIgnoredSecret(
        deps,
        path,
        `ignored:${relative(deps.cwd, path) || path}`,
      ),
    );
  }

  // 5. Credentials and token permissions, through the readiness check.
  if (project.problems.length > 0) {
    checks.push({
      area: "credentials",
      name: "networks",
      status: "skip",
      detail: "Credentials are not checked until the project is set up.",
    });
    return checks;
  }

  const readinessArgs = [
    ...(deps.offline ? ["--offline"] : []),
    ...(deps.configPath !== undefined ? ["--config", deps.configPath] : []),
    ...(deps.targetNetworks.length > 0
      ? ["--to", deps.targetNetworks.join(",")]
      : []),
  ];
  const readiness = deps.readiness(readinessArgs);
  if (!readiness.report) {
    checks.push({
      area: "credentials",
      name: "networks",
      status: "fail",
      detail: `The readiness check did not run: ${readiness.error ?? "no report"}`,
    });
    return checks;
  }
  checks.push(...readinessChecks(readiness.report));
  return checks;
}

export function summarise(checks: DoctorCheck[]) {
  const count = (status: CheckStatus) =>
    checks.filter((check) => check.status === status).length;
  return {
    healthy: count("fail") === 0,
    pass: count("pass"),
    warn: count("warn"),
    fail: count("fail"),
    skip: count("skip"),
  };
}

async function findPackageJson(
  start: string,
  name: string,
): Promise<string | undefined> {
  let directory = start;
  for (;;) {
    const candidate = join(directory, "package.json");
    try {
      const json = JSON.parse(await readFile(candidate, "utf8")) as {
        name?: string;
        version?: string;
      };
      if (json.name === name) return json.version;
    } catch {
      // Not this directory.
    }
    const parent = dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

/** Resolve and load a package the same way the Posthaste scripts do. */
async function defaultInstalledPackage(
  name: string,
): Promise<InstalledPackage | undefined> {
  let entry: string;
  try {
    entry = fileURLToPath(import.meta.resolve(name));
  } catch {
    return undefined;
  }
  const version = await findPackageJson(dirname(entry), name);
  try {
    await import(name);
    return { version };
  } catch (error) {
    return {
      version,
      loadError: error instanceof Error ? error.message : String(error),
    };
  }
}

async function fetchJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

function defaultReadiness(args: string[], cwd: string) {
  const result = spawnSync(
    process.execPath,
    [POST_CROSSPOST, "--ready", ...args],
    {
      cwd,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      timeout: READINESS_TIMEOUT_MS,
    },
  );
  try {
    return { report: JSON.parse(result.stdout) as ReadinessReport };
  } catch {
    const message = (result.stderr || result.error?.message || "").trim();
    return {
      error: message.split(/\r?\n/u).at(-1) ?? `exit code ${result.status}`,
    };
  }
}

export function defaultDeps(
  options: Pick<DoctorDeps, "offline" | "targetNetworks" | "configPath">,
): DoctorDeps {
  const cwd = process.cwd();
  return {
    cwd,
    home: homedir(),
    nodeVersion: process.versions.node,
    ...options,
    run(command, args, directory) {
      const result = spawnSync(command, args, {
        cwd: directory,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      return {
        status: result.error ? null : result.status,
        stdout: result.stdout ?? "",
      };
    },
    installedPackage: defaultInstalledPackage,
    async latestVersion(name) {
      const json = (await fetchJson(
        `https://registry.npmjs.org/${name.replace("/", "%2F")}/latest`,
      )) as { version?: string } | undefined;
      return json?.version;
    },
    async nodeReleases() {
      const json = (await fetchJson("https://nodejs.org/dist/index.json")) as
        | { version: string }[]
        | undefined;
      return Array.isArray(json)
        ? json.map((entry) => entry.version)
        : undefined;
    },
    readiness: (args) => defaultReadiness(args, cwd),
  };
}

function printHelp(): void {
  console.log(`Usage: node doctor.ts [--offline] [--to <network,...>] [--config <path>]

Check that this system and the current project can run Posthaste:
dependencies (Node.js, npx, Crosspost, Git, OpenSSL, smol-toml, sharp),
configuration and project setup, dotenv permissions, the workspace, Git
ignore rules for credentials and the workspace, and every network's
credentials and tokens (through the prepare-link readiness check).

Options:
  --offline        Skip version lookups and online token checks.
  --to <networks>  Check these networks or configured groups instead of the
                   default networks.
  --config <path>  Explicit Posthaste TOML file, applied above the project
                   config. The file must exist.
  -h, --help       Show this help.

Prints JSON. Exit code 0 when no check fails, 3 when a check fails.
The doctor changes nothing and never prints secret values.`);
}

function parseArgs(argv: string[]) {
  const options: {
    offline: boolean;
    targetNetworks: string[];
    configPath?: string;
  } = { offline: false, targetNetworks: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--offline") {
      options.offline = true;
    } else if (arg === "--config") {
      const value = argv[++index];
      if (!value) throw new Error("--config needs a value.");
      options.configPath = value;
    } else if (arg === "--to") {
      const value = argv[++index];
      if (!value) throw new Error("--to needs a value.");
      options.targetNetworks.push(
        ...value
          .split(",")
          .map((network) => network.trim())
          .filter(Boolean),
      );
    } else {
      throw new Error(`Unknown option: ${arg}. Use --help.`);
    }
  }
  return options;
}

async function main(): Promise<void> {
  const checks = await runDoctor(defaultDeps(parseArgs(process.argv.slice(2))));
  const summary = summarise(checks);
  console.log(JSON.stringify({ summary, checks }, null, 2));
  if (!summary.healthy) process.exitCode = 3;
}

// Node.js 23 has no import.meta.main; the doctor must still run there to
// report the unsupported version.
const isMain =
  import.meta.main ?? process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((error: unknown) => {
    console.error(
      `Error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
