import { constants as fsConstants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

// Crosspost 1.1.0 added --image-url. Pin the major version so npx does not
// reuse an older cached release that rejects the option.
export const CROSSPOST_PACKAGE = "@humanwhocodes/crosspost@^1.1.0";

/** What a network needs before it can publish. */
export type ReadinessStatus =
  "ready" | "needs_setup" | "needs_reauth" | "check_failed" | "disabled";

export type ExpiryState = "none" | "valid" | "expiring" | "expired" | "invalid";

export interface ExpiryInfo {
  state: ExpiryState;
  expiresAt?: string;
}

export interface NetworkReadinessInput {
  network: string;
  enabled: boolean;
  /** Missing variable names of the most complete requirement group. */
  missingEnv: string[];
  /** Variable names that are set in any requirement group. */
  presentEnv: string[];
  /** Safe format errors, already prefixed with the variable name. */
  formatErrors: string[];
  expiry: ExpiryInfo;
  /** True when a stored refresh token allows a refresh without a browser. */
  canRefreshWithoutBrowser: boolean;
  /** Safe online check failure, when the check ran and failed. */
  onlineFailure?: string;
  /** True when the online check ran and passed. */
  onlinePassed?: boolean;
  /** Safe warnings from a passed online check, such as an unreadable relay. */
  onlineWarnings?: string[];
}

export interface NetworkReadiness {
  network: string;
  status: ReadinessStatus;
  reasons: string[];
  /** Concrete next steps for the user or agent, in order. */
  actions: string[];
  warnings: string[];
  online: "passed" | "failed" | "skipped";
}

/** Warning windows before a stored token expires. */
export const EXPIRY_WARNING_MS: Record<string, number> = {
  // An expired Threads token cannot be refreshed; only the browser flow works.
  threads: 7 * 24 * 60 * 60 * 1000,
  // Tumblr access tokens are short-lived and refresh without a browser.
  tumblr: 15 * 60 * 1000,
};

// cspell:ignore modposts mktemp nsec
const SETUP_ACTIONS: Record<string, string[]> = {
  mastodon: [
    "Follow the prepare-link guide resources/network-setup/mastodon.md: create an application with the write:statuses, write:media, and profile (or read:accounts) scopes, then set the token and the bare instance host.",
  ],
  bluesky: [
    "Follow the prepare-link guide resources/network-setup/bluesky.md: create an app password, then set the bare PDS host (usually bsky.social), your full handle, and the app password.",
  ],
  linkedin: [
    "Follow the prepare-link guide resources/network-setup/linkedin.md: create the app with the two products, then create a token with the openid, profile, and w_member_social scopes.",
  ],
  nostr: [
    "Follow the prepare-link guide resources/network-setup/nostr.md: set the private key (64 hex characters or nsec1) and the relays as comma-separated wss:// URLs without quotes around each relay.",
  ],
  reddit: [
    'Follow "Required reddit app setup" in the refresh-token skill reference references/reddit.md, then run refresh-token --network reddit to create the refresh token; set the client ID, client secret, user agent, and subreddit first.',
  ],
  threads: [
    "Follow references/threads.md in the refresh-token skill, then run refresh-token --network threads to create the access token and user ID; set the app ID and app secret first.",
  ],
  tumblr: [
    "Follow references/tumblr.md in the refresh-token skill, then run refresh-token --network tumblr to create the access and refresh tokens; set the consumer key, consumer secret, and blog identifier first.",
  ],
  facebook: [
    "Follow parts 2 to 4 of the prepare-link guide resources/network-setup/meta.md: create the Meta app, then copy the long-lived Page access token and the numeric Page ID into the dotenv file.",
  ],
  instagram: [
    "Follow parts 1 to 4 of the prepare-link guide resources/network-setup/meta.md: link the Instagram professional account to the Page, then copy the Page access token, Page ID, and Instagram account ID into the dotenv file.",
  ],
  discord: [
    "Follow the prepare-link guide resources/network-setup/discord.md: create a webhook for the channel, then copy its URL into the dotenv file.",
  ],
};

const REAUTH_ACTIONS: Record<string, string[]> = {
  mastodon: [
    "Create a new access token on the instance named by the host variable (prepare-link guide resources/network-setup/mastodon.md).",
  ],
  bluesky: [
    "Check the handle (a custom domain replaces the old one) and create a new app password at https://bsky.app/settings/app-passwords.",
  ],
  linkedin: [
    "Create a new access token: repeat part 2 of the prepare-link guide resources/network-setup/linkedin.md. LinkedIn tokens last 60 days.",
  ],
  reddit: [
    "Run refresh-token --network reddit to authorise again in the browser. With REDDIT_AUTO_APPROVE=true it also requests the read and modposts scopes.",
  ],
  facebook: [
    "Get a new Page access token: repeat part 3 of the prepare-link guide resources/network-setup/meta.md from step 3.",
  ],
  instagram: [
    "Get a new Page access token: repeat part 3 of the prepare-link guide resources/network-setup/meta.md from step 3.",
  ],
  discord: [
    "Create a new webhook for the channel and replace the stored URL (prepare-link guide resources/network-setup/discord.md).",
  ],
};

/** Online failures that mean the account is set up wrongly, not expired. */
const SETUP_PATTERN =
  /does not belong|is not the Instagram account|not linked|permission is missing/i;

const REAUTH_PATTERN = /expired|invalid|revoked|authentication failed|renew/i;

/** Classify a stored expiry timestamp. Unknown formats are reported, not trusted. */
export function expiryState(
  network: string,
  expiresAt: string | undefined,
  now = Date.now(),
): ExpiryInfo {
  if (!expiresAt) return { state: "none" };
  const timestamp = Date.parse(expiresAt);
  if (!Number.isFinite(timestamp)) return { state: "invalid", expiresAt };
  if (timestamp <= now) return { state: "expired", expiresAt };
  const window = EXPIRY_WARNING_MS[network] ?? 24 * 60 * 60 * 1000;
  if (timestamp - now <= window) return { state: "expiring", expiresAt };
  return { state: "valid", expiresAt };
}

function refreshActions(network: string, input: NetworkReadinessInput) {
  if (network === "tumblr") {
    return input.canRefreshWithoutBrowser
      ? [
          "Run refresh-token --network tumblr --refresh-existing --write-env. No browser is needed.",
        ]
      : [
          "Run the refresh-token --network tumblr browser flow; no refresh token is stored.",
        ];
  }

  if (network === "threads") {
    return input.expiry.state === "expired"
      ? [
          "Run the refresh-token --network threads browser flow. An expired Threads token cannot be refreshed with --refresh-existing.",
        ]
      : [
          "Run refresh-token --network threads --refresh-existing --write-env before the token expires. No browser is needed.",
        ];
  }

  return REAUTH_ACTIONS[network] ?? [];
}

/** Decide the status of one network from offline facts and the online check. */
export function classifyNetwork(
  input: NetworkReadinessInput,
): NetworkReadiness {
  const { network } = input;
  const result: NetworkReadiness = {
    network,
    status: "ready",
    reasons: [],
    actions: [],
    warnings: [...(input.onlineWarnings ?? [])],
    online:
      input.onlineFailure !== undefined
        ? "failed"
        : input.onlinePassed
          ? "passed"
          : "skipped",
  };

  if (!input.enabled) {
    result.status = "disabled";
    result.reasons.push(`networks.${network}.enabled is false.`);
    return result;
  }

  if (input.missingEnv.length > 0 || input.formatErrors.length > 0) {
    result.status = "needs_setup";
    if (input.missingEnv.length > 0)
      result.reasons.push(`Missing ${input.missingEnv.join(", ")}.`);
    result.reasons.push(...input.formatErrors);
    result.actions.push(...(SETUP_ACTIONS[network] ?? []));
    return result;
  }

  if (input.expiry.state === "expired") {
    result.status = "needs_reauth";
    result.reasons.push(
      `The stored access token expired at ${input.expiry.expiresAt}.`,
    );
    result.actions.push(...refreshActions(network, input));
    return result;
  }

  if (input.expiry.state === "expiring") {
    result.warnings.push(
      `The stored access token expires at ${input.expiry.expiresAt}.`,
    );
    result.actions.push(...refreshActions(network, input));
  }

  if (input.expiry.state === "invalid") {
    result.warnings.push(
      "The stored expiry time is not a valid date, so expiry was not checked.",
    );
  }

  if (
    input.onlineFailure !== undefined &&
    SETUP_PATTERN.test(input.onlineFailure)
  ) {
    result.status = "needs_setup";
    result.reasons.push(input.onlineFailure);
    result.actions.push(...(SETUP_ACTIONS[network] ?? []));
    return result;
  }

  if (input.onlineFailure !== undefined) {
    const reauth = REAUTH_PATTERN.test(input.onlineFailure);
    result.status = reauth ? "needs_reauth" : "check_failed";
    result.reasons.push(input.onlineFailure);
    result.actions.push(
      ...(reauth
        ? refreshActions(network, input)
        : [
            "Check the service status and the network connection, then run the readiness check again.",
          ]),
    );
  }

  return result;
}

export interface LocalCheck {
  name: string;
  ok: boolean;
  detail: string;
}

/** Directory that npm uses for its cache, without running npm. */
export function npmCacheDirectory(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const configured = env.npm_config_cache ?? env.NPM_CONFIG_CACHE;
  return configured ? resolve(configured) : join(homedir(), ".npm");
}

/**
 * Check that npx can write its cache. A read-only cache (EROFS) or a cache
 * owned by another user (EACCES) makes every Crosspost network fail with a
 * misleading network error, so report it as a local problem. Nothing is written.
 */
export async function checkNpmCache(
  env: NodeJS.ProcessEnv = process.env,
): Promise<LocalCheck> {
  const directory = npmCacheDirectory(env);
  let candidate = directory;

  // Test the nearest existing directory, because npm creates the rest.
  for (;;) {
    const exists = await stat(candidate)
      .then(() => true)
      .catch(() => false);
    if (exists || dirname(candidate) === candidate) break;
    candidate = dirname(candidate);
  }

  try {
    await access(candidate, fsConstants.W_OK);
    return {
      name: "npm-cache",
      ok: true,
      detail: `npm cache ${directory} is writable.`,
    };
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? String(error.code) : "error";
    return {
      name: "npm-cache",
      ok: false,
      detail: `npm cache ${directory} is not writable (${code}). Crosspost networks will fail. Set npm_config_cache to a writable directory that only you can write to, for example npm_config_cache="$(mktemp -d)".`,
    };
  }
}

export interface ReadinessSummary {
  ready: string[];
  needsSetup: string[];
  needsReauth: string[];
  checkFailed: string[];
  disabled: string[];
  allReady: boolean;
}

export function summariseReadiness(
  networks: NetworkReadiness[],
  localChecks: LocalCheck[],
): ReadinessSummary {
  const by = (status: ReadinessStatus) =>
    networks.filter((entry) => entry.status === status).map((e) => e.network);
  const summary = {
    ready: by("ready"),
    needsSetup: by("needs_setup"),
    needsReauth: by("needs_reauth"),
    checkFailed: by("check_failed"),
    disabled: by("disabled"),
  };

  return {
    ...summary,
    allReady:
      summary.needsSetup.length === 0 &&
      summary.needsReauth.length === 0 &&
      summary.checkFailed.length === 0 &&
      localChecks.every((check) => check.ok),
  };
}
