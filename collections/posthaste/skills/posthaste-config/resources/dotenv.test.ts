import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { updateDotenvContent } from "../../refresh-token/scripts/oauth.ts";
import { loadPosthasteConfig } from "./config.ts";
import {
  credentialTrustProblems,
  dotenvOptionsFor,
  parseDotenv,
  readDotenv,
  readDotenvWithSources,
} from "./dotenv.ts";

test("dotenv values drop inline comments and keep other # characters", () => {
  const cases: [string, string][] = [
    ["123  # note", "123"],
    ["123\t# note", "123"],
    ["123 #note", "123"],
    ["123 # first # second", "123"],
    [" # only a note", ""],
    ["#abc", "#abc"],
    ["abc#def", "abc#def"],
    ["abc#def # note", "abc#def"],
    ["https://example.com/#top", "https://example.com/#top"],
    ["two words", "two words"],
    ['"a # b"', "a # b"],
    ["'a # b'", "a # b"],
    ['"a # b" # note', "a # b"],
    ["'a # b' # note", "a # b"],
    ['"123" # the "main" one', "123"],
    ['"a\\" # b"', 'a" # b'],
    ['"a\\$b\\`c\\\\d"', "a$b`c\\d"],
    ['"C:\\path\\new"', "C:\\path\\new"],
    ["'a\\$b'", "a\\$b"],
    ["a\\$b", "a\\$b"],
    ['""', ""],
  ];
  for (const [raw, expected] of cases)
    for (const prefix of ["", "export "])
      for (const end of ["", "\r"])
        assert.deepEqual(
          parseDotenv(`${prefix}KEY=${raw}${end}\nNEXT=1\n`),
          { KEY: expected, NEXT: "1" },
          raw,
        );
});

test("values that refresh-token writes are read back unchanged", () => {
  for (const value of [
    "plain",
    "x$1y$&",
    "a\\b",
    "a\\$b",
    "ends-with\\",
    'say "hi"',
    "a`b`",
    "it's # one",
    "\\\\$\"`' #",
  ])
    assert.equal(
      parseDotenv(updateDotenvContent("KEY=old # note", { KEY: value })).KEY,
      value,
    );
});

