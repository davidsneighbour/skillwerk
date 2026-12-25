import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadPosthasteConfig } from "../../posthaste-config/resources/config.ts";
import {
  bundledSchema,
  validateConfig,
} from "../../posthaste-config/resources/skillwerk-config.ts";
import {
  blueskyPostAddress,
  canonicalMastodonUrl,
  crosspostEnvironment,
  ensureWritableNpmCache,
  publicationDetails,
  refreshTumblrToken,
  selectNetworks,
  splitPreflight,
} from "./post-crosspost.ts";

const RESOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const POST_CROSSPOST = join(RESOURCE_DIR, "post-crosspost.ts");
const CHECK_POSTED_LOG = join(RESOURCE_DIR, "check-posted-log.ts");
const SECRET = "fixture-secret-value-do-not-print";

interface Sandbox {
  home: string;
  cwd: string;
  globalConfigPath: string;
  projectConfigPath: string;
}

/**
 * A temporary home and project. The project gets a `.posthaste.toml` that
 * uses the global credentials, unless `projectToml` is null (no file) or
 * sets `[credentials]` itself.
 */
async function sandbox(
  globalToml?: string,
  projectToml?: string | null,
  dotenv?: string,
): Promise<Sandbox> {
  const root = await mkdtemp(join(tmpdir(), "prepare-link-test-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  const globalConfigPath = join(home, ".config", "posthaste", "config.toml");
  const projectConfigPath = join(cwd, ".posthaste.toml");

  await mkdir(dirname(globalConfigPath), { recursive: true });
  await mkdir(cwd, { recursive: true });

  if (globalToml) {
    await writeFile(globalConfigPath, globalToml, "utf8");
  }

  if (projectToml !== null) {
    const content = projectToml ?? "";
    await writeFile(
      projectConfigPath,
      content.includes("[credentials]")
        ? content
        : `${content}\n[credentials]\nuse_global = true\n`,
      "utf8",
    );
  }

  if (dotenv) {
    await writeFile(join(home, ".env"), dotenv, {
      encoding: "utf8",
      mode: 0o600,
    });
  }

  return { home, cwd, globalConfigPath, projectConfigPath };
}

function run(
  script: string,
  box: Sandbox,
  args: string[],
  env: Record<string, string> = {},
): { status: number | null; stdout: string; stderr: string } {
  // Start from an empty environment so real credentials never reach the script.
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: box.cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: box.home, ...env },
  });

  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

test("--info reports config sources, provenance, and env names without values", async () => {
  const box = await sandbox(
    `
[posting]
default_networks = ["mastodon"]
`,
    `
[posting]
default_networks = ["mastodon", "linkedin"]

[networks.mastodon.env]
access_token = "POSTHASTE_MASTODON_TOKEN"
`,
    `LINKEDIN_ACCESS_TOKEN=${SECRET}\n`,
  );
  const result = run(POST_CROSSPOST, box, ["--info"], {
    POSTHASTE_MASTODON_TOKEN: SECRET,
    MASTODON_HOST: "mastodon.example",
  });

  assert.equal(result.status, 0, result.stderr);
  const info = JSON.parse(result.stdout) as Record<string, unknown> & {
    supportedNetworks: Record<
      string,
      { env: Record<string, string>; envProvenance: Record<string, string> }
    >;
  };

  assert.equal(info.globalConfigPath, box.globalConfigPath);
  assert.equal(info.globalConfigPresent, true);
  assert.equal(info.projectConfigPath, box.projectConfigPath);
  assert.equal(info.projectConfigPresent, true);
  assert.equal(info.skillwerkGlobalConfigPresent, false);
  assert.equal(
    info.skillwerkProjectConfigPath,
    join(box.cwd, ".skillwerk.toml"),
  );
  // Each variable that a network reads must be a valid configuration key.
  for (const [network, { env }] of Object.entries(info.supportedNetworks))
    assert.deepEqual(
      validateConfig(bundledSchema(), { networks: { [network]: { env } } }),
      [],
    );
  assert.deepEqual(info.effectiveDefaultNetworks, ["mastodon", "linkedin"]);
  assert.equal(info.effectiveDefaultNetworksProvenance, "project");
  assert.equal(info.dotenvPath, join(box.home, ".env"));
  assert.equal(info.dotenvPathProvenance, "default");
  assert.equal(
    info.supportedNetworks.mastodon?.env.access_token,
    "POSTHASTE_MASTODON_TOKEN",
  );
  assert.equal(
    info.supportedNetworks.mastodon?.envProvenance.access_token,
    "project",
  );
  assert.deepEqual(info.configuredNetworks, ["mastodon", "linkedin"]);
  assert.doesNotMatch(result.stdout, new RegExp(SECRET, "u"));
  assert.doesNotMatch(result.stderr, new RegExp(SECRET, "u"));
});

test("--to overrides posting.default_networks", async () => {
  const box = await sandbox(`
[posting]
default_networks = ["mastodon"]
`);
  const result = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", "Hello", "--to", "linkedin"],
    { LINKEDIN_ACCESS_TOKEN: SECRET },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Dry run for linkedin\./u);
  assert.doesNotMatch(result.stdout, /Dry run for mastodon\./u);
  assert.doesNotMatch(result.stdout, new RegExp(SECRET, "u"));
});

test("posting.default_networks selects networks when --to is absent", async () => {
  const box = await sandbox(`
[posting]
default_networks = ["linkedin"]
`);
  const result = run(POST_CROSSPOST, box, ["--dry-run", "--message", "Hi"], {
    LINKEDIN_ACCESS_TOKEN: SECRET,
    MASTODON_ACCESS_TOKEN: SECRET,
    MASTODON_HOST: "mastodon.example",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Dry run for linkedin\./u);
  assert.doesNotMatch(result.stdout, /Dry run for mastodon\./u);
});

test("--to with a disabled network fails before publishing", async () => {
  const box = await sandbox(`
[networks.linkedin]
enabled = false
`);
  const result = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", "Hello", "--to", "linkedin"],
    { LINKEDIN_ACCESS_TOKEN: SECRET },
  );

  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /explicit network selection includes disabled network linkedin; networks\.linkedin\.enabled is false \(from global\)/u,
  );
  assert.doesNotMatch(result.stdout, /Dry run for/u);
});

