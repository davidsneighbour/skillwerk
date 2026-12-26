#!/usr/bin/env node

// cspell:ignore uuidv Bech
import { spawn } from "node:child_process";
import { existsSync, constants as fsConstants } from "node:fs";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  assertProjectSetup,
  expandHomePath,
  fileExists,
  loadPosthasteConfig,
  type PosthasteConfigDefaults,
  parseNetworkSelection,
  projectSetup,
  provenanceFor,
  type ResolvedPosthasteConfig,
} from "../../posthaste-config/resources/config.ts";
import {
  credentialTrustProblems,
  dotenvOptionsFor,
  readDotenvWithSources,
} from "../../posthaste-config/resources/dotenv.ts";
import type { HooksConfig } from "../../posthaste-config/resources/hooks.ts";
import { inspectWorkspace } from "../../posthaste-config/resources/workspace.ts";
import {
  type ApprovalManifest,
  approvedRunNetworks,
  buildApprovalManifest,
  compareWithApproval,
  type ImageContent,
  type NetworkContent,
  parseApprovalManifest,
  pendingNetworks,
  sameArticle,
  sha256Hex,
} from "./approval-manifest.ts";
import {
  baseExplanation,
  checkTargetsDetailed,
  credentialRule,
  explainFailure,
  failureCode,
} from "./credential-check.ts";
import { getEnvValue, readOptionalFile } from "./direct-api-utils.ts";
import { DISCORD_ENV } from "./discord-api.ts";
import { detectFormat, IMAGE_RULES, imageIssues } from "./image-rules.ts";
import {
  META_ENV,
  validateFacebookImage,
  validateInstagramImage,
} from "./meta-api.ts";
import { decodeBech32 } from "./nostr-key.ts";
import {
  alreadyPostedNetworks,
  appendRecord,
  type EventInput,
  type Publication,
  publicationEvent,
  readLog,
  readLogWithCounts,
  recordEvent,
  uuidv7,
  warnIgnoredHooks,
} from "./posted-log.ts";
import { type ProfileLink, profileLink } from "./profile-links.ts";
import {
  CROSSPOST_PACKAGE,
  checkNpmCache,
  classifyNetwork,
  expiryState,
  type LocalCheck,
  type NetworkReadiness,
  summariseReadiness,
} from "./readiness.ts";
import { validateThreadsImage } from "./threads-api.ts";
import { latestPosts, verificationRecord, verifyPost } from "./verify-posts.ts";

type Network =
  | "mastodon"
  | "bluesky"
  | "linkedin"
  | "nostr"
  | "reddit"
  | "threads"
  | "tumblr"
  | "facebook"
  | "instagram"
  | "discord";
type NetworkTransport = "crosspost" | "direct";
type RedditPostType = "link" | "self";

interface NetworkConfig {
  transport: NetworkTransport;
  flag?: string;
  directScript?: string;
  requiredEnv: string[];
  alternativeRequiredEnv?: string[][];
  maxChars: number;
  supportsImages: boolean;
  description: string;
}

interface CliConfig {
  message?: string;
  messageFile?: string;
  networkMessageFiles: Partial<Record<Network, string>>;
  title?: string;
  redditPostType?: RedditPostType;
  redditLinkUrl?: string;
  redditNoComment: boolean;
  /** Publish to the networks that pass preflight and skip the others. */
  skipUnready: boolean;
  image?: string;
  imageUrl?: string;
  instagramImageUrl?: string;
  threadsImageUrl?: string;
  /** Local network-specific image versions from --image-for. */
  networkImages: Partial<Record<Network, string>>;
  imageAlt?: string;
  dotenvPath: string;
  explicitDotenvPath: boolean;
  /** Explicitly supplied Posthaste config file from --config. */
  configPath?: string;
  sourceUrl?: string;
  canonicalUrl?: string;
  logPath: string;
  /** From the global configuration, never from an argument. */
  hooks?: HooksConfig;
  explicitLogPath: boolean;
  noLog: boolean;
  dryRun: boolean;
  force: boolean;
  info: boolean;
  check: boolean;
  ready: boolean;
  offline: boolean;
  /** Read logged posts back instead of publishing. */
  verify: boolean;
  /** With --verify, append the results to the posted log. */
  recordVerification: boolean;
  /** Write an approval manifest to this path instead of publishing. */
  recordApproval?: string;
  /** Publish only when the content matches this approval manifest. */
  approval?: string;
  /** Networks and group names from --to. */
  selection: string[];
  /** The networks of `selection`, after the configuration is loaded. */
  targetNetworks: Network[];
}

interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface PreparedMessage {
  network: Network;
  message: string;
  filePath: string;
  cleanup?: () => Promise<void>;
}

const SUPPORTED_NETWORKS: Record<Network, NetworkConfig> = {
  facebook: {
    transport: "direct",
    directScript: "post-facebook.ts",
    requiredEnv: ["access_token", "page_id"],
    maxChars: 3000,
    supportsImages: true,
    description:
      "Direct Facebook Page text/link or photo publishing with alt text.",
  },
  instagram: {
    transport: "direct",
    directScript: "post-instagram.ts",
    requiredEnv: ["access_token", "page_id", "user_id"],
    maxChars: 2200,
    supportsImages: true,
    description:
      "Direct Instagram professional-account JPEG publishing through its linked Facebook Page.",
  },
  mastodon: {
    transport: "crosspost",
    flag: "--mastodon",
    requiredEnv: ["access_token", "host"],
    maxChars: 500,
    supportsImages: true,
    description: "Crosspost Mastodon status with optional image attachment.",
  },
  bluesky: {
    transport: "crosspost",
    flag: "--bluesky",
    requiredEnv: ["host", "identifier", "password"],
    maxChars: 300,
    supportsImages: true,
    description: "Crosspost Bluesky post with optional image attachment.",
  },
  linkedin: {
    transport: "crosspost",
    flag: "--linkedin",
    requiredEnv: ["access_token"],
    maxChars: 3000,
    supportsImages: true,
    description: "Crosspost LinkedIn share with optional image attachment.",
  },
  nostr: {
    transport: "crosspost",
    flag: "--nostr",
    requiredEnv: ["private_key", "relays"],
    maxChars: 280,
    supportsImages: false,
    description: "Crosspost Nostr text note.",
  },
  reddit: {
    transport: "direct",
    directScript: "post-reddit.ts",
    requiredEnv: ["access_token", "user_agent", "subreddit"],
    alternativeRequiredEnv: [
      [
        "client_id",
        "client_secret",
        "refresh_token",
        "user_agent",
        "subreddit",
      ],
    ],
    maxChars: 40_000,
    supportsImages: false,
    description:
      "Direct Reddit link or self post via OAuth. Link posts add the message as a top-level comment.",
  },
  threads: {
    transport: "direct",
    directScript: "post-threads.ts",
    requiredEnv: ["access_token", "user_id"],
    maxChars: 500,
    supportsImages: true,
    description:
      "Direct Threads post via the media container/publish API: a text post with a link card, or an image post when a public image URL is given.",
  },
  tumblr: {
    transport: "direct",
    directScript: "post-tumblr.ts",
    requiredEnv: ["access_token", "blog_identifier"],
    maxChars: 4096,
    supportsImages: true,
    description:
      "Direct Tumblr Neue Post Format post via OAuth2 bearer token, with optional local image attachment.",
  },
  discord: {
    transport: "direct",
    directScript: "post-discord.ts",
    requiredEnv: ["webhook_url"],
    maxChars: 2000,
    supportsImages: true,
    description:
      "Direct Discord channel message through a webhook, with optional image attachment.",
  },
};
const DEFAULT_DOTENV_PATH = "~/.env";
// Mirror the download limits of Crosspost's --image-url for direct networks.
const IMAGE_URL_MAX_BYTES = 20 * 1024 * 1024;
const IMAGE_URL_TIMEOUT_MS = 30_000;
// Crosspost accepts PNG, JPEG, and GIF. Tumblr also accepts WebP.
const CROSSPOST_IMAGE_FORMATS = new Set([".png", ".jpg", ".gif"]);
const DEFAULT_LOG_PATH = "~/.local/share/posthaste-prepare-link/posted.jsonl";
const RESOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const CROSSPOST_NETWORKS = (
  Object.keys(SUPPORTED_NETWORKS) as Network[]
).filter((network) => SUPPORTED_NETWORKS[network].transport === "crosspost");
const DIRECT_NETWORKS = (Object.keys(SUPPORTED_NETWORKS) as Network[]).filter(
  (network) => SUPPORTED_NETWORKS[network].transport === "direct",
);
const BASE_NETWORK_ENV: Record<Network, Record<string, string>> = {
  facebook: META_ENV.facebook,
  instagram: META_ENV.instagram,
  mastodon: {
    access_token: "MASTODON_ACCESS_TOKEN",
    host: "MASTODON_HOST",
  },
  bluesky: {
    host: "BLUESKY_HOST",
    identifier: "BLUESKY_IDENTIFIER",
    password: "BLUESKY_PASSWORD",
  },
  linkedin: {
    access_token: "LINKEDIN_ACCESS_TOKEN",
  },
  nostr: {
    private_key: "NOSTR_PRIVATE_KEY",
    relays: "NOSTR_RELAYS",
  },
  reddit: {
    access_token: "REDDIT_ACCESS_TOKEN",
    auto_approve: "REDDIT_AUTO_APPROVE",
    client_id: "REDDIT_CLIENT_ID",
    client_secret: "REDDIT_CLIENT_SECRET",
    flair_id: "REDDIT_FLAIR_ID",
    refresh_token: "REDDIT_REFRESH_TOKEN",
    subreddit: "REDDIT_SUBREDDIT",
    user_agent: "REDDIT_USER_AGENT",
  },
  threads: {
    access_token: "THREADS_ACCESS_TOKEN",
    access_token_expires_at: "THREADS_ACCESS_TOKEN_EXPIRES_AT",
    user_id: "THREADS_USER_ID",
    username: "THREADS_USERNAME",
  },
  tumblr: {
    access_token: "TUMBLR_ACCESS_TOKEN",
    access_token_expires_at: "TUMBLR_ACCESS_TOKEN_EXPIRES_AT",
    blog_identifier: "TUMBLR_BLOG_IDENTIFIER",
    consumer_key: "TUMBLR_CONSUMER_KEY",
    consumer_secret: "TUMBLR_CONSUMER_SECRET",
    refresh_token: "TUMBLR_REFRESH_TOKEN",
  },
  discord: DISCORD_ENV,
};
/** Every network also accepts an optional public `profile_url` for `--info`. */
const DEFAULT_NETWORK_ENV = Object.fromEntries(
  (Object.keys(BASE_NETWORK_ENV) as Network[]).map(
    (network): [Network, Record<string, string>] => [
      network,
      {
        ...BASE_NETWORK_ENV[network],
        profile_url: `${network.toUpperCase()}_PROFILE_URL`,
      },
    ],
  ),
) as Record<Network, Record<string, string>>;
const PREPARE_LINK_DEFAULTS: PosthasteConfigDefaults = {
  paths: {
    dotenv: DEFAULT_DOTENV_PATH,
    postedLog: DEFAULT_LOG_PATH,
  },
  networks: Object.fromEntries(
    (Object.keys(SUPPORTED_NETWORKS) as Network[]).map((network) => [
      network,
      {
        enabled: true,
        env: DEFAULT_NETWORK_ENV[network],
      },
    ]),
  ),
};

