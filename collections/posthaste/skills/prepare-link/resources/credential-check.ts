import { DISCORD_HEADERS, parseWebhookUrl } from "./discord-api.ts";
import { checkMetaAccount, graphBase } from "./meta-api.ts";
import {
  checkNostrPrivateKey,
  relayHost,
  relayListError,
} from "./nostr-key.ts";
import type { FailureCode } from "./posted-log.ts";
// cspell:ignore EOSE modposts cacache ETARGET ENOVERSIONS mktemp

/** Scopes a Reddit grant needs. Refreshing a grant never adds scopes. */
export function requiredRedditScopes(
  autoApprove: string | undefined,
): string[] {
  return autoApprove === "true"
    ? ["identity", "submit", "read", "modposts"]
    : ["identity", "submit"];
}

/** Return the required scopes that a granted scope string lacks. */
export function missingRedditScopes(
  granted: string | undefined,
  autoApprove: string | undefined,
): string[] {
  if (granted === undefined) return [];
  const have = new Set(granted.split(/[\s,]+/u).filter(Boolean));
  if (have.has("*")) return [];
  return requiredRedditScopes(autoApprove).filter((scope) => !have.has(scope));
}
/** Diagnostics contain rules and fixes only; never interpolate credential values. */
export function credentialRule(
  network: string,
  key: string,
  value: string,
): { error?: string; warning?: string } {
  if (key === "profile_url" && !/^https:\/\/[^\s/]+/iu.test(value))
    return {
      error: "Use the full public profile URL, starting with https://.",
    };
  const host =
    /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?::[0-9]{1,5})?$/i;
  if (key === "host" && ["mastodon", "bluesky"].includes(network)) {
    if (!host.test(value))
      return {
        error:
          "Use a bare host name; remove the scheme, path, and trailing slash.",
      };
    if (
      network === "bluesky" &&
      value.split(":")[0]?.toLowerCase() === "bsky.app"
    )
      return {
        error:
          "The web app is not a PDS/API server. Use bsky.social or your account's PDS host.",
      };
  }
  if (
    network === "bluesky" &&
    key === "identifier" &&
    !/^(?:did:(?:plc|web):[^\s]+|[^\s@]+@[^\s@]+\.[^\s@]+|[a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.test(
      value,
    )
  )
    return {
      error:
        "Use the current full handle, DID, or email address; remove a leading @. A custom domain replaces the old handle.",
    };
  if (
    network === "bluesky" &&
    key === "password" &&
    !/^[a-z0-9]{4}(?:-[a-z0-9]{4}){3}$/i.test(value)
  )
    return {
      warning:
        "Expected app-password format xxxx-xxxx-xxxx-xxxx. Create one at https://bsky.app/settings/app-passwords.",
    };
  if (network === "nostr" && key === "relays") {
    const error = relayListError(value);
    if (error) return { error };
  }
  if (network === "nostr" && key === "private_key") {
    const result = checkNostrPrivateKey(value);
    if (!result.ok) return { error: result.error };
  }
  if (network === "discord" && key === "webhook_url" && !parseWebhookUrl(value))
    return {
      error:
        "Use the complete URL from Copy Webhook URL: https://discord.com/api/webhooks/<id>/<token>.",
    };
  if (
    network === "reddit" &&
    key === "subreddit" &&
    !/^[a-z0-9_]+$/i.test(value)
  )
    return { error: "Use a subreddit name without r/ or /r/." };
  if (
    network === "reddit" &&
    key === "auto_approve" &&
    !["true", "false"].includes(value)
  )
    return { error: "Use true or false." };
  if (network === "tumblr" && key === "blog_identifier" && !host.test(value))
    return {
      error:
        "Use a blog name or host without a scheme, path, or trailing slash.",
    };
  if (
    ["facebook", "instagram"].includes(network) &&
    ["page_id", "user_id"].includes(key) &&
    !/^\d+$/u.test(value)
  )
    return { error: "Use a numeric Meta account ID." };
  if (["facebook", "instagram"].includes(network) && key === "api_version") {
    try {
      graphBase(value);
    } catch {
      return { error: "Use a version such as v27.0." };
    }
  }
  return {};
}

/**
 * Problems on this computer, not at the network. They are checked first, so
 * that a broken npm cache is not reported as a network or credential failure.
 */
export function localFailure(raw: string): string | undefined {
  if (/\bEROFS\b/u.test(raw))
    return "Local problem, not the network: a read-only file system (EROFS), usually the npm cache, so npx could not start Crosspost. Set npm_config_cache to a writable directory that only you can write to, for example npm_config_cache=$(mktemp -d).";
  if (/\bENOSPC\b/u.test(raw))
    return "Local problem, not the network: the disk is full (ENOSPC). Free some space and run again.";
  if (
    /Failed to start npx|spawn npx ENOENT|npx: (?:command )?not found/u.test(
      raw,
    )
  )
    return "Local problem, not the network: npx was not found. Install Node.js with npm, or put npx on the PATH.";
  if (/\bEACCES\b/u.test(raw) && /npm|_cacache|\.npm\b/u.test(raw))
    return "Local problem, not the network: npm has no write permission (EACCES), usually in the npm cache. Set npm_config_cache to a writable directory.";
  if (/npm (?:ERR!|error) code (?:E404|ETARGET|ENOVERSIONS)/u.test(raw))
    return "Local problem, not the network: npm could not find the Crosspost package version. Check the npm registry setting and the network connection.";
  if (
    /registry\.npmjs\.org/u.test(raw) &&
    /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET/u.test(raw)
  )
    return "Local problem, not the network: npm could not reach the npm registry to start Crosspost. Check the internet connection or the npm proxy settings.";
  return undefined;
}

/** The failure class for the posted log, from the same signs as `explainFailure`. */
export function failureCode(error: unknown): FailureCode {
  const raw =
    error instanceof Error
      ? `${error.message} ${String(error.cause ?? "")}`
      : String(error);
  if (localFailure(raw)) return "unknown";
  if (
    /code (?:10|190|200)\b|missing scopes|different Facebook Page|not linked/u.test(
      raw,
    )
  )
    return "auth";
  if (/Discord message failed: HTTP 404/u.test(raw)) return "auth";
  if (/aspect ratio/u.test(raw)) return "validation";
  if (/ENOTFOUND|EAI_AGAIN|fetch failed/iu.test(raw)) return "network";
  if (/JSON.parse|Unexpected token|non-JSON|content.type/iu.test(raw))
    return "unknown";
  if (/40[13]/u.test(raw)) return "auth";
  if (/429/u.test(raw)) return "rate-limit";
  return "unknown";
}

export function explainFailure(network: string, error: unknown): string {
  const base = baseExplanation(network, error);
  if (network === "nostr") {
    // The Nostr check builds these lines itself: no key material, hosts only.
    const raw =
      error instanceof Error
        ? `${error.message} ${String(error.cause ?? "")}`
        : String(error);
    const detail = /(Nostr(?: signing key)?: [^\n]+)/u.exec(raw)?.[1];
    if (detail) return detail;
  }
  if (!["threads", "discord"].includes(network)) return base;
  // The Threads and Discord helpers build these lines from safe, redacted parts.
  const raw =
    error instanceof Error
      ? `${error.message} ${String(error.cause ?? "")}`
      : String(error);
  const detail = /Error: ((?:Threads|Discord) [^\n]+)/u.exec(raw)?.[1];
  return detail ? `${base} Detail: ${detail}` : base;
}

/**
 * A fixed explanation without any text from the network or a subprocess. Use
 * this one for the posted log, which can be public.
 */
export function baseExplanation(network: string, error: unknown): string {
  const raw =
    error instanceof Error
      ? `${error.message} ${String(error.cause ?? "")}`
      : String(error);
  const local = localFailure(raw);
  if (local) return local;
  if (
    ["facebook", "instagram"].includes(network) &&
    /code 190|HTTP 401/.test(raw)
  )
    return "Meta Page access token expired or invalid. Renew Page authorisation, then run --check.";
  if (
    ["facebook", "instagram"].includes(network) &&
    /different Facebook Page/.test(raw)
  )
    return "The token does not belong to FACEBOOK_PAGE_ID. Use the Page access token of the intended Page (see resources/network-setup/meta.md, part 3, step 5).";
  if (network === "instagram" && /not linked/.test(raw))
    return "INSTAGRAM_USER_ID is not the Instagram account linked to the Page. Check the ID or link the account (see resources/network-setup/meta.md, parts 1 and 3).";
  if (
    ["facebook", "instagram"].includes(network) &&
    /code (?:10|200)\b/.test(raw)
  )
    return "A Meta permission is missing. Add it and generate the token again (see resources/network-setup/meta.md, part 3).";
  if (network === "discord" && /code 220001\b/.test(raw))
    return "The webhook belongs to a forum or media channel, which needs a thread. Create a webhook for a text channel (see resources/network-setup/discord.md).";
  if (network === "discord" && /HTTP 40[134]\b/.test(raw))
    return "The Discord webhook was deleted or its URL is invalid. Create a new webhook and replace the stored URL (see resources/network-setup/discord.md).";
  const scopes = /missing scopes: ([a-z, ]+) \(needs: ([a-z ]+)\)/.exec(raw);
  if (network === "reddit" && scopes)
    return `The Reddit grant is missing scopes: ${scopes[1]}. Renew it: run the refresh-token skill again with --network reddit --scope "${scopes[2]}". A refresh does not add scopes.`;
  if (network === "instagram" && /aspect ratio/.test(raw))
    return "Instagram requires a JPEG with an aspect ratio between 4:5 and 1.91:1; prepare and approve a suitable image.";
  if (/(?:EAI_AGAIN|ENOTFOUND)\s+https\b/i.test(raw))
    return "Host includes a scheme. Remove https:// from the host variable.";
  if (/ENOTFOUND|EAI_AGAIN|fetch failed/i.test(raw))
    return "Host lookup or connection failed. Check the host and network connection.";
  if (/JSON.parse|Unexpected token|non-JSON|content.type/i.test(raw))
    return "API returned a non-JSON response. Use the bare API host, remove paths and trailing slashes, and run --check.";
  if (/401/.test(raw)) {
    if (network === "bluesky")
      return "Session authentication failed. Use your current full handle or DID (a custom domain replaces the old handle), and create a new app password.";
    if (network === "linkedin")
      return "Access token expired or invalid. Follow the LinkedIn token renewal section in SKILL.md.";
    if (network === "mastodon")
      return "Token revoked or for another instance. Create a new token on the instance named by MASTODON_HOST.";
    return "Token expired or invalid. Renew credentials with the refresh-token skill for this network.";
  }
  if (network === "mastodon" && /403/.test(raw))
    return "The Mastodon token cannot read the account. Add the profile or read:accounts scope to the application and copy the new token (see resources/network-setup/mastodon.md).";
  if (/403/.test(raw))
    return "Access denied. Check token permissions and account access.";
  if (/429/.test(raw))
    return "API rate limit reached. Wait before retrying --check.";
  return "API check or publish failed. Check service availability, credentials, and permissions, then run --check.";
}

export type Credentials = Record<string, string>;
export type RelayConnect = (url: string) => WebSocket;

export interface RelayResult {
  relay: string;
  state: "readable" | "auth-required" | "failed";
  detail: string;
}

/** Text from a relay, made safe for diagnostics. */
function relayText(value: unknown): string {
  return String(value ?? "")
    .replace(/[^\x20-\x7e]/gu, "")
    .slice(0, 120);
}

/**
 * Ask one relay for one event. EVENT or EOSE means readable. An AUTH
 * challenge alone is not a failure: some relays send it on connect and still
 * answer. A CLOSED reply starting with "auth-required:" means the relay is
 * reachable but wants NIP-42 authentication.
 */
export function readRelay(
  relay: string,
  connect: RelayConnect = (url) => new WebSocket(url),
  timeoutMs = 15_000,
): Promise<RelayResult> {
  return new Promise((resolveResult) => {
    let authChallenge = false;
    let finished = false;
    let socket: WebSocket | undefined;
    const finish = (state: RelayResult["state"], detail: string) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket?.close();
      } catch {
        // Closing a socket that never opened is harmless.
      }
      resolveResult({ relay, state, detail });
    };
    const timer = setTimeout(
      () =>
        authChallenge
          ? finish(
              "auth-required",
              "reachable, but it asked for authentication and did not answer the read",
            )
          : finish("failed", "no answer within 15 seconds"),
      timeoutMs,
    );
    try {
      socket = connect(relay);
    } catch {
      finish("failed", "the relay URL could not be opened");
      return;
    }
    socket.onopen = () =>
      socket?.send(JSON.stringify(["REQ", "posthaste-check", { limit: 1 }]));
    socket.onerror = () => finish("failed", "connection failed");
    socket.onclose = () =>
      finish("failed", "closed the connection before answering");
    socket.onmessage = (event) => {
      let data: unknown[];
      try {
        data = JSON.parse(String(event.data)) as unknown[];
      } catch {
        finish("failed", "sent a reply that is not JSON");
        return;
      }
      if (
        ["EVENT", "EOSE"].includes(String(data[0])) &&
        data[1] === "posthaste-check"
      )
        finish("readable", "readable");
      else if (data[0] === "AUTH") authChallenge = true;
      else if (data[0] === "CLOSED") {
        const reason = relayText(data[2]);
        if (reason.startsWith("auth-required:"))
          finish(
            "auth-required",
            `reachable, but requires authentication (${reason})`,
          );
        else
          finish("failed", `refused the read${reason ? ` (${reason})` : ""}`);
      } else if (data[0] === "NOTICE")
        finish(
          "failed",
          `sent a notice instead of an answer (${relayText(data[1])})`,
        );
    };
  });
}