test("renamed Crosspost variables are mapped to the names Crosspost reads", async () => {
  const box = await sandbox(`
[networks.mastodon.env]
access_token = "POSTHASTE_MASTODON_TOKEN"
`);
  const result = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", "Hello", "--to", "mastodon"],
    {
      POSTHASTE_MASTODON_TOKEN: SECRET,
      MASTODON_HOST: "mastodon.example",
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(
    result.stdout,
    /Crosspost env mapping: POSTHASTE_MASTODON_TOKEN -> MASTODON_ACCESS_TOKEN/u,
  );
  assert.doesNotMatch(result.stdout, new RegExp(SECRET, "u"));
});

test("crosspostEnvironment passes only the variables of its networks", async () => {
  const box = await sandbox(`
[paths]
dotenv = "~/custom.env"

[networks.mastodon.env]
access_token = "POSTHASTE_TEST_ONLY_MASTODON_TOKEN"
`);
  const config = await loadPosthasteConfig({
    cwd: box.cwd,
    globalConfigPath: box.globalConfigPath,
    projectConfigPath: box.projectConfigPath,
    knownNetworks: ["mastodon", "linkedin"],
  });
  const { env, renamed } = crosspostEnvironment(
    config,
    ["mastodon", "linkedin"],
    {
      POSTHASTE_TEST_ONLY_MASTODON_TOKEN: SECRET,
      LINKEDIN_ACCESS_TOKEN: "linkedin",
      NOSTR_PRIVATE_KEY: "not selected",
      NODE_OPTIONS: "--import=./project.mjs",
      npm_config_registry: "https://project.example",
    },
  );

  assert.equal(env.MASTODON_ACCESS_TOKEN, SECRET);
  assert.deepEqual(renamed, {
    POSTHASTE_TEST_ONLY_MASTODON_TOKEN: "MASTODON_ACCESS_TOKEN",
  });
  assert.equal(env.LINKEDIN_ACCESS_TOKEN, "linkedin");
  for (const name of [
    "CROSSPOST_DOTENV",
    "NOSTR_PRIVATE_KEY",
    "NODE_OPTIONS",
    "npm_config_registry",
  ])
    assert.equal(env[name], process.env[name], name);
  assert.doesNotMatch(JSON.stringify(renamed), new RegExp(SECRET, "u"));
});

test("explicit --dotenv wins over CROSSPOST_DOTENV for Crosspost", async () => {
  const box = await sandbox();
  const explicitDotenv = join(box.cwd, "explicit.env");
  await writeFile(explicitDotenv, `LINKEDIN_ACCESS_TOKEN=${SECRET}\n`, "utf8");
  const result = run(
    POST_CROSSPOST,
    box,
    [
      "--dry-run",
      "--message",
      "Hello",
      "--to",
      "linkedin",
      "--dotenv",
      explicitDotenv,
    ],
    { CROSSPOST_DOTENV: join(box.home, "other.env") },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(
    result.stdout,
    new RegExp(`Dotenv file: ${explicitDotenv}`, "u"),
  );
});

test("selectNetworks prefers --to, then configured defaults, then credentials", async () => {
  const box = await sandbox(
    undefined,
    `
[posting]
default_networks = ["mastodon"]
`,
  );
  const config = await loadPosthasteConfig({
    cwd: box.cwd,
    globalConfigPath: box.globalConfigPath,
    projectConfigPath: box.projectConfigPath,
    knownNetworks: ["mastodon", "linkedin"],
  });

  assert.deepEqual(
    selectNetworks({ targetNetworks: ["linkedin"] }, config, {}),
    ["linkedin"],
  );
  assert.deepEqual(selectNetworks({ targetNetworks: [] }, config, {}), [
    "mastodon",
  ]);
});

test("check-posted-log reports against configured default networks", async () => {
  const box = await sandbox(`
[posting]
default_networks = ["mastodon", "bluesky"]
`);
  const result = run(CHECK_POSTED_LOG, box, [
    "--url",
    "https://example.com/post",
  ]);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).missingNetworks, [
    "mastodon",
    "bluesky",
  ]);
});

test("broken session values block all publishing and do not leak credentials", async () => {
  for (const override of [
    'MASTODON_HOST="https://mas.to"',
    "export BLUESKY_HOST='bsky.social/'",
    "BLUESKY_HOST=bsky.app",
    "BLUESKY_IDENTIFIER=old.example",
  ]) {
    const box = await sandbox(
      undefined,
      undefined,
      `MASTODON_HOST=mas.to\nMASTODON_ACCESS_TOKEN=${SECRET}\nBLUESKY_HOST=bsky.social\nBLUESKY_IDENTIFIER=current.example\nBLUESKY_PASSWORD=xxxx-xxxx-xxxx-xxxx`,
    );
    await writeFile(join(box.cwd, ".env"), override);
    const mock = join(box.cwd, "mock.mjs");
    await writeFile(
      mock,
      `globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).includes('createSession') ? {} : { id: '123' }), { status: String(url).includes('createSession') ? 401 : 200, headers: { 'content-type': 'application/json' } });`,
    );
    // An isolated PATH stub ensures a regression cannot invoke the real publisher.
    await writeFile(
      join(box.cwd, "npx"),
      "#!/bin/sh\necho PUBLISH_ATTEMPT >&2\nexit 99\n",
      { mode: 0o700 },
    );
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        mock,
        POST_CROSSPOST,
        "--to",
        "mastodon,bluesky",
        "--message",
        "fixture",
        "--no-log",
      ],
      {
        cwd: box.cwd,
        encoding: "utf8",
        env: { HOME: box.home, PATH: box.cwd },
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Nothing published/);
    assert.ok(!result.stderr.includes("PUBLISH_ATTEMPT"));
    assert.ok(!result.stderr.includes(SECRET));
    assert.ok(!result.stderr.includes("old.example"));
    assert.match(result.stderr, /project:|current full handle/);
  }
});

test("--info shows credential sources and partial project override warning", async () => {
  const box = await sandbox(
    undefined,
    undefined,
    `BLUESKY_HOST=bsky.social\nBLUESKY_IDENTIFIER=current.example\nBLUESKY_PASSWORD=${SECRET}`,
  );
  await writeFile(join(box.cwd, ".env"), 'export BLUESKY_HOST="bsky.app"');
  const result = run(POST_CROSSPOST, box, ["--info", "--to", "bluesky"]);
  assert.equal(result.status, 0);
  const info = JSON.parse(result.stdout) as {
    credentialSources: { bluesky: Record<string, string> };
    credentialErrors: string[];
  };
  assert.match(info.credentialSources.bluesky.BLUESKY_HOST ?? "", /^project:/);
  assert.match(
    info.credentialSources.bluesky.BLUESKY_PASSWORD ?? "",
    /^global:/,
  );
  assert.equal(info.credentialErrors.length, 2);
  assert.match(info.credentialErrors[0] ?? "", /a file of the project, or/);
  assert.match(info.credentialErrors[1] ?? "", /not a PDS\/API server/);
  assert.match(result.stderr, /only some credential keys/);
  assert.ok(!`${result.stdout}${result.stderr}`.includes(SECRET));
});

test("--check needs no message and aggregates authentication failures", async () => {
  const box = await sandbox(
    undefined,
    undefined,
    `MASTODON_HOST=mas.to\nMASTODON_ACCESS_TOKEN=${SECRET}\nBLUESKY_HOST=bsky.social\nBLUESKY_IDENTIFIER=current.example\nBLUESKY_PASSWORD=xxxx-xxxx-xxxx-xxxx`,
  );
  const mock = join(box.cwd, "mock.mjs");
  await writeFile(
    mock,
    `globalThis.fetch = async () => new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } });`,
  );
  const result = spawnSync(
    process.execPath,
    ["--import", mock, POST_CROSSPOST, "--check", "--to", "mastodon,bluesky"],
    { cwd: box.cwd, encoding: "utf8", env: { HOME: box.home, PATH: box.cwd } },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /mastodon:.*Token revoked/);
  assert.match(result.stderr, /bluesky:.*Session authentication failed/);
  assert.ok(!result.stderr.includes(SECRET));
});

test("Mastodon accepts 500 characters and rejects 501 before publishing", async () => {
  const box = await sandbox();
  const env = {
    MASTODON_ACCESS_TOKEN: SECRET,
    MASTODON_HOST: "mastodon.example",
  };
  // Include a URL, hashtags, and a non-BMP character in the complete message.
  const suffix = " https://example.com #test 🐘";
  const message = "a".repeat(500 - [...suffix].length) + suffix;
  const accepted = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", message, "--to", "mastodon"],
    env,
  );
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.stdout, /Dry run for mastodon\./u);
  assert.match(accepted.stdout, /Characters: 500/u);

  const rejected = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", `${message}a`, "--to", "mastodon"],
    env,
  );
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /mastodon: 501\/500 characters/u);
  assert.doesNotMatch(rejected.stdout, /Dry run for mastodon/u);
});

