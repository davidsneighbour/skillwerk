import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadPosthasteConfig } from "../../posthaste-config/resources/config.ts";
import { oauthRedirectInfo } from "./post-crosspost.ts";
import { isProfileUrl, profileLink } from "./profile-links.ts";

const RESOURCE_DIR = dirname(fileURLToPath(import.meta.url));

test("a configured profile_url wins over a derived link", () => {
  assert.deepEqual(
    profileLink(
      "threads",
      { profile_url: "https://example.social/@me", username: "other" },
      "THREADS_PROFILE_URL",
    ),
    {
      url: "https://example.social/@me",
      kind: "profile",
      source: "configured",
    },
  );
  assert.equal(isProfileUrl("http://example.social/@me"), false);
});

test("profile links are derived from stored public values", () => {
  const url = (network: string, values: Record<string, string>) =>
    profileLink(network, values, "X_PROFILE_URL").url;
  assert.equal(
    url("bluesky", { identifier: "@me.bsky.social" }),
    "https://bsky.app/profile/me.bsky.social",
  );
  assert.equal(url("bluesky", { identifier: "me@example.com" }), undefined);
  assert.equal(
    url("threads", { username: "me" }),
    "https://www.threads.com/@me",
  );
  assert.equal(
    url("tumblr", { blog_identifier: "stories" }),
    "https://stories.tumblr.com/",
  );
  assert.equal(
    url("tumblr", { blog_identifier: "blog.example.com" }),
    "https://blog.example.com/",
  );
  assert.equal(url("tumblr", { blog_identifier: "t:abc" }), undefined);
  assert.equal(
    url("facebook", { page_id: "123" }),
    "https://www.facebook.com/123",
  );
  const reddit = profileLink("reddit", { subreddit: "r/test" }, "X");
  assert.deepEqual(reddit, {
    url: "https://www.reddit.com/r/test/",
    kind: "target",
    source: "derived",
  });
});

test("networks without public values name the variable to set", () => {
  const link = profileLink(
    "mastodon",
    { host: "mas.to", access_token: "secret" },
    "MASTODON_PROFILE_URL",
  );
  assert.equal(link.url, undefined);
  assert.match(link.note ?? "", /Set MASTODON_PROFILE_URL/u);
  assert.doesNotMatch(JSON.stringify(link), /secret/u);
});

test("oauthRedirectInfo lists each network's redirect URI and the shared callback page", async () => {
  const home = await mkdtemp(join(tmpdir(), "profile-links-"));
  const config = await loadPosthasteConfig({
    cwd: home,
    globalConfigPath: join(home, "none.toml"),
    projectConfigPath: join(home, "none-project.toml"),
  });
  const info = (await oauthRedirectInfo(config, {
    TUMBLR_REDIRECT_URI: "https://old.example/callback",
  })) as {
    installed: boolean;
    hostedCallbackUrls: string[];
    networks: Record<
      string,
      { redirectUri: string; source: string; flow: string }
    >;
  };
  assert.equal(info.installed, true);
  assert.equal(info.networks.reddit?.flow, "loopback");
  assert.equal(info.networks.threads?.flow, "hosted");
  assert.equal(info.networks.threads?.source, "default");
  assert.equal(
    info.networks.tumblr?.redirectUri,
    "https://old.example/callback",
  );
  assert.equal(info.networks.tumblr?.source, "saved in TUMBLR_REDIRECT_URI");
  assert.deepEqual(info.hostedCallbackUrls, [
    info.networks.threads?.redirectUri,
    "https://old.example/callback",
  ]);

  const missing = await oauthRedirectInfo(
    config,
    {},
    join(RESOURCE_DIR, "no-such-providers.ts"),
  );
  assert.equal(missing.installed, false);
});
