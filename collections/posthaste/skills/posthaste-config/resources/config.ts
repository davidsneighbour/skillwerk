import { constants as fsConstants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
// Type-only: erased at run time. smol-toml loads on first use (loadToml), so a
// missing package gives an install instruction instead of a crash at start-up.
import type { TomlValue } from "smol-toml";

import { type BrowserConfig, validateBrowserConfig } from "./browser.ts";
import { type HooksConfig, validateHooks } from "./hooks.ts";

export type ConfigSource =
  | "default"
  | "global"
  | "project"
  | "explicit"
  | "environment"
  | "cli";

export const POSTHASTE_SHARED_NETWORKS = [
  "mastodon",
  "bluesky",
  "linkedin",
  "nostr",
  "reddit",
  "threads",
  "tumblr",
  "facebook",
  "instagram",
  "patreon",
] as const;

export interface NetworkConfigDefaults {
  enabled: boolean;
  env?: Record<string, string>;
}

export interface PosthasteConfigDefaults {
  posting?: {
    defaultNetworks?: string[];
  };
  paths?: {
    dotenv?: string;
    postedLog?: string;
  };
  workspace?: {
    path?: string;
    commit?: boolean;
  };
  networks?: Record<string, NetworkConfigDefaults>;
}

export interface ResolvedNetworkConfig {
  browser?: string;
  enabled: boolean;
  env: Record<string, string>;
}

export interface ResolvedPosthasteConfig {
  browser?: BrowserConfig;
  /** Only from the global configuration. */
  hooks?: HooksConfig;
  version: number;
  posting: {
    defaultNetworks: string[];
  };
  paths: {
    dotenv: string;
    postedLog: string;
  };
  workspace: {
    path: string;
    commit: boolean;
  };
  networks: Record<string, ResolvedNetworkConfig>;
  /**
   * `[credentials].use_global` from project configuration: true loads the
   * global `~/.env` under the project credentials, false loads only project
   * credentials, undefined means the project has not decided yet.
   */
  credentials: {
    useGlobal?: boolean;
  };
  sources: {
    globalConfigPath: string;
    globalConfigPresent: boolean;
    projectConfigPath: string;
    projectConfigPresent: boolean;
    /** Absolute path of the explicitly supplied file, when one was given. */
    explicitConfigPath?: string;
    /** True when an explicit file was given; a missing one is an error. */
    explicitConfigPresent: boolean;
  };
  provenance: Record<string, ConfigSource>;
  warnings: string[];
}

export interface LoadPosthasteConfigOptions {
  cwd?: string;
  globalConfigPath?: string;
  projectConfigPath?: string;
  /**
   * An explicitly supplied config file, such as the `--config` argument. It
   * applies above project configuration and below the environment and CLI
   * layers. Relative paths resolve against `cwd`. Unlike the global and
   * project files, a missing explicit file is an error.
   */
  explicitConfigPath?: string;
  defaults?: PosthasteConfigDefaults;
  environment?: Partial<PosthasteConfigDefaults>;
  cli?: Partial<PosthasteConfigDefaults>;
  knownNetworks?: readonly string[];
}

type PlainRecord = Record<string, unknown>;

interface LoadedLayer {
  source: ConfigSource;
  values: PlainRecord;
}

/** System-wide posted-log path used when no layer configures one. */
export const DEFAULT_POSTED_LOG_PATH =
  "~/.local/share/posthaste-prepare-link/posted.jsonl";

/**
 * Project-local posted-log path that interactive setup suggests for project
 * configuration. Relative paths resolve against the project root.
 */
export const SUGGESTED_PROJECT_POSTED_LOG_PATH = ".posthaste/posted.jsonl";

/**
 * Project workspace for drafts, media, approvals, and run records. Relative
 * paths resolve against the project root, so the same global value gives every
 * project its own workspace.
 */
export const DEFAULT_WORKSPACE_PATH = ".posthaste";

const SUPPORTED_CONFIG_VERSION = 1;
const PATH_KEYS = ["dotenv", "posted_log"] as const;
const ENV_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/u;
const SUSPICIOUS_SECRET_KEYS = [
  "access_token",
  "authorization_code",
  "client_secret",
  "password",
  "private_key",
  "refresh_token",
  "secret",
  "token",
] as const;

export function expandHomePath(input: string): string {
  if (input === "~") {
    return homedir();
  }

  if (input.startsWith("~/")) {
    return join(homedir(), input.slice(2));
  }

  return input;
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function defaultGlobalConfigPath(): string {
  return join(homedir(), ".config", "posthaste", "config.toml");
}

export function defaultProjectConfigPath(cwd = process.cwd()): string {
  return resolve(cwd, ".posthaste.toml");
}

export async function loadPosthasteConfig(
  options: LoadPosthasteConfigOptions = {},
): Promise<ResolvedPosthasteConfig> {
  const cwd = options.cwd ?? process.cwd();
  const globalConfigPath = resolve(
    expandHomePath(options.globalConfigPath ?? defaultGlobalConfigPath()),
  );
  const projectConfigPath = resolve(
    expandHomePath(options.projectConfigPath ?? defaultProjectConfigPath(cwd)),
  );
  const layers: LoadedLayer[] = [
    {
      source: "default",
      values: defaultsToRaw(options.defaults ?? {}),
    },
  ];
  const ignoredHooks: string[] = [];
  const globalConfigPresent = await fileExists(globalConfigPath);

  if (globalConfigPresent) {
    layers.push({
      source: "global",
      values: await parseTomlFile(globalConfigPath),
    });
  }

  const projectConfigPresent = await fileExists(projectConfigPath);

  if (projectConfigPresent) {
    const values = await parseTomlFile(projectConfigPath);
    assertNoUntrustedLauncher(values, projectConfigPath, globalConfigPath);
    dropUntrustedHooks(
      values,
      projectConfigPath,
      globalConfigPath,
      ignoredHooks,
    );
    layers.push({ source: "project", values });
  }

  const explicitConfigPath =
    options.explicitConfigPath === undefined
      ? undefined
      : resolve(cwd, expandHomePath(options.explicitConfigPath));

  if (explicitConfigPath !== undefined) {
    if (!(await fileExists(explicitConfigPath))) {
      throw new Error(
        `Explicit Posthaste config file not found: ${explicitConfigPath}`,
      );
    }

    const values = await parseTomlFile(explicitConfigPath);
    assertNoUntrustedLauncher(values, explicitConfigPath, globalConfigPath);
    dropUntrustedHooks(
      values,
      explicitConfigPath,
      globalConfigPath,
      ignoredHooks,
    );
    layers.push({ source: "explicit", values });
  }

  if (options.environment) {
    layers.push({
      source: "environment",
      values: defaultsToRaw(options.environment),
    });
  }

  if (options.cli) {
    layers.push({
      source: "cli",
      values: defaultsToRaw(options.cli),
    });
  }

  const merged: PlainRecord = {};
  const provenance: Record<string, ConfigSource> = {};

  for (const layer of layers) {
    mergeLayer(merged, layer.values, layer.source, provenance);
  }

  const warnings = [
    ...ignoredHooks,
    ...validateRawConfig(merged, options.knownNetworks),
    ...warnRelativeGlobalPaths(merged, provenance),
  ];
  const resolved = rawToResolvedConfig(merged);

  // The credential source is a per-project decision.
  if (
    resolved.credentials.useGlobal !== undefined &&
    !["project", "cli"].includes(provenance["credentials.use_global"] ?? "")
  ) {
    warnings.push(
      `credentials.use_global is a project setting; the value from ${provenance["credentials.use_global"]} configuration is ignored. Set it in ${projectConfigPath}.`,
    );
    resolved.credentials = {};
  }

  // Without global credentials, the default dotenv file is the project one.
  if (
    resolved.credentials.useGlobal !== true &&
    (provenance["paths.dotenv"] ?? "default") === "default"
  ) {
    resolved.paths.dotenv = resolve(cwd, ".env");
  }

  validateResolvedConfig(resolved, provenance, options.knownNetworks);

  return {
    ...resolved,
    sources: {
      globalConfigPath,
      globalConfigPresent,
      projectConfigPath,
      projectConfigPresent,
      ...(explicitConfigPath !== undefined ? { explicitConfigPath } : {}),
      explicitConfigPresent: explicitConfigPath !== undefined,
    },
    provenance,
    warnings,
  };
}

/**
 * `[browser].launcher` names a program that Posthaste runs. A project file
 * travels with a repository, and an explicit file can come from one, so only
 * the user's global configuration may select a launcher. Profile names stay
 * allowed everywhere: they are single arguments to the trusted launcher.
 */
function assertNoUntrustedLauncher(
  values: PlainRecord,
  filePath: string,
  globalConfigPath: string,
): void {
  if (asPlainRecord(values.browser).launcher === undefined) {
    return;
  }

  throw new Error(
    `browser.launcher in ${filePath} is not allowed: only the global configuration may select a program to run. Remove it there and set browser.launcher in ${globalConfigPath}.`,
  );
}

/**
 * `[hooks]` names a program too. A hook is not necessary for publishing, so an
 * untrusted one is ignored with a warning instead of stopping the command.
 */
function dropUntrustedHooks(
  values: PlainRecord,
  filePath: string,
  globalConfigPath: string,
  warnings: string[],
): void {
  if (values.hooks === undefined) {
    return;
  }

  delete values.hooks;
  warnings.push(
    `hooks in ${filePath} are ignored: only the global configuration may select a program to run. Remove them there and set hooks.after_event in ${globalConfigPath}.`,
  );
}

function defaultsToRaw(
  defaults: Partial<PosthasteConfigDefaults>,
): PlainRecord {
  const raw: PlainRecord = {};

  if (defaults.posting?.defaultNetworks) {
    raw.posting = {
      default_networks: defaults.posting.defaultNetworks,
    };
  }

  if (defaults.paths) {
    raw.paths = {
      ...(defaults.paths.dotenv ? { dotenv: defaults.paths.dotenv } : {}),
      ...(defaults.paths.postedLog
        ? { posted_log: defaults.paths.postedLog }
        : {}),
    };
  }

  if (defaults.workspace) {
    raw.workspace = {
      ...(defaults.workspace.path ? { path: defaults.workspace.path } : {}),
      ...(defaults.workspace.commit !== undefined
        ? { commit: defaults.workspace.commit }
        : {}),
    };
  }

  if (defaults.networks) {
    raw.networks = Object.fromEntries(
      Object.entries(defaults.networks).map(([network, config]) => [
        network,
        {
          enabled: config.enabled,
          ...(config.env ? { env: config.env } : {}),
        },
      ]),
    );
  }

  return raw;
}

export async function loadToml(): Promise<typeof import("smol-toml")> {
  try {
    return await import("smol-toml");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND") {
      throw new Error(
        "smol-toml is not installed in this project. Run `npm install --save-dev smol-toml` here, then rerun this command.",
      );
    }
    throw error;
  }
}

async function parseTomlFile(filePath: string): Promise<PlainRecord> {
  const content = await readFile(filePath, "utf8");
  const { parse } = await loadToml();

  try {
    const values = asPlainRecord(parse(content) as TomlValue);
    assertNoPrototypeKeys(values);
    return values;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Malformed Posthaste TOML config at ${filePath}: ${detail}`,
    );
  }
}

/**
 * A key such as `__proto__` would change every object of the process when the
 * layers are merged. A project file could then set values that only the global
 * configuration may set, such as a program to run.
 */
function assertNoPrototypeKeys(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertNoPrototypeKeys);
    return;
  }

  if (!isPlainRecord(value)) {
    return;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) {
      throw new Error(`the key ${key} is not allowed`);
    }

    assertNoPrototypeKeys(value[key]);
  }
}

function asPlainRecord(value: unknown): PlainRecord {
  return isPlainRecord(value) ? value : {};
}

function isPlainRecord(value: unknown): value is PlainRecord {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function mergeLayer(
  target: PlainRecord,
  source: PlainRecord,
  sourceName: ConfigSource,
  provenance: Record<string, ConfigSource>,
  path: string[] = [],
): void {
  for (const [key, value] of Object.entries(source)) {
    const nextPath = [...path, key];
    const provenanceKey = configPath(nextPath);
    const existing = Object.hasOwn(target, key) ? target[key] : undefined;

    if (isPlainRecord(existing) && isPlainRecord(value)) {
      mergeLayer(existing, value, sourceName, provenance, nextPath);
      continue;
    }

    provenance[provenanceKey] = sourceName;

    // Copy tables and arrays so later layers never mutate a caller's defaults.
    if (isPlainRecord(value)) {
      const copy: PlainRecord = {};
      target[key] = copy;
      mergeLayer(copy, value, sourceName, provenance, nextPath);
      continue;
    }

    target[key] = Array.isArray(value) ? [...value] : value;
  }
}

function configPath(path: string[]): string {
  return path.join(".");
}

function validateRawConfig(
  raw: PlainRecord,
  knownNetworks: readonly string[] | undefined,
): string[] {
  const warnings: string[] = [];
  const allowedTopLevel = new Set([
    "version",
    "posting",
    "browser",
    "hooks",
    "paths",
    "workspace",
    "networks",
    "credentials",
    "skills",
  ]);

  for (const key of Object.keys(raw)) {
    if (!allowedTopLevel.has(key)) {
      warnings.push(`Unknown top-level key: ${key}`);
    }
  }

  if (raw.version !== undefined) {
    if (
      !Number.isInteger(raw.version) ||
      raw.version !== SUPPORTED_CONFIG_VERSION
    ) {
      throw new Error(
        "Invalid Posthaste config key version: expected integer 1.",
      );
    }
  }

  validateBrowserConfig(raw.browser);
  validateHooks(raw.hooks);
  for (const [name, entry] of Object.entries(asPlainRecord(raw.networks))) {
    const browser = asPlainRecord(entry).browser;
    if (
      browser !== undefined &&
      (typeof browser !== "string" || !browser.trim() || browser.includes("\0"))
    ) {
      throw new Error(
        `Invalid networks.${name}.browser: expected a non-empty profile string.`,
      );
    }
  }
  validatePosting(raw.posting);
  validatePaths(raw.paths);
  validateWorkspace(raw.workspace);
  validateCredentials(raw.credentials);
  validateNetworks(raw.networks, knownNetworks, warnings);
  validateNoInlineSecrets(raw);

  return warnings;
}

function validateCredentials(value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (!isPlainRecord(value)) {
    throw new Error(
      "Invalid Posthaste config key credentials: expected a table.",
    );
  }

  if (value.use_global !== undefined && typeof value.use_global !== "boolean") {
    throw new Error(
      "Invalid Posthaste config key credentials.use_global: expected true or false.",
    );
  }
}

function validatePosting(value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (!isPlainRecord(value)) {
    throw new Error("Invalid Posthaste config key posting: expected a table.");
  }

  if (value.default_networks === undefined) {
    return;
  }

  if (!Array.isArray(value.default_networks)) {
    throw new Error(
      "Invalid Posthaste config key posting.default_networks: expected an array of network names.",
    );
  }

  for (const network of value.default_networks) {
    if (typeof network !== "string" || network.trim().length === 0) {
      throw new Error(
        "Invalid Posthaste config key posting.default_networks: expected non-empty string network names.",
      );
    }
  }
}

function validatePaths(value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (!isPlainRecord(value)) {
    throw new Error("Invalid Posthaste config key paths: expected a table.");
  }

  for (const key of PATH_KEYS) {
    const path = value[key];

    if (path !== undefined && (typeof path !== "string" || !path.trim())) {
      throw new Error(
        `Invalid Posthaste config key paths.${key}: expected a non-empty string.`,
      );
    }
  }
}

function validateWorkspace(value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (!isPlainRecord(value)) {
    throw new Error(
      "Invalid Posthaste config key workspace: expected a table.",
    );
  }

  if (
    value.path !== undefined &&
    (typeof value.path !== "string" || !value.path.trim())
  ) {
    throw new Error(
      "Invalid Posthaste config key workspace.path: expected a non-empty string.",
    );
  }

  if (value.commit !== undefined && typeof value.commit !== "boolean") {
    throw new Error(
      "Invalid Posthaste config key workspace.commit: expected a boolean.",
    );
  }
}

/**
 * Relative paths resolve against the working directory of each run. That is
 * the project root for project configuration, but global configuration applies
 * to every project, so a relative global path silently changes per project.
 */
function warnRelativeGlobalPaths(
  raw: PlainRecord,
  provenance: Record<string, ConfigSource>,
): string[] {
  const paths = asPlainRecord(raw.paths);
  const warnings: string[] = [];

  for (const key of PATH_KEYS) {
    const path = paths[key];

    if (
      typeof path === "string" &&
      provenance[`paths.${key}`] === "global" &&
      !isAbsolute(expandHomePath(path))
    ) {
      warnings.push(
        `Global config key paths.${key} is relative and resolves against each project's working directory; use an absolute or ~/ path, or set it in project config.`,
      );
    }
  }

  return warnings;
}

