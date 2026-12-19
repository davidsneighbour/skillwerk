import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

// The end-to-end demonstration from resources/end-to-end.md: one controlled
// failure goes through capture and all five personas. Each step runs the CLI
// as the hooks and a user would.

const cli = resolve(import.meta.dirname, "../scripts/fettle.ts");
const fixtures = resolve(import.meta.dirname, "fixtures/demo");

function environment(config: string): NodeJS.ProcessEnv {
  // Keep only what Node.js needs, so the host comes from the payload, not
  // from the session that runs the test.
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    FETTLE_CONFIG: config,
  };
}

function fettle(config: string, args: string[], input?: unknown) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    env: environment(config),
    input: input === undefined ? "" : JSON.stringify(input),
    encoding: "utf8",
  });
  return {
    status: result.status,
    stderr: result.stderr,
    json: () => JSON.parse(result.stdout),
  };
}

test("one controlled failure goes through all five personas", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fettle-demo-"));
  try {
    const config = join(directory, "fettle.json");
    await writeFile(
      config,
      JSON.stringify({
        version: 1,
        collections: [join(fixtures, "skills")],
        reportsDirectory: "reports",
        scenariosDirectory: "scenarios",
        github: { publication: "local" },
        automaticSkillModification: false,
      }),
    );
    const session = {
      session_id: "demo-session",
      transcript_path: "/home/demo/.claude/projects/demo/demo-session.jsonl",
    };

    // 1. Capture: the hooks record the skill call and two failed installs.
    const failure = {
      ...session,
      hook_event_name: "PostToolUseFailure",
      tool_name: "Bash",
      tool_input: { command: "npm install" },
      error: "npm error code EACCES: network access denied",
    };
    for (const [kind, payload] of [
      ["session-start", { ...session, hook_event_name: "SessionStart" }],
      [
        "tool-result",
        {
          ...session,
          hook_event_name: "PostToolUse",
          tool_name: "Skill",
          tool_input: { skill: "demo:network-install" },
          tool_response: { success: true },
        },
      ],
      ["tool-failure", failure],
      ["tool-failure", failure],
    ] as const) {
      assert.equal(
        fettle(config, ["capture", "auto", kind], payload).status,
        0,
      );
    }
    const eventFiles = await readdir(join(directory, "reports/events"));
    const events = (
      await readFile(
        join(directory, "reports/events", eventFiles[0] ?? ""),
        "utf8",
      )
    )
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(events.length, 4);
    assert.ok(events.every((event) => event.host === "claude"));
    const failures = events.filter((event) => event.outcome === "failure");
    assert.equal(failures.length, 2);

    // A person who knows the run had no network permission tags one failure.
    assert.equal(
      fettle(config, [
        "tag",
        failures[1].id,
        "missing-prerequisite:network",
        "--reason",
        "The demonstration run had no network permission.",
      ]).status,
      0,
    );

    // 2. Observer: correlation attributes both failures to the skill.
    const observed = fettle(config, ["observe"]);
    assert.equal(observed.status, 0, observed.stderr);
    assert.deepEqual(observed.json().summary.opened.length, 2);
    const findings = fettle(config, ["finding", "list"]).json() as Array<
      Record<string, any>
    >;
    const repeated = findings.find((item) => item.rule === "FTL01");
    const prerequisite = findings.find((item) => item.rule === "FTL03");
    assert.equal(repeated?.affectedSkill, "demo/network-install");
    assert.equal(repeated?.occurrences, 2);
    assert.equal(prerequisite?.affectedSkill, "demo/network-install");
    assert.equal(prerequisite?.causality, "established");
    const id = repeated.id as string;

    // 3. Inspector: the affected skill is structurally valid.
    const inspected = fettle(config, ["inspect", join(fixtures, "skills")]);
    assert.equal(inspected.status, 0, inspected.stderr);
    assert.equal(inspected.json().summary.valid, 1);

    // 4. Engineer: context, a regression fixture, and a validated proposal.
    const context = fettle(config, ["engineer", id]);
    assert.equal(context.status, 0, context.stderr);
    assert.equal(context.json().summary.skill, "demo/network-install");
    assert.equal(fettle(config, ["engineer", id, "--write-fixture"]).status, 0);
    const proposal = JSON.parse(
      (await readFile(join(fixtures, "proposal.json"), "utf8")).replace(
        "$EVIDENCE",
        repeated.evidence[0],
      ),
    );
    const stored = fettle(config, ["engineer", id, "--store"], proposal);
    assert.equal(stored.status, 0, stored.stderr);
    assert.equal(stored.json().summary.proposal.revision, 1);

    // 5. Prover: after review, the drafted scenario becomes active and passes.
    const scenarioDirectory = join(directory, "scenarios/demo/network-install");
    const [scenarioFile] = (await readdir(scenarioDirectory)).filter((file) =>
      file.endsWith(".json"),
    );
    const scenarioPath = join(scenarioDirectory, scenarioFile ?? "");
    const scenario = JSON.parse(await readFile(scenarioPath, "utf8"));
    assert.equal(scenario.status, "draft");
    scenario.status = "active";
    await writeFile(scenarioPath, JSON.stringify(scenario, null, 2));
    const proved = fettle(config, ["prove", "demo/network-install"]);
    assert.equal(proved.status, 0, proved.stderr);
    assert.equal(proved.json().summary.deterministic.failed, 0);
    assert.ok(proved.json().summary.deterministic.passed >= 2);

    // 6. Steward: the collection overview counts the open findings.
    const stewarded = fettle(config, ["steward"]);
    assert.equal(stewarded.status, 0, stewarded.stderr);
    const demo = (
      stewarded.json().summary.collections as Array<Record<string, any>>
    ).find((item) => item.name === "demo");
    assert.equal(demo?.skills, 1);
    assert.ok(demo?.openFindings >= 2);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
