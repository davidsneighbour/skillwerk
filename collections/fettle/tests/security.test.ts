import assert from "node:assert/strict";
import { test } from "node:test";
import { normaliseEvent, scrubSecrets } from "../scripts/capture.ts";
import { fixtureEvent, resolveSkill } from "../scripts/engineer.ts";
import { skillDirectory } from "../scripts/prove.ts";
import { testConfig, testEvent } from "./helpers.ts";

// Built by concatenation so that secret scanners do not flag this file.
const githubToken = `ghp${"_"}${"a1B2".repeat(9)}`;
const openAiKey = `sk${"-"}${"x".repeat(24)}`;
const urlCredential = ["user", "hunter2"].join(":");

test("scrubSecrets removes credentials, tokens, and secret assignments", () => {
  assert.equal(
    scrubSecrets(`git clone https://${urlCredential}@example.com/repo.git`),
    "git clone https://[REDACTED]@example.com/repo.git",
  );
  assert.equal(
    scrubSecrets("Authorization: Bearer abcdefghijklmnop"),
    "Authorization: [REDACTED] [REDACTED]",
  );
  assert.equal(
    scrubSecrets(`curl -H "x: ${githubToken}"`),
    'curl -H "x: [REDACTED]"',
  );
  assert.equal(
    scrubSecrets(`API_KEY=${openAiKey} npm test`),
    "API_KEY=[REDACTED] npm test",
  );
  assert.equal(scrubSecrets("password: 'swordfish'"), "password: '[REDACTED]'");
  assert.equal(
    scrubSecrets("ls: cannot access './missing'"),
    "ls: cannot access './missing'",
  );
});

test("captured errors, operations, and payload strings are scrubbed", () => {
  const event = normaliseEvent(
    "claude",
    "tool-failure",
    {
      tool_name: "Bash",
      tool_input: {
        command: `curl https://${["u", "p4ss"].join(":")}@example.com?token=${githubToken}`,
      },
      error: `401 for ${githubToken}`,
    },
    testConfig(),
  );
  const stored = JSON.stringify(event);
  assert.doesNotMatch(stored, /p4ss|a1B2a1B2/);
  assert.equal(event.error, "401 for [REDACTED]");
});

test("skill names from events never become paths", () => {
  const config = testConfig({
    collections: ["/repo/collections/alpha/skills"],
  });
  assert.equal(skillDirectory(config, "alpha/../../etc"), undefined);
  assert.equal(skillDirectory(config, "../alpha/demo"), undefined);
  assert.equal(
    skillDirectory(config, "alpha/demo"),
    "/repo/collections/alpha/skills/demo",
  );
  assert.equal(resolveSkill(config, "../../etc/passwd"), undefined);
  assert.equal(resolveSkill(config, "alpha/.."), undefined);
});

test("fixture events keep detector fields only", () => {
  const executions = new Map<string, string>();
  const event = fixtureEvent(
    testEvent({
      executionId: "session-1234",
      error: `denied for ${githubToken}`,
      data: { prompt: "private" },
    }),
    executions,
  );
  assert.equal(event.executionId, "execution-1");
  assert.equal(event.error, "denied for [REDACTED]");
  assert.deepEqual(event.data, {});
  assert.equal(
    fixtureEvent(testEvent({ executionId: "session-1234" }), executions)
      .executionId,
    "execution-1",
  );
  assert.equal(
    fixtureEvent(testEvent({ executionId: "other" }), executions).executionId,
    "execution-2",
  );
});
