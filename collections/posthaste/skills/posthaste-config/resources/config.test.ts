import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  assertProjectSetup,
  DEFAULT_POSTED_LOG_PATH,
  DEFAULT_WORKSPACE_PATH,
  expandHomePath,
  loadPosthasteConfig,
  type PosthasteConfigDefaults,
  projectSetup,
  SUGGESTED_PROJECT_POSTED_LOG_PATH,
} from "./config.ts";

const DEFAULTS: PosthasteConfigDefaults = {
  posting: {
    defaultNetworks: ["mastodon", "bluesky"],
  },
  paths: {
    dotenv: "~/.env",
    postedLog: DEFAULT_POSTED_LOG_PATH,
  },
  networks: {
    mastodon: {
      enabled: true,
      env: {
        access_token: "MASTODON_ACCESS_TOKEN",
        host: "MASTODON_HOST",
      },
    },
    bluesky: {
      enabled: true,
      env: {
        password: "BLUESKY_PASSWORD",
      },
    },
    reddit: {
      enabled: true,
      env: {
        access_token: "REDDIT_ACCESS_TOKEN",
        subreddit: "REDDIT_SUBREDDIT",
      },
    },
  },
};

const KNOWN_NETWORKS = ["mastodon", "bluesky", "reddit"] as const;

async function tempConfigPaths(): Promise<{
  cwd: string;
  globalConfigPath: string;
  projectConfigPath: string;
}> {
  const root = await mkdtemp(join(tmpdir(), "posthaste-config-test-"));
  const cwd = join(root, "project");
  await mkdir(cwd, { recursive: true });

  return {
    cwd,
    globalConfigPath: join(root, "home", ".config", "posthaste", "config.toml"),
    projectConfigPath: join(cwd, ".posthaste.toml"),
  };
}

async function writeToml(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, content, "utf8");
}

async function loadWithTempConfig(globalToml?: string, projectToml?: string) {
  const paths = await tempConfigPaths();

  if (globalToml) {
    await writeToml(paths.globalConfigPath, globalToml);
  }

  if (projectToml) {
    await writeToml(paths.projectConfigPath, projectToml);
  }

  return loadPosthasteConfig({
    ...paths,
    defaults: DEFAULTS,
    knownNetworks: KNOWN_NETWORKS,
  });
}

test("no config files uses built-in defaults", async () => {
  const config = await loadWithTempConfig();

  assert.deepEqual(config.posting.defaultNetworks, ["mastodon", "bluesky"]);
  // No project decision about global credentials: use the project file.
  assert.match(config.paths.dotenv, /project[/\\]\.env$/u);
  assert.equal(config.sources.globalConfigPresent, false);
  assert.equal(config.sources.projectConfigPresent, false);
});

test("global config overrides defaults", async () => {
  const config = await loadWithTempConfig(`
[posting]
default_networks = ["reddit"]
`);

  assert.deepEqual(config.posting.defaultNetworks, ["reddit"]);
  assert.equal(config.provenance["posting.default_networks"], "global");
});

test("project config overrides global config", async () => {
  const config = await loadWithTempConfig(
    `
[paths]
dotenv = "~/.global.env"
`,
    `
[paths]
dotenv = "~/.project.env"
`,
  );

  assert.equal(config.paths.dotenv, join(homedir(), ".project.env"));
  assert.equal(config.provenance["paths.dotenv"], "project");
});

test("nested config tables merge recursively", async () => {
  const config = await loadWithTempConfig(`
[networks.reddit.env]
access_token = "POSTHASTE_REDDIT_TOKEN"
`);

  assert.ok(config.networks.reddit);
  assert.equal(
    config.networks.reddit.env.access_token,
    "POSTHASTE_REDDIT_TOKEN",
  );
  assert.equal(config.networks.reddit.env.subreddit, "REDDIT_SUBREDDIT");
});

test("arrays replace rather than concatenate", async () => {
  const config = await loadWithTempConfig(`
[posting]
default_networks = ["reddit"]
`);

  assert.deepEqual(config.posting.defaultNetworks, ["reddit"]);
});

test("custom environment variable names are resolved", async () => {
  const config = await loadWithTempConfig(`
[networks.mastodon.env]
access_token = "POSTHASTE_MASTODON_TOKEN"
`);

  assert.ok(config.networks.mastodon);
  assert.equal(
    config.networks.mastodon.env.access_token,
    "POSTHASTE_MASTODON_TOKEN",
  );
});

