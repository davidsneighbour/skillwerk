import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  codeFromPastedCallback,
  createState,
  explainListenError,
  HOSTED_CALLBACK_URI,
  parseRedirectUri,
  updateDotenvContent,
} from "./oauth.ts";
import { PROVIDERS, providerFor } from "./providers/index.ts";
import { missingScopes, redditDefaultScope } from "./providers/reddit.ts";
import {
  applyNetworkFlags,
  chooseRedirectUri,
  parseArgs,
} from "./refresh-token.ts";

// cspell:ignore modposts

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  "refresh-token.ts",
);

/** A temporary project set up with project-only credentials. */
async function project(prefix = "refresh-token-"): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  await writeFile(
    join(dir, ".posthaste.toml"),
    "version = 1\n\n[credentials]\nuse_global = false\n",
  );
  return dir;
}

function runHelper(args: string[], home: string) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: home,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: home },
    timeout: 20_000,
  });
}

test("every provider is complete and uses its own id", () => {
  for (const [id, provider] of Object.entries(PROVIDERS)) {
    assert.equal(provider.id, id);
    assert.ok(provider.envDefaults.redirect_uri, `${id} redirect_uri`);
    for (const key of [
      ...provider.required,
      ...provider.persist,
      ...(provider.refresh?.required ?? []),
      ...provider.options.map((option) => option.key),
    ])
      assert.ok(provider.envDefaults[key], `${id} has no env name for ${key}`);
    parseRedirectUri(provider.defaultRedirectUri);
  }
  assert.equal(PROVIDERS.threads?.defaultRedirectUri, HOSTED_CALLBACK_URI);
  assert.equal(PROVIDERS.tumblr?.defaultRedirectUri, HOSTED_CALLBACK_URI);
  assert.throws(() => providerFor("myspace"), /Supported networks: reddit/u);
});

test("auto-approval asks for the read and modposts scopes", () => {
  assert.equal(redditDefaultScope(undefined), "identity submit");
  assert.equal(redditDefaultScope("false"), "identity submit");
  assert.equal(redditDefaultScope("true"), "identity submit read modposts");
});

test("missingScopes compares the request with the grant", () => {
  assert.deepEqual(
    missingScopes("identity submit read modposts", "identity submit"),
    ["read", "modposts"],
  );
  assert.deepEqual(missingScopes("identity submit", "submit,identity"), []);
  assert.deepEqual(missingScopes("identity submit", "*"), []);
});

test("network flags must belong to the selected network", () => {
  const options = parseArgs([
    "--network",
    "tumblr",
    "--consumer-key",
    "key",
    "--write-env",
  ]);
  applyNetworkFlags(options, providerFor("tumblr"));
  assert.equal(options.values.consumer_key, "key");

  const wrong = parseArgs(["--network", "reddit", "--app-id", "x"]);
  assert.throws(
    () => applyNetworkFlags(wrong, providerFor("reddit")),
    /Unknown option for reddit: --app-id/u,
  );
  assert.throws(() => parseArgs(["--scope"]), /--scope needs a value/u);
});

test("the redirect URI comes from the option, the saved value, or the default", () => {
  const reddit = providerFor("reddit");
  assert.deepEqual(chooseRedirectUri(reddit, "http://localhost:9000/cb", "x"), {
    uri: "http://localhost:9000/cb",
    source: "option",
  });
  assert.deepEqual(chooseRedirectUri(reddit, undefined, "http://[::1]:1/c"), {
    uri: "http://[::1]:1/c",
    source: "saved",
  });
  assert.equal(
    chooseRedirectUri(reddit, undefined, undefined).uri,
    "http://127.0.0.1:8765/callback",
  );
});

test("redirect URIs are checked", () => {
  assert.throws(
    () => parseRedirectUri("http://example.com/callback"),
    /must use https/u,
  );
  assert.throws(
    () => parseRedirectUri("http://127.0.0.1/callback"),
    /explicit local port/u,
  );
  assert.throws(() => parseRedirectUri("ftp://127.0.0.1:1/"), /http/u);
});

test("a pasted callback must carry this run's state", () => {
  const state = createState("tumblr");
  assert.match(state, /^tumblr\.[\w-]{32}$/u);
  const callback = new URL(HOSTED_CALLBACK_URI);
  callback.searchParams.set("code", "abc");
  callback.searchParams.set("state", state);
  assert.equal(codeFromPastedCallback(callback.href, state, "Tumblr"), "abc");
  assert.equal(
    codeFromPastedCallback("  bare-code ", state, "Tumblr"),
    "bare-code",
  );
  callback.searchParams.set("state", createState("tumblr"));
  assert.throws(
    () => codeFromPastedCallback(callback.href, state, "Tumblr"),
    /state mismatch/u,
  );
  assert.throws(
    () =>
      codeFromPastedCallback(
        `${HOSTED_CALLBACK_URI}?error=access_denied`,
        state,
        "Tumblr",
      ),
    /Tumblr returned OAuth error: access_denied/u,
  );
});

test("dotenv updates keep other lines and do not expand replacement patterns", () => {
  const next = updateDotenvContent("# keep\nexport A_TOKEN=old\nOTHER=1", {
    A_TOKEN: "x$1y$&",
    B_TOKEN: "new",
  });
  assert.equal(
    next,
    '# keep\nexport A_TOKEN="x\\$1y\\$&"\nOTHER=1\nB_TOKEN="new"\n',
  );
});