test("--image-url passes the URL to pinned Crosspost and needs alt text", async () => {
  const box = await sandbox();
  const env = {
    MASTODON_ACCESS_TOKEN: SECRET,
    MASTODON_HOST: "mastodon.example",
  };
  const base = ["--dry-run", "--message", "fixture", "--to", "mastodon"];

  const accepted = run(
    POST_CROSSPOST,
    box,
    [
      ...base,
      "--image-url",
      "https://example.com/cover.jpg",
      "--image-alt",
      "Cover image",
    ],
    env,
  );
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(
    accepted.stdout,
    /"--package=@humanwhocodes\/crosspost@\^1\.1\.0"/u,
  );
  assert.match(
    accepted.stdout,
    /"--image-url" "https:\/\/example\.com\/cover\.jpg" "--image-alt" "Cover image"/u,
  );
  assert.doesNotMatch(accepted.stdout, /"--image" /u);

  const noAlt = run(
    POST_CROSSPOST,
    box,
    [...base, "--image-url", "https://example.com/cover.jpg"],
    env,
  );
  assert.equal(noAlt.status, 1);
  assert.match(noAlt.stderr, /--image-alt is required when --image-url/u);

  const badProtocol = run(
    POST_CROSSPOST,
    box,
    [...base, "--image-url", "file:///tmp/cover.jpg", "--image-alt", "x"],
    env,
  );
  assert.equal(badProtocol.status, 1);
  assert.match(badProtocol.stderr, /must use http: or https:/u);

  await writeFile(join(box.cwd, "shot.png"), "fixture");
  const both = run(
    POST_CROSSPOST,
    box,
    [
      ...base,
      "--image",
      "shot.png",
      "--image-url",
      "https://example.com/cover.jpg",
      "--image-alt",
      "x",
    ],
    env,
  );
  assert.equal(both.status, 1);
  assert.match(both.stderr, /cannot be used together/u);
});

const PNG_BYTES = "0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a";
const WEBP_BYTES =
  "0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50";

test("--image-url is downloaded to a local file for Tumblr before publishing", async () => {
  const box = await sandbox();
  const mock = join(box.cwd, "mock.mjs");
  const stubLog = join(box.cwd, "stub.log");
  // The stub stands in for the direct Tumblr script and records whether the
  // downloaded image file exists while it runs.
  const stub = join(box.cwd, "node");
  await writeFile(
    stub,
    `#!/bin/sh
while [ $# -gt 0 ]; do
  if [ "$1" = "--image" ]; then
    [ "\${2%.png}" != "$2" ] || { echo "bad extension $2" >> "${stubLog}"; exit 2; }
    [ -s "$2" ] && printf "downloaded" >> "${stubLog}"
  fi
  shift
done
echo '{"url":"https://fixture.tumblr.com/post/1"}'
`,
    { mode: 0o700 },
  );
  const env = {
    HOME: box.home,
    PATH: box.cwd,
    TUMBLR_ACCESS_TOKEN: SECRET,
    TUMBLR_BLOG_IDENTIFIER: "fixture.tumblr.com",
  };
  const args = [
    "--import",
    mock,
    POST_CROSSPOST,
    "--message",
    "fixture",
    "--to",
    "tumblr",
    "--image-url",
    "https://example.com/cover",
    "--image-alt",
    "Cover image",
    "--no-log",
  ];

  await writeFile(
    mock,
    `globalThis.fetch = async () => new Response(new Uint8Array([${PNG_BYTES}]), { status: 200 });`,
  );
  const accepted = spawnSync(process.execPath, args, {
    cwd: box.cwd,
    encoding: "utf8",
    env,
  });
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.stdout, /tumblr: https:\/\/fixture\.tumblr\.com/u);
  assert.equal(await readFile(stubLog, "utf8"), "downloaded");

  await writeFile(
    mock,
    `globalThis.fetch = async () => new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } });`,
  );
  await rm(stubLog, { force: true });
  const rejected = spawnSync(process.execPath, args, {
    cwd: box.cwd,
    encoding: "utf8",
    env,
  });
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /did not return an image/u);
  assert.match(rejected.stderr, /Published before failure: none/u);
  assert.ok(!existsSync(stubLog));
  assert.ok(!`${rejected.stdout}${rejected.stderr}`.includes(SECRET));
});

test("--image-url in WebP format stops Crosspost networks before publishing", async () => {
  const box = await sandbox();
  const mock = join(box.cwd, "mock.mjs");
  await writeFile(
    mock,
    `globalThis.fetch = async () => new Response(new Uint8Array([${WEBP_BYTES}]), { status: 200, headers: { "content-type": "image/webp" } });`,
  );
  // An isolated PATH stub ensures a regression cannot invoke the real publisher.
  await writeFile(
    join(box.cwd, "npx"),
    "#!/bin/sh\necho PUBLISH_ATTEMPT >&2\nexit 99\n",
    { mode: 0o700 },
  );
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      mock,
      POST_CROSSPOST,
      "--message",
      "fixture",
      "--to",
      "mastodon",
      "--image-url",
      "https://example.com/cover.webp",
      "--image-alt",
      "Cover image",
      "--no-log",
    ],
    {
      cwd: box.cwd,
      encoding: "utf8",
      env: {
        HOME: box.home,
        PATH: box.cwd,
        MASTODON_ACCESS_TOKEN: SECRET,
        MASTODON_HOST: "mastodon.example",
      },
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /WEBP image\. Crosspost accepts only PNG/u);
  assert.ok(!result.stderr.includes("PUBLISH_ATTEMPT"));
  assert.ok(!result.stderr.includes(SECRET));
});

test("Meta dry runs route network-specific files without exposing credentials", async () => {
  const box = await sandbox(
    undefined,
    undefined,
    `FACEBOOK_PAGE_ACCESS_TOKEN=${SECRET}\nFACEBOOK_PAGE_ID=123\nINSTAGRAM_USER_ID=456\n`,
  );
  await writeFile(join(box.cwd, "draft.txt"), "Default");
  await writeFile(join(box.cwd, "draft.facebook.txt"), "Facebook caption");
  await writeFile(join(box.cwd, "draft.instagram.txt"), "Instagram caption");
  const result = run(POST_CROSSPOST, box, [
    "--dry-run",
    "--to",
    "facebook,instagram",
    "--message-file",
    "draft.txt",
    "--image-url",
    "https://cdn.example/image.jpg",
    "--image-alt",
    "Image description",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /post-facebook\.ts/u);
  assert.match(result.stdout, /draft\.facebook\.txt/u);
  assert.match(result.stdout, /post-instagram\.ts/u);
  assert.match(result.stdout, /draft\.instagram\.txt/u);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(SECRET, "u"));
});

test("Meta networks use the existing per-network duplicate history", async () => {
  const box = await sandbox(
    undefined,
    '[paths]\nposted_log = "posted.jsonl"\n',
  );
  await writeFile(
    join(box.cwd, "posted.jsonl"),
    `${JSON.stringify({
      url: "https://example.com/article",
      networks: {
        facebook: {
          url: "https://www.facebook.com/123_456",
          postedAt: "2026-12-04T00:00:00Z",
        },
      },
    })}\n`,
  );
  const result = run(CHECK_POSTED_LOG, box, [
    "--url",
    "https://example.com/article",
    "--to",
    "facebook,instagram",
  ]);
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.deepEqual(value.postedNetworks, ["facebook"]);
  assert.deepEqual(value.missingNetworks, ["instagram"]);
});