function validateNetworks(
  value: unknown,
  knownNetworks: readonly string[] | undefined,
  warnings: string[],
): void {
  if (value === undefined) {
    return;
  }

  if (!isPlainRecord(value)) {
    throw new Error("Invalid Posthaste config key networks: expected a table.");
  }

  const known = knownNetworks ? new Set(knownNetworks) : undefined;

  for (const [network, networkValue] of Object.entries(value)) {
    const browserOnlyX =
      network === "x" &&
      isPlainRecord(networkValue) &&
      Object.keys(networkValue).every((key) => key === "browser");
    if (known && !known.has(network) && !browserOnlyX) {
      warnings.push(`Unknown network table: networks.${network}`);
    }

    if (!isPlainRecord(networkValue)) {
      throw new Error(
        `Invalid Posthaste config key networks.${network}: expected a table.`,
      );
    }

    if (
      networkValue.enabled !== undefined &&
      typeof networkValue.enabled !== "boolean"
    ) {
      throw new Error(
        `Invalid Posthaste config key networks.${network}.enabled: expected a boolean.`,
      );
    }

    if (networkValue.env !== undefined) {
      validateEnvTable(network, networkValue.env);
    }
  }
}

function validateEnvTable(network: string, value: unknown): void {
  if (!isPlainRecord(value)) {
    throw new Error(
      `Invalid Posthaste config key networks.${network}.env: expected a table.`,
    );
  }

  for (const [key, envName] of Object.entries(value)) {
    if (typeof envName !== "string") {
      throw new Error(
        `Invalid Posthaste config key networks.${network}.env.${key}: expected an environment variable name string.`,
      );
    }

    if (!ENV_NAME_PATTERN.test(envName)) {
      throw new Error(
        `Invalid Posthaste config key networks.${network}.env.${key}: expected an uppercase environment variable name.`,
      );
    }
  }
}