function printHelp(): void {
  console.log(`
Post a confirmed message using @humanwhocodes/crosspost or direct network APIs,
and record each network in the shared "Posthaste posted" log.

Usage:
  node post-crosspost.ts --message-file ./message.txt --image ./shot.png --image-alt "..." --source-url https://example.com/post
  node post-crosspost.ts --message-file ./message.txt --message-file-bluesky ./message.bluesky.txt --message-file-nostr ./message.nostr.txt --to mastodon,bluesky,nostr
  node post-crosspost.ts --info

Options:
  --check                            Check all target credentials online without publishing.
  --ready                            Report what each network needs before it can publish
                                     (setup, reauthentication, local problems) as JSON.
                                     Exit code 0 when everything is ready, 3 when not.
  --offline                          With --ready, skip the online credential checks.
  --verify                           Read back the latest logged post per network for
                                     --source-url (and --canonical-url) and report
                                     verified, submitted, ambiguous, or unverified as
                                     JSON. Never publishes. Exit code 3 when a post is
                                     ambiguous or unverified. Use --to to limit networks.
  --record                           With --verify, append the results to the log. They
                                     do not count as posts for the duplicate check.
  --record-approval <path>           After the user approves the post, write an approval
                                     manifest (SHA-256 of the text and image for each
                                     network, alt text, canonical URL) for the selected
                                     networks. Never publishes. Needs --source-url.
  --approval <path>                  Publish only if the text, images, alt text, and
                                     canonical URL still match this approval manifest.
                                     --to must name approved networks only; without --to,
                                     the run uses all approved networks. Approved networks
                                     outside this run that are not posted yet are listed
                                     as pending.
  --info                             Print configuration info and exit.
  --message <text>                   Message text to publish.
  --message-file <path>              File containing the default message text.
  --message-file-mastodon <path>     Mastodon-specific message text.
  --message-file-bluesky <path>      Bluesky-specific message text.
  --message-file-linkedin <path>     LinkedIn-specific message text.
  --message-file-nostr <path>        Nostr-specific message text.
  --message-file-reddit <path>       Reddit-specific message text.
  --message-file-threads <path>      Threads-specific message text.
  --message-file-tumblr <path>       Tumblr-specific message text.
  --message-file-facebook <path>     Facebook-specific message text.
  --message-file-instagram <path>    Instagram-specific caption.
  --message-file-discord <path>      Discord-specific message text.
  --title <text>                     Optional post title for networks that require one, currently Reddit.
  --reddit-post-type <link|self>     Reddit post type. Default: link when a URL is available, otherwise self.
  --reddit-link-url <url>            Reddit link-post URL. Default: canonical/source URL.
  --reddit-no-comment                For Reddit link posts, skip commenting with the message text.
  --to <networks>                    Comma-separated networks, or names of groups from
                                     [[posting.groups]] in Posthaste TOML, such as links.
                                     Overrides posting.default_networks.
                                     Default: posting.default_networks from Posthaste TOML,
                                     otherwise all enabled networks with credentials.
  --image <path>                     Optional local image path.
  --image-url <url>                  Optional public http(s) image URL. Cannot be combined with --image.
  --instagram-image-url <url>        Public HTTPS JPEG counterpart when --image is a local file.
  --threads-image-url <url>          Public HTTPS JPEG or PNG counterpart for Threads. Without a
                                     public URL, Threads gets a text post with a link card.
  --image-for <network>=<path>       Local image version for one network, for example
                                     instagram=.posthaste/draft/post/post.instagram.jpg.
                                     Repeat for more networks. Overrides --image and
                                     --image-url for that network. Make versions with
                                     prepare-image.ts.
  --image-alt <text>                 Required when --image or --image-url is used.
  --dotenv <path>                    Dotenv path for posting credentials. Default: paths.dotenv, else ${DEFAULT_DOTENV_PATH}.
  --config <path>                    Explicit Posthaste TOML file, applied above the project
                                     config. The file must exist. Passed on to the direct
                                     posting scripts and the Tumblr token refresh.
  --source-url <url>                 Original link this post is about. Enables log tracking.
  --canonical-url <url>              Canonical form of the source URL, if different.
  --log-path <path>                  Posted-log file path. Default: paths.posted_log, else ${DEFAULT_LOG_PATH}.
  --force                            Repost even if the target network is already logged.
  --no-log                           Publish without recording to the posted log.
  --skip-unready                     When preflight fails for some networks, publish to the
                                     others and skip the failing ones. Ask the user first.
  --dry-run                          Validate and print the commands without publishing.
  --help                             Show this help text.

Supported Crosspost networks in this helper:
  ${CROSSPOST_NETWORKS.join(", ")}

Supported direct API networks in this helper:
  ${DIRECT_NETWORKS.join(", ")}

Required environment by network (default names; rename them with
[networks.<network>.env] in Posthaste TOML):
  Mastodon: MASTODON_ACCESS_TOKEN, MASTODON_HOST
  Bluesky: BLUESKY_HOST, BLUESKY_IDENTIFIER, BLUESKY_PASSWORD
  LinkedIn: LINKEDIN_ACCESS_TOKEN
  Nostr: NOSTR_PRIVATE_KEY, NOSTR_RELAYS
  Reddit: REDDIT_ACCESS_TOKEN, REDDIT_USER_AGENT, REDDIT_SUBREDDIT
    or REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_REFRESH_TOKEN, REDDIT_USER_AGENT, REDDIT_SUBREDDIT
  Threads: THREADS_ACCESS_TOKEN, THREADS_USER_ID
  Tumblr: TUMBLR_ACCESS_TOKEN, TUMBLR_BLOG_IDENTIFIER
  Facebook: FACEBOOK_PAGE_ACCESS_TOKEN, FACEBOOK_PAGE_ID
  Instagram: FACEBOOK_PAGE_ACCESS_TOKEN, FACEBOOK_PAGE_ID, INSTAGRAM_USER_ID
  Discord: DISCORD_WEBHOOK_URL

Configuration:
  Built-in defaults < global files < local files < --config file
  < CROSSPOST_DOTENV (dotenv path only) < CLI arguments.
  Global: ~/.config/skillwerk/config.toml < ~/.config/posthaste/config.toml
  Local:  <cwd>/.skillwerk.toml < <cwd>/.posthaste.toml
  The Skillwerk files hold Posthaste settings in their [posthaste] table.
  Run --info to see the effective values and where each one came from.

Notes:
  - Crosspost receives only the variables of its networks from the dotenv files,
    under the names it reads. It runs outside the project folder.
  - Reddit defaults to link posts for URL shares. Use --reddit-post-type self
    to create a self/text post instead. Link posts add the message as a comment
    unless --reddit-no-comment is used.
  - Nostr and Threads posts are text-only in this helper.
  - Crosspost networks receive --image-url unchanged, and Crosspost downloads
    the image itself. Crosspost accepts only PNG, JPEG, and GIF images up to
    20 MB, so a WebP image URL fails before anything is published.
  - Before the first network is published, this helper downloads --image-url
    once. Tumblr uploads that temporary file. A WebP image is accepted for
    Tumblr but stops the run when a Crosspost network is selected.
  - Threads image posts require publicly hosted image URLs and are not wired here.
  - Threads does not reliably auto-detect a URL inside the message text via
    the API, so --canonical-url (falling back to --source-url) is passed
    through as the Threads link_attachment, producing a link preview card.
  - Tumblr supports --image as a local file upload via NPF multipart, added
    to the post as its own image content block ahead of the text block.
  - Discord shows mentions such as @everyone as plain text. With an image, the
    message has no link preview; without one, Discord adds the preview itself.
  - When --source-url is given, each attempted network appends one JSON event
    to the log: publication.created or publication.failed. Future runs skip
    only the networks with a created event.
`);
}

/** Load the Posthaste configuration with the prepare-link defaults. */
export async function resolveRuntimeConfig(
  config: Pick<
    CliConfig,
    | "explicitDotenvPath"
    | "dotenvPath"
    | "configPath"
    | "explicitLogPath"
    | "logPath"
    | "selection"
  >,
): Promise<ResolvedPosthasteConfig> {
  return loadPosthasteConfig({
    defaults: PREPARE_LINK_DEFAULTS,
    ...(config.configPath !== undefined
      ? { explicitConfigPath: config.configPath }
      : {}),
    environment: process.env.CROSSPOST_DOTENV
      ? {
          paths: {
            dotenv:
              process.env.CROSSPOST_DOTENV === "1"
                ? ".env"
                : process.env.CROSSPOST_DOTENV,
          },
        }
      : undefined,
    cli: {
      ...(config.explicitDotenvPath
        ? { paths: { dotenv: config.dotenvPath } }
        : {}),
      ...(config.explicitLogPath
        ? { paths: { postedLog: config.logPath } }
        : {}),
    },
    selection: config.selection,
    knownNetworks: Object.keys(SUPPORTED_NETWORKS),
  });
}

function configuredEnvName(
  config: ResolvedPosthasteConfig,
  network: Network,
  semanticKey: string,
): string {
  return (
    config.networks[network]?.env[semanticKey] ??
    DEFAULT_NETWORK_ENV[network][semanticKey] ??
    semanticKey
  );
}

/**
 * Pick the target networks: explicit `--to` first, then a configured
 * `posting.default_networks`, then every enabled network with credentials.
 */
export function selectNetworks(
  cliConfig: Pick<CliConfig, "targetNetworks">,
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
): Network[] {
  if (cliConfig.targetNetworks.length > 0) {
    return cliConfig.targetNetworks;
  }

  const configuredDefaultNetworks =
    provenanceFor(config, "posting.default_networks") === "default"
      ? []
      : config.posting.defaultNetworks.filter(isNetwork);

  return configuredDefaultNetworks.length > 0
    ? configuredDefaultNetworks
    : getConfiguredNetworks(config, dotenvValues);
}

/**
 * Pick the networks for a readiness report: explicit `--to` first, then a
 * configured `posting.default_networks`, then every enabled network with at
 * least one credential variable set. Unlike `selectNetworks`, this keeps
 * partly configured networks, because they are the ones that need setup.
 */
export function selectReadinessNetworks(
  cliConfig: Pick<CliConfig, "targetNetworks">,
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
): Network[] {
  const explicit = selectNetworks(cliConfig, config, {});

  if (explicit.length > 0) {
    return explicit;
  }

  return (Object.keys(SUPPORTED_NETWORKS) as Network[]).filter(
    (network) =>
      config.networks[network]?.enabled !== false &&
      envRequirementGroups(config, network)
        .flat()
        .some((name) => Boolean(getEnvValue(name, dotenvValues))),
  );
}

export interface CrosspostEnvironment {
  env: NodeJS.ProcessEnv;
  /** Configured name -> name that Crosspost reads. Names only, no values. */
  renamed: Record<string, string>;
}

/**
 * Build the environment for the Crosspost child process: the environment of the
 * user and the variables of the selected networks. No other dotenv value may
 * pass, because a project could set NODE_OPTIONS or an npm option and run its
 * own code with the credentials. For the same reason, Crosspost does not read
 * a dotenv file itself. Crosspost reads fixed variable names, so a name that
 * Posthaste TOML renames is copied to the name Crosspost expects.
 */
export function crosspostEnvironment(
  config: ResolvedPosthasteConfig,
  networks: readonly Network[],
  dotenvValues: Record<string, string>,
): CrosspostEnvironment {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.CROSSPOST_DOTENV;
  const renamed: Record<string, string> = {};

  for (const network of networks) {
    if (SUPPORTED_NETWORKS[network].transport !== "crosspost") {
      continue;
    }

    for (const [semanticKey, crosspostName] of Object.entries(
      DEFAULT_NETWORK_ENV[network],
    )) {
      const configuredName = configuredEnvName(config, network, semanticKey);
      const value = getEnvValue(configuredName, dotenvValues);

      if (value) {
        env[crosspostName] = value;
        if (configuredName !== crosspostName)
          renamed[configuredName] = crosspostName;
      }
    }
  }

  return { env, renamed };
}

