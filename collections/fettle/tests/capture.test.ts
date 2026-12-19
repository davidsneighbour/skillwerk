import assert from "node:assert/strict";
import { test } from "node:test";
import { normaliseEvent, redact } from "../scripts/capture.ts";
import { testConfig } from "./helpers.ts";

const config = testConfig();

test("redact removes nested configured secrets", () => {
  assert.deepEqual(
    redact(
      { token: "one", nested: { password: "two", safe: true } },
      config.observation.redactKeys,
    ),
    {
      token: "[REDACTED]",
      nested: { password: "[REDACTED]", safe: true },
    },
  );
});

test("normaliseEvent maps host failures", () => {
  const event = normaliseEvent(
    "claude",
    "tool-failure",
    { session_id: "run", tool_name: "Bash", error: "failed" },
    config,
  );
  assert.equal(event.host, "claude");
  assert.equal(event.executionId, "run");
  assert.equal(event.operation, "Bash");
  assert.equal(event.outcome, "failure");
  assert.equal(event.error, "failed");
});