function validateNoInlineSecrets(value: unknown, path: string[] = []): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      validateNoInlineSecrets(item, path);
    }
    return;
  }

  if (!isPlainRecord(value)) {
    return;
  }

  const isEnvTable = path.at(-1) === "env";

  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];

    if (
      !isEnvTable &&
      typeof child === "string" &&
      SUSPICIOUS_SECRET_KEYS.some((secretKey) =>
        key.toLowerCase().includes(secretKey),
      )
    ) {
      throw new Error(
        `Invalid Posthaste config key ${configPath(childPath)}: store only environment variable names in TOML, not credential values.`,
      );
    }

    validateNoInlineSecrets(child, childPath);
  }
}

function rawToResolvedConfig(
  raw: PlainRecord,
): Omit<ResolvedPosthasteConfig, "sources" | "provenance" | "warnings"> {
  const posting = asPlainRecord(raw.posting);
  const paths = asPlainRecord(raw.paths);
  const workspace = asPlainRecord(raw.workspace);
  const networks = asPlainRecord(raw.networks);
  const credentials = asPlainRecord(raw.credentials);

  return {
    ...(raw.browser !== undefined
      ? { browser: raw.browser as unknown as BrowserConfig }
      : {}),
    ...(raw.hooks !== undefined ? { hooks: raw.hooks as HooksConfig } : {}),
    version:
      typeof raw.version === "number" && Number.isInteger(raw.version)
        ? raw.version
        : SUPPORTED_CONFIG_VERSION,
    posting: {
      defaultNetworks: Array.isArray(posting.default_networks)
        ? posting.default_networks.map(String)
        : [],
    },
    paths: {
      dotenv: typeof paths.dotenv === "string" ? paths.dotenv : "~/.env",
      postedLog:
        typeof paths.posted_log === "string"
          ? paths.posted_log
          : DEFAULT_POSTED_LOG_PATH,
    },
    workspace: {
      path:
        typeof workspace.path === "string"
          ? workspace.path
          : DEFAULT_WORKSPACE_PATH,
      commit: workspace.commit === true,
    },
    credentials:
      typeof credentials.use_global === "boolean"
        ? { useGlobal: credentials.use_global }
        : {},
    networks: Object.fromEntries(
      Object.entries(networks).map(([network, config]) => {
        const record = asPlainRecord(config);
        const env = asPlainRecord(record.env);

        return [
          network,
          {
            ...(typeof record.browser === "string"
              ? { browser: record.browser }
              : {}),
            enabled:
              typeof record.enabled === "boolean" ? record.enabled : true,
            env: Object.fromEntries(
              Object.entries(env).filter(
                (entry): entry is [string, string] =>
                  typeof entry[1] === "string",
              ),
            ),
          },
        ];
      }),
    ),
  };
}