test("malformed TOML includes the file path", async () => {
  const paths = await tempConfigPaths();
  await writeToml(paths.globalConfigPath, "[posting");

  await assert.rejects(
    loadPosthasteConfig({
      ...paths,
      defaults: DEFAULTS,
      knownNetworks: KNOWN_NETWORKS,
    }),
    new RegExp(`Malformed Posthaste TOML config at ${paths.globalConfigPath}`),
  );
});

test("invalid network is rejected", async () => {
  await assert.rejects(
    loadWithTempConfig(`
[posting]
default_networks = ["made-up-network"]
`),
    /posting\.default_networks\[0\]: expected one of "mastodon"/u,
  );
});

test("invalid value types are rejected", async () => {
  await assert.rejects(
    loadWithTempConfig(`
[networks.reddit]
enabled = "yes"
`),
    /networks\.reddit\.enabled: expected a boolean/u,
  );
});

test("CLI network selection overrides configured defaults", async () => {
  const paths = await tempConfigPaths();
  await writeToml(
    paths.globalConfigPath,
    `
[posting]
default_networks = ["mastodon"]
`,
  );
  const config = await loadPosthasteConfig({
    ...paths,
    defaults: DEFAULTS,
    cli: {
      posting: {
        defaultNetworks: ["reddit"],
      },
    },
    knownNetworks: KNOWN_NETWORKS,
  });

  assert.deepEqual(config.posting.defaultNetworks, ["reddit"]);
  assert.equal(config.provenance["posting.default_networks"], "cli");
});

test("disabled default networks are rejected", async () => {
  await assert.rejects(
    loadWithTempConfig(`
[posting]
default_networks = ["reddit"]

[networks.reddit]
enabled = false
`),
    /posting\.default_networks \(from global\) includes disabled network reddit; networks\.reddit\.enabled is false \(from global\)/u,
  );
});

test("CLI selection of a disabled network names the CLI as the source", async () => {
  const paths = await tempConfigPaths();
  await writeToml(
    paths.projectConfigPath,
    `
[networks.reddit]
enabled = false
`,
  );

  await assert.rejects(
    loadPosthasteConfig({
      ...paths,
      defaults: DEFAULTS,
      cli: {
        posting: {
          defaultNetworks: ["reddit"],
        },
      },
      knownNetworks: KNOWN_NETWORKS,
    }),
    /the explicit network selection includes disabled network reddit; networks\.reddit\.enabled is false \(from project\)/u,
  );
});

test("merging config layers does not mutate caller defaults", async () => {
  const before = JSON.stringify(DEFAULTS);
  await loadWithTempConfig(`
[posting]
default_networks = ["reddit"]

[networks.reddit.env]
access_token = "POSTHASTE_REDDIT_TOKEN"
`);

  assert.equal(JSON.stringify(DEFAULTS), before);
});

test("non-string environment variable names are rejected", async () => {
  await assert.rejects(
    loadWithTempConfig(`
[networks.reddit.env]
access_token = 123
`),
    /networks\.reddit\.env\.access_token: expected an environment variable name/u,
  );
});

test("credential-like values outside env tables are rejected without echoing them", async () => {
  const error = await loadWithTempConfig(`
[networks.mastodon]
access_token = "inline-secret-value"
`).then(
    () => undefined,
    (reason: unknown) => reason,
  );

  assert.ok(error instanceof Error);
  assert.match(error.message, /networks\.mastodon\.access_token/u);
  assert.doesNotMatch(error.message, /inline-secret-value/u);
});

test("diagnostic data does not include secret environment values", async () => {
  process.env.POSTHASTE_MASTODON_TOKEN = "super-secret-token-value";
  const config = await loadWithTempConfig(`
[networks.mastodon.env]
access_token = "POSTHASTE_MASTODON_TOKEN"
`);
  const diagnostic = JSON.stringify({
    env: config.networks.mastodon?.env,
    sources: config.sources,
    provenance: config.provenance,
  });

  assert.match(diagnostic, /POSTHASTE_MASTODON_TOKEN/u);
  assert.doesNotMatch(diagnostic, /super-secret-token-value/u);
  delete process.env.POSTHASTE_MASTODON_TOKEN;
});

test("project config can store the posted log inside the project", async () => {
  const config = await loadWithTempConfig(
    undefined,
    `
[paths]
posted_log = "${SUGGESTED_PROJECT_POSTED_LOG_PATH}"
`,
  );

  assert.equal(
    config.paths.postedLog,
    join(
      dirname(config.sources.projectConfigPath),
      SUGGESTED_PROJECT_POSTED_LOG_PATH,
    ),
  );
  assert.equal(config.provenance["paths.posted_log"], "project");
  assert.deepEqual(config.warnings, []);
});

