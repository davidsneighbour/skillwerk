import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  loadCollections,
  similarity,
  stewardFindings,
  stewardProblems,
} from "../scripts/steward.ts";

function skill(name: string, description: string): string {
  return `---\nname: ${name}\ndescription: ${description}\nmetadata:\n  version: "1.0.0"\n---\n\n# ${name}\n`;
}

async function repository(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "fettle-steward-"));
  for (const [path, contents] of Object.entries(files)) {
    await mkdir(join(root, path, ".."), { recursive: true });
    await writeFile(join(root, path), contents);
  }
  return root;
}

test("similarity compares content words of descriptions", () => {
  assert.equal(
    similarity("Edit text in a house voice.", "Edit texts in the house voice."),
    1,
  );
  assert.ok(similarity("Audit dependencies.", "Draft a blog post.") < 0.1);
});

test("steward reports each rule across collections in the shared finding format", async () => {
  const root = await repository({
    "collections/alpha/skills.sh.json": JSON.stringify({
      groupings: [{ skills: ["shared", "voice", "uses-beta"] }],
    }),
    "collections/alpha/skills/shared/SKILL.md": skill(
      "shared",
      "Review release notes for broken links.",
    ),
    "collections/alpha/skills/voice/SKILL.md": skill(
      "voice",
      "Edit and rewrite prose in the house voice and style.",
    ),
    "collections/alpha/skills/uses-beta/SKILL.md": `${skill("uses-beta", "Summarise meeting transcripts.")}\nSee [beta](../../../beta/skills/tool/SKILL.md) and collections/beta/README.md.\n`,
    "collections/alpha/skills/uses-beta/scripts/run.ts":
      'import { helper } from "../../../../beta/skills/tool/scripts/helper.ts";\n',
    "collections/alpha/skills/voice/references/unused.md": "# Unused\n",
    "collections/alpha/skills/voice/references/used.md": "# Used\n",
    "collections/alpha/skills/voice/references/index.test.ts": "",
    "collections/alpha/skills/leftover/notes.txt": "",
    "collections/beta/skills.sh.json": JSON.stringify({
      groupings: [{ skills: ["shared", "tool"] }],
    }),
    "collections/beta/skills/shared/SKILL.md": skill(
      "shared",
      "Deprecated: superseded by alpha/shared.",
    ),
    "collections/beta/skills/tool/SKILL.md": skill(
      "tool",
      "Edit and rewrite prose in a house voice and style.",
    ),
    "collections/beta/skills/tool/scripts/helper.ts":
      "export const helper = 1;\n",
    "collections/beta/skills/unlisted/SKILL.md": skill(
      "unlisted",
      "Count words in a draft.",
    ),
  });
  try {
    await writeFile(
      join(root, "collections/alpha/skills/voice/SKILL.md"),
      `${skill("voice", "Edit and rewrite prose in the house voice and style.")}\nRead [used](references/used.md).\n`,
    );
    const collections = await loadCollections([
      join(root, "collections/alpha/skills"),
      join(root, "collections/beta/skills"),
    ]);
    const problems = stewardProblems(collections);
    const summary = problems.map(
      (problem) => `${problem.rule} ${problem.severity} ${problem.skill}`,
    );
    assert.deepEqual(summary.sort(), [
      "FTL21 error alpha/shared",
      "FTL21 error beta/shared",
      "FTL22 error alpha/uses-beta",
      "FTL22 warning alpha/uses-beta",
      "FTL22 warning alpha/uses-beta",
      "FTL23 warning alpha/voice",
      "FTL24 warning alpha/voice",
      "FTL25 error beta/unlisted",
      "FTL25 warning alpha/leftover",
      "FTL25 warning beta/shared",
    ]);
    assert.match(
      problems.find(
        (problem) => problem.rule === "FTL22" && problem.severity === "error",
      )?.message ?? "",
      /Runtime import from sibling collection beta/,
    );
    assert.match(
      problems.find((problem) => problem.rule === "FTL24")?.message ?? "",
      /references\/unused\.md/,
    );

    const findings = stewardFindings(problems);
    assert.ok(
      findings.every(
        (finding) =>
          finding.source === "steward" && finding.evidence.length > 0,
      ),
    );
    assert.equal(
      findings.find((finding) => finding.rule === "FTL23")?.causality,
      "hypothesis",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