function validateResolvedConfig(
  resolved: Omit<
    ResolvedPosthasteConfig,
    "sources" | "provenance" | "warnings"
  >,
  provenance: Record<string, ConfigSource>,
  knownNetworks: readonly string[] | undefined,
): void {
  const known = knownNetworks ? new Set(knownNetworks) : undefined;
  const selectionSource = provenance["posting.default_networks"] ?? "default";
  const selection =
    selectionSource === "cli"
      ? "the explicit network selection"
      : `posting.default_networks (from ${selectionSource})`;

  if (known) {
    for (const network of resolved.posting.defaultNetworks) {
      if (!known.has(network)) {
        throw new Error(
          `Invalid Posthaste config key posting.default_networks: unknown network ${network}.`,
        );
      }
    }
  }

  for (const network of resolved.posting.defaultNetworks) {
    if (resolved.networks[network]?.enabled === false) {
      throw new Error(
        `Invalid Posthaste config: ${selection} includes disabled network ${network}; networks.${network}.enabled is false (from ${provenance[`networks.${network}.enabled`] ?? "default"}).`,
      );
    }
  }
}

export type CredentialSource = "global" | "project" | "unset";

export interface ProjectSetup {
  /** True when the project has a `.posthaste.toml`. */
  configured: boolean;
  configPath: string;
  /** Where credentials come from, as set by `[credentials].use_global`. */
  credentialSource: CredentialSource;
  /** Dotenv file that token helpers write to. */
  dotenvPath: string;
  /** Actionable problems; empty when the project may publish. */
  problems: string[];
}