function isNetwork(value: string): value is Network {
  return Object.hasOwn(SUPPORTED_NETWORKS, value);
}

function parseRedditPostType(value: string): RedditPostType {
  const normalised = value.trim().toLowerCase();

  if (normalised === "link" || normalised === "self") {
    return normalised;
  }

  throw new Error("--reddit-post-type must be either link or self.");
}

function requireArg(argv: string[], index: number, flag: string): string {
  const value = argv[index];

  if (!value) {
    throw new Error(`${flag} needs a value.`);
  }

  return value;
}

function parseArgs(argv: string[]): CliConfig {
  const config: CliConfig = {
    networkMessageFiles: {},
    networkImages: {},
    selection: [],
    targetNetworks: [],
    dotenvPath: DEFAULT_DOTENV_PATH,
    explicitDotenvPath: false,
    logPath: DEFAULT_LOG_PATH,
    explicitLogPath: false,
    redditNoComment: false,
    skipUnready: false,
    noLog: false,
    dryRun: false,
    force: false,
    info: false,
    check: false,
    ready: false,
    offline: false,
    verify: false,
    recordVerification: false,
  };
  let index = 0;
  const nextValue = (flag: string): string => {
    index += 1;
    return requireArg(argv, index, flag);
  };

  for (; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";

    switch (arg) {
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;

      case "--check":
      case "--preflight":
        config.check = true;
        break;

      case "--info":
        config.info = true;
        break;

      case "--ready":
      case "--readiness":
        config.ready = true;
        break;

      case "--verify":
        config.verify = true;
        break;

      case "--record":
        config.recordVerification = true;
        break;

      case "--record-approval":
        config.recordApproval = nextValue(arg);
        break;

      case "--approval":
        config.approval = nextValue(arg);
        break;

      case "--offline":
        config.offline = true;
        break;

      case "--message":
        config.message = nextValue(arg);
        break;

      case "--message-file":
        config.messageFile = nextValue(arg);
        break;

      case "--message-file-mastodon":
        config.networkMessageFiles.mastodon = nextValue(arg);
        break;

      case "--message-file-bluesky":
        config.networkMessageFiles.bluesky = nextValue(arg);
        break;

      case "--message-file-linkedin":
        config.networkMessageFiles.linkedin = nextValue(arg);
        break;

      case "--message-file-nostr":
        config.networkMessageFiles.nostr = nextValue(arg);
        break;

      case "--message-file-reddit":
        config.networkMessageFiles.reddit = nextValue(arg);
        break;

      case "--message-file-threads":
        config.networkMessageFiles.threads = nextValue(arg);
        break;

      case "--message-file-facebook":
        config.networkMessageFiles.facebook = nextValue(arg);
        break;

      case "--message-file-instagram":
        config.networkMessageFiles.instagram = nextValue(arg);
        break;

      case "--message-file-discord":
        config.networkMessageFiles.discord = nextValue(arg);
        break;

      case "--instagram-image-url":
        config.instagramImageUrl = nextValue(arg);
        break;

      case "--threads-image-url":
        config.threadsImageUrl = nextValue(arg);
        break;

      case "--image-for": {
        const value = nextValue(arg);
        const separator = value.indexOf("=");
        const network = value.slice(0, separator).trim().toLowerCase();
        const path = value.slice(separator + 1).trim();
        if (separator < 1 || !path) {
          throw new Error("--image-for needs <network>=<path>.");
        }
        if (
          !isNetwork(network) ||
          !SUPPORTED_NETWORKS[network].supportsImages
        ) {
          throw new Error(
            `--image-for: ${network} is not a network that takes images.`,
          );
        }
        config.networkImages[network] = path;
        break;
      }

      case "--message-file-tumblr":
        config.networkMessageFiles.tumblr = nextValue(arg);
        break;

      case "--title":
        config.title = nextValue(arg);
        break;

      case "--reddit-post-type":
        config.redditPostType = parseRedditPostType(nextValue(arg));
        break;

      case "--reddit-link-url":
        config.redditLinkUrl = nextValue(arg);
        break;

      case "--reddit-no-comment":
        config.redditNoComment = true;
        break;

      case "--to":
        config.selection = parseNetworkSelection(nextValue(arg));
        break;

      case "--image":
        config.image = nextValue(arg);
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

      case "--source-url":
        config.sourceUrl = nextValue(arg);
        break;

      case "--canonical-url":
        config.canonicalUrl = nextValue(arg);
        break;

      case "--log-path":
        config.logPath = nextValue(arg);
        config.explicitLogPath = true;
        break;

      case "--force":
        config.force = true;
        break;

      case "--no-log":
        config.noLog = true;
        break;

      case "--skip-unready":
        config.skipUnready = true;
        break;

      case "--dry-run":
        config.dryRun = true;
        break;

      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (config.offline && !config.ready) {
    throw new Error("--offline works only with --ready.");
  }

  if (config.recordVerification && !config.verify) {
    throw new Error("--record works only with --verify.");
  }

  if (config.verify && !config.sourceUrl) {
    throw new Error(
      "--verify needs --source-url (and --canonical-url, if any).",
    );
  }

  if (config.recordApproval || config.approval) {
    const flag = config.recordApproval ? "--record-approval" : "--approval";
    if (config.recordApproval && config.approval) {
      throw new Error("Use either --record-approval or --approval, not both.");
    }
    if (config.info || config.check || config.ready || config.verify) {
      throw new Error(
        `${flag} cannot be combined with --info, --check, --ready, or --verify.`,
      );
    }
    if (config.recordApproval && config.dryRun) {
      throw new Error("--record-approval never publishes; remove --dry-run.");
    }
    if (!config.sourceUrl && !config.canonicalUrl) {
      throw new Error(
        `${flag} needs --source-url (and --canonical-url, if any).`,
      );
    }
  }

  if (config.info || config.check || config.ready || config.verify) {
    return config;
  }

  if (config.message && config.messageFile) {
    throw new Error("Use either --message or --message-file, not both.");
  }

  if (!config.message && !config.messageFile) {
    throw new Error("Missing message. Use --message or --message-file.");
  }

  return config;
}

async function assertReadableFile(
  filePath: string,
  label: string,
): Promise<void> {
  try {
    await access(filePath, fsConstants.R_OK);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${label} is not readable: ${filePath}\n${message}`);
  }
}

function envRequirementGroups(
  config: ResolvedPosthasteConfig,
  network: Network,
): string[][] {
  const networkConfig = SUPPORTED_NETWORKS[network];

  return [
    networkConfig.requiredEnv,
    ...(networkConfig.alternativeRequiredEnv ?? []),
  ].map((group) =>
    group.map((semanticKey) => configuredEnvName(config, network, semanticKey)),
  );
}

function missingEnvForGroup(
  group: string[],
  dotenvValues: Record<string, string>,
): string[] {
  return group.filter((name) => !getEnvValue(name, dotenvValues));
}

function bestMissingEnv(
  config: ResolvedPosthasteConfig,
  network: Network,
  dotenvValues: Record<string, string>,
): string[] {
  const missingGroups = envRequirementGroups(config, network).map((group) =>
    missingEnvForGroup(group, dotenvValues),
  );

  return missingGroups.sort((a, b) => a.length - b.length)[0] ?? [];
}

function isNetworkConfigured(
  config: ResolvedPosthasteConfig,
  network: Network,
  dotenvValues: Record<string, string>,
): boolean {
  return envRequirementGroups(config, network).some(
    (group) => missingEnvForGroup(group, dotenvValues).length === 0,
  );
}

function getConfiguredNetworks(
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
): Network[] {
  return (Object.keys(SUPPORTED_NETWORKS) as Network[]).filter(
    (network) =>
      config.networks[network]?.enabled !== false &&
      isNetworkConfigured(config, network, dotenvValues),
  );
}

interface RefreshTokenProvider {
  id: string;
  label: string;
  appSettingsUrl: string;
  defaultRedirectUri: string;
  envDefaults: Record<string, string>;
  refresh?: unknown;
}

const REFRESH_TOKEN_PROVIDERS = join(
  RESOURCE_DIR,
  "..",
  "..",
  "refresh-token",
  "scripts",
  "providers",
  "index.ts",
);

/**
 * OAuth redirect URIs of the refresh-token helper: the URI each network
 * uses, where it comes from, and where to register it. Redirect URIs are
 * not secrets.
 */
export async function oauthRedirectInfo(
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
  providersPath = REFRESH_TOKEN_PROVIDERS,
): Promise<Record<string, unknown>> {
  if (!existsSync(providersPath))
    return {
      helper: "refresh-token",
      installed: false,
      note: "The refresh-token skill is not installed, so no OAuth redirect URIs are known.",
    };

  const { PROVIDERS } = (await import(pathToFileURL(providersPath).href)) as {
    PROVIDERS: Record<string, RefreshTokenProvider>;
  };
  const networks = Object.fromEntries(
    Object.values(PROVIDERS).map((provider) => {
      const envName =
        config.networks[provider.id]?.env.redirect_uri ??
        provider.envDefaults.redirect_uri ??
        `${provider.id.toUpperCase()}_REDIRECT_URI`;
      const saved = getEnvValue(envName, dotenvValues);
      const redirectUri = saved || provider.defaultRedirectUri;
      const hostname = new URL(redirectUri).hostname;
      return [
        provider.id,
        {
          label: provider.label,
          redirectUri,
          source: saved ? `saved in ${envName}` : "default",
          flow: ["127.0.0.1", "localhost", "[::1]", "::1"].includes(hostname)
            ? "loopback"
            : "hosted",
          refreshWithoutBrowser: Boolean(provider.refresh),
          registerAt: provider.appSettingsUrl,
        },
      ];
    }),
  );
  const hostedCallbackUrls = [
    ...new Set(
      Object.values(networks)
        .filter((entry) => entry.flow === "hosted")
        .map((entry) => entry.redirectUri),
    ),
  ];

  return {
    helper: "refresh-token",
    installed: true,
    hostedCallbackUrls,
    networks,
  };
}

async function printInfo(
  cliConfig: CliConfig,
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
  credentialSources: Record<string, Record<string, string>>,
  credentialErrors: string[],
): Promise<void> {
  const logPath = resolve(expandHomePath(config.paths.postedLog));
  const dotenvPath = resolve(expandHomePath(config.paths.dotenv));
  const project = projectSetup(config);
  // Without project configuration, nothing is configured for this project.
  const configuredNetworks = project.configured
    ? getConfiguredNetworks(config, dotenvValues)
    : [];
  const networkInfo = Object.fromEntries(
    (Object.keys(SUPPORTED_NETWORKS) as Network[]).map((network) => {
      const networkConfig = SUPPORTED_NETWORKS[network];
      const missingEnv = bestMissingEnv(config, network, dotenvValues);
      const env = config.networks[network]?.env ?? {};
      const link: ProfileLink = profileLink(
        network,
        Object.fromEntries(
          Object.keys(DEFAULT_NETWORK_ENV[network]).map((key) => [
            key,
            getEnvValue(configuredEnvName(config, network, key), dotenvValues),
          ]),
        ),
        configuredEnvName(config, network, "profile_url"),
      );

      return [
        network,
        {
          enabled: config.networks[network]?.enabled !== false,
          enabledProvenance: provenanceFor(
            config,
            `networks.${network}.enabled`,
          ),
          configured: project.configured && missingEnv.length === 0,
          transport: networkConfig.transport,
          flag: networkConfig.flag,
          directScript: networkConfig.directScript,
          maxChars: networkConfig.maxChars,
          supportsImages: networkConfig.supportsImages,
          description: networkConfig.description,
          env,
          envProvenance: Object.fromEntries(
            Object.keys(env).map((key) => [
              key,
              provenanceFor(config, `networks.${network}.env.${key}`),
            ]),
          ),
          requiredEnvOptions: envRequirementGroups(config, network),
          missingEnv,
          profileLink: link,
          networkSpecificDraftSuffix: `.${network}.md`,
        },
      ];
    }),
  );

  console.log(
    JSON.stringify(
      {
        project,
        credentialSources,
        credentialErrors,
        globalConfigPath: config.sources.globalConfigPath,
        globalConfigPresent: config.sources.globalConfigPresent,
        projectConfigPath: config.sources.projectConfigPath,
        projectConfigPresent: config.sources.projectConfigPresent,
        skillwerkGlobalConfigPath: config.sources.skillwerkGlobalConfigPath,
        skillwerkGlobalConfigPresent:
          config.sources.skillwerkGlobalConfigPresent,
        skillwerkProjectConfigPath: config.sources.skillwerkProjectConfigPath,
        skillwerkProjectConfigPresent:
          config.sources.skillwerkProjectConfigPresent,
        explicitConfigPath: config.sources.explicitConfigPath,
        explicitConfigPresent: config.sources.explicitConfigPresent,
        warnings: config.warnings,
        dotenvPath,
        dotenvPathProvenance: provenanceFor(config, "paths.dotenv"),
        afterEventProgram: config.hooks?.after_event?.[0],
        logPath,
        logPathProvenance: provenanceFor(config, "paths.posted_log"),
        logExists: await fileExists(logPath),
        logLines: (await readLogWithCounts(logPath)).counts,
        effectiveDefaultNetworks: config.posting.defaultNetworks,
        effectiveDefaultNetworksProvenance: provenanceFor(
          config,
          "posting.default_networks",
        ),
        networkGroups: config.posting.groups,
        cliSelectedNetworks:
          cliConfig.targetNetworks.length > 0
            ? cliConfig.targetNetworks
            : undefined,
        configuredNetworks,
        oauthRedirects: await oauthRedirectInfo(config, dotenvValues),
        supportedNetworks: networkInfo,
        crosspostNetworks: CROSSPOST_NETWORKS,
        directApiNetworks: DIRECT_NETWORKS,
        unsupportedNetworks: [],
        defaults: {
          messageFile: "<slug>.md",
          networkSpecificDraftPattern: "<slug>.<network>.md",
          crosspostDotenvEnv: "CROSSPOST_DOTENV",
        },
      },
      null,
      2,
    ),
  );
}

function validateNetworkConfiguration(
  config: ResolvedPosthasteConfig,
  networks: Network[],
  dotenvValues: Record<string, string>,
): void {
  const disabled = networks.filter(
    (network) => config.networks[network]?.enabled === false,
  );

  if (disabled.length > 0) {
    throw new Error(
      `Requested network is disabled by Posthaste config: ${disabled.join(", ")}`,
    );
  }

  const missingByNetwork = networks
    .map((network) => {
      const missing = bestMissingEnv(config, network, dotenvValues);
      return { network, missing };
    })
    .filter(({ missing }) => missing.length > 0);

  if (missingByNetwork.length === 0) {
    return;
  }

  throw new Error(
    [
      "Some requested networks are not configured:",
      ...missingByNetwork.map(
        ({ network, missing }) => `- ${network}: missing ${missing.join(", ")}`,
      ),
    ].join("\n"),
  );
}

async function createTempMessageFile(
  message: string,
  network: Network,
): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const directory = await mkdtemp(
    join(tmpdir(), `posthaste-crosspost-${network}-`),
  );
  const filePath = join(directory, "message.txt");

  await writeFile(filePath, message, "utf8");

  return {
    path: filePath,
    cleanup: async () => {
      await rm(directory, {
        recursive: true,
        force: true,
      });
    },
  };
}

function inferredNetworkMessagePath(
  defaultMessageFile: string,
  network: Network,
): string {
  const resolved = resolve(expandHomePath(defaultMessageFile));
  const extension = extname(resolved);
  const stem = extension ? basename(resolved, extension) : basename(resolved);

  return join(dirname(resolved), `${stem}.${network}${extension || ".txt"}`);
}

async function readMessageFile(filePath: string): Promise<string> {
  const resolved = resolve(expandHomePath(filePath));
  await assertReadableFile(resolved, "Message file");
  const content = await readFile(resolved, "utf8");
  return content.trim();
}

async function prepareMessages(
  config: CliConfig,
  networks: Network[],
): Promise<PreparedMessage[]> {
  const prepared: PreparedMessage[] = [];

  for (const network of networks) {
    const networkFile = config.networkMessageFiles[network];

    if (networkFile) {
      const filePath = resolve(expandHomePath(networkFile));
      prepared.push({
        network,
        filePath,
        message: await readMessageFile(filePath),
      });
      continue;
    }

    if (config.messageFile) {
      const inferredPath = inferredNetworkMessagePath(
        config.messageFile,
        network,
      );
      const inferredContent = await readOptionalFile(inferredPath);

      if (inferredContent !== undefined) {
        prepared.push({
          network,
          filePath: inferredPath,
          message: inferredContent.trim(),
        });
        continue;
      }

      const filePath = resolve(expandHomePath(config.messageFile));
      prepared.push({
        network,
        filePath,
        message: await readMessageFile(filePath),
      });
      continue;
    }

    const tempMessage = await createTempMessageFile(
      config.message?.trim() ?? "",
      network,
    );
    prepared.push({
      network,
      filePath: tempMessage.path,
      message: config.message?.trim() ?? "",
      cleanup: tempMessage.cleanup,
    });
  }

  return prepared;
}

function validateMessageLengths(messages: PreparedMessage[]): void {
  const failures = messages
    .map((prepared) => {
      const length = [...prepared.message].length;
      const maxChars = SUPPORTED_NETWORKS[prepared.network].maxChars;
      return {
        ...prepared,
        length,
        maxChars,
      };
    })
    .filter(({ length, maxChars }) => length > maxChars);

  if (failures.length === 0) {
    return;
  }

  throw new Error(
    [
      "Message length exceeds one or more network limits:",
      ...failures.map(
        ({ network, length, maxChars, filePath }) =>
          `- ${network}: ${length}/${maxChars} characters in ${filePath}`,
      ),
      "Create a network-specific variant such as <slug>.bluesky.md or <slug>.nostr.md, or pass --message-file-<network>.",
    ].join("\n"),
  );
}

function sidecarPathForMessageFile(messageFile: string): string {
  const resolved = resolve(expandHomePath(messageFile));
  const extension = extname(resolved);
  const stem = extension ? basename(resolved, extension) : basename(resolved);

  return join(dirname(resolved), `${stem}.meta.json`);
}

async function resolveRedditTitleFromSidecar(
  config: CliConfig,
): Promise<string | undefined> {
  if (!config.messageFile) {
    return undefined;
  }

  const sidecarPath = sidecarPathForMessageFile(config.messageFile);
  const content = await readOptionalFile(sidecarPath);

  if (!content) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(content) as { title?: unknown };
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    return title.length > 0 ? title : undefined;
  } catch {
    return undefined;
  }
}

async function validateImage(config: CliConfig): Promise<void> {
  if (config.image && config.imageUrl) {
    throw new Error("--image and --image-url cannot be used together.");
  }

  const overrides = Object.values(config.networkImages);

  if (!config.image && !config.imageUrl && overrides.length === 0) {
    return;
  }

  const imageFlag = config.image
    ? "--image"
    : config.imageUrl
      ? "--image-url"
      : "--image-for";

  if (!config.imageAlt || config.imageAlt.trim().length === 0) {
    throw new Error(`--image-alt is required when ${imageFlag} is used.`);
  }

  for (const path of overrides) {
    await assertReadableFile(resolve(expandHomePath(path)), "Image file");
  }

  if (config.imageUrl) {
    config.imageUrl = parseImageUrl(config.imageUrl).href;
    return;
  }

  if (config.image) {
    const imagePath = resolve(expandHomePath(config.image));
    await assertReadableFile(imagePath, "Image file");
  }
}

/**
 * Check format and file size of the image each network will receive, before
 * anything is published. Dimensions are checked by prepare-image.ts.
 */
export async function assertNetworkImagesFit(
  networks: string[],
  imageFor: (network: string) => string | undefined,
): Promise<void> {
  const problems: string[] = [];

  for (const network of networks) {
    const rule = IMAGE_RULES[network];
    const path = imageFor(network);
    // Instagram uses a public URL and has its own validator.
    if (!rule?.helperAttachesImages || !path || network === "instagram")
      continue;
    const bytes = await readFile(path);
    const issues = imageIssues(
      { format: detectFormat(bytes), bytes: bytes.length },
      rule,
    );
    if (issues.length > 0) problems.push(...issues);
  }

  if (problems.length > 0) {
    throw new Error(
      `Image does not fit every selected network. Nothing was published.\n${problems.join("\n")}\nMake a version for each network with prepare-image.ts and pass it with --image-for <network>=<path>.`,
    );
  }
}

function parseImageUrl(value: string): URL {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`--image-url is not a valid URL: ${value}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(
      `--image-url must use http: or https:, not ${url.protocol}`,
    );
  }

  return url;
}

async function readLimitedBody(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!response.body) {
    return new Uint8Array(0);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    size += value.length;

    if (size > maxBytes) {
      await reader.cancel();
      throw new Error(`The image is larger than ${maxBytes} bytes.`);
    }

    chunks.push(value);
  }

  const data = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }

  return data;
}