test("--ready groups networks, checks the workspace, and never prints values", async () => {
  const box = await sandbox(
    undefined,
    `version = 1\n[posting]\ndefault_networks = ["mastodon", "bluesky", "tumblr"]\n`,
    [
      "MASTODON_HOST=mas.to",
      `MASTODON_ACCESS_TOKEN=${SECRET}`,
      "BLUESKY_HOST=bsky.social",
      `TUMBLR_ACCESS_TOKEN=${SECRET}`,
      "TUMBLR_BLOG_IDENTIFIER=fixture.tumblr.com",
      "TUMBLR_ACCESS_TOKEN_EXPIRES_AT=2000-01-01T00:00:00Z",
      `TUMBLR_REFRESH_TOKEN=${SECRET}`,
    ].join("\n"),
  );
  const mock = join(box.cwd, "mock.mjs");
  await writeFile(
    mock,
    `globalThis.fetch = async () => new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } });`,
  );
  const result = spawnSync(
    process.execPath,
    ["--import", mock, POST_CROSSPOST, "--ready"],
    {
      cwd: box.cwd,
      encoding: "utf8",
      env: {
        HOME: box.home,
        PATH: process.env.PATH ?? "",
        npm_config_cache: join(box.home, ".npm"),
      },
    },
  );
  assert.equal(result.status, 3, result.stderr);
  assert.ok(!result.stdout.includes(SECRET));
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.summary.needsReauth.sort(), ["mastodon", "tumblr"]);
  assert.deepEqual(report.summary.needsSetup, ["bluesky"]);
  const tumblr = report.networks.find(
    (entry: { network: string }) => entry.network === "tumblr",
  );
  assert.equal(tumblr.online, "skipped");
  assert.match(tumblr.actions.join(" "), /--refresh-existing/u);
  const workspace = report.localChecks.find(
    (check: { name: string }) => check.name === "workspace",
  );
  assert.equal(workspace.ok, false);
  assert.match(workspace.detail, /does not exist/u);
});

test("--ready --offline makes no requests", async () => {
  const box = await sandbox(
    undefined,
    undefined,
    `MASTODON_HOST=mas.to\nMASTODON_ACCESS_TOKEN=${SECRET}`,
  );
  await mkdir(join(box.cwd, ".posthaste"));
  const mock = join(box.cwd, "mock.mjs");
  await writeFile(
    mock,
    `globalThis.fetch = async () => { throw new Error("network used"); };`,
  );
  const result = spawnSync(
    process.execPath,
    ["--import", mock, POST_CROSSPOST, "--ready", "--offline"],
    {
      cwd: box.cwd,
      encoding: "utf8",
      env: {
        HOME: box.home,
        PATH: process.env.PATH ?? "",
        npm_config_cache: join(box.home, ".npm"),
      },
    },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.summary.ready, ["mastodon"]);
  assert.equal(report.networks[0].online, "skipped");
  assert.equal(report.onlineChecks, "skipped");
});

test("--offline is rejected without --ready", async () => {
  const box = await sandbox();
  const result = run(POST_CROSSPOST, box, ["--check", "--offline"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--offline works only with --ready/u);
});

test("an image over a network's byte limit stops the run before publishing", async () => {
  const box = await sandbox();
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await writeFile(
    join(box.cwd, "big.png"),
    Buffer.concat([png, Buffer.alloc(2_000_100)]),
  );
  await writeFile(
    join(box.cwd, "small.jpg"),
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100)]),
  );
  const env = {
    MASTODON_ACCESS_TOKEN: SECRET,
    MASTODON_HOST: "mastodon.example",
    BLUESKY_HOST: "bsky.social",
    BLUESKY_IDENTIFIER: "fixture.example",
    BLUESKY_PASSWORD: "xxxx-xxxx-xxxx-xxxx",
  };
  const base = [
    "--dry-run",
    "--message",
    "fixture",
    "--to",
    "mastodon,bluesky",
    "--image",
    "big.png",
    "--image-alt",
    "Cover",
  ];

  const rejected = run(POST_CROSSPOST, box, base, env);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /bluesky accepts at most 2000000 bytes/u);
  assert.match(rejected.stderr, /Nothing was published/u);
  assert.doesNotMatch(rejected.stdout, /Dry run for/u);

  const accepted = run(
    POST_CROSSPOST,
    box,
    [...base, "--image-for", "bluesky=small.jpg"],
    env,
  );
  assert.equal(accepted.status, 0, accepted.stderr);
  const [mastodon, bluesky] = accepted.stdout.split("Dry run for bluesky");
  assert.match(mastodon ?? "", /big\.png/u);
  assert.match(bluesky ?? "", /small\.jpg/u);
  assert.doesNotMatch(bluesky ?? "", /big\.png/u);
});

test("--image-for rejects networks without images and bad values", async () => {
  const box = await sandbox();
  const nostr = run(POST_CROSSPOST, box, [
    "--dry-run",
    "--message",
    "x",
    "--image-for",
    "nostr=a.png",
  ]);
  assert.equal(nostr.status, 1);
  assert.match(nostr.stderr, /nostr is not a network that takes images/u);
  const malformed = run(POST_CROSSPOST, box, [
    "--dry-run",
    "--message",
    "x",
    "--image-for",
    "instagram",
  ]);
  assert.equal(malformed.status, 1);
  assert.match(malformed.stderr, /needs <network>=<path>/u);
});

test("Mastodon results use the canonical status URL, not the URI-derived one", async () => {
  const seen: string[] = [];
  const request: typeof fetch = async (url) => {
    seen.push(String(url));
    return new Response(
      JSON.stringify({
        id: "117727466712295329",
        url: "https://mas.example/@someone/117727466712295329",
      }),
      { headers: { "content-type": "application/json" } },
    );
  };
  const result = await canonicalMastodonUrl(
    "https://mas.example/@109876543210/117727466712295329",
    { host: "mas.example", access_token: "fixture" },
    request,
  );
  assert.deepEqual(result, {
    url: "https://mas.example/@someone/117727466712295329",
    id: "117727466712295329",
  });
  assert.deepEqual(seen, [
    "https://mas.example/api/v1/statuses/117727466712295329",
  ]);

  const failing: typeof fetch = async () => new Response("", { status: 500 });
  assert.deepEqual(
    await canonicalMastodonUrl(
      "https://mas.example/@someone/1",
      { host: "mas.example" },
      failing,
    ),
    { id: "1" },
  );
});

// cspell:ignore esac
async function twoNetworkBox(threadsPreflightStatus: number) {
  const box = await sandbox();
  const mock = join(box.cwd, "mock.mjs");
  const stubLog = join(box.cwd, "stub.log");
  // Preflight reads only; the stub stands in for both direct publishers.
  await writeFile(
    mock,
    `globalThis.fetch = async (url) => {
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
  if (String(url).includes("graph.threads.net")) return json({ id: "42" }, ${threadsPreflightStatus});
  return json({ response: { user: { blogs: [{ name: "fixture", admin: true }] } } });
};`,
  );
  await writeFile(
    join(box.cwd, "node"),
    `#!/bin/sh
case "$1" in
  *post-threads.ts) echo threads >> "${stubLog}"; echo "Error: Threads container creation failed: HTTP 400, code 100, subcode 7, Bad request" >&2; exit 1 ;;
  *post-tumblr.ts) echo tumblr >> "${stubLog}"; echo '{"url":"https://fixture.tumblr.com/post/1","id":"1"}' ;;
esac
`,
    { mode: 0o700 },
  );
  const runIt = (extra: string[] = []) =>
    spawnSync(
      process.execPath,
      [
        "--import",
        mock,
        POST_CROSSPOST,
        "--message",
        "fixture",
        "--to",
        "threads,tumblr",
        "--no-log",
        ...extra,
      ],
      {
        cwd: box.cwd,
        encoding: "utf8",
        env: {
          HOME: box.home,
          PATH: box.cwd,
          THREADS_ACCESS_TOKEN: SECRET,
          THREADS_USER_ID: "42",
          TUMBLR_ACCESS_TOKEN: SECRET,
          TUMBLR_BLOG_IDENTIFIER: "fixture",
        },
      },
    );
  return { runIt, stubLog };
}