test("a used port gives a clear message that names the port", () => {
  const error = Object.assign(new Error("listen EADDRINUSE"), {
    code: "EADDRINUSE",
  });
  const message = explainListenError(
    error,
    "http://127.0.0.1:8765/callback",
    "https://www.reddit.com/prefs/apps",
  ).message;
  assert.match(message, /Port 8765 on 127\.0\.0\.1 is already in use/u);
  assert.match(message, /Do not stop that program/u);
  assert.match(message, /--redirect-uri/u);
});

test("the helper needs --network and --write-env", async () => {
  const dir = await mkdtemp(join(tmpdir(), "refresh-token-"));
  const noNetwork = runHelper(["--write-env"], dir);
  assert.equal(noNetwork.status, 1);
  assert.match(noNetwork.stderr, /Missing --network/u);
  const noWrite = runHelper(["--network", "threads"], dir);
  assert.equal(noWrite.status, 1);
  assert.match(noWrite.stderr, /without --write-env/u);
  const noRefresh = runHelper(
    ["--network", "reddit", "--write-env", "--refresh-existing"],
    dir,
  );
  assert.equal(noRefresh.status, 1);
  assert.match(noRefresh.stderr, /Reddit has no --refresh-existing flow/u);
  const list = runHelper(["--list-networks"], dir);
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /^tumblr\tTumblr\t/mu);
});

test("the helper stops in a project without Posthaste setup", async () => {
  const dir = await mkdtemp(join(tmpdir(), "refresh-token-"));
  const run = runHelper(["--network", "tumblr", "--write-env"], dir);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Cannot store Tumblr credentials/u);
  assert.match(run.stderr, /posthaste-config init project/u);
  await writeFile(join(dir, ".posthaste.toml"), "version = 1\n");
  const unset = runHelper(["--network", "tumblr", "--write-env"], dir);
  assert.equal(unset.status, 1);
  assert.match(unset.stderr, /\[credentials\]\.use_global/u);
});

test("the helper refuses a project .env that Git does not ignore", async () => {
  const dir = await project();
  spawnSync("git", ["init", "-q"], { cwd: dir });
  const run = runHelper(["--network", "tumblr", "--write-env"], dir);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Git does not ignore it/u);
  await writeFile(join(dir, ".gitignore"), ".env\n");
  const ignored = runHelper(["--network", "tumblr", "--write-env"], dir);
  assert.doesNotMatch(ignored.stderr, /Git does not ignore it/u);
  assert.match(ignored.stderr, /Missing --consumer-key/u);
});

test("a refresh names the missing stored values and writes nothing", async () => {
  const dir = await project();
  const dotenv = join(dir, ".env");
  await writeFile(dotenv, "TUMBLR_CONSUMER_KEY=fixture\n", { mode: 0o600 });
  const run = runHelper(
    [
      "--network",
      "tumblr",
      "--write-env",
      "--refresh-existing",
      "--dotenv",
      dotenv,
    ],
    dir,
  );
  assert.equal(run.status, 1);
  assert.match(
    run.stderr,
    /Missing --consumer-secret or TUMBLR_CONSUMER_SECRET, TUMBLR_REFRESH_TOKEN\./u,
  );
  assert.equal(await readFile(dotenv, "utf8"), "TUMBLR_CONSUMER_KEY=fixture\n");
});

test("the helper stops with the port message when the port is taken", async () => {
  const blocker = createServer();
  await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
  const address = blocker.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const dir = await project();
  const dotenv = join(dir, ".env");
  await writeFile(
    dotenv,
    `REDDIT_CLIENT_ID=fixture\nREDDIT_CLIENT_SECRET=fixture\nREDDIT_USER_AGENT=test/1.0\nREDDIT_REDIRECT_URI=http://127.0.0.1:${address.port}/callback\n`,
    { mode: 0o600 },
  );
  try {
    const run = runHelper(
      ["--network", "reddit", "--write-env", "--no-open", "--dotenv", dotenv],
      dir,
    );
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stdout, /Redirect URI \(saved in REDDIT_REDIRECT_URI\)/u);
    assert.match(run.stderr, new RegExp(`Port ${address.port} on 127`, "u"));
  } finally {
    blocker.close();
  }
});

test("cancelling a callback listener after a launcher failure releases the port", async () => {
  const { startAuthorizationServer } = await import("./oauth.ts");
  const listener = startAuthorizationServer({
    redirectUrl: new URL("http://127.0.0.1:0/callback"),
    expectedState: "test",
    timeoutMs: 10000,
    label: "Test",
    appSettingsUrl: "https://example.com",
  });
  await listener.ready;
  listener.cancel();
  await assert.rejects(listener.code, /cancelled/);
});

test("--config loads an explicit config file, and a missing one stops the helper", async () => {
  const options = parseArgs([
    "--network",
    "tumblr",
    "--config",
    "team.toml",
    "--write-env",
  ]);
  assert.equal(options.configPath, "team.toml");
  assert.deepEqual(options.networkFlags, []);

  const dir = await mkdtemp(join(tmpdir(), "refresh-token-"));
  await writeFile(
    join(dir, ".posthaste.toml"),
    "[credentials]\nuse_global = false\n",
  );
  const run = runHelper(
    ["--network", "tumblr", "--write-env", "--config", "team.toml"],
    dir,
  );
  assert.equal(run.status, 1);
  assert.ok(
    run.stderr.includes(
      `Explicit Posthaste config file not found: ${join(dir, "team.toml")}`,
    ),
    run.stderr,
  );
});
