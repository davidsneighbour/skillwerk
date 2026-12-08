import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSkillFrontmatter } from "./skill-frontmatter.ts";

const source = (description: string, metadata = '  version: "1.2.3"') =>
  `---\nname: example\ndescription: ${description}\nmetadata:\n${metadata}\n---\n# Instructions\n`;

test("decode quoted descriptions without changing punctuation or words", () => {
  assert.equal(
    parseSkillFrontmatter(
      source('"Keep your meaning: use your voice."'),
      "example",
    ).description,
    "Keep your meaning: use your voice.",
  );
  assert.equal(
    parseSkillFrontmatter(source("'Keep the reader''s words.'"), "example")
      .description,
    "Keep the reader's words.",
  );
});

test("folded descriptions keep their content and remain searchable", () => {
  const result = parseSkillFrontmatter(
    source(">\n  Preserve personal voice\n  across written work."),
    "example",
  );
  assert.equal(
    result.description,
    "Preserve personal voice across written work.",
  );
});

test("literal descriptions preserve intentional newlines and accept CRLF", () => {
  const result = parseSkillFrontmatter(
    source("|\n  Write clearly.\n  Preserve facts.").replaceAll("\n", "\r\n"),
    "example",
  );
  assert.equal(result.description, "Write clearly.\nPreserve facts.");
});

test("decode optional release state with the canonical version", () => {
  const result = parseSkillFrontmatter(
    source("Useful tools.", '  version: "1.2.3"\n  state: "experimental"'),
    "example",
  );
  assert.equal(result.version, "1.2.3");
  assert.equal(result.state, "experimental");
});

test("reject malformed, missing, and non-string metadata with a source path", () => {
  for (const value of [
    source('"unterminated'),
    source("[]"),
    source('" "'),
    source("null"),
    source("Good.", "  version: 123"),
    "# No frontmatter",
  ]) {
    assert.throws(
      () => parseSkillFrontmatter(value, "broken/SKILL.md"),
      /broken\/SKILL\.md/u,
    );
  }
});
