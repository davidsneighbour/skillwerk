import {
  expiresAtFromSeconds,
  fetchTokenJson,
  HOSTED_CALLBACK_URI,
} from "../oauth.ts";
import type { Provider, ProviderResult } from "./types.ts";

interface ThreadsTokenResponse {
  access_token?: string;
  user_id?: string | number;
  expires_in?: number;
}

interface ThreadsUserResponse {
  id?: string | number;
  username?: string;
}

async function getThreadsUser(
  accessToken: string,
): Promise<{ userId?: string; username?: string }> {
  const url = new URL("https://graph.threads.net/v1.0/me");
  url.searchParams.set("fields", "id,username");
  url.searchParams.set("access_token", accessToken);

  try {
    const response = await fetch(url);
    if (!response.ok) return {};
    const json = (await response.json()) as ThreadsUserResponse;
    const result: { userId?: string; username?: string } = {};
    if (json.id !== undefined) result.userId = String(json.id);
    if (json.username) result.username = json.username;
    return result;
  } catch {
    return {};
  }
}

/** Store the long-lived token with the user id and, if known, the username. */
async function finishThreads(
  accessToken: string,
  expiresAt: string | undefined,
  knownUserId: string | undefined,
): Promise<ProviderResult> {
  const user = await getThreadsUser(accessToken);
  const userId = knownUserId ?? user.userId;

  if (!userId) {
    throw new Error(
      "Could not determine the Threads user id from the token response or the /me endpoint.",
    );
  }

  const summary = [`Threads user id: ${userId}.`];
  if (expiresAt) summary.push(`Token expires at: ${expiresAt}.`);

  return {
    updates: {
      access_token: accessToken,
      user_id: userId,
      access_token_expires_at: expiresAt,
      username: user.username,
    },
    summary,
    warnings: [],
  };
}

function longLivedToken(json: ThreadsTokenResponse, label: string) {
  if (!json.access_token) {
    throw new Error(`${label} did not return access_token.`);
  }

  return {
    accessToken: json.access_token,
    expiresAt: expiresAtFromSeconds(json.expires_in),
  };
}

export const threads: Provider = {
  id: "threads",
  label: "Threads",
  appSettingsUrl: "https://developers.facebook.com/apps/",
  envDefaults: {
    app_id: "THREADS_APP_ID",
    app_secret: "THREADS_APP_SECRET",
    client_token: "THREADS_CLIENT_TOKEN",
    access_token: "THREADS_ACCESS_TOKEN",
    access_token_expires_at: "THREADS_ACCESS_TOKEN_EXPIRES_AT",
    user_id: "THREADS_USER_ID",
    username: "THREADS_USERNAME",
    redirect_uri: "THREADS_REDIRECT_URI",
  },
  options: [
    { flag: "--app-id", key: "app_id", description: "Threads app ID." },
    {
      flag: "--app-secret",
      key: "app_secret",
      description: "Threads app secret.",
    },
  ],
  required: ["app_id", "app_secret"],
  persist: ["app_id", "app_secret"],
  defaultRedirectUri: HOSTED_CALLBACK_URI,
  defaultScope: () => "threads_basic,threads_content_publish",
  authorizationUrl(context, state) {
    const url = new URL("https://threads.net/oauth/authorize");
    url.searchParams.set("client_id", context.values.app_id as string);
    url.searchParams.set("redirect_uri", context.redirectUri);
    url.searchParams.set("scope", context.scope);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode(context, code) {
    const { app_id, app_secret } = context.values;
    const shortLived = await fetchTokenJson<ThreadsTokenResponse>(
      "https://graph.threads.net/oauth/access_token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: app_id as string,
          client_secret: app_secret as string,
          grant_type: "authorization_code",
          redirect_uri: context.redirectUri,
          code,
        }),
      },
      "Threads short-lived token exchange",
    );

    if (!shortLived.access_token) {
      throw new Error("Threads token exchange did not return access_token.");
    }

    if (shortLived.user_id === undefined) {
      throw new Error("Threads token exchange did not return user_id.");
    }

    const url = new URL("https://graph.threads.net/access_token");
    url.searchParams.set("grant_type", "th_exchange_token");
    url.searchParams.set("client_secret", app_secret as string);
    url.searchParams.set("access_token", shortLived.access_token);
    const label = "Threads long-lived token exchange";
    const longLived = longLivedToken(
      await fetchTokenJson<ThreadsTokenResponse>(
        url.toString(),
        { method: "GET" },
        label,
      ),
      label,
    );

    return finishThreads(
      longLived.accessToken,
      longLived.expiresAt,
      String(shortLived.user_id),
    );
  },
  refresh: {
    required: ["access_token"],
    async run(context) {
      const url = new URL("https://graph.threads.net/refresh_access_token");
      url.searchParams.set("grant_type", "th_refresh_token");
      url.searchParams.set(
        "access_token",
        context.values.access_token as string,
      );
      const label = "Threads long-lived token refresh";
      const token = longLivedToken(
        await fetchTokenJson<ThreadsTokenResponse>(
          url.toString(),
          { method: "GET" },
          label,
        ),
        label,
      );
      return finishThreads(
        token.accessToken,
        token.expiresAt,
        context.values.user_id,
      );
    },
  },
};
