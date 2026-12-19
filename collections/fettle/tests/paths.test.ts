import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

// Path arguments start at the directory where the command runs, not at the
// Fettle folder, and an explicit path without skills is an error.

const cli = resolve(import.meta.dirname, "../scripts/fettle.ts");
const demoSkill = resolve(
  import.meta.dirname,
  "fixtures/demo/skills/network-install",
);

interface Workspace {
  directory: string;
  config: string;
  reports: string;
}

async function workspace(): Promise<Workspace> {
  const directory = await mkdtemp(join(tmpdir(), "fettle-paths-"));
  // A project with its own skills folder, outside the Fettle folder.
  await cp(demoSkill, join(directory, "project", "skills", "network-install"), {
    recursive: true,
  });
  const config = join(directory, "fettle.json");
  await writeFile(
    config,
    JSON.stringify({
      version: 1,
      collections: [join(directory, "project", "skills")],
      reportsDirectory: "reports",
      scenariosDirectory: "scenarios",
      github: { publication: "local" },
      automaticSkillModification: false,
    }),
  );
  return { directory, config, reports: join(directory, "reports") };
}

function fettle(
  space: Workspace,
  cwd: string,
  args: string[],
  extra: NodeJS.ProcessEnv = {},
) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      FETTLE_CONFIG: space.config,
      ...extra,
    },
    input: "",
    encoding: "utf8",
  });
  return {
    status: result.status,
    stderr: result.stderr,
    json: () => JSON.parse(result.stdout),
  };
}

test("inspect resolves a relative path from the working directory", async () => {
  const space = await workspace();
  try {
    const project = join(space.directory, "project");
    const skill = fettle(space, project, ["inspect", "skills/network-install"]);
    assert.equal(skill.status, 0, skill.stderr);
    assert.equal(skill.json().summary.inspected, 1);
    assert.equal(
      skill.json().summary.inspections[0].skill,
      "project/network-install",
    );

    const folder = fettle(space, project, ["inspect", "skills"]);
    assert.equal(folder.status, 0, folder.stderr);
    assert.equal(folder.json().summary.inspected, 1);

    // A configured <collection>/<skill> name works from any directory.
    const named = fettle(space, tmpdir(), [
      "inspect",
      "project/network-install",
    ]);
    assert.equal(named.status, 0, named.stderr);
    assert.equal(named.json().summary.inspected, 1);
  } finally {
    await rm(space.directory, { recursive: true, force: true });
  }
});

test("inspect without a path still inspects Fettle's own skills", async () => {
  const space = await workspace();
  try {
    const result = fettle(space, space.directory, ["inspect"]);
    assert.equal(result.status, 0, result.stderr);
    const skills = result
      .json()
      .summary.inspections.map((item: { skill: string }) => item.skill);
    assert.ok(skills.includes("fettle/fettle-inspect"), skills.join(", "));
  } finally {
    await rm(space.directory, { recursive: true, force: true });
  }
});

test("inspect fails on a path without skills and stores nothing", async () => {
  const space = await workspace();
  try {
    const result = fettle(space, space.directory, ["inspect", "missing"]);
    assert.equal(result.status, 1);
    assert.ok(
      result.stderr.includes(
        `fettle: No skills found for missing: ${join(space.directory, "missing")} has no SKILL.md`,
      ),
      result.stderr,
    );
    // No findings file and no inspector report: nothing was recorded.
    assert.deepEqual(await readdir(space.reports).catch(() => []), []);
  } finally {
    await rm(space.directory, { recursive: true, force: true });
  }
});

test("prove resolves relative paths from the working directory and fails on a path without skills", async () => {
  const space = await workspace();
  try {
    const project = join(space.directory, "project");
    const proved = fettle(space, project, ["prove", "skills/network-install"]);
    assert.equal(proved.status, 0, proved.stderr);

    const missing = fettle(space, project, ["prove", "missing"]);
    assert.equal(missing.status, 1);
    assert.match(
      missing.stderr,
      /No skills found for missing: .*missing has no SKILL\.md/u,
    );
  } finally {
    await rm(space.directory, { recursive: true, force: true });
  }
});

test("fixture reads its file from the working directory", async () => {
  const space = await workspace();
  try {
    await writeFile(
      join(space.directory, "events.ndjson"),
      `${JSON.stringify({
        id: "fixture-event",
        timestamp: new Date().toISOString(),
        host: "test",
        executionId: "run",
        kind: "tool-failure",
        outcome: "failure",
        operation: "command",
        data: {},
      })}\n`,
    );
    const result = fettle(space, space.directory, ["fixture", "events.ndjson"]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok((await readdir(join(space.reports, "events"))).length > 0);
  } finally {
    await rm(space.directory, { recursive: true, force: true });
  }
});

test("under an npm script, relative paths start where npm was run", async () => {
  const space = await workspace();
  try {
    // npm runs a workspace script in the Fettle folder and passes the
    // directory where npm started as INIT_CWD.
    const fettleFolder = resolve(import.meta.dirname, "..");
    const result = fettle(
      space,
      fettleFolder,
      ["inspect", "project/skills/network-install"],
      { npm_lifecycle_event: "fettle", INIT_CWD: space.directory },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.json().summary.inspected, 1);

    // Without an npm script, a stray INIT_CWD is not used.
    const direct = fettle(
      space,
      space.directory,
      ["inspect", "project/skills/network-install"],
      { INIT_CWD: fettleFolder },
    );
    assert.equal(direct.status, 0, direct.stderr);
  } finally {
    await rm(space.directory, { recursive: true, force: true });
  }
});