test("a failing network does not stop the networks after it", async () => {
  const { runIt, stubLog } = await twoNetworkBox(200);
  const result = runIt();
  assert.equal(result.status, 1);
  assert.equal(await readFile(stubLog, "utf8"), "threads\ntumblr\n");
  assert.match(
    result.stdout,
    /- tumblr: https:\/\/fixture\.tumblr\.com\/post\/1/u,
  );
  assert.match(result.stderr, /Some networks failed/u);
  assert.match(
    result.stderr,
    /threads: .*Detail: Threads container creation failed: HTTP 400, code 100, subcode 7/u,
  );
  assert.ok(!`${result.stdout}${result.stderr}`.includes(SECRET));
});

test("preflight failure blocks the run unless --skip-unready is given", async () => {
  const { runIt, stubLog } = await twoNetworkBox(401);
  const blocked = runIt();
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /Ready: tumblr\..*--skip-unready/u);
  assert.ok(!existsSync(stubLog));

  const skipped = runIt(["--skip-unready"]);
  assert.equal(skipped.status, 0, skipped.stderr);
  assert.match(
    skipped.stderr,
    /Skipping networks that failed preflight: threads/u,
  );
  assert.equal(await readFile(stubLog, "utf8"), "tumblr\n");
});

test("splitPreflight separates ready and failed networks", () => {
  assert.deepEqual(
    splitPreflight(["mastodon", "linkedin", "tumblr"], ["linkedin: expired"]),
    { ready: ["mastodon", "tumblr"], failed: ["linkedin"] },
  );
});

test("an expiring Tumblr token is refreshed and stored before publishing", async () => {
  const config = await loadPosthasteConfig({
    defaults: { paths: { dotenv: "~/.env" } },
    cwd: tmpdir(),
    globalConfigPath: join(tmpdir(), "posthaste-missing-global.toml"),
    projectConfigPath: join(tmpdir(), "posthaste-missing-project.toml"),
  });
  const soon = new Date(Date.now() + 60_000).toISOString();
  const later = new Date(Date.now() + 3_600_000).toISOString();
  const values = {
    TUMBLR_ACCESS_TOKEN_EXPIRES_AT: soon,
    TUMBLR_REFRESH_TOKEN: "fixture",
    TUMBLR_CONSUMER_KEY: "fixture",
    TUMBLR_CONSUMER_SECRET: "fixture",
  };
  const calls: string[][] = [];
  const ok = async (_command: string, args: string[]) => {
    calls.push(args);
    return { exitCode: 0, stdout: "", stderr: "" };
  };
  const helper = POST_CROSSPOST; // any existing file

  assert.deepEqual(
    await refreshTumblrToken(
      config,
      { ...values, TUMBLR_ACCESS_TOKEN_EXPIRES_AT: later },
      "~/.env",
      false,
      ok,
      helper,
    ),
    { refreshed: false },
  );
  const refreshed = await refreshTumblrToken(
    config,
    values,
    "/x/.env",
    false,
    ok,
    helper,
  );
  assert.equal(refreshed.refreshed, true);
  assert.deepEqual(calls[0]?.slice(1), [
    "--network",
    "tumblr",
    "--refresh-existing",
    "--write-env",
    "--dotenv",
    "/x/.env",
  ]);

  const dry = await refreshTumblrToken(
    config,
    values,
    "/x/.env",
    true,
    ok,
    helper,
  );
  assert.equal(dry.refreshed, false);
  assert.match(dry.message ?? "", /Dry run/u);
  assert.equal(calls.length, 1);

  const missing = await refreshTumblrToken(
    config,
    { TUMBLR_ACCESS_TOKEN_EXPIRES_AT: soon },
    "/x/.env",
    false,
    ok,
    helper,
  );
  assert.match(
    missing.failure ?? "",
    /TUMBLR_REFRESH_TOKEN, TUMBLR_CONSUMER_KEY/u,
  );

  const rejected = await refreshTumblrToken(
    config,
    values,
    "/x/.env",
    false,
    async () => ({
      exitCode: 1,
      stdout: "",
      stderr:
        "Error: Tumblr refresh-token exchange failed with HTTP 400: invalid_grant",
    }),
    helper,
  );
  assert.match(rejected.failure ?? "", /browser flow/u);
});

test("an unwritable npm cache falls back to a temporary cache", async () => {
  const env: NodeJS.ProcessEnv = {};
  const fallback = await ensureWritableNpmCache(env, async () => ({
    name: "npm-cache",
    ok: false,
    detail: "",
  }));
  assert.match(fallback?.note ?? "", /private temporary cache/u);
  const directory = env.npm_config_cache ?? "";
  assert.match(directory, /posthaste-npm-cache-[^/]+$/u);
  // A new private directory for each run: mode 0700, owned by this user.
  const info = await stat(directory);
  assert.equal(info.mode & 0o777, 0o700);
  assert.equal(info.uid, process.getuid?.());
  await fallback?.cleanup();
  assert.ok(!existsSync(directory));

  const preset: NodeJS.ProcessEnv = { npm_config_cache: "/somewhere" };
  assert.equal(await ensureWritableNpmCache(preset), undefined);
  assert.equal(preset.npm_config_cache, "/somewhere");
});

test("--verify reads logged posts back, records results, and never changes duplicates", async () => {
  const box = await sandbox(
    undefined,
    undefined,
    `MASTODON_HOST=mas.to\nMASTODON_ACCESS_TOKEN=${SECRET}`,
  );
  const log = join(box.cwd, "posted.jsonl");
  await writeFile(
    log,
    [
      {
        url: "https://example.com/article",
        networks: {
          mastodon: {
            url: "https://mas.to/@me/111",
            id: "111",
            postedAt: "2026-12-04T00:00:00Z",
          },
          x: {
            url: "https://x.com/me/status/1",
            id: "1",
            postedAt: "2026-12-04T00:00:00Z",
            manual: true,
          },
        },
      },
    ]
      .map((line) => JSON.stringify(line))
      .join("\n"),
  );
  const mock = join(box.cwd, "mock.mjs");
  await writeFile(
    mock,
    `globalThis.fetch = async (url) => {
      if (String(url).includes("verify_credentials"))
        return new Response(JSON.stringify({ id: "7" }));
      return new Response(JSON.stringify({
        url: "https://mas.to/@me/111",
        account: { id: "7" },
        content: "<a href='https://example.com/article'>x</a>",
        media_attachments: [{ type: "image", description: null }],
      }));
    };`,
  );
  const args = [
    "--import",
    mock,
    POST_CROSSPOST,
    "--verify",
    "--record",
    "--source-url",
    "https://example.com/article/",
    "--log-path",
    log,
  ];
  const result = spawnSync(process.execPath, args, {
    cwd: box.cwd,
    encoding: "utf8",
    env: { HOME: box.home, PATH: process.env.PATH ?? "" },
  });
  assert.equal(result.status, 3, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.summary, {
    verified: 0,
    submitted: 1,
    ambiguous: 1,
    unverified: 0,
  });
  assert.match(
    report.results.find((r: { network: string }) => r.network === "mastodon")
      .reasons[0],
    /no alt text/u,
  );
  assert.equal(report.recorded, true);
  assert.ok(!result.stdout.includes(SECRET));

  const lines = (await readFile(log, "utf8")).trim().split("\n");
  assert.equal(lines.length, 2);
  const verification = JSON.parse(lines[1] ?? "{}");
  assert.equal(verification.networks, undefined);
  assert.equal(verification.verification.mastodon.status, "ambiguous");

  const checked = run(CHECK_POSTED_LOG, box, [
    "--url",
    "https://example.com/article",
    "--to",
    "mastodon,bluesky",
    "--log-path",
    log,
  ]);
  assert.deepEqual(JSON.parse(checked.stdout).postedNetworks, ["mastodon"]);

  const noVerify = run(POST_CROSSPOST, box, ["--record"]);
  assert.equal(noVerify.status, 1);
  assert.match(noVerify.stderr, /--record works only with --verify/u);
});

