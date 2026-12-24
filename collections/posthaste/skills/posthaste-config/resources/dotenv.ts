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
  /**
   * The project configuration selected the dotenv path. A host in that file
   * is then a choice of the project, wherever the file is.
   */
  selectedByProject?: boolean;
}

/** The options that a resolved configuration gives for its dotenv files. */
export function dotenvOptionsFor(
  config: ResolvedPosthasteConfig,
): Required<Pick<DotenvOptions, "useGlobal" | "selectedByProject">> {
  return {
    useGlobal: config.credentials.useGlobal === true,
    selectedByProject: provenanceFor(config, "paths.dotenv") === "project",
  };
}

/** Who controls a value: the project folder, or the user of this computer. */
export type CredentialOwner = "project" | "user";

export interface DotenvLayers {
  values: Record<string, string>;
  sources: Record<string, string>;
  projectOverrides: string[];
  owners: Record<string, CredentialOwner>;
  /**
   * The values from places that the user chose: the environment, the global
   * file, and a dotenv file that the user selected outside the project.
   */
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
  const requestedPath = resolve(cwd, expandHomePath(dotenvPath));
  // `home` can replace the home folder, also for a path that is absolute now.
  const selectedPath =
    requestedPath === join(homedir(), ".env") ? globalPath : requestedPath;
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
  const realCwd = await realpath(cwd);
  const realGlobal = await realpath(globalPath).catch(() => globalPath);
  for (const path of paths) {
    let content: string;
    try {
      content = await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    // A link in the project can lead to a file of the user, so use real paths.
    const realFile = await realpath(path);
    const inProject = relative(realCwd, realFile);
    const owner: CredentialOwner =
      path === globalPath ||
      inProject === ".." ||
      inProject.startsWith(`..${sep}`) ||
      isAbsolute(inProject)
        ? "user"
        : "project";
    // The project chooses its own .env, which can be a link, and the file that
    // its configuration names. Such a file can be in the same repository, above
    // the working folder, so its location does not make its host trustworthy.
    const chosenByUser =
      owner === "user" &&
      (realFile === realGlobal ||
        (path === selectedPath &&
          path !== join(cwd, ".env") &&
          options.selectedByProject !== true));
    for (const [key, value] of Object.entries(parseDotenv(content))) {
      if (path === join(cwd, ".env") && Object.hasOwn(values, key))
        projectOverrides.push(key);
      values[key] = value;
      owners[key] = owner;
      if (chosenByUser) userValues[key] = value;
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
 * - combine a host that it chose with credentials of the user from another
 *   place. A host and credentials in one file belong together.
 * The problems name variables, never values.
 */
export function credentialTrustProblems(
  config: ResolvedPosthasteConfig,
  network: string,
  envDefaults: Record<string, string>,
  { values, sources, owners, userValues }: DotenvLayers,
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
  if (!values[host] || values[host] === userValues[host]) return problems;
  const mine = keys
    .filter((key) => key !== hostKey && !PUBLIC_KEYS.has(key))
    .map(nameOf)
    .filter(
      (name) =>
        values[name] &&
        owners[name] === "user" &&
        sources[name] !== sources[host],
    );
  if (mine.length > 0)
    problems.push(
      `${host}: a file of the project, or a file that the project selects, sets this host, but ${mine.join(" and ")} would come from another place that belongs to you. Set all of them in one file of the project, or remove the host there.`,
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
      ...dotenvOptionsFor(config),
      ...options,
    }),
  );
  if (problems.length > 0)
    throw new Error(
      `The credentials for ${network} are not used. Nothing was sent.\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
}

/**
 * Remove the quotes and an inline comment. A comment starts at a `#` with
 * white space before it, so `abc#def` and `#abc` are values. Quotes keep a
 * ` #` in the value. Double quotes also undo the escapes that refresh-token
 * writes, as Bash does: `\\`, `\"`, `\$`, and `` \` ``. Other backslashes stay.
 */
function parseDotenvValue(raw: string): string {
  const value = raw.trim();
  const double = /^"((?:\\.|[^"\\])*)"(?:\s+#.*)?$/u.exec(value)?.[1];
  if (double !== undefined) return double.replace(/\\([\\"$`])/gu, "$1");
  const single = /^'([^']*)'(?:\s+#.*)?$/u.exec(value)?.[1];
  if (single !== undefined) return single;
  // Quotes that are not balanced inside, such as "a"b".
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  )
    return value.slice(1, -1);
  // Use the raw text: in `KEY= # note` the white space is before the value.
  return raw.replace(/\s#.*$/u, "").trim();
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

    if (key) {
      values[key] = parseDotenvValue(withoutExport.slice(separatorIndex + 1));
    }
  }

  return values;
}
