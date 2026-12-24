import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseManualPostUrl } from "./record-manual-post.ts";

const RESOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const RECORD = join(RESOURCE_DIR, "record-manual-post.ts");
const CHECK = join(RESOURCE_DIR, "check-posted-log.ts");

test("X and Patreon post URLs are validated and normalised", () => {
  assert.deepEqual(
    parseManualPostUrl("x", "https://twitter.com/some_user/status/1234567890"),
    { url: "https://x.com/some_user/status/1234567890", id: "1234567890" },
  );
  assert.deepEqual(
    parseManualPostUrl("x", "https://mobile.x.com/some_user/status/42/"),
    { url: "https://x.com/some_user/status/42", id: "42" },
  );
  assert.deepEqual(
    parseManualPostUrl(
      "patreon",
      "https://www.patreon.com/posts/my-new-article-123456",
    ),
    {
      url: "https://www.patreon.com/posts/my-new-article-123456",
      id: "123456",
    },
  );
  for (const [network, value] of [
    ["x", "https://x.com/some_user"],
    ["x", "http://x.com/some_user/status/1"],
    ["x", "https://example.com/some_user/status/1"],
    ["patreon", "https://www.patreon.com/c/creator"],
  ] as const)
    assert.throws(
      () => parseManualPostUrl(network, value),
      /looks like|https/u,
    );
});

test("a recorded manual post is found by the duplicate check and not recorded twice", async () => {
  const root = await mkdtemp(join(tmpdir(), "manual-post-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  await mkdir(home, { recursive: true });
  await mkdir(cwd, { recursive: true });
  const log = join(root, "posted.jsonl");
  const run = (script: string, args: string[]) =>
    spawnSync(process.execPath, [script, ...args, "--log-path", log], {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "", HOME: home },
    });
  const args = [
    "--url",
    "https://example.com/article/",
    "--network",
    "twitter",
    "--post-url",
    "https://x.com/some_user/status/99",
  ];

  const dry = run(RECORD, [...args, "--dry-run"]);
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(JSON.parse(dry.stdout).recorded, false);

  const first = run(RECORD, args);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(JSON.parse(first.stdout).recorded, true);
  const line = JSON.parse((await readFile(log, "utf8")).trim());
  assert.equal(line.type, "publication.created");
  assert.deepEqual(line.publication, {
    network: "x",
    url: "https://x.com/some_user/status/99",
    remoteId: "99",
  });
  assert.deepEqual(line.extensions, { posthaste: { manual: true } });

  const second = run(RECORD, args);
  assert.equal(JSON.parse(second.stdout).recorded, false);
  assert.match(JSON.parse(second.stdout).reason, /already has x/u);

  const checked = run(CHECK, [
    "--url",
    "https://example.com/article",
    "--to",
    "x,mastodon",
  ]);
  assert.equal(checked.status, 0, checked.stderr);
  const report = JSON.parse(checked.stdout);
  assert.deepEqual(report.postedNetworks, ["x"]);
  assert.deepEqual(report.missingNetworks, ["mastodon"]);

  // x is never a default target.
  const defaults = JSON.parse(
    run(CHECK, ["--url", "https://example.com/article"]).stdout,
  );
  assert.ok(!defaults.missingNetworks.includes("x"));
  assert.ok(!defaults.postedNetworks.includes("x"));
});

test("a recorded manual post is given to the global after_event hook", async () => {
  const home = await mkdtemp(join(tmpdir(), "manual-hook-"));
  const config = join(home, ".config", "posthaste");
  await mkdir(config, { recursive: true });
  const code =
    "const fs = require('node:fs'); fs.appendFileSync('received.jsonl', fs.readFileSync(0))";
  await writeFile(
    join(config, "config.toml"),
    `[hooks]\nafter_event = ${JSON.stringify([process.execPath, "-e", code])}\n`,
  );
  const log = join(home, "posted.jsonl");
  const run = (...extra: string[]) =>
    spawnSync(
      process.execPath,
      [
        RECORD,
        "--url",
        "https://example.com/article/",
        "--network",
        "x",
        "--post-url",
        "https://x.com/some_user/status/99",
        "--log-path",
        log,
        ...extra,
      ],
      {
        cwd: home,
        encoding: "utf8",
        env: { PATH: process.env.PATH ?? "", HOME: home },
      },
    );
  // A dry run and an entry that is already logged write no event.
  assert.equal(run("--dry-run").status, 0);
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(JSON.parse(first.stdout).recorded, true);
  assert.equal(JSON.parse(run().stdout).recorded, false);
  const received = await readFile(join(home, "received.jsonl"), "utf8");
  assert.equal(received, await readFile(log, "utf8"));
});