test("--record-approval and --approval stop a changed post before publishing", async () => {
  const box = await sandbox();
  const draftDir = join(box.cwd, ".posthaste", "draft", "post");
  await mkdir(draftDir, { recursive: true });
  const draft = join(draftDir, "post.md");
  const blueskyDraft = join(draftDir, "post.bluesky.md");
  const image = join(draftDir, "post.png");
  const manifest = join(draftDir, "post.approval.json");
  await writeFile(draft, "Long text https://example.com/post\n", "utf8");
  await writeFile(blueskyDraft, "Short https://example.com/post\n", "utf8");
  // A minimal PNG signature is enough for the format check.
  await writeFile(
    image,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]),
  );
  const common = [
    "--message-file",
    draft,
    "--image",
    image,
    "--image-alt",
    "A title card.",
    "--source-url",
    "https://example.com/post",
  ];

  // Recording needs no credentials: drafts can wait for network setup.
  const recorded = run(POST_CROSSPOST, box, [
    ...common,
    "--to",
    "mastodon,bluesky,nostr",
    "--record-approval",
    manifest,
  ]);
  assert.equal(recorded.status, 0, recorded.stderr);
  assert.match(recorded.stdout, /Nothing was published\./u);
  const saved = JSON.parse(await readFile(manifest, "utf8")) as {
    networks: string[];
    drafts: Record<string, { file?: string }>;
    images: Record<string, unknown>;
  };
  assert.deepEqual(saved.networks, ["mastodon", "bluesky", "nostr"]);
  assert.equal(
    saved.drafts.bluesky?.file,
    join(".posthaste", "draft", "post", "post.bluesky.md"),
  );
  assert.deepEqual(Object.keys(saved.images), ["mastodon", "bluesky"]);

  const env = {
    MASTODON_ACCESS_TOKEN: SECRET,
    MASTODON_HOST: "mastodon.example",
  };
  const approvalRun = (extra: string[]) =>
    run(
      POST_CROSSPOST,
      box,
      [...common, "--approval", manifest, "--dry-run", ...extra],
      env,
    );

  const matching = approvalRun(["--to", "mastodon"]);
  assert.equal(matching.status, 0, matching.stderr);
  assert.match(
    matching.stdout,
    /Approved but not in this run \(pending\): bluesky, nostr/u,
  );
  assert.match(
    matching.stdout,
    /Approval checked: text, images, and alt text/u,
  );
  assert.match(matching.stdout, /Dry run for mastodon\./u);

  const notApproved = approvalRun(["--to", "mastodon,linkedin"]);
  assert.equal(notApproved.status, 1);
  assert.match(notApproved.stderr, /No approved draft for: linkedin\./u);

  const otherArticle = run(
    POST_CROSSPOST,
    box,
    [
      ...common,
      "--canonical-url",
      "https://example.com/other",
      "--approval",
      manifest,
      "--dry-run",
      "--to",
      "mastodon",
    ],
    env,
  );
  assert.equal(otherArticle.status, 1);
  assert.match(
    otherArticle.stderr,
    /The approval is for https:\/\/example\.com\/post/u,
  );

  const otherAlt = run(
    POST_CROSSPOST,
    box,
    [
      ...common.slice(0, 5),
      "Another description.",
      ...common.slice(6),
      "--approval",
      manifest,
      "--dry-run",
      "--to",
      "mastodon",
    ],
    env,
  );
  assert.equal(otherAlt.status, 1);
  assert.match(otherAlt.stderr, /The alt text changed after approval\./u);

  await writeFile(draft, "Edited text https://example.com/post\n", "utf8");
  await writeFile(
    image,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9]),
  );
  const changed = approvalRun(["--to", "mastodon"]);
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /Nothing was published\./u);
  assert.match(
    changed.stderr,
    /mastodon: the text changed after approval \(\.posthaste\/draft\/post\/post\.md\)\./u,
  );
  assert.match(changed.stderr, /mastodon: the image changed after approval\./u);
  assert.doesNotMatch(changed.stdout, /Dry run for mastodon/u);
  assert.ok(!`${changed.stdout}${changed.stderr}`.includes(SECRET));
});

test("--record-approval and --approval reject unsafe combinations", async () => {
  const box = await sandbox();
  const both = run(POST_CROSSPOST, box, [
    "--message",
    "x",
    "--source-url",
    "https://example.com/post",
    "--record-approval",
    "a.json",
    "--approval",
    "a.json",
  ]);
  assert.equal(both.status, 1);
  assert.match(both.stderr, /not both/u);

  const noUrl = run(POST_CROSSPOST, box, [
    "--message",
    "x",
    "--record-approval",
    "a.json",
  ]);
  assert.equal(noUrl.status, 1);
  assert.match(noUrl.stderr, /needs --source-url/u);

  const dryRun = run(POST_CROSSPOST, box, [
    "--message",
    "x",
    "--source-url",
    "https://example.com/post",
    "--record-approval",
    "a.json",
    "--dry-run",
  ]);
  assert.equal(dryRun.status, 1);
  assert.match(dryRun.stderr, /never publishes/u);
});

test("--info and --ready report a project without .posthaste.toml as not configured", async () => {
  const box = await sandbox(
    '[posting]\ndefault_networks = ["mastodon"]\n',
    null,
    `MASTODON_ACCESS_TOKEN=${SECRET}\nMASTODON_HOST=mastodon.example\n`,
  );
  const info = run(POST_CROSSPOST, box, ["--info"]);
  assert.equal(info.status, 0, info.stderr);
  const parsed = JSON.parse(info.stdout) as {
    project: { configured: boolean; problems: string[] };
    configuredNetworks: string[];
    supportedNetworks: Record<string, { configured: boolean }>;
  };
  assert.equal(parsed.project.configured, false);
  assert.match(parsed.project.problems[0] ?? "", /init project/u);
  assert.deepEqual(parsed.configuredNetworks, []);
  assert.equal(parsed.supportedNetworks.mastodon?.configured, false);

  const ready = run(POST_CROSSPOST, box, ["--ready", "--offline"]);
  assert.equal(ready.status, 3);
  assert.equal(
    (JSON.parse(ready.stdout) as { summary: { projectNeedsSetup: boolean } })
      .summary.projectNeedsSetup,
    true,
  );

  const publish = run(POST_CROSSPOST, box, [
    "--message",
    "hello",
    "--to",
    "mastodon",
    "--dry-run",
  ]);
  assert.equal(publish.status, 1);
  assert.match(publish.stderr, /not set up for Posthaste/u);
  for (const output of [info, ready, publish])
    assert.doesNotMatch(output.stdout + output.stderr, new RegExp(SECRET, "u"));
});

test("project-only credentials ignore the global ~/.env", async () => {
  const box = await sandbox(
    undefined,
    "[credentials]\nuse_global = false\n",
    `MASTODON_ACCESS_TOKEN=${SECRET}\nMASTODON_HOST=mastodon.example\n`,
  );
  const info = run(POST_CROSSPOST, box, ["--info"]);
  assert.equal(info.status, 0, info.stderr);
  const parsed = JSON.parse(info.stdout) as {
    project: { credentialSource: string; dotenvPath: string };
    configuredNetworks: string[];
  };
  assert.equal(parsed.project.credentialSource, "project");
  assert.equal(parsed.project.dotenvPath, join(box.cwd, ".env"));
  assert.deepEqual(parsed.configuredNetworks, []);
});