test("project config can keep a system-wide posted log", async () => {
  const config = await loadWithTempConfig(
    `
[paths]
posted_log = "~/.local/share/posthaste/global.jsonl"
`,
    `
[paths]
posted_log = "~/.local/share/posthaste/project-choice.jsonl"
`,
  );

  assert.equal(
    config.paths.postedLog,
    join(homedir(), ".local/share/posthaste/project-choice.jsonl"),
  );
  assert.equal(config.provenance["paths.posted_log"], "project");
  assert.deepEqual(config.warnings, []);
});

test("posted log falls back to the system-wide default", async () => {
  const config = await loadPosthasteConfig({
    ...(await tempConfigPaths()),
  });

  assert.equal(config.paths.postedLog, expandHomePath(DEFAULT_POSTED_LOG_PATH));
  assert.equal(config.provenance["paths.posted_log"], undefined);
});

test("a relative global path starts at the folder of the global file", async () => {
  const config = await loadWithTempConfig(`
[paths]
posted_log = "./logs/posted.jsonl"
`);

  assert.equal(
    config.paths.postedLog,
    join(dirname(config.sources.globalConfigPath), "logs", "posted.jsonl"),
  );
  assert.deepEqual(config.warnings, []);
});

test("shared configuration recognises Facebook and Instagram", async () => {
  const paths = await tempConfigPaths();
  await writeToml(
    paths.projectConfigPath,
    '[posting]\ndefault_networks = ["facebook", "instagram"]\n[networks.instagram.env]\nuser_id = "PROJECT_INSTAGRAM_ID"\n',
  );
  const config = await loadPosthasteConfig(paths);
  assert.deepEqual(config.posting.defaultNetworks, ["facebook", "instagram"]);
  assert.equal(config.networks.instagram?.env.user_id, "PROJECT_INSTAGRAM_ID");
  assert.deepEqual(config.warnings, []);
});

test("workspace defaults to an uncommitted .posthaste directory", async () => {
  const root = await mkdtemp(join(tmpdir(), "posthaste-config-workspace-"));
  const config = await loadPosthasteConfig({
    cwd: root,
    globalConfigPath: join(root, "missing-global.toml"),
  });
  assert.equal(config.workspace.path, join(root, DEFAULT_WORKSPACE_PATH));
  assert.equal(config.workspace.commit, false);
});

test("workspace keys are validated and merged from project configuration", async () => {
  const root = await mkdtemp(join(tmpdir(), "posthaste-config-workspace-"));
  await writeFile(
    join(root, ".posthaste.toml"),
    `[workspace]\npath = "social"\ncommit = true\n`,
    "utf8",
  );
  const config = await loadPosthasteConfig({
    cwd: root,
    globalConfigPath: join(root, "missing-global.toml"),
  });
  assert.equal(config.workspace.path, join(root, "social"));
  assert.equal(config.workspace.commit, true);
  assert.equal(config.provenance["workspace.commit"], "project");
  assert.ok(!config.warnings.some((warning) => warning.includes("workspace")));

  await writeFile(
    join(root, ".posthaste.toml"),
    `[workspace]\ncommit = "yes"\n`,
    "utf8",
  );
  await assert.rejects(
    loadPosthasteConfig({
      cwd: root,
      globalConfigPath: join(root, "missing-global.toml"),
    }),
    /workspace\.commit: expected a boolean/u,
  );
});

test("a project needs .posthaste.toml and a credential source", async () => {
  const paths = await tempConfigPaths();
  const load = () => loadPosthasteConfig({ ...paths, defaults: DEFAULTS });

  const none = projectSetup(await load());
  assert.equal(none.configured, false);
  assert.equal(none.credentialSource, "unset");
  assert.match(none.problems[0] ?? "", /init project/u);
  assert.equal(none.dotenvPath, join(paths.cwd, ".env"));
  await assert.rejects(
    async () => assertProjectSetup(await load(), "publish"),
    /Cannot publish: the project is not set up/u,
  );

  await writeFile(paths.projectConfigPath, "version = 1\n");
  const unset = projectSetup(await load());
  assert.equal(unset.configured, true);
  assert.equal(unset.credentialSource, "unset");
  assert.match(unset.problems[0] ?? "", /credentials\]\.use_global/u);

  await writeFile(
    paths.projectConfigPath,
    "version = 1\n\n[credentials]\nuse_global = false\n",
  );
  const local = projectSetup(await load());
  assert.deepEqual(local.problems, []);
  assert.equal(local.credentialSource, "project");
  assert.equal(local.dotenvPath, join(paths.cwd, ".env"));

  await writeFile(
    paths.projectConfigPath,
    "version = 1\n\n[credentials]\nuse_global = true\n",
  );
  const global = projectSetup(await load());
  assert.equal(global.credentialSource, "global");
  assert.equal(global.dotenvPath, join(homedir(), ".env"));
});

