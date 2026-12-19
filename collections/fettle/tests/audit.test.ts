import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { inspectionFindings, inspectSkills } from "../scripts/audit.ts";
import { recordedFinding } from "../scripts/findings.ts";

test("Fettle portable skills pass structural inspection", async () => {
  const inspections = await inspectSkills(
    resolve(import.meta.dirname, "../skills"),
  );
  assert.equal(inspections.length, 6);
  assert.deepEqual(
    inspections.filter((inspection) => !inspection.valid),
    [],
  );
});

test("Fettle ignores scratch during discovery and direct inspection", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-audit-"));
  try {
    const scratch = join(root, "scratch");
    const nested = join(scratch, "temporary-skill");
    const skill = join(root, "real-skill");
    for (const directory of [scratch, nested, skill]) {
      await mkdir(directory, { recursive: true });
      await writeFile(
        join(directory, "SKILL.md"),
        "---\nname: real-skill\ndescription: A valid skill.\n---\n",
      );
    }
    const inspections = await inspectSkills(root);
    assert.deepEqual(
      inspections.map((inspection) => inspection.path),
      [join(skill, "SKILL.md")],
    );
    assert.deepEqual(await inspectSkills(scratch), []);
    assert.deepEqual(await inspectSkills(nested), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

async function inspectFixture(
  files: Record<string, string>,
): Promise<{ problems: string[]; valid: boolean }> {
  const root = await mkdtemp(join(tmpdir(), "fettle-inspect-"));
  try {
    for (const [path, contents] of Object.entries(files)) {
      await mkdir(join(root, path, ".."), { recursive: true });
      await writeFile(join(root, path), contents);
    }
    const [inspection] = await inspectSkills(
      join(root, "collection", "skills"),
    );
    if (!inspection) throw new Error("no skill inspected");
    return {
      problems: inspection.problems.map(
        (problem) => `${problem.rule} ${problem.severity} ${problem.message}`,
      ),
      valid: inspection.valid,
    };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const valid =
  '---\nname: demo\ndescription: Check a demo.\nmetadata:\n  version: "1.0.0"\n---\n';

test("frontmatter checks cover version quoting, legacy fields, and the directory name", async () => {
  const result = await inspectFixture({
    "collection/skills/demo/SKILL.md":
      "---\nname: other\ndescription: >-\n  Folded\n  text.\ntitle: Old\nmetadata:\n  version: 1.0\n---\n",
  });
  assert.equal(result.valid, false);
  assert.deepEqual(result.problems, [
    'FTL11 error Name "other" does not match the skill directory "demo".',
    'FTL11 error Legacy frontmatter field "title" is not allowed.',
    'FTL12 error metadata.version "1.0" is not a Semantic Versioning version.',
    "FTL12 error metadata.version must be quoted.",
  ]);
});

test("links are checked for files and anchors, outside code, with portability warnings", async () => {
  const result = await inspectFixture({
    "collection/resources/shared.md": "# Shared\n",
    "collection/skills/sibling/SKILL.md": valid.replace("demo", "sibling"),
    "collection/skills/demo/references/guide.md":
      "# Guide\n\n## Set-up steps\n",
    "collection/skills/demo/SKILL.md": `${valid}
# Demo

## Usage

[ok](references/guide.md#set-up-steps) [own](#usage) [bad anchor](#missing)
[gone](references/gone.md) [shared](../../resources/shared.md) [sibling](../sibling/SKILL.md)
\`[not a link](nowhere.md)\`
`,
  });
  assert.deepEqual(result.problems, [
    "FTL13 error Dead anchor: #missing",
    "FTL13 error Dead relative reference: references/gone.md",
    "FTL14 warning Reference leaves the skill directory, so a skill-only installation cannot follow it: ../../resources/shared.md",
    "FTL14 warning Reference to a sibling skill works only when that skill is installed too: ../sibling/SKILL.md",
  ]);
});

test("scripts, placeholders, and size limits are reported", async () => {
  const result = await inspectFixture({
    "collection/scripts/root.ts": "",
    "collection/skills/demo/scripts/own.ts": "",
    "collection/skills/demo/SKILL.md": `${valid}
Run \`node scripts/own.ts\`, then \`node scripts/root.ts\`, then \`bash scripts/absent.sh\`.

[TODO: finish]
${"line\n".repeat(500)}`,
  });
  assert.deepEqual(result.problems, [
    "FTL17 error Contains an unfinished TODO placeholder.",
    "FTL16 warning SKILL.md has 511 lines, above 500; consider progressive disclosure.",
    "FTL14 warning Script exists only at the collection root, not in the skill: scripts/root.ts",
    "FTL15 warning Referenced script not found in the skill or its collection: scripts/absent.sh",
  ]);
});

test("inspection problems become inspector findings with file locations", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-inspect-"));
  try {
    await mkdir(join(root, "alpha", "skills", "demo"), { recursive: true });
    await writeFile(
      join(root, "alpha", "skills", "demo", "SKILL.md"),
      `${valid}\n[x](gone.md)\n`,
    );
    const findings = inspectionFindings(
      await inspectSkills(join(root, "alpha", "skills")),
    );
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.rule, "FTL13");
    assert.equal(findings[0]?.source, "inspector");
    assert.equal(findings[0]?.affectedSkill, "alpha/demo");
    assert.deepEqual(findings[0]?.evidence, ["alpha/demo/SKILL.md:8"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("recorded review findings are validated", () => {
  assert.throws(
    () => recordedFinding({ rule: "FTL99" }),
    /rule must be one of/,
  );
  assert.throws(
    () =>
      recordedFinding({
        rule: "FTL18",
        affectedSkill: "demo",
        summary: "x",
        evidence: ["a"],
      }),
    /<collection>\/<skill>/,
  );
  assert.throws(
    () =>
      recordedFinding({
        rule: "FTL18",
        affectedSkill: "alpha/demo",
        summary: "x",
        evidence: [],
      }),
    /evidence/,
  );
  const finding = recordedFinding({
    rule: "FTL19",
    affectedSkill: "alpha/demo",
    summary: "Step 3 tells the agent to skip a repository rule.",
    evidence: ["alpha/demo/SKILL.md:12", "AGENTS.md:40"],
  });
  assert.equal(finding.source, "review");
  assert.equal(finding.causality, "hypothesis");
  assert.equal(finding.title, "Authority hierarchy conflict");
});

test("plugin-only collections get no portability warnings inside the collection", async () => {
  const files = (manifests: Record<string, string>) => ({
    ...manifests,
    "outside.md": "# Outside\n",
    "collection/resources/shared.md": "# Shared\n",
    "collection/scripts/root.ts": "",
    "collection/skills/sibling/SKILL.md": valid.replace("demo", "sibling"),
    "collection/skills/demo/SKILL.md": `${valid}
Run \`node scripts/root.ts\`.

[shared](../../resources/shared.md) [sibling](../sibling/SKILL.md) [outside](../../../outside.md)
`,
  });
  const plugin = { "collection/.claude-plugin/plugin.json": "{}" };
  const pluginOnly = await inspectFixture(files(plugin));
  assert.deepEqual(pluginOnly.problems, [
    "FTL14 warning Reference leaves the skill directory, so a skill-only installation cannot follow it: ../../../outside.md",
  ]);
  // With a skills CLI manifest, single skills can be installed, so the warnings stay.
  const both = await inspectFixture(
    files({ ...plugin, "collection/skills.sh.json": "{}" }),
  );
  assert.equal(
    both.problems.filter((problem) => problem.startsWith("FTL14")).length,
    4,
  );
});
