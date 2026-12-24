#!/usr/bin/env node

/**
 * Record a post that a person published by hand (X through the web-intent
 * link, Patreon through the browser-assisted draft) in the shared posted log,
 * so that the duplicate check knows about it. It never publishes anything.
 */
import { resolve } from "node:path";
import {
  expandHomePath,
  loadPosthasteConfig,
} from "../../posthaste-config/resources/config.ts";
import {
  alreadyPostedNetworks,
  publicationEvent,
  readLog,
  recordEvent,
  warnIgnoredHooks,
} from "./posted-log.ts";

const DEFAULT_LOG_PATH = "~/.local/share/posthaste-prepare-link/posted.jsonl";
export const MANUAL_NETWORKS = ["x", "patreon"] as const;
export type ManualNetwork = (typeof MANUAL_NETWORKS)[number];

interface CliConfig {
  url?: string;
  canonicalUrl?: string;
  network?: ManualNetwork;
  postUrl?: string;
  logPath?: string;
  /** Explicitly supplied Posthaste config file from --config. */
  configPath?: string;
  force: boolean;
  dryRun: boolean;
}

function printHelp(): void {
  console.log(`
Record a post that was published by hand in the shared posted log.

Usage:
  node record-manual-post.ts --url https://example.com/article --network x \\
    --post-url https://x.com/user/status/1234567890

Options:
  --url <url>             Source URL of the article. Required.
  --canonical-url <url>   Canonical URL, when it differs from --url.
  --network <x|patreon>   Network the post was published on. Required.
  --post-url <url>        Public URL of the published post. Required.
                          x:       https://x.com/<user>/status/<id>
                                   (twitter.com links are accepted)
                          patreon: https://www.patreon.com/posts/<slug>-<id>
  --log-path <path>       Posted log. Default: [paths].posted_log, else
                          ${DEFAULT_LOG_PATH}.
  --config <path>         Explicit Posthaste TOML file, applied above the
                          project config. The file must exist.
  --force                 Record even when the log already has this network
                          for the URL.
  --dry-run               Print the record without writing it.
  --help                  Show this help.
`);
}

/** Validate a manual post URL and return its canonical form and post ID. */
export function parseManualPostUrl(
  network: ManualNetwork,
  value: string,
): { url: string; id: string } {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("--post-url is not a URL.");
  }
  if (url.protocol !== "https:")
    throw new Error("--post-url must start with https://.");

  if (network === "x") {
    const host = url.hostname.replace(/^(?:www\.|mobile\.)/u, "");
    const match = /^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})\/?$/u.exec(
      url.pathname,
    );
    if (!["x.com", "twitter.com"].includes(host) || !match)
      throw new Error(
        "An X post URL looks like https://x.com/<user>/status/<id>.",
      );
    const [, user, id] = match;
    return { url: `https://x.com/${user}/status/${id}`, id: id as string };
  }

  const match = /^\/posts\/(?:[a-z0-9-]*-)?(\d{1,20})\/?$/iu.exec(url.pathname);
  if (!["www.patreon.com", "patreon.com"].includes(url.hostname) || !match)
    throw new Error(
      "A Patreon post URL looks like https://www.patreon.com/posts/<slug>-<id>.",
    );
  return {
    url: `https://www.patreon.com${url.pathname.replace(/\/$/u, "")}`,
    id: match[1] as string,
  };
}

function parseArgs(argv: string[]): CliConfig {
  const config: CliConfig = { force: false, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = (): string => {
      const value = argv[++index];
      if (!value) throw new Error(`${arg} needs a value.`);
      return value;
    };
    switch (arg) {
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;
      case "--url":
        config.url = next();
        break;
      case "--canonical-url":
        config.canonicalUrl = next();
        break;
      case "--network": {
        const network = next().toLowerCase();
        if (network === "twitter") config.network = "x";
        else if ((MANUAL_NETWORKS as readonly string[]).includes(network))
          config.network = network as ManualNetwork;
        else
          throw new Error(
            `--network must be one of: ${MANUAL_NETWORKS.join(", ")}. Other networks are recorded when they are published.`,
          );
        break;
      }
      case "--post-url":
        config.postUrl = next();
        break;
      case "--log-path":
        config.logPath = next();
        break;
      case "--config":
        config.configPath = next();
        break;
      case "--force":
        config.force = true;
        break;
      case "--dry-run":
        config.dryRun = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (!config.url) throw new Error("Missing required --url.");
  if (!config.network) throw new Error("Missing required --network.");
  if (!config.postUrl) throw new Error("Missing required --post-url.");
  for (const [flag, value] of [
    ["--url", config.url],
    ["--canonical-url", config.canonicalUrl],
  ] as const) {
    if (value && !/^https?:\/\//u.test(value))
      throw new Error(`${flag} must be an http or https URL.`);
  }
  return config;
}

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));
  const network = config.network as ManualNetwork;
  const post = parseManualPostUrl(network, config.postUrl as string);
  const resolvedConfig = await loadPosthasteConfig({
    ...(config.configPath !== undefined
      ? { explicitConfigPath: config.configPath }
      : {}),
    defaults: { paths: { postedLog: DEFAULT_LOG_PATH } },
    cli: config.logPath ? { paths: { postedLog: config.logPath } } : undefined,
  });
  warnIgnoredHooks(resolvedConfig.warnings);
  const logPath = resolve(expandHomePath(resolvedConfig.paths.postedLog));
  const records = await readLog(logPath);
  const already = [config.url, config.canonicalUrl].some(
    (url) => alreadyPostedNetworks(records, url, [network]).length > 0,
  );

  if (already && !config.force) {
    console.log(
      JSON.stringify(
        {
          recorded: false,
          reason: `The log already has ${network} for this URL. Use --force to add another record.`,
          logPath,
        },
        null,
        2,
      ),
    );
    return;
  }

  const record = publicationEvent({
    sourceUrl: config.url as string,
    ...(config.canonicalUrl ? { canonicalUrl: config.canonicalUrl } : {}),
    publication: { network, url: post.url, remoteId: post.id },
    extension: { manual: true },
  });

  if (!config.dryRun) await recordEvent(logPath, record, resolvedConfig.hooks);
  console.log(
    JSON.stringify(
      { recorded: !config.dryRun, dryRun: config.dryRun, logPath, record },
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