test("credentials.use_global in global configuration is ignored", async () => {
  const paths = await tempConfigPaths();
  await mkdir(dirname(paths.globalConfigPath), { recursive: true });
  await writeFile(paths.globalConfigPath, "[credentials]\nuse_global = true\n");
  await writeFile(paths.projectConfigPath, "version = 1\n");
  const config = await loadPosthasteConfig({ ...paths, defaults: DEFAULTS });
  assert.equal(config.credentials.useGlobal, undefined);
  assert.ok(
    config.warnings.some((warning) =>
      /^Setting credentials\.use_global in .+config\.toml is ignored/u.test(
        warning,
      ),
    ),
  );
  await writeFile(paths.projectConfigPath, "[credentials]\nuse_global = 1\n");
  await assert.rejects(
    loadPosthasteConfig({ ...paths, defaults: DEFAULTS }),
    /credentials\.use_global: expected a boolean/u,
  );
});

test("an explicit config file overrides project config and yields to environment and CLI", async () => {
  const paths = await tempConfigPaths();
  const explicitConfigPath = join(paths.cwd, "team.toml");
  await writeToml(
    paths.globalConfigPath,
    '[paths]\nposted_log = "~/global.jsonl"\n',
  );
  await writeToml(
    paths.projectConfigPath,
    '[paths]\ndotenv = "project.env"\nposted_log = "project.jsonl"\n\n[posting]\ndefault_networks = ["mastodon"]\n',
  );
  await writeToml(
    explicitConfigPath,
    '[paths]\ndotenv = "team.env"\nposted_log = "team.jsonl"\n\n[posting]\ndefault_networks = ["reddit"]\n',
  );

  const config = await loadPosthasteConfig({
    ...paths,
    explicitConfigPath: "team.toml",
    defaults: DEFAULTS,
    environment: { paths: { dotenv: "environment.env" } },
    cli: { posting: { defaultNetworks: ["bluesky"] } },
    knownNetworks: KNOWN_NETWORKS,
  });

  assert.equal(config.paths.postedLog, join(paths.cwd, "team.jsonl"));
  assert.equal(config.provenance["paths.posted_log"], "explicit");
  assert.equal(config.paths.dotenv, join(paths.cwd, "environment.env"));
  assert.equal(config.provenance["paths.dotenv"], "environment");
  assert.deepEqual(config.posting.defaultNetworks, ["bluesky"]);
  assert.equal(config.provenance["posting.default_networks"], "cli");
  // A relative explicit path resolves against the working directory.
  assert.equal(config.sources.explicitConfigPath, explicitConfigPath);
  assert.equal(config.sources.explicitConfigPresent, true);
});

test("without an explicit config file the sources report none", async () => {
  const config = await loadWithTempConfig();

  assert.equal(config.sources.explicitConfigPath, undefined);
  assert.equal(config.sources.explicitConfigPresent, false);
});

test("a missing explicit config file is an error", async () => {
  const paths = await tempConfigPaths();
  const explicitConfigPath = join(paths.cwd, "missing.toml");

  await assert.rejects(
    loadPosthasteConfig({ ...paths, explicitConfigPath, defaults: DEFAULTS }),
    (error: unknown) =>
      error instanceof Error &&
      error.message ===
        `Explicit Posthaste config file not found: ${explicitConfigPath}`,
  );
});

test("a malformed explicit config file reports its path", async () => {
  const paths = await tempConfigPaths();
  const explicitConfigPath = join(paths.cwd, "team.toml");
  await writeToml(explicitConfigPath, "[posting");

  await assert.rejects(
    loadPosthasteConfig({ ...paths, explicitConfigPath, defaults: DEFAULTS }),
    (error: unknown) =>
      error instanceof Error &&
      error.message.startsWith(
        `Malformed Posthaste TOML config at ${explicitConfigPath}:`,
      ),
  );
});