export async function preflight(
  network: string,
  env: Credentials,
  request: typeof fetch = fetch,
  warn?: (message: string) => void,
  connect?: RelayConnect,
): Promise<void> {
  const json = async (
    url: string,
    init: RequestInit = {},
  ): Promise<Record<string, unknown>> => {
    const response = await request(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    if (
      !/\bapplication\/(?:[\w.-]+\+)?json\b/i.test(
        response.headers.get("content-type") ?? "",
      )
    )
      throw new Error("non-JSON content type");
    const body: unknown = await response.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error("non-JSON object");
    return body as Record<string, unknown>;
  };
  const auth = { Authorization: `Bearer ${env.access_token}` };
  switch (network) {
    case "facebook":
    case "instagram":
      await checkMetaAccount(
        network,
        {
          access_token: env.access_token ?? "",
          page_id: env.page_id ?? "",
          user_id: env.user_id,
          api_version: env.api_version,
        },
        request,
      );
      return;
    case "bluesky": {
      await json(`https://${env.host}/xrpc/com.atproto.server.describeServer`);
      const session = await json(
        `https://${env.host}/xrpc/com.atproto.server.createSession`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: env.identifier,
            password: env.password,
          }),
        },
      );
      if (!session.did || !session.accessJwt)
        throw new Error("401 Failed to create session");
      return;
    }
    case "mastodon": {
      const account = await json(
        `https://${env.host}/api/v1/accounts/verify_credentials`,
        { headers: auth },
      );
      if (!account.id) throw new Error("401 Missing account");
      return;
    }
    case "linkedin": {
      const person = await json("https://api.linkedin.com/v2/userinfo", {
        headers: auth,
      });
      if (typeof person.sub !== "string" || !person.sub)
        throw new Error("Failed to retrieve person URN");
      return;
    }
    case "threads": {
      const person = await json("https://graph.threads.net/v1.0/me?fields=id", {
        headers: auth,
      });
      if (String(person.id) !== env.user_id)
        throw new Error("403 Token belongs to another account");
      return;
    }
    case "tumblr": {
      const user = await json("https://api.tumblr.com/v2/user/info", {
        headers: auth,
      });
      const response = user.response as
        | {
            user?: {
              blogs?: { name?: string; url?: string; admin?: boolean }[];
            };
          }
        | undefined;
      if (
        !response?.user?.blogs?.some(
          (blog) =>
            blog.admin &&
            (blog.name === env.blog_identifier ||
              (blog.url && new URL(blog.url).hostname === env.blog_identifier)),
        )
      )
        throw new Error("403 Blog access denied");
      return;
    }
    case "reddit": {
      let token = env.access_token;
      if (!token) {
        const session = await json(
          "https://www.reddit.com/api/v1/access_token",
          {
            method: "POST",
            headers: {
              Authorization: `Basic ${Buffer.from(`${env.client_id}:${env.client_secret}`).toString("base64")}`,
              "User-Agent": env.user_agent ?? "",
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              grant_type: "refresh_token",
              refresh_token: env.refresh_token ?? "",
            }),
          },
        );
        if (typeof session.access_token !== "string")
          throw new Error("401 Token refresh failed");
        token = session.access_token;
        const missing = missingRedditScopes(
          typeof session.scope === "string" ? session.scope : undefined,
          env.auto_approve,
        );
        if (missing.length > 0)
          throw new Error(
            `missing scopes: ${missing.join(", ")} (needs: ${requiredRedditScopes(env.auto_approve).join(" ")})`,
          );
      }
      const person = await json("https://oauth.reddit.com/api/v1/me", {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": env.user_agent ?? "",
        },
      });
      if (!person.id) throw new Error("401 Missing account");
      return;
    }
    case "discord": {
      const webhook = parseWebhookUrl(env.webhook_url ?? "");
      if (!webhook) throw new Error("HTTP 404 Invalid webhook URL");
      const found = await json(webhook.endpoint, { headers: DISCORD_HEADERS });
      if (found.id !== webhook.id) throw new Error("HTTP 404 Other webhook");
      return;
    }
    case "nostr": {
      // Nostr has no token endpoint. Check the key offline, then read one
      // event from each relay without signing anything.
      const key = checkNostrPrivateKey(env.private_key ?? "");
      if (!key.ok) throw new Error(`Nostr signing key: ${key.error}`);
      const relays = (env.relays ?? "")
        .split(",")
        .map((relay) => relay.trim())
        .filter(Boolean);
      const results = await Promise.all(
        relays.map((relay) => readRelay(relay, connect)),
      );
      const readable = results.filter((result) => result.state === "readable");
      const reachable = results.filter((result) => result.state !== "failed");
      for (const result of results)
        if (result.state !== "readable")
          warn?.(`relay ${relayHost(result.relay)}: ${result.detail}`);
      if (reachable.length === 0)
        throw new Error(
          `Nostr: no relay could be read (${results.map((result) => `${relayHost(result.relay)}: ${result.detail}`).join("; ")}). Check the relay URLs and the network connection.`,
        );
      if (readable.length === 0)
        warn?.(
          "every reachable relay requires authentication (NIP-42); Crosspost may not be able to post there.",
        );
      return;
    }
    default:
      throw new Error("Unsupported network");
  }
}

/** Attempt every target and return only safe diagnostics. */
export async function checkTargets(
  targets: { network: string; credentials: Credentials }[],
  request: typeof fetch = fetch,
): Promise<string[]> {
  return (await checkTargetsDetailed(targets, request)).failures;
}

/** Like checkTargets, and also return warnings such as unreadable relays. */
export async function checkTargetsDetailed(
  targets: { network: string; credentials: Credentials }[],
  request: typeof fetch = fetch,
  connect?: RelayConnect,
): Promise<{ failures: string[]; warnings: string[] }> {
  const warnings: string[] = [];
  const failures = (
    await Promise.all(
      targets.map(async ({ network, credentials }) => {
        try {
          await preflight(
            network,
            credentials,
            request,
            (message) => warnings.push(`${network}: ${message}`),
            connect,
          );
          return undefined;
        } catch (error) {
          return `${network}: ${explainFailure(network, error)}`;
        }
      }),
    )
  ).filter((failure): failure is string => failure !== undefined);
  return { failures, warnings };
}
