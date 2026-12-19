import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { detect } from "../scripts/detect.ts";
import {
  engineerContext,
  readProposal,
  resolveSkill,
  storeProposal,
  validateProposal,
  writeFixture,
} from "../scripts/engineer.ts";
import { mergeFindings } from "../scripts/findings.ts";
import { loadScenarios, prove } from "../scripts/prove.ts";
import type { FettleEvent } from "../scripts/types.ts";
import { testEvent, withReports } from "./helpers.ts";

test("a recurring failure produces one validated proposal with a regression fixture", async () => {
  await withReports(async (base, directory) => {
    const skills = join(directory, "alpha", "skills");
    await mkdir(join(skills, "install"), { recursive: true });
    await writeFile(
      join(skills, "install", "SKILL.md"),
      '---\nname: install\ndescription: Install dependencies.\nmetadata:\n  version: "1.0.0"\n---\n\nRun npm install.\n',
    );
    const config = {
      ...base,
      collections: [skills],
      scenariosDirectory: join(directory, "scenarios"),
    };
    assert.equal(resolveSkill(config, "install"), "alpha/install");
    assert.equal(resolveSkill(config, "missing"), undefined);

    const events: FettleEvent[] = ["a", "b", "c"].map((id, index) =>
      testEvent({
        id,
        timestamp: `2026-10-0${index + 1}T00:00:00.000Z`,
        operation: "npm install",
        error: "network denied",
        skill: "install",
        data: { prompt: "private text" },
      }),
    );
    const { opened } = await mergeFindings(config, detect(events, config));
    const finding = opened[0];
    if (!finding) throw new Error("no finding");

    const context = await engineerContext(config, finding, events);
    assert.equal(context.skill, "alpha/install");
    assert.equal(context.events.length, 3);
    assert.equal(context.draftScenario?.status, "draft");
    assert.deepEqual(context.template.evidence, ["a", "b", "c"]);

    const proposal = {
      summary: "Add a network preflight before npm install.",
      changes: [
        {
          file: "alpha/install/SKILL.md",
          change:
            "Check network access before running npm install and ask for permission when it is missing.",
          evidence: ["a", "b"],
        },
      ],
      expectedBenefit:
        "The skill stops repeating an install that cannot succeed.",
      risks: ["The preflight adds one command to every run."],
      applicableRules: [
        {
          level: "rule",
          source: "AGENTS.md:12",
          statement: "Ask before network access.",
          conflict: false,
        },
      ],
    };
    await assert.rejects(
      validateProposal(config, finding, {
        ...proposal,
        evidence: ["a", "invented"],
      }),
      /evidence not in FTL-0001: invented/,
    );
    await assert.rejects(
      validateProposal(config, finding, { ...proposal, applicableRules: [] }),
      /applicableRules/,
    );
    const conflicting = await validateProposal(config, finding, {
      ...proposal,
      applicableRules: [
        {
          level: "dogma",
          source: "DOGMA.md:1",
          statement: "Never add steps.",
          conflict: true,
        },
      ],
    });
    assert.match(
      conflicting.warnings[0] ?? "",
      /dogma .* needs its own explicit confirmation/,
    );

    const { proposal: valid } = await validateProposal(
      config,
      finding,
      proposal,
    );
    assert.equal(valid.regressionFixture, "regression-ftl-0001");
    assert.deepEqual(valid.regressionCriteria, finding.acceptanceCriteria);
    await storeProposal(config, valid);
    const second = await storeProposal(config, valid);
    assert.equal(second.revision, 2);
    assert.equal((await readProposal(config, finding.id))?.revision, 2);

    const path = await writeFixture(config, finding);
    await assert.rejects(writeFixture(config, finding), /already exists/);
    const stored = await readFile(
      join(
        directory,
        "scenarios",
        "alpha",
        "install",
        "regression-ftl-0001.events.ndjson",
      ),
      "utf8",
    );
    assert.doesNotMatch(stored, /private text/);
    assert.ok(path.endsWith("regression-ftl-0001.json"));
    const proof = await prove(
      config,
      ["alpha/install"],
      await loadScenarios(config.scenariosDirectory),
    );
    assert.deepEqual(proof.drafts, ["regression-ftl-0001"]);
  });
});
