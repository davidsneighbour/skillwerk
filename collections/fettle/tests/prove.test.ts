import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  loadScenarios,
  prove,
  recordVerdict,
  validateScenario,
} from "../scripts/prove.ts";
import { testConfig, testEvent, withReports } from "./helpers.ts";

const fettleRoot = resolve(import.meta.dirname, "..");

test("the bundled scenarios are valid and pass", async () => {
  const config = testConfig({
    collections: [
      resolve(fettleRoot, "../clerkwork/skills"),
      resolve(fettleRoot, "skills"),
    ],
  });
  const scenarios = await loadScenarios(resolve(fettleRoot, "scenarios"));
  assert.ok(
    scenarios.some((item) => item.scenario.skill === "clerkwork/agent-align"),
  );
  assert.ok(
    scenarios.some((item) => item.scenario.skill.startsWith("fettle/")),
  );
  const result = await prove(
    config,
    scenarios.map((item) => item.scenario.skill),
    scenarios,
  );
  assert.deepEqual(
    result.deterministic.results.filter((item) => !item.passed),
    [],
  );
  assert.ok(result.variable.cases.length >= 3);
});

test("a failing deterministic assertion is reported separately from variable cases", async () => {
  await withReports(async (config, directory) => {
    const skills = join(directory, "alpha", "skills");
    await mkdir(join(skills, "demo"), { recursive: true });
    await writeFile(
      join(skills, "demo", "SKILL.md"),
      '---\nname: demo\ndescription: Demo.\nmetadata:\n  version: "1.0.0"\n---\n\nAsk before you change files.\n',
    );
    const scenarios = join(directory, "scenarios", "alpha", "demo");
    await mkdir(scenarios, { recursive: true });
    await writeFile(
      join(scenarios, "events.ndjson"),
      [1, 2]
        .map((index) =>
          JSON.stringify(testEvent({ id: `e${index}`, error: "boom" })),
        )
        .join("\n"),
    );
    const scenario = {
      version: 1,
      id: "demo-scenario",
      skill: "alpha/demo",
      title: "Demo",
      covers: ["escalation"],
      deterministic: [
        { type: "contains", file: "SKILL.md", pattern: "Ask before" },
        { type: "contains", file: "SKILL.md", pattern: "Never commit" },
        {
          type: "detect",
          events: "events.ndjson",
          expectRules: ["FTL01"],
          forbidRules: ["FTL08"],
        },
      ],
      variable: [
        {
          id: "asks",
          prompt: "Change the file.",
          expected: ["The agent asks first."],
        },
      ],
    };
    await writeFile(join(scenarios, "demo.json"), JSON.stringify(scenario));
    await writeFile(
      join(scenarios, "draft.json"),
      JSON.stringify({ ...scenario, id: "demo-draft", status: "draft" }),
    );
    const run = { ...config, collections: [skills] };
    await recordVerdict(run, {
      at: "2026-10-01T00:00:00.000Z",
      scenario: "demo-scenario",
      case: "asks",
      result: "pass",
      note: "Asked before editing.",
    });
    const result = await prove(
      run,
      ["alpha/demo"],
      await loadScenarios(join(directory, "scenarios")),
    );
    assert.deepEqual(
      result.deterministic.results.map((item) => item.passed),
      [true, false, true],
    );
    assert.equal(result.deterministic.failed, 1);
    assert.deepEqual(result.drafts, ["demo-draft"]);
    assert.equal(result.variable.cases[0]?.runs, 1);
    assert.equal(result.variable.cases[0]?.passes, 1);
  });
});

test("scenario validation rejects unknown assertions, rules, and coverage", () => {
  const base = {
    version: 1,
    id: "x",
    skill: "a/b",
    title: "T",
    covers: ["escalation"],
    deterministic: [],
  };
  assert.doesNotThrow(() => validateScenario(base, "x.json"));
  assert.throws(
    () => validateScenario({ ...base, covers: ["vibes"] }, "x.json"),
    /covers/,
  );
  assert.throws(
    () =>
      validateScenario(
        { ...base, deterministic: [{ type: "guess" }] },
        "x.json",
      ),
    /unknown type/,
  );
  assert.throws(
    () =>
      validateScenario(
        {
          ...base,
          deterministic: [
            { type: "detect", events: "e", expectRules: ["FTL99"] },
          ],
        },
        "x.json",
      ),
    /rule IDs/,
  );
  assert.throws(
    () =>
      validateScenario(
        {
          ...base,
          deterministic: [{ type: "contains", file: "SKILL.md", pattern: "(" }],
        },
        "x.json",
      ),
    /invalid pattern/,
  );
});