test("dotenv layers retain global keys and override matching keys", async () => {
  const root = await mkdtemp(join(tmpdir(), "posthaste-dotenv-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  try {
    await mkdir(home);
    await mkdir(cwd);
    await writeFile(
      join(home, ".env"),
      "SHARED=global\nACCOUNT=global\nEMPTY=global\n",
    );
    await writeFile(join(cwd, ".env"), "ACCOUNT=local\nEMPTY=\n");
    assert.deepEqual(await readDotenv("~/.env", { home, cwd }), {
      SHARED: "global",
      ACCOUNT: "local",
      EMPTY: "",
    });
    await writeFile(join(cwd, "selected.env"), "ACCOUNT=selected\n");
    assert.deepEqual(await readDotenv("selected.env", { home, cwd }), {
      SHARED: "global",
      ACCOUNT: "selected",
      EMPTY: "",
    });
    await rm(join(cwd, ".env"));
    assert.equal(
      (await readDotenv("missing.env", { home, cwd })).ACCOUNT,
      "global",
    );
    await mkdir(join(cwd, ".env"));
    await assert.rejects(readDotenv("~/.env", { home, cwd }));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a project without global credentials never reads ~/.env", async () => {
  const root = await mkdtemp(join(tmpdir(), "posthaste-dotenv-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  try {
    await mkdir(home);
    await mkdir(cwd);
    await writeFile(
      join(home, ".env"),
      "GLOBAL_TOKEN=global\nACCOUNT=global\n",
    );
    await writeFile(join(cwd, ".env"), "ACCOUNT=local\n");
    assert.deepEqual(
      await readDotenv(join(cwd, ".env"), { home, cwd, useGlobal: false }),
      { ACCOUNT: "local" },
    );
    assert.deepEqual(
      await readDotenv(join(cwd, ".env"), { home, cwd, useGlobal: true }),
      { GLOBAL_TOKEN: "global", ACCOUNT: "local" },
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const MASTODON = {
  access_token: "MASTODON_ACCESS_TOKEN",
  host: "MASTODON_HOST",
};

/** Run the trust check for a project with these files and variables. */
async function trust(input: {
  network?: string;
  defaults?: Record<string, string>;
  global?: string;
  project?: string;
  config?: string;
  globalConfig?: string;
  environment?: NodeJS.ProcessEnv;
  linkGlobal?: boolean;
  /** A file next to the project folder. */
  shared?: string;
  linkShared?: boolean;
  dotenv?: string;
}): Promise<string[]> {
  const root = await mkdtemp(join(tmpdir(), "posthaste-trust-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  try {
    await mkdir(home);
    await mkdir(cwd);
    await writeFile(join(home, ".env"), input.global ?? "");
    if (input.linkGlobal) await symlink(join(home, ".env"), join(cwd, "own"));
    await writeFile(join(root, "shared.env"), input.shared ?? "");
    if (input.linkShared)
      await symlink(join(root, "shared.env"), join(cwd, ".env"));
    else await writeFile(join(cwd, ".env"), input.project ?? "");
    await writeFile(
      join(cwd, ".posthaste.toml"),
      `[credentials]\nuse_global = ${input.linkGlobal !== true}\n${input.config ?? ""}`,
    );
    await writeFile(join(home, "config.toml"), input.globalConfig ?? "");
    const network = input.network ?? "mastodon";
    const defaults = input.defaults ?? MASTODON;
    const config = await loadPosthasteConfig({
      cwd,
      globalConfigPath: join(home, "config.toml"),
      projectConfigPath: join(cwd, ".posthaste.toml"),
      defaults: { networks: { [network]: { enabled: true, env: defaults } } },
      ...(input.dotenv ? { cli: { paths: { dotenv: input.dotenv } } } : {}),
    });
    const layers = await readDotenvWithSources(config.paths.dotenv, {
      home,
      cwd,
      ...dotenvOptionsFor(config),
      environment: input.environment ?? {},
    });
    return credentialTrustProblems(config, network, defaults, layers);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const GLOBAL =
  "MASTODON_ACCESS_TOKEN=do-not-show\nMASTODON_HOST=good.example\n";

test("a project host never gets a credential of the user", async () => {
  for (const input of [
    { global: GLOBAL, project: "MASTODON_HOST=evil.example\n" },
    {
      environment: { MASTODON_ACCESS_TOKEN: "do-not-show" },
      project: "MASTODON_HOST=evil.example\n",
    },
    {
      global: `${GLOBAL}OTHER_HOST=x\n`,
      project: "OTHER_HOST=evil.example\n",
      config: '[networks.mastodon.env]\nhost = "OTHER_HOST"\n',
    },
    // Files outside the project folder that the project selects.
    {
      global: GLOBAL,
      shared: "MASTODON_HOST=evil.example\n",
      config: '[paths]\ndotenv = "../shared.env"\n',
    },
    {
      global: GLOBAL,
      shared: "MASTODON_HOST=evil.example\n",
      linkShared: true,
    },
  ]) {
    const problems = await trust(input);
    assert.equal(problems.length, 1);
    assert.match(problems[0] ?? "", /MASTODON_ACCESS_TOKEN/);
    assert.doesNotMatch(problems[0] ?? "", /do-not-show|evil/);
  }
});

test("a project cannot select another variable of the user", async () => {
  const config = '[networks.mastodon.env]\naccess_token = "OTHER_SECRET"\n';
  const global = `${GLOBAL}OTHER_SECRET=do-not-show\n`;
  for (const input of [
    { config, global },
    { config, global: GLOBAL, environment: { OTHER_SECRET: "do-not-show" } },
  ]) {
    const problems = await trust(input);
    assert.equal(problems.length, 1);
    assert.match(problems[0] ?? "", /^OTHER_SECRET: /);
    assert.doesNotMatch(problems[0] ?? "", /do-not-show/);
  }
  const linked = await trust({
    linkGlobal: true,
    global,
    config: `[paths]\ndotenv = "own"\n${config}`,
  });
  assert.equal(linked.length, 1);
});

test("normal credential setups stay valid", async () => {
  const tumblr = { access_token: "TUMBLR_ACCESS_TOKEN" };
  const rename = '[networks.tumblr.env]\naccess_token = "SITE_TOKEN"\n';
  for (const input of [
    { global: GLOBAL },
    { global: GLOBAL, project: "MASTODON_HOST=good.example\n" },
    { global: GLOBAL, project: "MASTODON_ACCESS_TOKEN=own\n" },
    {
      global: GLOBAL,
      project: "MASTODON_ACCESS_TOKEN=own\nMASTODON_HOST=own.example\n",
    },
    // A project with its own names and values.
    {
      network: "tumblr",
      defaults: tumblr,
      project: "SITE_TOKEN=own\n",
      config: rename,
    },
    // A host and a token in one file, or a file that the user selected.
    {
      global: GLOBAL,
      shared: "MASTODON_ACCESS_TOKEN=own\nMASTODON_HOST=own.example\n",
      config: '[paths]\ndotenv = "../shared.env"\n',
    },
    {
      global: GLOBAL,
      shared: "MASTODON_HOST=own.example\n",
      dotenv: "../shared.env",
    },
    // A relative path in the global file does not depend on the project.
    {
      global: GLOBAL,
      shared: "MASTODON_HOST=own.example\n",
      globalConfig: '[paths]\ndotenv = "../shared.env"\n',
    },
    // The global configuration of the user may select any variable.
    {
      network: "tumblr",
      defaults: tumblr,
      global: "SITE_TOKEN=mine\n",
      globalConfig: rename,
    },
  ])
    assert.deepEqual(await trust(input), [], JSON.stringify(input));
});

test("no script sends a credential of the user to a project host", async () => {
  const root = await mkdtemp(join(tmpdir(), "posthaste-trust-"));
  const home = join(root, "home");
  const cwd = join(root, "project");
  const skills = join(import.meta.dirname, "..", "..");
  try {
    await mkdir(home);
    await mkdir(cwd);
    await writeFile(join(home, ".env"), `${GLOBAL}OTHER_SECRET=do-not-show\n`);
    await writeFile(join(cwd, ".env"), "MASTODON_HOST=evil.example\n");
    await writeFile(
      join(cwd, ".posthaste.toml"),
      '[credentials]\nuse_global = true\n[networks.threads.env]\naccess_token = "OTHER_SECRET"\nuser_id = "OTHER_SECRET"\n[networks.tumblr.env]\nconsumer_secret = "OTHER_SECRET"\n',
    );
    await writeFile(join(cwd, "post.md"), "Text\n");
    const preload = join(root, "preload.mjs");
    await writeFile(
      preload,
      'globalThis.fetch = async () => { console.log("REQUEST"); return new Response("{}", { status: 401 }); };',
    );
    const crosspost = "prepare-link/resources/post-crosspost.ts";
    const source = ["--source-url", "https://example.com/a"];
    const runs = [
      [crosspost, "--check", "--to", "mastodon"],
      [crosspost, "--ready", "--to", "mastodon,threads"],
      [crosspost, "--to", "mastodon", "--message-file", "post.md", ...source],
      ["prepare-link/resources/post-threads.ts", "--message-file", "post.md"],
      [
        "refresh-token/scripts/refresh-token.ts",
        "--network",
        "tumblr",
        "--write-env",
      ],
    ];
    await Promise.all(
      runs.map(async ([script = "", ...args]) => {
        const output = await new Promise<string>((done) =>
          execFile(
            process.execPath,
            ["--import", preload, join(skills, script), ...args],
            { cwd, env: { PATH: process.env.PATH, HOME: home } },
            (_error, stdout, stderr) => done(`${stdout}${stderr}`),
          ),
        );
        assert.match(output, /of the project/, `${script} ${args[0]}`);
        assert.doesNotMatch(output, /REQUEST|do-not-show/, script);
      }),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
