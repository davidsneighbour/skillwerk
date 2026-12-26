import { access } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import { type BrowserConfig, validateBrowserConfig } from "./browser.ts";
import { type HooksConfig, validateHooks } from "./hooks.ts";
import {
  type ConfigFile,
  type ConfigSource,
  type ConfigValues,
  expandHomePath,
  isRecord,
  loadConfigLayers,
} from "./skillwerk-config.ts";

export { type ConfigSource, expandHomePath };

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
  "discord",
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
    /** `[[posting.groups]]`: group name -> its networks. */
    groups: Record<string, string[]>;
  };
  /** Absolute paths. */
  paths: {
    dotenv: string;
    postedLog: string;
  };
  workspace: {
    /** Absolute path. */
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
    /** Shared Skillwerk files; Posthaste reads their `[posthaste]` table. */
    skillwerkGlobalConfigPath?: string;
    skillwerkGlobalConfigPresent: boolean;
    skillwerkProjectConfigPath?: string;
    skillwerkProjectConfigPresent: boolean;
    /** Absolute path of the explicitly supplied file, when one was given. */
    explicitConfigPath?: string;
    /** True when an explicit file was given; a missing one is an error. */
    explicitConfigPresent: boolean;
  };
  provenance: Record<string, ConfigSource>;
  /** The file that set each value, by dotted key. */
  origins: Record<string, string>;
  warnings: string[];
}

export interface LoadPosthasteConfigOptions {
  cwd?: string;
  /**
   * Replaces the Posthaste file of a layer. The shared Skillwerk file of that
   * layer is then read only when its path is given too.
   */
  globalConfigPath?: string;
  projectConfigPath?: string;
  skillwerkGlobalConfigPath?: string;
  skillwerkProjectConfigPath?: string;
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
  /**
   * Networks and group names that the user selected, such as the `--to`
   * argument. It replaces `posting.default_networks`; groups are expanded with
   * the effective configuration.
   */
  selection?: readonly string[];
}

type PlainRecord = ConfigValues;

/** System-wide posted-log path used when no layer configures one. */
export const DEFAULT_POSTED_LOG_PATH =
  "~/.local/share/posthaste-prepare-link/posted.jsonl";

/**
 * Project-local posted-log path that interactive setup suggests for project
 * configuration. It starts at the folder of the project configuration.
 */
export const SUGGESTED_PROJECT_POSTED_LOG_PATH = ".posthaste/posted.jsonl";

/**
 * Project workspace for drafts, media, approvals, and run records. This default
 * starts at the project root, so every project has its own workspace.
 */
export const DEFAULT_WORKSPACE_PATH = ".posthaste";

const SUPPORTED_CONFIG_VERSION = 1;
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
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
  const loaded = await loadConfigLayers({
    cwd,
    paths: {
      globalCollection: globalConfigPath,
      projectCollection: projectConfigPath,
      globalSkillwerk:
        options.skillwerkGlobalConfigPath ??
        (options.globalConfigPath === undefined ? undefined : null),
      projectSkillwerk:
        options.skillwerkProjectConfigPath ??
        (options.projectConfigPath === undefined ? undefined : null),
    },
    ...(options.explicitConfigPath !== undefined
      ? { explicitPath: options.explicitConfigPath }
      : {}),
    defaults: defaultsToRaw(options.defaults ?? {}),
    ...(options.environment
      ? { environment: defaultsToRaw(options.environment) }
      : {}),
    ...(options.cli ? { cli: defaultsToRaw(options.cli) } : {}),
  });
  const { values: merged, provenance, origins } = loaded;
  validateBrowserConfig(merged.browser);
  validateHooks(merged.hooks);
  const { warnings } = loaded;
  const resolved = rawToResolvedConfig(merged, cwd);

  if (options.selection && options.selection.length > 0) {
    resolved.posting.defaultNetworks = expandNetworkSelection(
      options.selection,
      resolved.posting.groups,
      options.knownNetworks ?? POSTHASTE_SHARED_NETWORKS,
    );
    provenance["posting.default_networks"] = "cli";
    delete origins["posting.default_networks"];
  }

  // Without global credentials, the default dotenv file is the project one.
  if (
    resolved.credentials.useGlobal !== true &&
    (provenance["paths.dotenv"] ?? "default") === "default"
  ) {
    resolved.paths.dotenv = resolve(cwd, ".env");
  }

  validateResolvedConfig(resolved, provenance, options.knownNetworks);

  const file = (source: ConfigFile["source"], kind: ConfigFile["kind"]) =>
    loaded.files.find(
      (entry) => entry.source === source && entry.kind === kind,
    );
  const sharedGlobal = file("global", "skillwerk");
  const sharedProject = file("project", "skillwerk");
  const explicit = file("explicit", "collection");

  return {
    ...resolved,
    sources: {
      globalConfigPath,
      globalConfigPresent: file("global", "collection")?.present === true,
      projectConfigPath,
      projectConfigPresent: file("project", "collection")?.present === true,
      ...(sharedGlobal ? { skillwerkGlobalConfigPath: sharedGlobal.path } : {}),
      skillwerkGlobalConfigPresent: sharedGlobal?.used === true,
      ...(sharedProject
        ? { skillwerkProjectConfigPath: sharedProject.path }
        : {}),
      skillwerkProjectConfigPresent: sharedProject?.used === true,
      ...(explicit ? { explicitConfigPath: explicit.path } : {}),
      explicitConfigPresent: explicit !== undefined,
    },
    provenance,
    origins,
    warnings,
  };
}