test("credentials.use_global in an explicit config file is ignored", async () => {
  const paths = await tempConfigPaths();
  const explicitConfigPath = join(paths.cwd, "team.toml");
  await writeToml(paths.projectConfigPath, "version = 1\n");
  await writeToml(explicitConfigPath, "[credentials]\nuse_global = true\n");

  const config = await loadPosthasteConfig({
    ...paths,
    explicitConfigPath,
    defaults: DEFAULTS,
  });

  assert.equal(config.credentials.useGlobal, undefined);
  assert.ok(
    config.warnings.some((warning) =>
      /^Setting credentials\.use_global in .+team\.toml is ignored/u.test(
        warning,
      ),
    ),
  );
});

test("the shared Skillwerk files apply below the Posthaste files of a layer", async () => {
  const paths = await tempConfigPaths();
  const skillwerkGlobalConfigPath = join(paths.cwd, "..", "skillwerk.toml");
  const skillwerkProjectConfigPath = join(paths.cwd, ".skillwerk.toml");
  await writeToml(
    skillwerkGlobalConfigPath,
    '[posthaste.paths]\nposted_log = "~/shared.jsonl"\n[posthaste.posting]\ndefault_networks = ["mastodon"]\n',
  );
  await writeToml(
    paths.globalConfigPath,
    '[posting]\ndefault_networks = ["bluesky"]\n',
  );
  await writeToml(
    skillwerkProjectConfigPath,
    "[posthaste.credentials]\nuse_global = true\n",
  );
  const config = await loadPosthasteConfig({
    ...paths,
    skillwerkGlobalConfigPath,
    skillwerkProjectConfigPath,
    defaults: DEFAULTS,
  });
  assert.equal(config.paths.postedLog, join(homedir(), "shared.jsonl"));
  assert.equal(
    config.origins["paths.posted_log"],
    join(paths.cwd, "..", "skillwerk.toml"),
  );
  assert.deepEqual(config.posting.defaultNetworks, ["bluesky"]);
  // The local Skillwerk file is enough to set up a project.
  const setup = projectSetup(config);
  assert.deepEqual(setup.problems, []);
  assert.equal(setup.configPath, skillwerkProjectConfigPath);
});

const LINKS = `
[[posting.groups]]
name = "links"
networks = ["bluesky", "reddit"]
`;

test("groups are named lists that do not change the default networks", async () => {
  const config = await loadWithTempConfig(LINKS);

  assert.deepEqual(config.posting.groups, { links: ["bluesky", "reddit"] });
  assert.deepEqual(config.posting.defaultNetworks, ["mastodon", "bluesky"]);
});

test("a project list of groups replaces the global list", async () => {
  const config = await loadWithTempConfig(
    LINKS,
    '[[posting.groups]]\nname = "notes"\nnetworks = ["mastodon"]\n',
  );

  assert.deepEqual(config.posting.groups, { notes: ["mastodon"] });
});

test("a selection expands groups and replaces the default networks", async () => {
  const paths = await tempConfigPaths();
  await writeToml(paths.globalConfigPath, LINKS);
  const load = (selection: string[]) =>
    loadPosthasteConfig({
      ...paths,
      defaults: DEFAULTS,
      knownNetworks: KNOWN_NETWORKS,
      selection,
    });

  const config = await load(["mastodon", "links", "bluesky"]);
  assert.deepEqual(config.posting.defaultNetworks, [
    "mastodon",
    "bluesky",
    "reddit",
  ]);
  assert.equal(config.provenance["posting.default_networks"], "cli");
  await assert.rejects(
    load(["photos"]),
    /Unknown network or group: photos\..*Configured groups: links\./u,
  );
});

test("invalid groups are rejected", async () => {
  for (const [toml, message] of [
    ['name = "links"', /a group needs name and networks/u],
    ['networks = ["bluesky"]', /a group needs name and networks/u],
    ['name = "bluesky"\nnetworks = ["reddit"]', /is the name of a network/u],
    [
      'name = "My links"\nnetworks = ["reddit"]',
      /groups\[0\]\.name: expected/u,
    ],
    ['name = "links"\nnetworks = []', /groups\[0\]\.networks: expected/u],
    ['name = "links"\nnetworks = ["patreon"]', /networks\[0\]: expected/u],
  ] as const) {
    await assert.rejects(
      loadWithTempConfig(`[[posting.groups]]\n${toml}\n`),
      message,
    );
  }
  await assert.rejects(loadWithTempConfig(LINKS + LINKS), /defined twice/u);
});
