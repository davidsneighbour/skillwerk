import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { detectHost, normaliseEvent, redact } from "../scripts/capture.ts";
import { detect } from "../scripts/detect.ts";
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

test("a recorded Claude Code failure payload normalises and repeats into FTL01", async () => {
  const payload = JSON.parse(
    await readFile(
      resolve(
        import.meta.dirname,
        "fixtures/claude-code/post-tool-use-failure.json",
      ),
      "utf8",
    ),
  ) as Record<string, unknown>;
  const events = [1, 2].map((index) =>
    normaliseEvent(
      "claude",
      "tool-failure",
      { ...payload, tool_use_id: `tool-use-${index}` },
      config,
    ),
  );
  assert.equal(events[0]?.operation, "Bash");
  assert.equal(events[0]?.durationMs, 139);
  assert.match(events[0]?.error ?? "", /No such file or directory/);
  assert.deepEqual(
    detect(events, config).map((finding) => [
      finding.rule,
      finding.occurrences,
    ]),
    [["FTL01", 2]],
  );
});

test("capture auto tells Claude Code from Codex", () => {
  assert.equal(detectHost("codex", {}, {}), "codex");
  assert.equal(
    detectHost(
      "auto",
      { transcript_path: "/home/u/.claude/projects/p/s.jsonl" },
      {},
    ),
    "claude",
  );
  assert.equal(
    detectHost("auto", {}, { CLAUDE_PROJECT_DIR: "/repo" }),
    "claude",
  );
  assert.equal(
    detectHost(
      "auto",
      { transcript_path: "/home/u/.codex/sessions/s.jsonl" },
      {},
    ),
    "codex",
  );
  assert.equal(detectHost("auto", {}, { CODEX_THREAD_ID: "t" }), "codex");
  assert.equal(detectHost("auto", {}, {}), "unknown");
});

test("a failed command in a post-tool-use payload is a failure", () => {
  // Codex has no separate failure event: a failed command arrives as post-tool-use.
  const event = normaliseEvent(
    "codex",
    "tool-result",
    {
      session_id: "thread",
      tool_name: "shell",
      tool_response: { exit_code: 2, stderr: "ls: cannot access './missing'" },
    },
    config,
  );
  assert.equal(event.outcome, "failure");
  assert.equal(event.error, "ls: cannot access './missing'");
  const success = normaliseEvent(
    "codex",
    "tool-result",
    { tool_name: "shell", tool_response: { exit_code: 0, stdout: "ok" } },
    config,
  );
  assert.equal(success.outcome, "success");
  assert.equal(success.error, undefined);
});

test("redactKeys also cover the error text taken from a tool response", () => {
  const event = normaliseEvent(
    "codex",
    "tool-result",
    {
      tool_name: "shell",
      tool_response: { exit_code: 1, stderr: "do not keep this" },
    },
    testConfig({
      observation: { ...config.observation, redactKeys: ["stderr"] },
    }),
  );
  assert.equal(event.outcome, "failure");
  assert.equal(event.error, "[REDACTED]");
  assert.doesNotMatch(JSON.stringify(event), /do not keep this/);
});
