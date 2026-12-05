import {
  expiresAtFromSeconds,
  fetchTokenJson,
  HOSTED_CALLBACK_URI,
} from "../oauth.ts";
import type { Provider, ProviderContext, ProviderResult } from "./types.ts";

interface TumblrTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

interface TumblrBlog {
  name?: string;
  uuid?: string;
  primary?: boolean;
}

interface TumblrUserInfoResponse {
  response?: { user?: { blogs?: TumblrBlog[] } };
}

async function requestToken(
  body: URLSearchParams,
  label: string,
): Promise<TumblrTokenResponse> {
  const json = await fetchTokenJson<TumblrTokenResponse>(
    "https://api.tumblr.com/v2/oauth2/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
    label,
  );

  if (!json.access_token) {
    throw new Error("Tumblr token endpoint did not return access_token.");
  }

  return json;
}

async function blogIdentifier(
  accessToken: string,
  configured: string | undefined,
): Promise<string> {
  if (configured) {
    return configured;
  }

  const response = await fetch("https://api.tumblr.com/v2/user/info", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(
      `Could not determine the Tumblr blog identifier from /user/info; pass --blog-identifier explicitly. HTTP ${response.status}.`,
    );
  }

  const json = (await response.json()) as TumblrUserInfoResponse;
  const blogs = json.response?.user?.blogs ?? [];
  const blog = blogs.find((candidate) => candidate.primary) ?? blogs[0];
  const identifier = blog?.name ?? blog?.uuid;

  if (!identifier) {
    throw new Error(
      "Could not determine the Tumblr blog identifier from /user/info; pass --blog-identifier explicitly.",
    );
  }

  return identifier;
}

/**
 * Tumblr returns a new access token and refresh token on every exchange and
 * does not say whether the old refresh token stays valid, so store both.
 */
async function finishTumblr(
  context: ProviderContext,
  json: TumblrTokenResponse,
): Promise<ProviderResult> {
  const accessToken = json.access_token as string;
  const identifier = await blogIdentifier(
    accessToken,
    context.values.blog_identifier,
  );
  const expiresAt = expiresAtFromSeconds(json.expires_in);
  const summary = [`Tumblr blog identifier: ${identifier}.`];
  if (expiresAt) summary.push(`Token expires at: ${expiresAt}.`);
  if (json.scope) summary.push(`Granted scopes: ${json.scope}.`);

  return {
    updates: {
      access_token: accessToken,
      refresh_token: json.refresh_token,
      access_token_expires_at: expiresAt,
      blog_identifier: identifier,
    },
    summary,
    warnings: [],
  };
}

export const tumblr: Provider = {
  id: "tumblr",
  label: "Tumblr",
  appSettingsUrl: "https://www.tumblr.com/oauth/apps",
  envDefaults: {
    consumer_key: "TUMBLR_CONSUMER_KEY",
    consumer_secret: "TUMBLR_CONSUMER_SECRET",
    access_token: "TUMBLR_ACCESS_TOKEN",
    refresh_token: "TUMBLR_REFRESH_TOKEN",
    access_token_expires_at: "TUMBLR_ACCESS_TOKEN_EXPIRES_AT",
    blog_identifier: "TUMBLR_BLOG_IDENTIFIER",
    redirect_uri: "TUMBLR_REDIRECT_URI",
  },
  options: [
    {
      flag: "--consumer-key",
      key: "consumer_key",
      description: "Tumblr consumer key.",
    },
    {
      flag: "--consumer-secret",
      key: "consumer_secret",
      description: "Tumblr consumer secret.",
    },
    {
      flag: "--blog-identifier",
      key: "blog_identifier",
      description: "Blog name or UUID; without it, the primary blog.",
    },
  ],
  required: ["consumer_key", "consumer_secret"],
  persist: ["consumer_key", "consumer_secret"],
  defaultRedirectUri: HOSTED_CALLBACK_URI,
  defaultScope: () => "basic write offline_access",
  authorizationUrl(context, state) {
    const url = new URL("https://www.tumblr.com/oauth2/authorize");
    url.searchParams.set("client_id", context.values.consumer_key as string);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", context.scope);
    url.searchParams.set("state", state);
    url.searchParams.set("redirect_uri", context.redirectUri);
    return url.toString();
  },
  async exchangeCode(context, code) {
    const json = await requestToken(
      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: context.values.consumer_key as string,
        client_secret: context.values.consumer_secret as string,
        redirect_uri: context.redirectUri,
      }),
      "Tumblr authorization-code exchange",
    );
    return finishTumblr(context, json);
  },
  refresh: {
    required: ["consumer_key", "consumer_secret", "refresh_token"],
    async run(context) {
      const json = await requestToken(
        new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: context.values.refresh_token as string,
          client_id: context.values.consumer_key as string,
          client_secret: context.values.consumer_secret as string,
        }),
        "Tumblr refresh-token exchange",
      );
      return finishTumblr(context, json);
    },
  },
};
