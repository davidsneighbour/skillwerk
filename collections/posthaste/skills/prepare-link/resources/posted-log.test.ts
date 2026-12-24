// cspell:ignore uuidv fntxtkcy pjwucqwa mddn wwwsu nvhpky tuaspk Prüfe
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import { failureCode } from "./credential-check.ts";
import { publicationDetails } from "./post-crosspost.ts";
import {
  alreadyPostedNetworks,
  appendRecord,
  parseLog,
  publicationEvent,
  readLog,
  uuidv7,
} from "./posted-log.ts";
import { latestPosts } from "./verify-posts.ts";

const RESOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const ARTICLE = "https://example.com/article";
const TOKEN = "fixture-token-do-not-log";

const ajv = new Ajv2020({ allErrors: true, strictRequired: false });
ajv.addFormat("date-time", (value: string) => !Number.isNaN(Date.parse(value)));
ajv.addFormat("iri", (value: string) => URL.canParse(value));
const validate = ajv.compile(
  JSON.parse(
    readFileSync(join(RESOURCE_DIR, "activity-event.v1.schema.json"), "utf8"),
  ) as object,
);

function assertValid(event: unknown): void {
  assert.ok(validate(event), JSON.stringify(validate.errors));
}

function withDirectory(run: (directory: string) => Promise<void> | void) {
  return async () => {
    const directory = mkdtempSync(join(tmpdir(), "posted-log-test-"));
    try {
      await run(directory);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  };
}

const legacy = (network: string, extra: Record<string, unknown> = {}) => ({
  url: ARTICLE,
  networks: { [network]: { url: "https://a.example/1", postedAt: "" } },
  ...extra,
});
const event = (
  type: string,
  network: string,
  extra: Record<string, unknown> = {},
) => ({
  schemaVersion: 1,
  id: "a",
  type,
  occurredAt: "2026-12-24T00:00:00Z",
  producer: { name: "posthaste" },
  source: { url: `${ARTICLE}?utm=1`, canonicalUrl: `${ARTICLE}/` },
  publication: { network },
  ...extra,
});

test("the duplicate check reads legacy, version 1, and newer lines, and survives bad ones", () => {
  const lines = [
    legacy("mastodon"),
    { url: ARTICLE, mastodonUrl: "https://a.example/2" },
    event("publication.created", "bluesky"),
    event("publication.failed", "linkedin", { failure: { message: "x" } }),
    event("publication.created", "tumblr", {
      schemaVersion: 2,
      publication: { network: "tumblr", later: 1 },
    }),
    event("reply.discovered", "threads"),
    event("publication.created", "reddit", { source: undefined }),
    legacy("nostr", { url: 5 }),
    legacy("facebook", { canonicalUrl: 5 }),
    { schemaVersion: "1", type: "publication.created" },
    [],
    null,
  ].map((line) => JSON.stringify(line));
  const { records, counts } = parseLog(
    `${lines.join("\n")}\n\nnot json\n{"schemaVersion":1,"id":"torn`,
  );
  assert.deepEqual(
    alreadyPostedNetworks(records, ARTICLE, [
      "mastodon",
      "bluesky",
      "linkedin",
      "tumblr",
      "threads",
      "reddit",
      "nostr",
      "facebook",
    ]),
    ["mastodon", "bluesky", "tumblr", "facebook"],
  );
  assert.deepEqual(counts, {
    legacy: 3,
    events: {
      "publication.created": 2,
      "publication.failed": 1,
      "reply.discovered": 1,
    },
    newerVersion: 1,
    skipped: 6,
  });
});

test(
  "written events are valid and start on their own line",
  withDirectory(async (directory) => {
    const log = join(directory, "nested", "posted.jsonl");
    const created = publicationEvent({
      sourceUrl: ARTICLE,
      runId: uuidv7(),
      publication: {
        network: "threads",
        url: "https://www.threads.net/@me/post/abc",
        remoteId: "179",
      },
      message: "Prüfe 👋",
    });
    assertValid(created);
    assert.equal(created.content?.length, 7);
    await appendRecord(log, created);
    // A torn write: no final newline.
    writeFileSync(log, `${readFileSync(log, "utf8")}{"torn`);
    await appendRecord(
      log,
      publicationEvent({
        sourceUrl: ARTICLE,
        publication: { network: "tumblr" },
      }),
    );
    const records = await readLog(log);
    assert.deepEqual(
      alreadyPostedNetworks(records, ARTICLE, ["threads", "tumblr"]),
      ["threads", "tumblr"],
    );
    assert.equal(
      latestPosts(records, [ARTICLE], ["threads"])[0]?.record.id,
      "179",
    );
  }),
);

test("a failed event never holds the text and limits the message", () => {
  const failed = publicationEvent({
    sourceUrl: ARTICLE,
    publication: { network: "linkedin" },
    message: "Secret draft",
    failure: { message: "x".repeat(2000), code: "auth" },
  });
  assertValid(failed);
  assert.ok(!JSON.stringify(failed).includes("Secret draft"));
  assert.equal(failed.failure?.message.length, 1000);
});

test("event IDs are ordered version 7 UUIDs", () => {
  assert.match(
    uuidv7(),
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
  );
  assert.ok(uuidv7(1000) < uuidv7(2000));
});

test("unknown addresses are left out and a Nostr note becomes an event ID", () => {
  assert.deepEqual(
    publicationDetails("instagram", { url: "unknown", id: "9" }),
    {
      publication: { network: "instagram", remoteId: "9" },
    },
  );
  // NIP-19 example.
  const uri =
    "nostr:note1fntxtkcy9pjwucqwa9mddn7v03wwwsu9j330jj350nvhpky2tuaspk6nqc";
  const details = publicationDetails("nostr", { url: uri });
  assert.deepEqual(details, {
    publication: {
      network: "nostr",
      remoteId:
        "4cd665db042864ee600ee976d6cfcc7c5ce743859462f94a347cd970d88a5f3b",
    },
    extension: { uri },
  });
  const line = publicationEvent({ sourceUrl: ARTICLE, ...details });
  assertValid(line);
  // The read-back needs the address.
  const { records } = parseLog(JSON.stringify(line));
  assert.equal(latestPosts(records, [ARTICLE])[0]?.record.url, uri);
});

test("failure codes follow the explained causes", () => {
  for (const [raw, code] of [
    ["HTTP 401", "auth"],
    ["Meta error code 190", "auth"],
    ["HTTP 429", "rate-limit"],
    ["getaddrinfo ENOTFOUND host", "network"],
    ["EROFS: read-only", "unknown"],
    ["something else", "unknown"],
  ] as const)
    assert.equal(failureCode(new Error(raw)), code, raw);
});

/** Run the real publisher with a fake npx and a fake Reddit API. */
function publish(
  directory: string,
  comment: "ok" | "fails",
  extra: string[] = [],
  env: string[] = [],
  npxOutput = `HTTP 401 for ${TOKEN} in /home/someone/file`,
) {
  writeFileSync(
    join(directory, ".posthaste.toml"),
    '[credentials]\nuse_global = false\n[paths]\nposted_log = "posted.jsonl"\ndotenv = ".env"\n',
  );
  writeFileSync(
    join(directory, ".env"),
    [
      `LINKEDIN_ACCESS_TOKEN=${TOKEN}`,
      `REDDIT_ACCESS_TOKEN=${TOKEN}`,
      "REDDIT_SUBREDDIT=example",
      "REDDIT_USER_AGENT=test",
      ...env,
    ].join("\n"),
    { mode: 0o600 },
  );
  const npx = join(directory, "npx");
  writeFileSync(npx, `#!/bin/sh\necho "${npxOutput}" >&2\nexit 1\n`);
  chmodSync(npx, 0o755);
  const mock = join(directory, "mock.mjs");
  writeFileSync(
    mock,
    `globalThis.fetch = async (url) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/threads"))
        return Response.json({ error: { code: 100, message: "private-detail" } }, { status: 400 });
      if (path === "/api/submit")
        return Response.json({ json: { data: { name: "t3_abc", url: "https://www.reddit.com/r/example/comments/abc/" } } });
      if (path === "/api/comment")
        return ${comment === "ok"} ? Response.json({ json: { data: { things: [{ data: { permalink: "/r/example/comments/abc/x/def/" } }] } } }) : new Response("{}", { status: 403 });
      if (path === "/api/v1/me")
        return Response.json({ id: "me", name: "me" }, { headers: { "x-oauth-scopes": "*" } });
      return Response.json({ sub: "me", id: "me" });
    };`,
  );
  return spawnSync(
    process.execPath,
    [
      join(RESOURCE_DIR, "post-crosspost.ts"),
      "--message",
      "Approved text",
      "--source-url",
      ARTICLE,
      ...extra,
    ],
    {
      cwd: directory,
      encoding: "utf8",
      env: {
        HOME: directory,
        PATH: `${directory}${delimiter}${process.env.PATH ?? ""}`,
        NODE_OPTIONS: `--import=${mock}`,
        npm_config_cache: directory,
      },
    },
  );
}

const readEvents = (directory: string) =>
  readFileSync(join(directory, "posted.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));

test(
  "one run logs a Reddit post with its comment and a sanitised failure",
  withDirectory((directory) => {
    const result = publish(directory, "ok", ["--to", "linkedin,reddit"]);
    assert.equal(result.status, 1, result.stderr);
    const events = readEvents(directory);
    for (const line of events) assertValid(line);
    const [failed, created] = events;
    assert.equal(failed.type, "publication.failed", result.stderr);
    assert.equal(failed.failure.code, "auth");
    assert.match(failed.failure.message, /^Access token expired/u);
    assert.equal(failed.content.text, undefined);
    assert.equal(created.type, "publication.created");
    assert.deepEqual(created.publication, {
      network: "reddit",
      url: "https://www.reddit.com/r/example/comments/abc/",
      remoteId: "t3_abc",
      parts: [
        {
          role: "comment",
          url: "https://www.reddit.com/r/example/comments/abc/x/def/",
        },
      ],
    });
    assert.equal(created.content.text, "Approved text");
    assert.equal(created.runId, failed.runId);
    assert.notEqual(created.id, failed.id);
    const log = readFileSync(join(directory, "posted.jsonl"), "utf8");
    assert.ok(!log.includes(TOKEN) && !log.includes("/home/"));
  }),
);

test(
  "a failed Reddit comment keeps the post in the log, and a retry skips it",
  withDirectory((directory) => {
    const first = publish(directory, "fails", ["--to", "reddit"]);
    assert.equal(first.status, 1);
    assert.match(first.stderr, /comment failed\. Do not resubmit/u);
    const events = readEvents(directory);
    assert.equal(events.length, 1);
    assertValid(events[0]);
    assert.equal(events[0].type, "publication.created");
    assert.equal(events[0].publication.parts, undefined);
    // The text was only for the comment, so it is not public.
    assert.equal(events[0].content.text, undefined);

    const retry = publish(directory, "ok", ["--to", "reddit"]);
    assert.equal(retry.status, 0, retry.stderr);
    assert.match(retry.stdout, /Already posted to all requested networks/u);
    assert.equal(readEvents(directory).length, 1);
  }),
);

test(
  "--no-log and --dry-run write nothing",
  withDirectory((directory) => {
    for (const flag of ["--no-log", "--dry-run"]) {
      publish(directory, "ok", ["--to", "linkedin,reddit", flag]);
      assert.throws(() => readEvents(directory), /ENOENT/u, flag);
    }
  }),
);

test(
  "network and subprocess text stays out of the log",
  withDirectory((directory) => {
    const values = [
      "NOSTR_PRIVATE_KEY=" + "1".repeat(64),
      "NOSTR_RELAYS=wss://relay.example",
      `THREADS_ACCESS_TOKEN=${TOKEN}`,
      "THREADS_USER_ID=7",
    ];
    for (const [network, api] of [
      ["threads", "{}"],
      ["nostr", "Nostr: private-detail /home/someone/file"],
    ] as const) {
      const result = publish(directory, "ok", ["--to", network], values, api);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /private-detail/u, network);
    }
    const events = readEvents(directory);
    assert.deepEqual(
      events.map((line) => [line.type, line.publication.network]),
      [
        ["publication.failed", "threads"],
        ["publication.failed", "nostr"],
      ],
    );
    for (const line of events) assertValid(line);
    assert.ok(!JSON.stringify(events).includes("private-detail"));
  }),
);