/**
 * Report whether the current project is set up for Posthaste. A project
 * needs its own `.posthaste.toml`, and that file must say whether the
 * global `~/.env` credentials apply.
 */
export function projectSetup(config: ResolvedPosthasteConfig): ProjectSetup {
  const credentialSource: CredentialSource =
    config.credentials.useGlobal === undefined
      ? "unset"
      : config.credentials.useGlobal
        ? "global"
        : "project";
  const problems: string[] = [];

  if (!config.sources.projectConfigPresent) {
    problems.push(
      `This project has no Posthaste configuration (${config.sources.projectConfigPath}). Run posthaste-config init project.`,
    );
  } else if (credentialSource === "unset") {
    problems.push(
      `${config.sources.projectConfigPath} does not set [credentials].use_global. Decide whether this project uses the global ~/.env credentials (true) or only its own (false), and write the answer with posthaste-config edit project.`,
    );
  }

  return {
    configured: config.sources.projectConfigPresent,
    configPath: config.sources.projectConfigPath,
    credentialSource,
    dotenvPath: config.paths.dotenv,
    problems,
  };
}

/** Stop an action that needs a set-up project. */
export function assertProjectSetup(
  config: ResolvedPosthasteConfig,
  action: string,
): void {
  const { problems } = projectSetup(config);

  if (problems.length > 0) {
    throw new Error(
      `Cannot ${action}: the project is not set up for Posthaste.\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
  }
}

export function provenanceFor(
  config: ResolvedPosthasteConfig,
  path: string,
): ConfigSource {
  return config.provenance[path] ?? "default";
}

export function envNameFor(
  config: ResolvedPosthasteConfig,
  network: string,
  semanticKey: string,
  fallback: string,
): string {
  return config.networks[network]?.env[semanticKey] ?? fallback;
}
