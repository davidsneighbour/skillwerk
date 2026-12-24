import { readFile, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import {
  envNameFor,
  expandHomePath,
  provenanceFor,
  type ResolvedPosthasteConfig,
} from "./config.ts";

export interface DotenvOptions {
  home?: string;
  cwd?: string;
  /**
   * Load the global `~/.env` under the project files. Pass
   * `config.credentials.useGlobal === true`; a project that has not chosen
   * global credentials must not see them.
   */
  useGlobal?: boolean;
}

/** Who controls a value: the project folder, or the user of this computer. */
export type CredentialOwner = "project" | "user";

export interface DotenvLayers {
  values: Record<string, string>;
  sources: Record<string, string>;
  projectOverrides: string[];
  owners: Record<string, CredentialOwner>;
  /** The values that the user controls, before a project file replaces them. */
  userValues: Record<string, string>;
}

/** Read global defaults (when allowed), project overrides, and a selected overlay. */
export async function readDotenv(
  dotenvPath = "~/.env",
  options: DotenvOptions = {},
): Promise<Record<string, string>> {
  return (
    await readDotenvWithSources(dotenvPath, { ...options, environment: {} })
  ).values;
}

export async function readDotenvWithSources(
  dotenvPath = "~/.env",
  options: DotenvOptions & { environment?: NodeJS.ProcessEnv } = {},
): Promise<DotenvLayers> {
  const home = options.home ?? homedir();
  const cwd = options.cwd ?? process.cwd();
  const globalPath = join(home, ".env");
  const selectedPath = resolve(
    cwd,
    dotenvPath === "~/.env" ? globalPath : expandHomePath(dotenvPath),
  );
  const useGlobal = options.useGlobal ?? true;
  const paths = [
    ...new Set([
      ...(useGlobal ? [globalPath] : []),
      join(cwd, ".env"),
      ...(useGlobal && selectedPath === globalPath ? [] : [selectedPath]),
    ]),
  ];
  const values: Record<string, string> = {};
  const sources: Record<string, string> = {};
  const projectOverrides: string[] = [];
  const owners: Record<string, CredentialOwner> = {};
  const userValues: Record<string, string> = {};
  for (const path of paths) {
    let content: string;
    try {
      content = await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    // A link in the project can lead to a file of the user, so use real paths.
    const inProject = relative(await realpath(cwd), await realpath(path));
    const owner: CredentialOwner =
      path === globalPath ||
      inProject === ".." ||
      inProject.startsWith(`..${sep}`) ||
      isAbsolute(inProject)
        ? "user"
        : "project";
    for (const [key, value] of Object.entries(parseDotenv(content))) {
      if (path === join(cwd, ".env") && Object.hasOwn(values, key))
        projectOverrides.push(key);
      values[key] = value;
      owners[key] = owner;
      if (owner === "user") userValues[key] = value;
      sources[key] =
        `${path === globalPath ? "global" : path === join(cwd, ".env") ? "project" : "--dotenv"}: ${path}`;
    }
  }
  for (const [key, value] of Object.entries(
    options.environment ?? process.env,
  )) {
    if (value !== undefined) {
      values[key] = value;
      owners[key] = "user";
      userValues[key] = value;
      sources[key] = "process environment";
    }
  }
  return { values, sources, projectOverrides, owners, userValues };
}

/** Networks that send credentials to a host that the configuration selects. */
const HOST_KEYS: Record<string, string> = {
  bluesky: "host",
  mastodon: "host",
};
const PUBLIC_KEYS = new Set(["profile_url"]);

/**
 * Find credentials of the user that a project would send somewhere else. A
 * project can come from another person, so it must not:
 * - select a variable of the user by a name that is not the standard one;
 * - combine its own host with credentials of the user.
 * The problems name variables, never values.
 */
export function credentialTrustProblems(
  config: ResolvedPosthasteConfig,
  network: string,
  envDefaults: Record<string, string>,
  { values, owners, userValues }: DotenvLayers,
): string[] {
  const problems: string[] = [];
  const nameOf = (key: string) =>
    envNameFor(config, network, key, envDefaults[key] ?? key);
  const keys = [
    ...new Set([
      ...Object.keys(envDefaults),
      ...Object.keys(config.networks[network]?.env ?? {}),
    ]),
  ];
  for (const key of keys) {
    const name = nameOf(key);
    if (
      values[name] &&
      owners[name] === "user" &&
      name !== envDefaults[key] &&
      provenanceFor(config, `networks.${network}.env.${key}`) === "project"
    )
      problems.push(
        `${name}: the project configuration selects this variable for networks.${network}.env.${key}, but its value is not from a file of the project. Put the value in the dotenv file of the project, or remove the setting.`,
      );
  }
  const hostKey = HOST_KEYS[network];
  if (!hostKey) return problems;
  const host = nameOf(hostKey);
  if (
    !values[host] ||
    owners[host] !== "project" ||
    values[host] === userValues[host]
  )
    return problems;
  const mine = keys
    .filter((key) => key !== hostKey && !PUBLIC_KEYS.has(key))
    .map(nameOf)
    .filter((name) => values[name] && owners[name] === "user");
  if (mine.length > 0)
    problems.push(
      `${host}: a file of the project sets this host, but ${mine.join(" and ")} would come from your own environment or global file. Set all of them in the project, or remove the host from the project.`,
    );
  return problems;
}

/** Stop before a credential of the user can go to a place the project chose. */
export async function assertCredentialTrust(
  config: ResolvedPosthasteConfig,
  network: string,
  envDefaults: Record<string, string>,
  options: DotenvOptions & { environment?: NodeJS.ProcessEnv } = {},
): Promise<void> {
  const problems = credentialTrustProblems(
    config,
    network,
    envDefaults,
    await readDotenvWithSources(config.paths.dotenv, {
      useGlobal: config.credentials.useGlobal === true,
      ...options,
    }),
  );
  if (problems.length > 0)
    throw new Error(
      `The credentials for ${network} are not used. Nothing was sent.\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
}

export function parseDotenv(content: string): Record<string, string> {
  const values: Record<string, string> = {};

  for (const line of content.split("\n")) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const withoutExport = trimmed.startsWith("export ")
      ? trimmed.slice("export ".length).trim()
      : trimmed;
    const separatorIndex = withoutExport.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = withoutExport.slice(0, separatorIndex).trim();
    let value = withoutExport.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key) {
      values[key] = value;
    }
  }

  return values;
}