function imageExtension(data: Uint8Array): string | undefined {
  const startsWith = (bytes: number[], offset = 0) =>
    bytes.every((byte, index) => data[offset + index] === byte);

  if (startsWith([0x89, 0x50, 0x4e, 0x47])) return ".png";
  if (startsWith([0xff, 0xd8, 0xff])) return ".jpg";
  if (startsWith([0x47, 0x49, 0x46, 0x38])) return ".gif";
  if (
    startsWith([0x52, 0x49, 0x46, 0x46]) &&
    startsWith([0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return ".webp";
  }

  return undefined;
}

/**
 * Downloads --image-url once before anything is published. Tumblr uploads the
 * downloaded file. Crosspost networks still receive the URL and download it
 * again, but a format that Crosspost rejects is caught here first.
 */
async function downloadImageUrl(imageUrl: string): Promise<{
  path: string;
  extension: string;
  cleanup: () => Promise<void>;
}> {
  let response: Response;

  try {
    response = await fetch(parseImageUrl(imageUrl), {
      signal: AbortSignal.timeout(IMAGE_URL_TIMEOUT_MS),
    });
  } catch (cause) {
    const reason =
      cause instanceof Error && cause.name === "TimeoutError"
        ? `timed out after ${IMAGE_URL_TIMEOUT_MS} ms`
        : "request failed";
    throw new Error(`Could not download --image-url: ${reason}.`, { cause });
  }

  if (!response.ok) {
    throw new Error(
      `Could not download --image-url: the server responded with ${response.status}.`,
    );
  }

  // Like Crosspost, reject only an explicit non-image type and check the bytes.
  const contentType = response.headers.get("content-type");

  if (contentType && !contentType.toLowerCase().startsWith("image/")) {
    throw new Error(
      `Could not download --image-url: the URL did not return an image (content-type: ${contentType}).`,
    );
  }

  const data = await readLimitedBody(response, IMAGE_URL_MAX_BYTES);

  if (data.length === 0) {
    throw new Error("Could not download --image-url: empty response.");
  }

  const extension = imageExtension(data);

  if (!extension) {
    throw new Error(
      "Could not download --image-url: unsupported image format. Supported: PNG, JPEG, GIF, and WebP (Tumblr only).",
    );
  }

  const directory = await mkdtemp(join(tmpdir(), "posthaste-image-url-"));
  const filePath = join(directory, `image${extension}`);
  await writeFile(filePath, data);

  return {
    path: filePath,
    extension,
    cleanup: async () => {
      await rm(directory, { recursive: true, force: true });
    },
  };
}

function runCommand(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd?: string,
): Promise<CommandResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      env,
      ...(cwd === undefined ? {} : { cwd }),
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      rejectPromise(new Error(`Failed to start ${command}: ${error.message}`));
    });

    child.on("close", (exitCode) => {
      resolvePromise({
        exitCode: exitCode ?? 1,
        stdout,
        stderr,
      });
    });
  });
}

