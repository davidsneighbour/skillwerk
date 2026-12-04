import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  checkNpmCache,
  classifyNetwork,
  expiryState,
  type NetworkReadinessInput,
  summariseReadiness,
} from "./readiness.ts";

const NOW = Date.parse("2026-12-04T12:00:00Z");

function input(
  overrides: Partial<NetworkReadinessInput> = {},
): NetworkReadinessInput {
  return {
    network: "mastodon",
    enabled: true,
    missingEnv: [],
    presentEnv: ["MASTODON_ACCESS_TOKEN", "MASTODON_HOST"],
    formatErrors: [],
    expiry: { state: "none" },
    canRefreshWithoutBrowser: false,
    ...overrides,
  };
}

test("expiryState uses per-network warning windows", () => {
  assert.equal(expiryState("tumblr", undefined, NOW).state, "none");
  assert.equal(expiryState("tumblr", "not a date", NOW).state, "invalid");
  assert.equal(
    expiryState("tumblr", "2026-12-04T11:59:00Z", NOW).state,
    "expired",
  );
  assert.equal(
    expiryState("tumblr", "2026-12-04T12:10:00Z", NOW).state,
    "expiring",
  );
  assert.equal(
    expiryState("tumblr", "2026-12-04T13:00:00Z", NOW).state,
    "valid",
  );
  // Threads warns a week ahead, because an expired token needs the browser flow.
  assert.equal(
    expiryState("threads", "2026-12-08T12:00:00Z", NOW).state,
    "expiring",
  );
});

test("missing variables and format errors mean setup, not reauthentication", () => {
  const result = classifyNetwork(
    input({
      missingEnv: ["MASTODON_ACCESS_TOKEN"],
      formatErrors: ["MASTODON_HOST: Use a bare host name."],
    }),
  );
  assert.equal(result.status, "needs_setup");
  assert.match(result.reasons.join(" "), /Missing MASTODON_ACCESS_TOKEN/u);
  assert.match(result.reasons.join(" "), /bare host/u);
  assert.ok(result.actions.length > 0);
});

test("an expired Tumblr token with a refresh token needs no browser", () => {
  const result = classifyNetwork(
    input({
      network: "tumblr",
      expiry: { state: "expired", expiresAt: "2026-12-04T11:00:00Z" },
      canRefreshWithoutBrowser: true,
    }),
  );
  assert.equal(result.status, "needs_reauth");
  assert.match(result.actions.join(" "), /--refresh-existing/u);
});

test("an expired Threads token needs the browser flow", () => {
  const result = classifyNetwork(
    input({
      network: "threads",
      expiry: { state: "expired", expiresAt: "2026-12-04T11:00:00Z" },
    }),
  );
  assert.equal(result.status, "needs_reauth");
  assert.match(result.actions.join(" "), /browser flow/u);
});

test("an expiring token stays ready with a warning", () => {
  const result = classifyNetwork(
    input({
      network: "threads",
      expiry: { state: "expiring", expiresAt: "2026-12-06T00:00:00Z" },
      onlinePassed: true,
    }),
  );
  assert.equal(result.status, "ready");
  assert.equal(result.online, "passed");
  assert.equal(result.warnings.length, 1);
});

test("online failures split into reauthentication and other failures", () => {
  assert.equal(
    classifyNetwork(
      input({
        onlineFailure:
          "Token revoked or for another instance. Create a new token.",
      }),
    ).status,
    "needs_reauth",
  );
  assert.equal(
    classifyNetwork(
      input({
        onlineFailure:
          "Host lookup or connection failed. Check the host and network connection.",
      }),
    ).status,
    "check_failed",
  );
});

test("Meta account mismatches are setup problems with a guide", () => {
  const result = classifyNetwork(
    input({
      network: "instagram",
      onlineFailure:
        "INSTAGRAM_USER_ID is not the Instagram account linked to the Page. Check the ID or link the account (see resources/network-setup/meta.md, parts 1 and 3).",
    }),
  );
  assert.equal(result.status, "needs_setup");
  assert.match(result.actions.join(" "), /network-setup\/meta\.md/u);
});

test("a disabled network is reported but never needs action", () => {
  const result = classifyNetwork(input({ enabled: false, missingEnv: ["X"] }));
  assert.equal(result.status, "disabled");
  assert.deepEqual(result.actions, []);
});

test("summariseReadiness groups networks and includes local problems", () => {
  const networks = [
    classifyNetwork(input({ onlinePassed: true })),
    classifyNetwork(input({ network: "bluesky", missingEnv: ["A"] })),
  ];
  const summary = summariseReadiness(networks, [
    { name: "workspace", ok: true, detail: "" },
  ]);
  assert.deepEqual(summary.ready, ["mastodon"]);
  assert.deepEqual(summary.needsSetup, ["bluesky"]);
  assert.equal(summary.allReady, false);

  const localOnly = summariseReadiness(networks.slice(0, 1), [
    { name: "npm-cache", ok: false, detail: "" },
  ]);
  assert.equal(localOnly.allReady, false);
});

test("checkNpmCache reports an unwritable cache as a local problem", async (t) => {
  if (process.getuid?.() === 0) {
    t.skip("root can write to read-only directories");
    return;
  }
  const root = await mkdtemp(join(tmpdir(), "posthaste-npm-cache-"));
  const writable = await checkNpmCache({
    npm_config_cache: join(root, "missing", "cache"),
  });
  assert.equal(writable.ok, true);

  const locked = join(root, "locked");
  await mkdir(locked);
  await chmod(locked, 0o500);
  const result = await checkNpmCache({ npm_config_cache: locked });
  await chmod(locked, 0o700);
  assert.equal(result.ok, false);
  assert.match(result.detail, /npm_config_cache/u);
});