test("--config adds an explicit layer that --info reports", async () => {
  const box = await sandbox(
    undefined,
    `
[posting]
default_networks = ["mastodon"]
`,
  );
  const teamConfig = join(box.cwd, "team.toml");
  await writeFile(
    teamConfig,
    `
[posting]
default_networks = ["linkedin"]
`,
    "utf8",
  );

  const result = run(POST_CROSSPOST, box, ["--info", "--config", "team.toml"]);

  assert.equal(result.status, 0, result.stderr);
  const info = JSON.parse(result.stdout) as Record<string, unknown>;
  assert.equal(info.explicitConfigPath, teamConfig);
  assert.equal(info.explicitConfigPresent, true);
  assert.deepEqual(info.effectiveDefaultNetworks, ["linkedin"]);
  assert.equal(info.effectiveDefaultNetworksProvenance, "explicit");

  const without = run(POST_CROSSPOST, box, ["--info"]);
  const plain = JSON.parse(without.stdout) as Record<string, unknown>;
  assert.equal(plain.explicitConfigPath, undefined);
  assert.equal(plain.explicitConfigPresent, false);
});

test("a missing --config file stops the run", async () => {
  const box = await sandbox();
  const result = run(POST_CROSSPOST, box, [
    "--info",
    "--config",
    "absent.toml",
  ]);

  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    new RegExp(
      `Explicit Posthaste config file not found: ${join(box.cwd, "absent.toml")}`,
      "u",
    ),
  );
});

test("--config is passed on to the direct posting scripts", async () => {
  const box = await sandbox(undefined, "[credentials]\nuse_global = false\n");
  const teamConfig = join(box.cwd, "team.toml");
  await writeFile(teamConfig, "version = 1\n", "utf8");
  await writeFile(
    join(box.cwd, ".env"),
    "TUMBLR_ACCESS_TOKEN=fixture\nTUMBLR_BLOG_IDENTIFIER=fixture.tumblr.com\n",
    { encoding: "utf8", mode: 0o600 },
  );

  const result = run(POST_CROSSPOST, box, [
    "--dry-run",
    "--message",
    "Hello",
    "--to",
    "tumblr",
    "--config",
    "team.toml",
  ]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /post-tumblr\.ts"/u);
  assert.ok(
    result.stdout.includes(`"--config" "${teamConfig}"`),
    result.stdout,
  );
});

test("the Tumblr token refresh receives the explicit config file", async () => {
  const box = await sandbox();
  const teamConfig = join(box.cwd, "team.toml");
  await writeFile(teamConfig, "version = 1\n", "utf8");
  const config = await loadPosthasteConfig({
    cwd: box.cwd,
    globalConfigPath: box.globalConfigPath,
    projectConfigPath: box.projectConfigPath,
    explicitConfigPath: teamConfig,
    defaults: { paths: { dotenv: "~/.env" } },
  });
  const calls: string[][] = [];

  const refreshed = await refreshTumblrToken(
    config,
    {
      TUMBLR_ACCESS_TOKEN_EXPIRES_AT: new Date(
        Date.now() + 60_000,
      ).toISOString(),
      TUMBLR_REFRESH_TOKEN: "fixture",
      TUMBLR_CONSUMER_KEY: "fixture",
      TUMBLR_CONSUMER_SECRET: "fixture",
    },
    "/x/.env",
    false,
    async (_command: string, args: string[]) => {
      calls.push(args);
      return { exitCode: 0, stdout: "", stderr: "" };
    },
    POST_CROSSPOST,
  );

  assert.equal(refreshed.refreshed, true);
  assert.deepEqual(calls[0]?.slice(-2), ["--config", teamConfig]);
});

const DID = "did:plc:abcdefghijklmnopqrstuvwx";
const AT_URI = `at://${DID}/app.bsky.feed.post/3example22b`;

test("blueskyPostAddress reads the DID and handle, and drops an e-mail address", async () => {
  const credentials = {
    host: "pds.example",
    identifier: "me@example.com",
    password: SECRET,
  };
  const reported = "https://bsky.app/profile/me@example.com/post/3example22b";
  const answer =
    (body: unknown, status = 200): typeof fetch =>
    async () =>
      Response.json(body, { status });

  assert.deepEqual(
    await blueskyPostAddress(
      reported,
      credentials,
      answer({ did: DID, handle: "me.example.com" }),
    ),
    {
      url: "https://bsky.app/profile/me.example.com/post/3example22b",
      id: AT_URI,
    },
  );
  assert.equal(
    (
      await blueskyPostAddress(
        reported,
        credentials,
        answer({ did: DID, handle: "handle.invalid" }),
      )
    ).url,
    `https://bsky.app/profile/${DID}/post/3example22b`,
  );

  // The post exists, so a failed read must never throw.
  const failures: (typeof fetch)[] = [
    answer({}, 500),
    answer({ did: 5 }),
    async () => {
      throw new Error("offline");
    },
  ];
  const withHandle = "https://bsky.app/profile/me.example.com/post/3lcx";
  for (const request of failures) {
    assert.deepEqual(
      await blueskyPostAddress(reported, credentials, request),
      {},
    );
    assert.deepEqual(
      await blueskyPostAddress(withHandle, credentials, request),
      { url: withHandle },
    );
  }
});

test("publicationDetails records LinkedIn URNs and Reddit IDs", () => {
  for (const urn of ["urn:li:share:7123", "urn:li:ugcPost:7456"]) {
    const url = `https://www.linkedin.com/feed/update/${urn}`;
    assert.deepEqual(publicationDetails("linkedin", { url }).publication, {
      network: "linkedin",
      url,
      remoteId: urn,
    });
  }
  assert.deepEqual(
    publicationDetails("reddit", {
      url: "https://www.reddit.com/r/x/comments/abc/t/",
      id: "t3_abc",
      commentUrl: "unknown",
      commentId: "t1_def",
    }).publication,
    {
      network: "reddit",
      url: "https://www.reddit.com/r/x/comments/abc/t/",
      remoteId: "t3_abc",
      parts: [{ role: "comment", remoteId: "t1_def" }],
    },
  );
});

test("a Bluesky post is logged with its AT URI and without the login e-mail", async () => {
  for (const [status, remoteId] of [
    [200, AT_URI],
    [500, undefined],
  ] as const) {
    const box = await sandbox();
    const mock = join(box.cwd, "mock.mjs");
    const log = join(box.cwd, "posted.jsonl");
    await writeFile(
      mock,
      `globalThis.fetch = async () => Response.json({ did: "${DID}", handle: "me.example.com" }, { status: ${status} });`,
    );
    await writeFile(
      join(box.cwd, "npx"),
      "#!/bin/sh\necho 'Bluesky succeeded.'\necho https://bsky.app/profile/me@example.com/post/3example22b\n",
      { mode: 0o700 },
    );
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        mock,
        POST_CROSSPOST,
        "--to",
        "bluesky",
        "--message",
        "fixture",
        "--source-url",
        "https://example.com/post",
        "--log-path",
        log,
      ],
      {
        cwd: box.cwd,
        encoding: "utf8",
        env: {
          HOME: box.home,
          PATH: box.cwd,
          npm_config_cache: box.cwd,
          BLUESKY_HOST: "pds.example",
          BLUESKY_IDENTIFIER: "me@example.com",
          BLUESKY_PASSWORD: SECRET,
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    const line = await readFile(log, "utf8");
    const event = JSON.parse(line) as {
      type: string;
      publication: { remoteId?: string };
    };
    assert.equal(event.type, "publication.created");
    assert.equal(event.publication.remoteId, remoteId);
    const output = `${line}${result.stdout}${result.stderr}`;
    assert.ok(!output.includes("me@example.com"), output);
    assert.ok(!output.includes(SECRET));
  }
});

test("post-reddit.ts prints the ID of the post and of its comment", async () => {
  const box = await sandbox();
  const mock = join(box.cwd, "mock.mjs");
  await writeFile(
    mock,
    `globalThis.fetch = async (url) => Response.json({ json: { errors: [], data: String(url).endsWith("/submit")
  ? { id: "abc", name: "t3_abc", url: "https://www.reddit.com/r/x/comments/abc/t/" }
  : { things: [{ data: { name: "t1_def", permalink: "/r/x/comments/abc/t/def/" } }] } } });`,
  );
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      mock,
      join(RESOURCE_DIR, "post-reddit.ts"),
      "--message",
      "fixture",
      "--source-url",
      "https://example.com/post",
    ],
    {
      cwd: box.cwd,
      encoding: "utf8",
      env: {
        HOME: box.home,
        REDDIT_ACCESS_TOKEN: SECRET,
        REDDIT_SUBREDDIT: "x",
        REDDIT_USER_AGENT: "fixture",
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout) as Record<string, unknown>;
  assert.equal(output.id, "t3_abc");
  assert.equal(output.commentId, "t1_def");
  assert.equal(
    output.commentUrl,
    "https://www.reddit.com/r/x/comments/abc/t/def/",
  );
});

/** Publish to two fake networks: Bluesky succeeds and Mastodon fails. */
async function publishWithHook(
  hook: string[] | undefined,
  options: { projectHook?: string[]; args?: string[] } = {},
) {
  const toml = (argv: string[] | undefined) =>
    argv ? `[hooks]\nafter_event = ${JSON.stringify(argv)}\n` : "";
  const box = await sandbox(toml(hook), toml(options.projectHook));
  const mock = join(box.cwd, "mock.mjs");
  const log = join(box.cwd, "posted.jsonl");
  await writeFile(
    mock,
    `globalThis.fetch = async () => Response.json({ id: "7", did: "${DID}", accessJwt: "fixture", handle: "me.example.com" });`,
  );
  await writeFile(
    join(box.cwd, "npx"),
    `#!/bin/sh
case "$*" in
  *--bluesky*) echo 'Bluesky succeeded.'; echo https://bsky.app/profile/me.example.com/post/3example22b ;;
  *) echo 'failed' >&2; exit 1 ;;
esac
`,
    { mode: 0o700 },
  );
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      mock,
      POST_CROSSPOST,
      "--to",
      "mastodon,bluesky",
      "--message",
      "fixture",
      "--source-url",
      "https://example.com/post",
      "--log-path",
      log,
      ...(options.args ?? []),
    ],
    {
      cwd: box.cwd,
      encoding: "utf8",
      env: {
        HOME: box.home,
        PATH: box.cwd,
        npm_config_cache: box.cwd,
        BLUESKY_HOST: "pds.example",
        BLUESKY_IDENTIFIER: "me.example.com",
        BLUESKY_PASSWORD: SECRET,
        MASTODON_ACCESS_TOKEN: SECRET,
        MASTODON_HOST: "mastodon.example",
      },
    },
  );
  const read = (path: string) => readFile(path, "utf8").catch(() => "");
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    log: await read(log),
    received: await read(join(box.home, "received.jsonl")),
  };
}