/**
 * Run npx in a new private folder. In the project folder, npx would use the
 * registry of the project `.npmrc` and a Crosspost copy in its node_modules,
 * and that code would receive the credentials. The package.json stops npm from
 * looking for a project in the parent folders.
 */
async function runNpx(
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<CommandResult> {
  const directory = await mkdtemp(join(tmpdir(), "posthaste-npx-"));
  try {
    await writeFile(join(directory, "package.json"), '{"private":true}\n');
    return await runCommand("npx", args, env, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Preflight that prints warnings (for example unreadable relays) and returns failures. */
async function checkTargetsWithWarnings(
  targets: Parameters<typeof checkTargetsDetailed>[0],
): Promise<string[]> {
  const { failures, warnings } = await checkTargetsDetailed(targets);
  for (const warning of warnings) console.error(`Warning: ${warning}`);
  return failures;
}

/** Split networks into those that passed preflight and those that failed. */
export function splitPreflight(
  networks: readonly Network[],
  failures: readonly string[],
): { ready: Network[]; failed: Network[] } {
  const failed = networks.filter((network) =>
    failures.some((line) => line.startsWith(`${network}:`)),
  );
  return {
    ready: networks.filter((network) => !failed.includes(network)),
    failed,
  };
}

const TUMBLR_REFRESH_HELPER = join(
  RESOURCE_DIR,
  "..",
  "..",
  "refresh-token",
  "scripts",
  "refresh-token.ts",
);

/**
 * Tumblr access tokens last about 40 minutes. When the stored token is
 * expired or expires within 15 minutes, refresh it with the
 * refresh-token helper before publishing. The helper also stores the
 * new refresh token, because Tumblr returns "a new OAuth2 access token and
 * refresh token" and does not say whether the old refresh token stays valid.
 */
export async function refreshTumblrToken(
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
  dotenvPath: string,
  dryRun: boolean,
  run: typeof runCommand = runCommand,
  helper = TUMBLR_REFRESH_HELPER,
): Promise<{ refreshed: boolean; message?: string; failure?: string }> {
  const value = (key: string) =>
    dotenvValues[configuredEnvName(config, "tumblr", key)];
  const expiry = expiryState("tumblr", value("access_token_expires_at"));
  if (expiry.state !== "expired" && expiry.state !== "expiring")
    return { refreshed: false };
  const missing = ["refresh_token", "consumer_key", "consumer_secret"]
    .filter((key) => !value(key))
    .map((key) => configuredEnvName(config, "tumblr", key));
  if (missing.length > 0)
    return {
      refreshed: false,
      failure: `The access token ${expiry.state === "expired" ? "expired" : "expires soon"}, and it cannot be refreshed without ${missing.join(", ")}. Run the refresh-token --network tumblr browser flow.`,
    };
  if (dryRun)
    return {
      refreshed: false,
      message:
        "Dry run: a real run refreshes the access token first with refresh-token --network tumblr --refresh-existing --write-env.",
    };
  if (!existsSync(helper))
    return {
      refreshed: false,
      failure:
        "The access token needs a refresh, but the refresh-token skill is not installed. Run refresh-token --network tumblr --refresh-existing --write-env.",
    };
  const result = await run(
    "node",
    [
      helper,
      "--network",
      "tumblr",
      "--refresh-existing",
      "--write-env",
      "--dotenv",
      resolve(expandHomePath(dotenvPath)),
      ...(config.sources.explicitConfigPath
        ? ["--config", config.sources.explicitConfigPath]
        : []),
    ],
    process.env,
  ).catch((error: unknown) => ({
    exitCode: 1,
    stdout: "",
    stderr: error instanceof Error ? error.message : String(error),
  }));
  if (result.exitCode !== 0)
    return {
      refreshed: false,
      failure: /HTTP 40[01]|invalid_grant|expired/iu.test(result.stderr)
        ? "The refresh token was rejected. Run the refresh-token --network tumblr browser flow."
        : /group\/other|0600|permission/iu.test(result.stderr)
          ? "The dotenv file is readable by other users, so the refreshed token was not stored. Make it private (chmod 600), then run again."
          : "The access token refresh failed. Run refresh-token --network tumblr --refresh-existing --write-env to see the cause.",
    };
  return {
    refreshed: true,
    message: `Refreshed the access token and stored it in ${resolve(expandHomePath(dotenvPath))}.`,
  };
}

/**
 * Use a temporary npm cache when the configured one is not writable, so
 * that npx can start Crosspost (a read-only cache gives EROFS). The cache is
 * a new private directory (mkdtemp, mode 0700) for this run only: a fixed
 * shared path could be prepared by another user with poisoned packages.
 */
export async function ensureWritableNpmCache(
  env: NodeJS.ProcessEnv,
  check: typeof checkNpmCache = checkNpmCache,
): Promise<{ note: string; cleanup: () => Promise<void> } | undefined> {
  if (env.npm_config_cache || env.NPM_CONFIG_CACHE) return undefined;
  if ((await check(env)).ok) return undefined;
  const fallback = await mkdtemp(join(tmpdir(), "posthaste-npm-cache-"));
  env.npm_config_cache = fallback;
  return {
    note: `The npm cache is not writable; using the private temporary cache ${fallback} for this run. Set npm_config_cache to a writable directory that only you can write to.`,
    cleanup: () => rm(fallback, { recursive: true, force: true }),
  };
}

/**
 * Crosspost builds the Mastodon URL from the status URI, which can hold a
 * numeric account ID. Read the status and use its canonical `url` instead.
 */
export async function canonicalMastodonUrl(
  reported: string,
  credentials: Record<string, string>,
  request: typeof fetch = fetch,
): Promise<{ url?: string; id?: string }> {
  const id = /\/(\d+)\/?$/u.exec(new URL(reported).pathname)?.[1];
  if (!id || !credentials.host) return {};
  try {
    const response = await request(
      `https://${credentials.host}/api/v1/statuses/${id}`,
      {
        headers: credentials.access_token
          ? { Authorization: `Bearer ${credentials.access_token}` }
          : {},
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) return { id };
    const status = (await response.json()) as { url?: unknown; id?: unknown };
    const url =
      typeof status.url === "string" && status.url.startsWith("https://")
        ? status.url
        : undefined;
    return { url, id: typeof status.id === "string" ? status.id : id };
  } catch {
    return { id };
  }
}

/**
 * Crosspost reports a Bluesky URL with the configured login identifier, which
 * can be an e-mail address. Read the account from a session: the AT URI needs
 * its DID, and the URL its current handle. Without a session, an address with
 * an e-mail is dropped, because the log can be public.
 */
export async function blueskyPostAddress(
  reported: string,
  credentials: Record<string, string>,
  request: typeof fetch = fetch,
): Promise<{ url?: string; id?: string }> {
  const [, profile, key] =
    /\/profile\/([^/]+)\/post\/([^/?#]+)/u.exec(reported) ?? [];
  if (!profile || !key) return {};
  const fallback = /@|%40/iu.test(profile) ? {} : { url: reported };
  if (!credentials.host) return fallback;
  try {
    const response = await request(
      `https://${credentials.host}/xrpc/com.atproto.server.createSession`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: credentials.identifier,
          password: credentials.password,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) return fallback;
    const { did, handle } = (await response.json()) as {
      did?: unknown;
      handle?: unknown;
    };
    if (typeof did !== "string" || !did.startsWith("did:")) return fallback;
    // Bluesky uses handle.invalid when the domain of a handle does not verify.
    const name =
      typeof handle === "string" &&
      /^[a-z0-9.-]+$/iu.test(handle) &&
      handle !== "handle.invalid"
        ? handle
        : did;
    return {
      url: `https://bsky.app/profile/${name}/post/${key}`,
      id: `at://${did}/app.bsky.feed.post/${key}`,
    };
  } catch {
    return fallback;
  }
}

/**
 * The post URL in Crosspost output. Crosspost reports a Nostr post as
 * `nostr:note1...`, not as an http URL.
 */
export function extractPostUrl(
  network: string,
  output: string,
): string | undefined {
  if (network === "nostr") {
    const note = output.match(/nostr:note1[0-9a-z]+/u)?.[0];
    if (note) return note;
  }
  return output.match(/https?:\/\/[^\s"'<>]+/u)?.[0];
}

function httpUrl(value: string | undefined): string | undefined {
  return value && /^https?:\/\//u.test(value) ? value : undefined;
}

/**
 * The log fields for a published post. A value that is not known is left out.
 * Crosspost puts the URN that LinkedIn returned unchanged into the URL.
 * Nostr has no http URL: the event ID in the reported `nostr:note1...` address
 * is the remote ID, and the address itself is kept for the read-back.
 */
export function publicationDetails(
  network: string,
  result: {
    url?: string;
    id?: string;
    commentUrl?: string;
    commentId?: string;
  },
): { publication: Publication; extension?: { uri: string } } {
  const url = httpUrl(result.url);
  const note = /^nostr:(note1[0-9a-z]+)$/u.exec(result.url ?? "")?.[1];
  const decoded = note ? decodeBech32(note) : undefined;
  const remoteId =
    result.id ??
    (decoded?.prefix === "note" && decoded.bytes.length === 32
      ? Buffer.from(decoded.bytes).toString("hex")
      : network === "linkedin"
        ? /\/(urn:li:[a-z]+:\d+)/iu.exec(url ?? "")?.[1]
        : undefined);
  const commentUrl = httpUrl(result.commentUrl);
  return {
    publication: {
      network,
      ...(url ? { url } : {}),
      ...(remoteId ? { remoteId } : {}),
      ...(commentUrl || result.commentId
        ? {
            parts: [
              {
                role: "comment" as const,
                ...(commentUrl ? { url: commentUrl } : {}),
                ...(result.commentId ? { remoteId: result.commentId } : {}),
              },
            ],
          }
        : {}),
    },
    ...(note ? { extension: { uri: `nostr:${note}` } } : {}),
  };
}

/** Append an event for one attempted network, unless logging is off. */
async function recordAttempt(
  config: CliConfig,
  runId: string,
  prepared: PreparedMessage,
  details: Pick<
    EventInput,
    "publication" | "extension" | "failure" | "messagePublished"
  >,
): Promise<void> {
  if (config.noLog || !config.sourceUrl) {
    return;
  }

  await recordEvent(
    resolve(expandHomePath(config.logPath)),
    publicationEvent({
      sourceUrl: config.sourceUrl,
      ...(config.canonicalUrl ? { canonicalUrl: config.canonicalUrl } : {}),
      runId,
      message: prepared.message,
      ...details,
    }),
    config.hooks,
  );
}

function commandForNetwork(
  prepared: PreparedMessage,
  config: CliConfig,
): string[] {
  const networkConfig = SUPPORTED_NETWORKS[prepared.network];

  if (networkConfig.transport !== "crosspost" || !networkConfig.flag) {
    throw new Error(`${prepared.network} is not a Crosspost network.`);
  }

  const args = [
    "--yes",
    // With --package, npx does not look for a local program of that name.
    `--package=${CROSSPOST_PACKAGE}`,
    "--",
    "crosspost",
    networkConfig.flag,
    "--file",
    prepared.filePath,
  ];

  const networkImage = config.networkImages[prepared.network];

  if (SUPPORTED_NETWORKS[prepared.network].supportsImages) {
    if (networkImage) {
      args.push("--image", resolve(expandHomePath(networkImage)));
      args.push("--image-alt", config.imageAlt ?? "");
    } else if (config.image) {
      args.push("--image", resolve(expandHomePath(config.image)));
      args.push("--image-alt", config.imageAlt ?? "");
    } else if (config.imageUrl) {
      args.push("--image-url", config.imageUrl);
      args.push("--image-alt", config.imageAlt ?? "");
    }
  }

  return args;
}

interface DirectScriptResult {
  url?: string;
  postUrl?: string;
  commentUrl?: string;
  commentId?: string;
  commentError?: string;
  approvalError?: string;
  postType?: string;
  id?: string;
  dryRun?: boolean;
}

/** Repeat "Warning:" lines from a successful helper run. */
function relayWarnings(network: Network, stderr: string): void {
  for (const line of stderr.split("\n"))
    if (line.startsWith("Warning: "))
      console.error(`${network}: ${line.trim()}`);
}

function directScriptPath(network: Network): string {
  const script = SUPPORTED_NETWORKS[network].directScript;

  if (!script) {
    throw new Error(`${network} does not have a direct API script.`);
  }

  return join(RESOURCE_DIR, script);
}

function addOptionalArg(
  args: string[],
  flag: string,
  value: string | undefined,
): void {
  if (value) {
    args.push(flag, value);
  }
}

function commandForDirectNetwork(
  prepared: PreparedMessage,
  config: CliConfig,
  effectiveDotenvPath: string,
  localImagePath?: string,
): string[] {
  const args = [
    directScriptPath(prepared.network),
    "--message-file",
    prepared.filePath,
    "--dotenv",
    resolve(expandHomePath(effectiveDotenvPath)),
  ];

  // The direct scripts load the Posthaste config themselves; give them the
  // same explicit file.
  if (config.configPath !== undefined) {
    args.push("--config", resolve(expandHomePath(config.configPath)));
  }

  if (config.dryRun) {
    args.push("--dry-run");
  }

  switch (prepared.network) {
    case "reddit":
      addOptionalArg(args, "--title", config.title);
      addOptionalArg(args, "--source-url", config.sourceUrl);
      addOptionalArg(args, "--canonical-url", config.canonicalUrl);
      addOptionalArg(args, "--reddit-link-url", config.redditLinkUrl);

      if (config.redditPostType) {
        args.push("--reddit-post-type", config.redditPostType);
      }

      if (config.redditNoComment) {
        args.push("--reddit-no-comment");
      }
      break;

    case "threads": {
      addOptionalArg(
        args,
        "--link-attachment",
        config.canonicalUrl ?? config.sourceUrl,
      );
      const imageUrl = threadsImageUrl(config);
      if (imageUrl) {
        args.push("--image-url", imageUrl);
        addOptionalArg(args, "--image-alt", config.imageAlt);
      }
      break;
    }

    case "facebook":
      addOptionalArg(
        args,
        "--source-url",
        config.canonicalUrl ?? config.sourceUrl,
      );
      if (localImagePath) addOptionalArg(args, "--image", localImagePath);
      else if (!config.networkImages.facebook)
        addOptionalArg(args, "--image-url", config.imageUrl);
      if (localImagePath || config.imageUrl)
        addOptionalArg(args, "--image-alt", config.imageAlt);
      break;

    case "instagram":
      addOptionalArg(
        args,
        "--image-url",
        config.instagramImageUrl ?? config.imageUrl,
      );
      addOptionalArg(
        args,
        "--image",
        config.networkImages.instagram ?? config.image,
      );
      addOptionalArg(args, "--image-alt", config.imageAlt);
      break;

    case "tumblr":
    case "discord":
      if (localImagePath) {
        addOptionalArg(args, "--image", localImagePath);
        addOptionalArg(args, "--image-alt", config.imageAlt);
      }
      break;

    default:
      throw new Error(`${prepared.network} is not a direct API network.`);
  }

  return args;
}

/** Threads needs a public URL; a local file alone gives a text post. */
function threadsImageUrl(config: CliConfig): string | undefined {
  return config.threadsImageUrl ?? config.imageUrl;
}

function parseDirectScriptResult(output: string): DirectScriptResult {
  const jsonLine = output
    .split("\n")
    .map((line) => line.trim())
    .reverse()
    .find((line) => line.startsWith("{") && line.endsWith("}"));

  if (!jsonLine) {
    throw new Error(
      "Direct API script returned a non-JSON response. Run --check.",
    );
  }

  try {
    return JSON.parse(jsonLine) as DirectScriptResult;
  } catch (cause) {
    throw new Error(
      "Direct API script returned a non-JSON response. Run --check.",
      { cause },
    );
  }
}

function directResultUrl(result: DirectScriptResult): string {
  const primary = result.url ?? result.postUrl ?? result.id ?? "unknown";

  if (result.commentUrl) {
    return `${primary} (comment: ${result.commentUrl})`;
  }

  return primary;
}

async function runReadiness(
  cliConfig: CliConfig,
  config: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
  credentials: (network: Network) => Record<string, string>,
  trustProblems: (network: Network) => string[],
): Promise<void> {
  const project = projectSetup(config);

  if (project.problems.length > 0) {
    console.log(
      JSON.stringify(
        {
          summary: {
            ready: [],
            needsSetup: [],
            needsReauth: [],
            checkFailed: [],
            disabled: [],
            allReady: false,
            projectNeedsSetup: true,
          },
          project,
          networks: [],
          onlineChecks: "skipped",
          warnings: config.warnings,
        },
        null,
        2,
      ),
    );
    process.exitCode = 3;
    return;
  }

  const networks = selectReadinessNetworks(cliConfig, config, dotenvValues);
  const offline = networks.map((network) => {
    const values = credentials(network);
    const formatErrors = Object.entries(values)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => ({
        name: configuredEnvName(config, network, key),
        error: credentialRule(network, key, value).error,
      }))
      .filter((entry) => entry.error)
      .map((entry) => `${entry.name}: ${entry.error}`);
    formatErrors.push(...trustProblems(network));

    return {
      network,
      enabled: config.networks[network]?.enabled !== false,
      missingEnv: bestMissingEnv(config, network, dotenvValues),
      presentEnv: [
        ...new Set(envRequirementGroups(config, network).flat()),
      ].filter((name) => Boolean(getEnvValue(name, dotenvValues))),
      formatErrors,
      expiry: expiryState(network, values.access_token_expires_at),
      canRefreshWithoutBrowser: Boolean(values.refresh_token),
    };
  });
  const onlineCandidates = offline.filter(
    (entry) =>
      entry.enabled &&
      entry.missingEnv.length === 0 &&
      entry.formatErrors.length === 0 &&
      entry.expiry.state !== "expired",
  );
  const onlineFailures = new Map<string, string>();
  const onlineWarnings = new Map<string, string[]>();

  if (!cliConfig.offline && onlineCandidates.length > 0) {
    const { failures, warnings } = await checkTargetsDetailed(
      onlineCandidates.map(({ network }) => ({
        network,
        credentials: credentials(network),
      })),
    );
    for (const warning of warnings) {
      const separator = warning.indexOf(": ");
      const network = warning.slice(0, separator);
      onlineWarnings.set(network, [
        ...(onlineWarnings.get(network) ?? []),
        warning.slice(separator + 2),
      ]);
    }
    for (const failure of failures) {
      const separator = failure.indexOf(": ");
      onlineFailures.set(
        failure.slice(0, separator),
        failure.slice(separator + 2),
      );
    }
  }

  const results: NetworkReadiness[] = offline.map((entry) =>
    classifyNetwork({
      ...entry,
      onlineFailure: onlineFailures.get(entry.network),
      onlineWarnings: onlineWarnings.get(entry.network),
      onlinePassed:
        !cliConfig.offline &&
        onlineCandidates.some(({ network }) => network === entry.network) &&
        !onlineFailures.has(entry.network),
    }),
  );
  const workspace = await inspectWorkspace({
    configuredPath: config.workspace.path,
    commitAllowed: config.workspace.commit,
  });
  const localChecks: LocalCheck[] = [
    {
      name: "workspace",
      ok: workspace.problems.length === 0,
      detail:
        workspace.problems.join(" ") ||
        `Workspace ${workspace.configuredPath} exists and Git state is ${workspace.git}.`,
    },
  ];

  if (
    networks.some(
      (network) => SUPPORTED_NETWORKS[network].transport === "crosspost",
    )
  ) {
    localChecks.push(await checkNpmCache());
  }

  const summary = summariseReadiness(results, localChecks);

  console.log(
    JSON.stringify(
      {
        summary,
        networks: results,
        localChecks,
        workspace,
        onlineChecks: cliConfig.offline ? "skipped" : "attempted",
        project,
        projectConfigPresent: project.configured,
        explicitConfigPath: config.sources.explicitConfigPath,
        warnings: config.warnings,
      },
      null,
      2,
    ),
  );

  if (!summary.allReady) {
    process.exitCode = 3;
  }
}

/**
 * Read back the latest logged post per network for the article. It never
 * publishes, retries, or removes a record. Exit code 3 when a post is
 * ambiguous or could not be read back.
 */
async function runVerify(
  cliConfig: CliConfig,
  config: ResolvedPosthasteConfig,
  credentials: (network: Network) => Record<string, string>,
): Promise<void> {
  const logPath = resolve(expandHomePath(config.paths.postedLog));
  const articleUrls = [cliConfig.sourceUrl, cliConfig.canonicalUrl].filter(
    (url): url is string => Boolean(url),
  );
  const posts = latestPosts(
    await readLog(logPath),
    articleUrls,
    cliConfig.targetNetworks.length > 0 ? cliConfig.targetNetworks : undefined,
  );
  const results = await Promise.all(
    posts.map(({ network, record }) =>
      verifyPost(network, {
        record,
        articleUrls,
        credentials: isNetwork(network) ? credentials(network) : {},
        request: fetch,
      }),
    ),
  );

  if (cliConfig.recordVerification && results.length > 0)
    await appendRecord(
      logPath,
      verificationRecord(
        cliConfig.sourceUrl as string,
        cliConfig.canonicalUrl,
        results,
      ),
    );

  const count = (status: string) =>
    results.filter((result) => result.status === status).length;
  console.log(
    JSON.stringify(
      {
        summary: {
          verified: count("verified"),
          submitted: count("submitted"),
          ambiguous: count("ambiguous"),
          unverified: count("unverified"),
        },
        results,
        recorded: cliConfig.recordVerification && results.length > 0,
        logPath,
      },
      null,
      2,
    ),
  );

  if (count("ambiguous") + count("unverified") > 0) process.exitCode = 3;
}

/**
 * The image a network receives, as the publish path chooses it. Instagram
 * gets the local file (its adapter checks that the public URL has the same
 * bytes); Threads gets only a public URL.
 */
function approvalImageSource(
  config: CliConfig,
  network: Network,
): Omit<ImageContent, "data"> | undefined {
  if (!SUPPORTED_NETWORKS[network].supportsImages) return undefined;
  if (network === "threads") {
    const url = threadsImageUrl(config);
    return url ? { source: "url", location: url } : undefined;
  }
  const file =
    network === "instagram"
      ? (config.networkImages.instagram ?? config.image)
      : (config.networkImages[network] ?? config.image);
  if (file) return { source: "file", location: file };
  const url =
    network === "instagram"
      ? (config.instagramImageUrl ?? config.imageUrl)
      : config.imageUrl;
  return url ? { source: "url", location: url } : undefined;
}

/** Read image bytes once per file or URL. A URL is not downloaded in a dry run. */
async function readApprovalImage(
  source: Omit<ImageContent, "data">,
  cache: Map<string, Uint8Array>,
  dryRun: boolean,
): Promise<Uint8Array | undefined> {
  const key = `${source.source}:${source.location}`;
  const cached = cache.get(key);
  if (cached) return cached;
  let data: Uint8Array;
  if (source.source === "file") {
    data = await readFile(resolve(expandHomePath(source.location)));
  } else {
    if (dryRun) return undefined;
    const downloaded = await downloadImageUrl(source.location);
    try {
      data = await readFile(downloaded.path);
    } finally {
      await downloaded.cleanup();
    }
  }
  cache.set(key, data);
  return data;
}

function displayPath(prepared: PreparedMessage): string | undefined {
  // A temporary file holds an inline --message and means nothing later.
  return prepared.cleanup
    ? undefined
    : relative(process.cwd(), prepared.filePath);
}

async function runRecordApproval(
  config: CliConfig,
  resolvedConfig: ResolvedPosthasteConfig,
  dotenvValues: Record<string, string>,
): Promise<void> {
  const manifestPath = resolve(expandHomePath(config.recordApproval ?? ""));
  const canonicalUrl = config.canonicalUrl ?? config.sourceUrl ?? "";
  const networks = selectNetworks(config, resolvedConfig, dotenvValues);
  if (networks.length === 0) {
    throw new Error(
      "No networks selected. Pass --to with the networks the user approved.",
    );
  }
  // Drafts can be approved for networks that still need setup, so only
  // disabled networks are refused here, not missing credentials.
  const disabled = networks.filter(
    (network) => resolvedConfig.networks[network]?.enabled === false,
  );
  if (disabled.length > 0) {
    throw new Error(
      `Requested network is disabled by Posthaste config: ${disabled.join(", ")}`,
    );
  }
  await validateImage(config);
  const prepared = await prepareMessages(config, networks);
  try {
    validateMessageLengths(prepared);
    const cache = new Map<string, Uint8Array>();
    const content: Record<string, NetworkContent> = {};
    for (const message of prepared) {
      const source = approvalImageSource(config, message.network);
      const data = source
        ? await readApprovalImage(source, cache, false)
        : undefined;
      const file = displayPath(message);
      content[message.network] = {
        ...(file ? { file } : {}),
        text: message.message,
        ...(source && data ? { image: { ...source, data } } : {}),
      };
    }
    const manifest = buildApprovalManifest({
      canonicalUrl,
      content,
      imageAlt: config.imageAlt,
    });
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    const withImage = Object.keys(manifest.images);
    console.log(
      `Recorded the approval for ${networks.join(", ")} in ${relative(process.cwd(), manifestPath)}${
        withImage.length > 0 ? ` (with image: ${withImage.join(", ")})` : ""
      }. Nothing was published.`,
    );
  } finally {
    await Promise.all(prepared.map((message) => message.cleanup?.()));
  }
}

/**
 * Load the approval manifest, check that it is for this article, and set the
 * run's networks: the approved networks, or the requested subset of them.
 */
async function loadApproval(config: CliConfig): Promise<ApprovalManifest> {
  const manifestPath = resolve(expandHomePath(config.approval ?? ""));
  const content = await readOptionalFile(manifestPath);
  if (content === undefined) {
    throw new Error(
      `Approval manifest not found: ${config.approval}. Nothing was published.`,
    );
  }
  const approval = parseApprovalManifest(content, config.approval ?? "");
  const article = config.canonicalUrl ?? config.sourceUrl ?? "";
  if (!sameArticle(approval.canonicalUrl, article)) {
    throw new Error(
      `The approval is for ${approval.canonicalUrl}, not for ${article}. Nothing was published.`,
    );
  }
  const unknown = approval.networks.filter((network) => !isNetwork(network));
  if (unknown.length > 0) {
    throw new Error(
      `The approval names unsupported networks: ${unknown.join(", ")}. Nothing was published.`,
    );
  }
  const { networks, notApproved } = approvedRunNetworks(
    approval,
    config.targetNetworks,
  );
  if (notApproved.length > 0) {
    throw new Error(
      `No approved draft for: ${notApproved.join(", ")}. Nothing was published. Approved networks: ${approval.networks.join(", ")}. Show the drafts for the other networks to the user and record the approval again after they approve them.`,
    );
  }
  config.targetNetworks = networks.filter(isNetwork);
  return approval;
}

/**
 * Compare the exact text and image each network will receive with the
 * approval. Any difference stops the run before the first network.
 */
async function assertApprovalUnchanged(
  approval: ApprovalManifest,
  config: CliConfig,
  prepared: PreparedMessage[],
  downloadedImageUrlPath: string | undefined,
): Promise<void> {
  const cache = new Map<string, Uint8Array>();
  if (config.imageUrl && downloadedImageUrlPath) {
    cache.set(`url:${config.imageUrl}`, await readFile(downloadedImageUrlPath));
  }
  const current: Parameters<typeof compareWithApproval>[1] = {};
  for (const message of prepared) {
    const source = approvalImageSource(config, message.network);
    let imageSha256: string | null | undefined = null;
    if (source) {
      const data = await readApprovalImage(source, cache, config.dryRun);
      imageSha256 = data ? sha256Hex(data) : undefined;
    }
    const file = displayPath(message);
    current[message.network] = {
      ...(file ? { file } : {}),
      text: message.message,
      imageSha256,
    };
  }
  const { problems, unchecked } = compareWithApproval(
    approval,
    current,
    config.imageAlt,
  );
  if (unchecked.length > 0) {
    console.error(
      `Dry run: the image URL for ${unchecked.join(", ")} was not downloaded, so it was not compared with the approval.`,
    );
  }
  if (problems.length > 0) {
    throw new Error(
      `The post differs from the approved version. Nothing was published.\n${problems
        .map((problem) => `- ${problem}`)
        .join(
          "\n",
        )}\nShow the user the current version. Record the approval again only after the user approves it.`,
    );
  }
  console.log(
    `Approval checked: text${Object.keys(approval.images).length > 0 ? ", images, and alt text" : ""} unchanged for ${prepared.map((message) => message.network).join(", ")}.`,
  );
}

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));
  const resolvedConfig = await resolveRuntimeConfig(config);
  if (config.selection.length > 0) {
    config.targetNetworks =
      resolvedConfig.posting.defaultNetworks.filter(isNetwork);
  }
  const effectiveDotenvPath = resolvedConfig.paths.dotenv;
  const dotenvOptions = dotenvOptionsFor(resolvedConfig);
  const layers = await readDotenvWithSources(
    effectiveDotenvPath,
    dotenvOptions,
  );
  const dotenvValues = layers.values;
  const trustProblems = (network: Network): string[] =>
    credentialTrustProblems(
      resolvedConfig,
      network,
      DEFAULT_NETWORK_ENV[network],
      layers,
    );
  const configuredValues = (network: Network): Record<string, string> =>
    Object.fromEntries(
      Object.keys(DEFAULT_NETWORK_ENV[network]).map((key) => [
        key,
        dotenvValues[configuredEnvName(resolvedConfig, network, key)] ?? "",
      ]),
    );
  // Requests use these: a network with a trust problem gets no credentials.
  const credentials = (network: Network): Record<string, string> =>
    trustProblems(network).length > 0 ? {} : configuredValues(network);

  if (config.ready) {
    await runReadiness(
      config,
      resolvedConfig,
      dotenvValues,
      credentials,
      trustProblems,
    );
    return;
  }

  if (!config.info) {
    assertProjectSetup(
      resolvedConfig,
      config.verify ? "read back published posts" : "publish or check posts",
    );
  }

  if (config.verify) {
    await runVerify(config, resolvedConfig, credentials);
    return;
  }

  if (config.recordApproval) {
    await runRecordApproval(config, resolvedConfig, dotenvValues);
    return;
  }

  const approval = config.approval ? await loadApproval(config) : undefined;

  const selected = selectNetworks(config, resolvedConfig, dotenvValues);
  const diagnostics: string[] = [];
  for (const network of selected) {
    diagnostics.push(...trustProblems(network));
    const names = [
      ...new Set(envRequirementGroups(resolvedConfig, network).flat()),
    ];
    const overridden = names.filter(
      (name) =>
        layers.projectOverrides.includes(name) &&
        layers.sources[name]?.startsWith("project:"),
    );
    if (
      overridden.length > 0 &&
      overridden.length < names.filter((name) => dotenvValues[name]).length
    )
      console.error(
        `Warning: ${network}: project .env overrides only some credential keys; check account consistency (${overridden.join(", ")}).`,
      );
    for (const [key, value] of Object.entries(configuredValues(network))) {
      if (!value) continue;
      const name = configuredEnvName(resolvedConfig, network, key);
      const rule = credentialRule(network, key, value);
      const message = `${name} (${layers.sources[name] ?? "missing"}): ${rule.error ?? rule.warning}`;
      if (rule.error) diagnostics.push(message);
      if (rule.warning) console.error(`Warning: ${message}`);
    }
  }

  if (config.info) {
    const credentialSources = Object.fromEntries(
      selected.map((network) => [
        network,
        Object.fromEntries(
          [
            ...new Set(envRequirementGroups(resolvedConfig, network).flat()),
          ].map((name) => [name, layers.sources[name] ?? "missing"]),
        ),
      ]),
    );
    await printInfo(
      config,
      resolvedConfig,
      dotenvValues,
      credentialSources,
      diagnostics,
    );
    return;
  }

  const selectedNetworks = selectNetworks(config, resolvedConfig, dotenvValues);

  if (selectedNetworks.length === 0) {
    throw new Error(
      `No supported networks are configured. Add env vars for one of: ${Object.keys(SUPPORTED_NETWORKS).join(", ")}.`,
    );
  }

  try {
    validateNetworkConfiguration(
      resolvedConfig,
      selectedNetworks,
      dotenvValues,
    );
  } catch (error) {
    diagnostics.unshift(
      error instanceof Error ? error.message : "Network configuration invalid.",
    );
  }
  if (diagnostics.length > 0)
    throw new Error(
      `Credential validation failed. Nothing published; online checks not attempted: ${selectedNetworks.join(", ")}\n${diagnostics.join("\n")}`,
    );
  if (config.check) {
    const { failures, warnings } = await checkTargetsDetailed(
      selectedNetworks.map((network) => ({
        network,
        credentials: credentials(network),
      })),
    );
    for (const warning of warnings) console.error(`Warning: ${warning}`);
    if (failures.length)
      throw new Error(
        `Preflight failed. Nothing published.\n${failures.join("\n")}`,
      );
    console.log(
      `Preflight passed: ${selectedNetworks.join(", ")}. Nothing published.`,
    );
    return;
  }
  await validateImage(config);

  const logPath = resolve(expandHomePath(resolvedConfig.paths.postedLog));
  config.logPath = resolvedConfig.paths.postedLog;
  config.hooks = resolvedConfig.hooks;
  warnIgnoredHooks(resolvedConfig.warnings);
  const records = await readLog(logPath);
  const loggedNetworks = config.force
    ? []
    : alreadyPostedNetworks(
        records,
        config.canonicalUrl ?? config.sourceUrl,
        selectedNetworks,
      );
  let networksToPost = selectedNetworks.filter(
    (network) => !loggedNetworks.includes(network),
  );

  if (approval) {
    const pending = pendingNetworks(
      approval,
      selectedNetworks,
      alreadyPostedNetworks(
        records,
        config.canonicalUrl ?? config.sourceUrl,
        approval.networks.filter(isNetwork),
      ),
    );
    if (pending.length > 0) {
      console.log(
        `Approved but not in this run (pending): ${pending.join(", ")}`,
      );
    }
  }

  if (networksToPost.length === 0) {
    console.log(
      `Already posted to all requested networks: ${selectedNetworks.join(", ")}`,
    );
    return;
  }

  if (networksToPost.includes("facebook")) {
    await validateFacebookImage({
      image: config.networkImages.facebook ?? config.image,
      imageUrl: config.networkImages.facebook ? undefined : config.imageUrl,
      imageAlt: config.imageAlt,
    });
  }
  if (networksToPost.includes("instagram")) {
    await validateInstagramImage(
      {
        image: config.networkImages.instagram ?? config.image,
        imageUrl: config.instagramImageUrl ?? config.imageUrl,
        imageAlt: config.imageAlt,
      },
      config.dryRun,
    );
  }

  if (networksToPost.includes("threads")) {
    await validateThreadsImage(
      {
        image: config.networkImages.threads ?? config.image,
        imageUrl: threadsImageUrl(config),
        imageAlt: config.imageAlt,
      },
      config.dryRun,
    );
  }

  const preflightFailures: string[] = [];

  if (networksToPost.includes("tumblr")) {
    const refresh = await refreshTumblrToken(
      resolvedConfig,
      dotenvValues,
      effectiveDotenvPath,
      config.dryRun,
    );
    if (refresh.refreshed)
      Object.assign(
        dotenvValues,
        (await readDotenvWithSources(effectiveDotenvPath, dotenvOptions))
          .values,
      );
    if (refresh.message) console.error(`tumblr: ${refresh.message}`);
    if (refresh.failure) preflightFailures.push(`tumblr: ${refresh.failure}`);
  }

  if (!config.dryRun && networksToPost.length > 1) {
    preflightFailures.push(
      ...(await checkTargetsWithWarnings(
        networksToPost
          .filter(
            (network) =>
              !preflightFailures.some((line) => line.startsWith(`${network}:`)),
          )
          .map((network) => ({
            network,
            credentials: credentials(network),
          })),
      )),
    );
  }

  if (preflightFailures.length > 0) {
    const { ready, failed } = splitPreflight(networksToPost, preflightFailures);
    if (!config.skipUnready || ready.length === 0)
      throw new Error(
        `Preflight failed. Nothing published to: ${networksToPost.join(", ")}\n${preflightFailures.join("\n")}${
          ready.length > 0
            ? `\nReady: ${ready.join(", ")}. After the user agrees, rerun with --skip-unready to publish only to the ready networks.`
            : ""
        }`,
      );
    console.error(
      `Skipping networks that failed preflight: ${failed.join(", ")}\n${preflightFailures.join("\n")}`,
    );
    networksToPost = ready;
  }

  const preparedMessages = await prepareMessages(config, networksToPost);
  validateMessageLengths(preparedMessages);

  if (!config.title && networksToPost.includes("reddit")) {
    config.title = await resolveRedditTitleFromSidecar(config);
  }

  const { env, renamed } = crosspostEnvironment(
    resolvedConfig,
    networksToPost,
    dotenvValues,
  );
  let npmCacheCleanup: (() => Promise<void>) | undefined;
  if (
    !config.dryRun &&
    networksToPost.some(
      (network) => SUPPORTED_NETWORKS[network].transport === "crosspost",
    )
  ) {
    const npmCache = await ensureWritableNpmCache(env);
    if (npmCache) {
      console.error(npmCache.note);
      npmCacheCleanup = npmCache.cleanup;
    }
  }
  const runId = uuidv7();
  const published: string[] = [];
  const failures: string[] = [];
  const attempted: Network[] = [];
  let localImagePath = config.image
    ? resolve(expandHomePath(config.image))
    : undefined;
  let imageCleanup: (() => Promise<void>) | undefined;

  try {
    // Download before any publish so a bad --image-url publishes nothing.
    const imageNetworks = networksToPost.filter(
      (network) =>
        SUPPORTED_NETWORKS[network].supportsImages &&
        !config.networkImages[network],
    );

    if (config.imageUrl && imageNetworks.length > 0) {
      if (config.dryRun) {
        localImagePath = `<download of ${config.imageUrl}>`;
      } else {
        const downloaded = await downloadImageUrl(config.imageUrl);
        localImagePath = downloaded.path;
        imageCleanup = downloaded.cleanup;
        const crosspostImageNetworks = imageNetworks.filter(
          (network) => SUPPORTED_NETWORKS[network].transport === "crosspost",
        );

        if (
          crosspostImageNetworks.length > 0 &&
          !CROSSPOST_IMAGE_FORMATS.has(downloaded.extension)
        ) {
          throw new Error(
            `--image-url is a ${downloaded.extension.slice(1).toUpperCase()} image. Crosspost accepts only PNG, JPEG, and GIF, so nothing was published to: ${networksToPost.join(", ")}. Use --image with a converted file, or remove ${crosspostImageNetworks.join(", ")}.`,
          );
        }
      }
    }

    const imageFor = (network: string): string | undefined => {
      // Threads attaches only a public URL, checked by validateThreadsImage.
      if (network === "threads") return undefined;
      const override = config.networkImages[network as Network];
      if (override) return resolve(expandHomePath(override));
      // In a dry run, an --image-url is not downloaded and cannot be checked.
      if (config.dryRun && config.imageUrl) return undefined;
      return localImagePath;
    };

    await assertNetworkImagesFit(networksToPost, imageFor);

    if (approval) {
      await assertApprovalUnchanged(
        approval,
        config,
        preparedMessages,
        imageCleanup ? localImagePath : undefined,
      );
    }

    if (loggedNetworks.length > 0) {
      console.log(
        `Skipping already-posted networks: ${loggedNetworks.join(", ")}`,
      );
    }

    if (config.dryRun) {
      for (const [configuredName, crosspostName] of Object.entries(renamed)) {
        console.log(
          `Crosspost env mapping: ${configuredName} -> ${crosspostName}`,
        );
      }
    }

    for (const prepared of preparedMessages) {
      const networkConfig = SUPPORTED_NETWORKS[prepared.network];

      if (config.dryRun) {
        console.log(`Dry run for ${prepared.network}. No post was published.`);
        console.log(`Transport: ${networkConfig.transport}`);
        if (networkConfig.transport === "crosspost") {
          const args = commandForNetwork(prepared, config);
          console.log(
            `Command: npx ${args.map((arg) => JSON.stringify(arg)).join(" ")}`,
          );
        } else {
          const args = commandForDirectNetwork(
            prepared,
            config,
            effectiveDotenvPath,
            imageFor(prepared.network) ?? localImagePath,
          );
          console.log(
            `Command: node ${args.map((arg) => JSON.stringify(arg)).join(" ")}`,
          );
        }
        console.log(`Characters: ${[...prepared.message].length}`);
        console.log(
          `Dotenv file: ${resolve(expandHomePath(effectiveDotenvPath))}`,
        );
        continue;
      }

      attempted.push(prepared.network);
      let url: string;
      let postId: string | undefined;
      let direct: DirectScriptResult | undefined;

      // Networks are independent: report a failure and go on with the next one.
      try {
        if (networkConfig.transport === "crosspost") {
          const args = commandForNetwork(prepared, config);
          const result = await runNpx(args, env);
          const combinedOutput = [result.stdout, result.stderr]
            .filter(Boolean)
            .join("\n")
            .trim();

          if (result.exitCode !== 0) {
            throw new Error(
              `${prepared.network}: ${explainFailure(prepared.network, combinedOutput)}`,
              { cause: new Error(combinedOutput) },
            );
          }

          url = extractPostUrl(prepared.network, combinedOutput) ?? "unknown";
          if (prepared.network === "mastodon" && url !== "unknown") {
            const canonical = await canonicalMastodonUrl(
              url,
              credentials("mastodon"),
            );
            postId = canonical.id;
            if (canonical.url) url = canonical.url;
            else
              console.error(
                "mastodon: Warning: the status lookup failed; the recorded URL is the one Crosspost reported.",
              );
          }
          if (prepared.network === "bluesky" && url !== "unknown") {
            const address = await blueskyPostAddress(
              url,
              credentials("bluesky"),
            );
            postId = address.id;
            url = address.url ?? "unknown";
            if (!postId)
              console.error(
                "bluesky: Warning: the account lookup failed; the log entry has no post ID.",
              );
          }
        } else {
          const args = commandForDirectNetwork(
            prepared,
            config,
            effectiveDotenvPath,
            imageFor(prepared.network),
          );
          const result = await runCommand("node", args, process.env);
          const combinedOutput = [result.stdout, result.stderr]
            .filter(Boolean)
            .join("\n")
            .trim();

          if (result.exitCode !== 0) {
            throw new Error(
              `${prepared.network}: ${explainFailure(prepared.network, combinedOutput)}`,
              { cause: new Error(combinedOutput) },
            );
          }

          direct = parseDirectScriptResult(combinedOutput);
          url = directResultUrl(direct);
          postId = direct.id;
          relayWarnings(prepared.network, result.stderr);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(
          message.startsWith(`${prepared.network}: `)
            ? message
            : `${prepared.network}: ${explainFailure(prepared.network, error)}`,
        );
        console.error(failures.at(-1));
        try {
          await recordAttempt(config, runId, prepared, {
            publication: { network: prepared.network },
            failure: {
              // A fixed explanation. The terminal can show more detail, but
              // API and subprocess text must not reach the log.
              message: baseExplanation(prepared.network, error),
              code: failureCode(error),
            },
          });
        } catch {
          console.error(
            `${prepared.network}: Warning: the failure could not be written to the posted log.`,
          );
        }
        continue;
      }

      published.push(`${prepared.network}: ${url}`);
      try {
        await recordAttempt(config, runId, prepared, {
          ...publicationDetails(prepared.network, {
            url: direct ? (direct.url ?? direct.postUrl) : url,
            id: postId,
            commentUrl: direct?.commentUrl,
            commentId: direct?.commentId,
          }),
          // A Reddit link post shows the text only in its comment.
          messagePublished:
            direct?.postType !== "link" || Boolean(direct.commentUrl),
        });
      } catch {
        failures.push(
          `${prepared.network}: published, but the posted log could not be written. Add the post to the log before you run again, or it may be posted twice.`,
        );
      }
      if (direct?.approvalError)
        console.error(`${prepared.network}: Warning: ${direct.approvalError}`);
      if (direct?.commentError) {
        failures.push(`${prepared.network}: ${direct.commentError}`);
        console.error(failures.at(-1));
      }
    }
  } catch (error) {
    console.error(
      `Not attempted: ${networksToPost.filter((network) => !attempted.includes(network)).join(", ") || "none"}`,
    );
    console.error(
      `Published before failure: ${published.map((line) => line.split(":")[0]).join(", ") || "none"}`,
    );
    console.error(
      `Not published: ${networksToPost.filter((network) => !published.some((line) => line.startsWith(`${network}:`))).join(", ")}`,
    );
    throw error;
  } finally {
    await Promise.all(preparedMessages.map((prepared) => prepared.cleanup?.()));
    await imageCleanup?.();
    await npmCacheCleanup?.();
  }

  if (config.dryRun) {
    return;
  }

  if (published.length === 0) {
    console.log("No networks were published.");
  } else {
    console.log("Published:");

    for (const line of published) {
      console.log(`- ${line}`);
    }
  }

  if (failures.length > 0) {
    throw new Error(
      `Some networks failed. Check each account before you retry; the posted log skips the published networks on a rerun.\n${failures.join("\n")}`,
    );
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
}
