#!/usr/bin/env node

import type { ResolvedPosthasteConfig } from "../../posthaste-config/resources/config.ts";
import {
  type CommonDirectConfig,
  getConfiguredEnvValue,
  loadDirectRuntimeConfig,
  printJson,
  readMessage,
  requireConfiguredEnvValue,
} from "./direct-api-utils.ts";
import { expiryState } from "./readiness.ts";
import { defaultDeps, publishThreads } from "./threads-api.ts";

const DEFAULT_DOTENV_PATH = "~/.env";
const THREADS_DEFAULTS = {
  enabled: true,
  env: {
    access_token: "THREADS_ACCESS_TOKEN",
    access_token_expires_at: "THREADS_ACCESS_TOKEN_EXPIRES_AT",
    user_id: "THREADS_USER_ID",
    username: "THREADS_USERNAME",
  },
};

interface ThreadsConfig extends CommonDirectConfig {
  linkAttachment?: string;
  imageUrl?: string;
  imageAlt?: string;
}

function printHelp(): void {
  console.log(`
Post to Threads using the official media-container and publish API. The
helper waits until the container is ready (at most about 5 minutes), publishes
once, and reads the permalink from the API.

Usage:
  node post-threads.ts --message-file ./message.md
  node post-threads.ts --message-file ./message.md --link-attachment "https://example.com/"

Options:
  --message <text>            Message text to publish.
  --message-file <path>       File containing message text.
  --link-attachment <url>     URL to attach as a link preview card. Threads
                               does not reliably auto-detect URLs inside
                               --message text via the API, so pass the post's
                               source/canonical URL explicitly to get a
                               preview card. Text posts only.
  --image-url <url>           Public HTTPS JPEG or PNG for an image post.
                               Image posts have no link card: put the link
                               in the text.
  --image-alt <text>          Alt text for --image-url. Required with it.
  --dotenv <path>             Dotenv path. Default: ${DEFAULT_DOTENV_PATH}.
  --config <path>             Explicit Posthaste TOML file, applied above the project config.
  --dry-run                   Print JSON describing the post without publishing.
  --help                      Show this help text.
`);
}

function requireArg(argv: string[], index: number, flag: string): string {
  const value = argv[index];

  if (!value) {
    throw new Error(`${flag} needs a value.`);
  }

  return value;
}

function parseArgs(argv: string[]): ThreadsConfig {
  const config: ThreadsConfig = {
    dotenvPath: DEFAULT_DOTENV_PATH,
    explicitDotenvPath: false,
    dryRun: false,
  };
  let index = 0;
  const nextValue = (flag: string): string => {
    index += 1;
    return requireArg(argv, index, flag);
  };

  for (; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;

      case "--message":
        config.message = nextValue(arg);
        break;

      case "--message-file":
        config.messageFile = nextValue(arg);
        break;

      case "--link-attachment":
        config.linkAttachment = nextValue(arg);
        break;

      case "--image-url":
        config.imageUrl = nextValue(arg);
        break;

      case "--image-alt":
        config.imageAlt = nextValue(arg);
        break;

      case "--dotenv":
        config.dotenvPath = nextValue(arg);
        config.explicitDotenvPath = true;
        break;

      case "--config":
        config.configPath = nextValue(arg);
        break;

      case "--dry-run":
        config.dryRun = true;
        break;

      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (config.imageUrl && !config.imageAlt?.trim())
    throw new Error("--image-alt is required with --image-url.");

  return config;
}

/** Stop on an expired token; warn when it expires within 7 days. */
function checkThreadsTokenExpiry(
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
): string | undefined {
  const expiry = expiryState(
    "threads",
    getConfiguredEnvValue(
      config,
      "threads",
      "access_token_expires_at",
      "THREADS_ACCESS_TOKEN_EXPIRES_AT",
      dotenvValues,
    ),
  );

  if (expiry.state === "expired") {
    throw new Error(
      "THREADS_ACCESS_TOKEN_EXPIRES_AT is in the past. Run the refresh-token --network threads browser flow before posting; --refresh-existing cannot renew an expired token.",
    );
  }

  return expiry.state === "expiring"
    ? `The Threads token expires at ${expiry.expiresAt}. Refresh it with refresh-token --network threads --refresh-existing before it expires; after that, only the browser flow works.`
    : undefined;
}

async function postThreads(): Promise<void> {
  const cliConfig = parseArgs(process.argv.slice(2));
  const message = await readMessage(cliConfig);
  const runtime = await loadDirectRuntimeConfig(
    cliConfig,
    "threads",
    THREADS_DEFAULTS,
  );

  if (cliConfig.dryRun) {
    printJson({
      network: "threads",
      dryRun: true,
      characters: [...message].length,
      mediaType: cliConfig.imageUrl ? "IMAGE" : "TEXT",
      linkAttachment: cliConfig.imageUrl ? undefined : cliConfig.linkAttachment,
      imageUrl: cliConfig.imageUrl,
    });
    return;
  }

  const userId = requireConfiguredEnvValue(
    runtime.config,
    "threads",
    "user_id",
    "THREADS_USER_ID",
    runtime.dotenvValues,
  );
  const accessToken = requireConfiguredEnvValue(
    runtime.config,
    "threads",
    "access_token",
    "THREADS_ACCESS_TOKEN",
    runtime.dotenvValues,
  );
  const expiryWarning = checkThreadsTokenExpiry(
    runtime.config,
    runtime.dotenvValues,
  );
  const result = await publishThreads(
    {
      userId,
      accessToken,
      message,
      linkAttachment: cliConfig.linkAttachment,
      imageUrl: cliConfig.imageUrl,
      imageAlt: cliConfig.imageAlt,
    },
    defaultDeps(runtime.dotenvValues),
  );
  const warnings = expiryWarning
    ? [expiryWarning, ...result.warnings]
    : result.warnings;

  for (const warning of warnings) console.error(`Warning: ${warning}`);
  printJson({ ...result, warnings });
}

if (import.meta.main)
  postThreads().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