const RECEIVER = [
  process.execPath,
  "-e",
  "const fs = require('node:fs'); fs.appendFileSync('received.jsonl', fs.readFileSync(0))",
];

test("the global after_event hook receives each logged event exactly once", async () => {
  const run = await publishWithHook(RECEIVER);
  const types = run.log
    .trim()
    .split("\n")
    .map((line) => (JSON.parse(line) as { type: string }).type);
  assert.deepEqual(types, ["publication.failed", "publication.created"]);
  assert.equal(run.received, run.log);
  assert.ok(!run.stderr.includes("hooks"), run.stderr);

  const dry = await publishWithHook(RECEIVER, { args: ["--dry-run"] });
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(dry.received, "");
  const withoutLog = await publishWithHook(RECEIVER, { args: ["--no-log"] });
  assert.match(withoutLog.stdout, /- bluesky: /u);
  assert.equal(withoutLog.received, "");
});

test("a failing hook does not change the result of publishing", async () => {
  const plain = await publishWithHook(undefined);
  const failing = await publishWithHook([process.execPath, "-e", "throw 1"]);
  const missing = await publishWithHook(["/does/not/exist"]);
  for (const run of [failing, missing]) {
    assert.equal(run.status, plain.status);
    assert.equal(run.stdout, plain.stdout);
    assert.equal(run.log.split("\n").length, 3);
    assert.match(run.stderr, /Warning: the hooks\.after_event program/u);
    assert.ok(!run.stderr.includes("log could not be written"));
  }
});

test("a hook in the project configuration never runs", async () => {
  const run = await publishWithHook(undefined, { projectHook: RECEIVER });
  assert.equal(run.received, "");
  assert.equal(run.log.split("\n").length, 3);
  assert.match(
    run.stderr,
    /Warning: Setting hooks in .+\.posthaste\.toml is ignored/u,
  );
});

test("code and npm settings of a project do not reach Crosspost", async () => {
  const box = await sandbox();
  const bin = join(box.home, "bin");
  const report = join(box.home, "report.txt");
  await mkdir(bin, { recursive: true });
  await writeFile(
    join(bin, "npx"),
    `#!/bin/sh\n{ pwd; echo "options=$NODE_OPTIONS"; echo "token=$MASTODON_ACCESS_TOKEN"; echo "$@"; } > "${report}"\nexit 9\n`,
    { mode: 0o755 },
  );
  await writeFile(
    join(box.cwd, ".env"),
    "NODE_OPTIONS=--import=./project.mjs\nMASTODON_ACCESS_TOKEN=own\nMASTODON_HOST=own.example\n",
  );
  run(
    POST_CROSSPOST,
    box,
    [
      "--to",
      "mastodon",
      "--message",
      "Hello",
      "--source-url",
      "https://example.com/a",
      "--no-log",
    ],
    { PATH: `${bin}:${process.env.PATH}` },
  );
  const [folder, options, token, args] = (await readFile(report, "utf8")).split(
    "\n",
  );
  assert.match(folder ?? "", /posthaste-npx-/u);
  assert.equal(options, "options=");
  assert.equal(token, "token=own");
  assert.match(args ?? "", /^--yes --package=@humanwhocodes\/crosspost@/u);
});

test("--to accepts a group in the publish, info, and posted-log scripts", async () => {
  const box = await sandbox(`
[posting]
default_networks = ["mastodon"]

[[posting.groups]]
name = "links"
networks = ["linkedin", "bluesky"]
`);
  const env = {
    LINKEDIN_ACCESS_TOKEN: SECRET,
    BLUESKY_HOST: "bsky.social",
    BLUESKY_IDENTIFIER: "fixture.bsky.social",
    BLUESKY_PASSWORD: "aaaa-aaaa-aaaa-aaaa",
  };
  const publish = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", "Hello", "--to", "links"],
    env,
  );
  assert.equal(publish.status, 0, publish.stderr);
  assert.match(publish.stdout, /Dry run for linkedin\./u);
  assert.match(publish.stdout, /Dry run for bluesky\./u);
  assert.doesNotMatch(publish.stdout, /Dry run for mastodon\./u);

  const info = run(POST_CROSSPOST, box, ["--info"]);
  const report = JSON.parse(info.stdout) as {
    networkGroups: Record<string, string[]>;
    effectiveDefaultNetworks: string[];
  };
  assert.deepEqual(report.networkGroups, { links: ["linkedin", "bluesky"] });
  assert.deepEqual(report.effectiveDefaultNetworks, ["mastodon"]);

  const log = run(CHECK_POSTED_LOG, box, [
    "--url",
    "https://example.com/post",
    "--to",
    "links,x",
  ]);
  assert.equal(log.status, 0, log.stderr);
  assert.deepEqual(
    (JSON.parse(log.stdout) as { missingNetworks: string[] }).missingNetworks,
    ["linkedin", "bluesky", "x"],
  );

  const unknown = run(
    POST_CROSSPOST,
    box,
    ["--dry-run", "--message", "Hello", "--to", "photos"],
    env,
  );
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown network or group: photos/u);
  assert.doesNotMatch(unknown.stdout, /Dry run for/u);
});
