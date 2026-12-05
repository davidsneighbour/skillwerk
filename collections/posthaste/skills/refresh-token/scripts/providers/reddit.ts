import { fetchTokenJson } from "../oauth.ts";
import type { Provider } from "./types.ts";

// cspell:ignore modposts
const DEFAULT_SCOPE = "identity submit";
/** REDDIT_AUTO_APPROVE also reads and approves the new post. */
const AUTO_APPROVE_SCOPE = "identity submit read modposts";

interface RedditTokenResponse {
  refresh_token?: string;
  scope?: string;
}

/** Default scopes: auto-approval also needs read and modposts. */
export function redditDefaultScope(autoApprove: string | undefined): string {
  return autoApprove === "true" ? AUTO_APPROVE_SCOPE : DEFAULT_SCOPE;
}

/** Return the requested scopes that Reddit did not grant. */
export function missingScopes(requested: string, granted: string): string[] {
  const have = new Set(granted.split(/[\s,]+/u).filter(Boolean));
  if (have.has("*")) return [];
  return requested.split(/\s+/u).filter((scope) => scope && !have.has(scope));
}

export const reddit: Provider = {
  id: "reddit",
  label: "Reddit",
  appSettingsUrl: "https://www.reddit.com/prefs/apps",
  envDefaults: {
    client_id: "REDDIT_CLIENT_ID",
    client_secret: "REDDIT_CLIENT_SECRET",
    refresh_token: "REDDIT_REFRESH_TOKEN",
    user_agent: "REDDIT_USER_AGENT",
    subreddit: "REDDIT_SUBREDDIT",
    redirect_uri: "REDDIT_REDIRECT_URI",
    auto_approve: "REDDIT_AUTO_APPROVE",
  },
  options: [
    {
      flag: "--client-id",
      key: "client_id",
      description: "Reddit app client ID.",
    },
    {
      flag: "--client-secret",
      key: "client_secret",
      description: "Reddit app client secret.",
    },
    {
      flag: "--user-agent",
      key: "user_agent",
      description: 'Reddit API user agent, e.g. "prepare-link/1.0 by u/name".',
    },
    {
      flag: "--subreddit",
      key: "subreddit",
      description: "Subreddit name to store.",
    },
  ],
  required: ["client_id", "client_secret", "user_agent"],
  requiredHint: {
    user_agent: "Use a descriptive value such as prepare-link/1.0 by u/name.",
  },
  persist: ["client_id", "client_secret", "user_agent", "subreddit"],
  defaultRedirectUri: "http://127.0.0.1:8765/callback",
  defaultScope: (values) => redditDefaultScope(values.auto_approve),
  authorizationUrl(context, state) {
    const url = new URL("https://www.reddit.com/api/v1/authorize");
    url.searchParams.set("client_id", context.values.client_id as string);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);
    url.searchParams.set("redirect_uri", context.redirectUri);
    url.searchParams.set("duration", "permanent");
    url.searchParams.set("scope", context.scope);
    return url.toString();
  },
  async exchangeCode(context, code) {
    const { client_id, client_secret, user_agent } = context.values;
    const json = await fetchTokenJson<RedditTokenResponse>(
      "https://www.reddit.com/api/v1/access_token",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${client_id}:${client_secret}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": user_agent as string,
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: context.redirectUri,
        }),
      },
      "Reddit token exchange",
    );

    if (!json.refresh_token) {
      throw new Error(
        "Reddit did not return a refresh token. Confirm duration=permanent was accepted and the app type supports this flow.",
      );
    }

    const summary: string[] = [];
    const warnings: string[] = [];

    if (json.scope) {
      summary.push(`Granted scopes: ${json.scope}.`);
      const missing = missingScopes(context.scope, json.scope);
      if (missing.length > 0)
        warnings.push(
          `Reddit did not grant ${missing.join(", ")}. Run again and allow all requested permissions on the Reddit page.`,
        );
    }

    return {
      updates: { refresh_token: json.refresh_token },
      summary,
      warnings,
    };
  },
  noRefreshReason:
    "Reddit refresh tokens do not expire, and the publisher renews access tokens by itself. Run the browser flow to replace the grant, for example to add scopes.",
};
