#!/usr/bin/env node

import { resolve } from "node:path";
import {
  expandHomePath,
  loadPosthasteConfig,
  type PosthasteConfigDefaults,
  provenanceFor,
} from "../../posthaste-config/resources/config.ts";
import {
  hasPostedNetwork,
  readLogWithCounts,
  recordMatchesUrl,
} from "./posted-log.ts";

interface CliConfig {
  url?: string;
  targetNetworks: Network[];
  logPath: string;
  explicitLogPath: boolean;
  /** Explicitly supplied Posthaste config file from --config. */
  configPath?: string;
}

type Network =
  | (typeof SUPPORTED_NETWORKS)[number]
  | (typeof MANUAL_NETWORKS)[number];

const DEFAULT_LOG_PATH = "~/.local/share/posthaste-prepare-link/posted.jsonl";
const SUPPORTED_NETWORKS = [
  "mastodon",
  "bluesky",
  "linkedin",
  "nostr",
  "reddit",
  "threads",
  "tumblr",
  "facebook",
  "instagram",
] as const;
/** Networks a person posts to by hand; recorded with record-manual-post.ts. */
const MANUAL_NETWORKS = ["x", "patreon"] as const;
const CHECK_POSTED_LOG_DEFAULTS: PosthasteConfigDefaults = {
  paths: {
    postedLog: DEFAULT_LOG_PATH,
  },
};

function printHelp(): void {
  console.log(`
Check whether a URL has already been posted, using the shared post log.

Usage:
  node check-posted-log.ts --url https://example.com/post

Options:
  --url <url>         URL to check. Required.
  --to <networks>     Optional comma-separated networks to report against.
                      Default: posting.default_networks from Posthaste TOML,
                      otherwise all supported networks not disabled in TOML.
                      x and patreon are checked only when named here.
  --log-path <path>   Log file path. Default: ${DEFAULT_LOG_PATH}.
  --config <path>     Explicit Posthaste TOML file, applied above the project
                      config. The file must exist.
  --help               Show this help text.

Output:
  JSON on stdout: { alreadyPosted: boolean, postedNetworks: string[], ... }
  logLines counts the log lines: legacy records, version 1 events by type,
  events of a newer version, and skipped (unreadable) lines.
`);
}

function isNetwork(value: string): value is Network {
  return [...SUPPORTED_NETWORKS, ...MANUAL_NETWORKS].includes(value as Network);
}

function parseNetworks(value: string): Network[] {
  const networks = value
    .split(",")
    .map((network) => network.trim().toLowerCase())
    .filter(Boolean);

  if (networks.length === 0) {
    throw new Error("--to must name at least one network.");
  }

  const result: Network[] = [];

  for (const network of networks) {
    if (!isNetwork(network)) {
      throw new Error(
        `Unknown network: ${network}. Supported networks here: ${[...SUPPORTED_NETWORKS, ...MANUAL_NETWORKS].join(", ")}.`,
      );
    }

    if (!result.includes(network)) {
      result.push(network);
    }
  }

  return result;
}

function parseArgs(argv: string[]): CliConfig {
  const config: CliConfig = {
    logPath: DEFAULT_LOG_PATH,
    explicitLogPath: false,
    targetNetworks: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;

      case "--url":
        config.url = argv[++index];
        break;

      case "--to":
        config.targetNetworks = parseNetworks(argv[++index] ?? "");
        break;

      case "--log-path":
        config.logPath = argv[++index] ?? DEFAULT_LOG_PATH;
        config.explicitLogPath = true;
        break;

      case "--config": {
        const value = argv[++index];
        if (!value) {
          throw new Error("--config needs a file path.");
        }
        config.configPath = value;
        break;
      }

      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!config.url) {
    throw new Error("Missing required --url.");
  }

  return config;
}

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));
  const resolvedConfig = await loadPosthasteConfig({
    ...(config.configPath !== undefined
      ? { explicitConfigPath: config.configPath }
      : {}),
    defaults: CHECK_POSTED_LOG_DEFAULTS,
    cli: config.explicitLogPath
      ? {
          paths: {
            postedLog: config.logPath,
          },
        }
      : undefined,
    knownNetworks: [...SUPPORTED_NETWORKS],
  });
  const logPath = resolve(expandHomePath(resolvedConfig.paths.postedLog));
  const { records, counts: logLines } = await readLogWithCounts(logPath);
  const matches = records.filter((record) =>
    recordMatchesUrl(record, config.url as string),
  );
  const configuredDefaultNetworks =
    provenanceFor(resolvedConfig, "posting.default_networks") === "default"
      ? []
      : resolvedConfig.posting.defaultNetworks.filter(
          (network): network is (typeof SUPPORTED_NETWORKS)[number] =>
            (SUPPORTED_NETWORKS as readonly string[]).includes(network),
        );
  const networksToCheck =
    config.targetNetworks.length > 0
      ? config.targetNetworks
      : configuredDefaultNetworks.length > 0
        ? configuredDefaultNetworks
        : SUPPORTED_NETWORKS.filter(
            (network) => resolvedConfig.networks[network]?.enabled !== false,
          );
  const postedNetworks = networksToCheck.filter((network) =>
    matches.some((record) => hasPostedNetwork(record, network)),
  );
  const missingNetworks = networksToCheck.filter(
    (network) => !postedNetworks.includes(network),
  );

  if (matches.length > 0) {
    console.log(
      JSON.stringify(
        {
          alreadyPosted: postedNetworks.length > 0,
          postedNetworks,
          missingNetworks,
          records: matches,
          logLines,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(
    JSON.stringify(
      {
        alreadyPosted: false,
        postedNetworks,
        missingNetworks,
        logLines,
      },
      null,
      2,
    ),
  );
}

if (import.meta.main)
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