/** Split a `--to` value into network and group names. */
export function parseNetworkSelection(value: string): string[] {
  const names = value
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);

  if (names.length === 0) {
    throw new Error("--to must name at least one network or group.");
  }

  return [...new Set(names)];
}

/** Replace each group name with its networks, without duplicates. */
export function expandNetworkSelection(
  selection: readonly string[],
  groups: Record<string, string[]>,
  knownNetworks: readonly string[],
): string[] {
  const networks = selection.flatMap((name) => {
    if (knownNetworks.includes(name)) return [name];
    const group = Object.hasOwn(groups, name) ? groups[name] : undefined;
    if (group) return group;
    throw new Error(
      `Unknown network or group: ${name}. Supported networks here: ${knownNetworks.join(", ")}. Configured groups: ${Object.keys(groups).join(", ") || "none"}.`,
    );
  });

  return [...new Set(networks)];
}

/** The schema checks the types; the names need checks across all entries. */
function resolveGroups(value: unknown): Record<string, string[]> {
  const groups: Record<string, string[]> = {};

  for (const [index, entry] of (Array.isArray(value) ? value : []).entries()) {
    const { name, networks } = asPlainRecord(entry);
    const key = `posting.groups[${index}]`;

    if (typeof name !== "string" || !Array.isArray(networks)) {
      throw new Error(
        `Invalid Posthaste config key ${key}: a group needs name and networks.`,
      );
    }
    if (
      name === "x" ||
      (POSTHASTE_SHARED_NETWORKS as readonly string[]).includes(name)
    ) {
      throw new Error(
        `Invalid Posthaste config key ${key}.name: ${name} is the name of a network.`,
      );
    }
    if (Object.hasOwn(groups, name)) {
      throw new Error(
        `Invalid Posthaste config key ${key}.name: the group ${name} is defined twice.`,
      );
    }
    groups[name] = networks.map(String);
  }

  return groups;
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

function asPlainRecord(value: unknown): PlainRecord {
  return isRecord(value) ? value : {};
}

type ResolvedValues = Omit<
  ResolvedPosthasteConfig,
  "sources" | "provenance" | "origins" | "warnings"
>;

function rawToResolvedConfig(raw: PlainRecord, cwd: string): ResolvedValues {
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
      groups: resolveGroups(posting.groups),
    },
    paths: {
      dotenv:
        typeof paths.dotenv === "string"
          ? paths.dotenv
          : expandHomePath("~/.env"),
      postedLog:
        typeof paths.posted_log === "string"
          ? paths.posted_log
          : expandHomePath(DEFAULT_POSTED_LOG_PATH),
    },
    workspace: {
      path:
        typeof workspace.path === "string"
          ? workspace.path
          : resolve(cwd, DEFAULT_WORKSPACE_PATH),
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
  resolved: ResolvedValues,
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
  /** True when the project has a `.posthaste.toml`, or a `[posthaste]` table in its `.skillwerk.toml`. */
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
 * needs its own local configuration, and that file must say whether the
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
  const { sources } = config;
  const configured =
    sources.projectConfigPresent || sources.skillwerkProjectConfigPresent;
  const configPath =
    !sources.projectConfigPresent && sources.skillwerkProjectConfigPresent
      ? (sources.skillwerkProjectConfigPath ?? sources.projectConfigPath)
      : sources.projectConfigPath;

  if (!configured) {
    problems.push(
      `This project has no Posthaste configuration (${config.sources.projectConfigPath}). Run posthaste-config init project.`,
    );
  } else if (credentialSource === "unset") {
    problems.push(
      `${configPath} does not set [credentials].use_global. Decide whether this project uses the global ~/.env credentials (true) or only its own (false), and write the answer with posthaste-config edit project.`,
    );
  }

  return {
    configured,
    configPath,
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
