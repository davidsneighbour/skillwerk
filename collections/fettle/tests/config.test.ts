import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import type { FettleConfig } from "../scripts/types.ts";

const cli = resolve(import.meta.dirname, "../scripts/fettle.ts");
const module = resolve(import.meta.dirname, "../scripts/config.ts");

/** Load the configuration in a new process with its own home and folder. */
function load(home: string, cwd: string, override?: string) {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import { loadConfig } from ${JSON.stringify(module)}; console.log(JSON.stringify(await loadConfig()));`,
    ],
    {
      cwd,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        HOME: home,
        ...(override ? { FETTLE_CONFIG: override } : {}),
      },
    },
  );
  return {
    error: result.stderr,
    config: () => JSON.parse(result.stdout) as FettleConfig,
  };
}

test("Fettle layers fettle.json, global, local, and FETTLE_CONFIG", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-config-"));
  try {
    const home = join(root, "home");
    const cwd = join(root, "project");
    const global = join(home, ".config", "fettle");
    await mkdir(global, { recursive: true });
    await mkdir(cwd);
    assert.equal(load(home, cwd).config().collections.length, 8);

    await writeFile(
      join(global, "config.toml"),
      'reports_directory = "data"\n[detection]\nrepetition_threshold = 4\noverlap_threshold = 0.8\n',
    );
    await writeFile(
      join(cwd, ".skillwerk.toml"),
      '[fettle]\ncollections = ["skills"]\n[fettle.detection]\nrepetition_threshold = 5\n',
    );
    const layered = load(home, cwd).config();
    // Each relative path starts at the folder of its own file.
    assert.equal(layered.reportsDirectory, join(global, "data"));
    assert.deepEqual(layered.collections, [join(cwd, "skills")]);
    assert.equal(layered.detection.repetitionThreshold, 5);
    assert.equal(layered.detection.overlapThreshold, 0.8);

    for (const [name, content] of [
      ["own.json", '{"version":1,"detection":{"repetitionThreshold":6}}'],
      ["own.toml", "[detection]\nrepetition_threshold = 6\n"],
    ] as const) {
      await writeFile(join(root, name), content);
      const config = load(home, cwd, join(root, name)).config();
      assert.equal(config.detection.repetitionThreshold, 6, name);
      assert.equal(config.detection.overlapThreshold, 0.8, name);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a repository cannot change capture, scenarios, or publication", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-config-"));
  try {
    for (const setting of [
      "observation = { redact_keys = [] }",
      'scenarios_directory = "x"',
      'github = { publication = "automatic", repository = "a/b" }',
      "automatic_skill_modification = true",
    ]) {
      await writeFile(join(root, ".fettle.toml"), `${setting}\n`);
      assert.match(
        load(root, root).error,
        /is not allowed|expected false/,
        setting,
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a broken local file does not stop capture", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-config-"));
  try {
    const global = join(root, ".config", "fettle");
    await mkdir(global, { recursive: true });
    await writeFile(
      join(global, "config.toml"),
      'reports_directory = "data"\n',
    );
    for (const name of [".fettle.toml", ".skillwerk.toml"])
      await writeFile(join(root, name), "[broken\n");
    const result = spawnSync(
      process.execPath,
      [cli, "capture", "claude", "tool-result"],
      {
        cwd: root,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: root },
        input: '{"session_id":"s","tool_name":"Bash"}',
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal((await readdir(join(global, "data", "events"))).length, 1);
    // Every other command still reports the problem.
    assert.match(load(root, root).error, /Malformed/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an invalid JSON file is not quoted in the message", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-config-"));
  try {
    const path = join(root, "own.json");
    await writeFile(path, "do-not-show");
    const { error } = load(root, root, path);
    assert.match(error, /own\.json is not valid JSON/);
    assert.doesNotMatch(error, /do-not-show/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
