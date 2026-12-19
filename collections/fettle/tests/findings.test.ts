import assert from "node:assert/strict";
import { test } from "node:test";
import { detect } from "../scripts/detect.ts";
import {
  changeFinding,
  mergeFindings,
  readFindings,
} from "../scripts/findings.ts";
import type { FettleEvent } from "../scripts/types.ts";
import { testEvent, testFinding, withReports } from "./helpers.ts";

function failure(id: string, timestamp: string): FettleEvent {
  return testEvent({
    id,
    timestamp,
    operation: "npm install",
    error: "network denied",
    skill: "demo/install",
  });
}

const times = (events: FettleEvent[]) =>
  new Map(events.map((event) => [event.id, event.timestamp]));

test("recurrences keep the finding ID and count only new evidence", async () => {
  await withReports(async (config) => {
    const first = [
      failure("a", "2026-10-01T00:00:00.000Z"),
      failure("b", "2026-10-01T00:01:00.000Z"),
    ];
    const opened = await mergeFindings(config, detect(first, config), {
      eventTimes: times(first),
    });
    assert.deepEqual(
      opened.opened.map((finding) => finding.id),
      ["FTL-0001"],
    );

    const repeat = await mergeFindings(config, detect(first, config), {
      eventTimes: times(first),
    });
    assert.equal(repeat.recurred.length, 0);

    const more = [...first, failure("c", "2026-10-02T00:00:00.000Z")];
    const recurred = await mergeFindings(config, detect(more, config), {
      eventTimes: times(more),
    });
    assert.deepEqual(
      recurred.recurred.map((finding) => finding.id),
      ["FTL-0001"],
    );
    const [stored] = await readFindings(config);
    assert.equal(stored?.occurrences, 3);
    assert.equal(stored?.lastSeen, "2026-10-02T00:00:00.000Z");
  });
});

test("a resolved finding that fails again reopens as an FTL07 regression with the same ID", async () => {
  await withReports(async (config) => {
    const before = [
      failure("a", "2026-10-01T00:00:00.000Z"),
      failure("b", "2026-10-01T00:01:00.000Z"),
    ];
    await mergeFindings(config, detect(before, config), {
      eventTimes: times(before),
    });
    const resolved = await changeFinding(
      config,
      "FTL-0001",
      "resolve",
      "Added a network preflight.",
      "abc1234",
      new Date("2026-10-03T00:00:00.000Z"),
    );
    assert.equal(resolved.status, "resolved");

    const unchanged = await mergeFindings(config, detect(before, config), {
      eventTimes: times(before),
    });
    assert.equal(
      unchanged.regressed.length,
      0,
      "old evidence must not reopen a finding",
    );

    const after = [...before, failure("c", "2026-10-04T00:00:00.000Z")];
    const result = await mergeFindings(config, detect(after, config), {
      eventTimes: times(after),
    });
    assert.deepEqual(
      result.regressed.map((finding) => finding.id),
      ["FTL-0001"],
    );
    const [finding] = await readFindings(config);
    assert.equal(finding?.status, "open");
    assert.equal(finding?.rule, "FTL07");
    assert.equal(finding?.originalRule, "FTL01");
    assert.equal(finding?.resolution, undefined);
    assert.deepEqual(
      finding?.history?.map((change) => change.action),
      ["opened", "resolved", "regressed"],
    );
    assert.equal(finding?.history?.at(-1)?.reference, "abc1234");
  });
});

test("lifecycle actions need a reason and keep deleted IDs out of reuse", async () => {
  await withReports(async (config) => {
    const events = [
      failure("a", "2026-10-01T00:00:00.000Z"),
      failure("b", "2026-10-01T00:01:00.000Z"),
    ];
    await mergeFindings(config, detect(events, config), {
      eventTimes: times(events),
    });
    await assert.rejects(
      changeFinding(config, "FTL-0001", "resolve", " "),
      /requires --reason/,
    );
    await assert.rejects(
      changeFinding(config, "FTL-0001", "reopen", "why"),
      /already open/,
    );
    await changeFinding(config, "FTL-0001", "resolve", "fixed");
    const reopened = await changeFinding(
      config,
      "FTL-0001",
      "reopen",
      "fix was incomplete",
      "#99",
    );
    assert.equal(reopened.status, "open");
    await changeFinding(config, "FTL-0001", "delete", "test data");
    assert.deepEqual(await readFindings(config), []);
    const again = await mergeFindings(config, detect(events, config), {
      eventTimes: times(events),
    });
    assert.deepEqual(
      again.opened.map((finding) => finding.id),
      ["FTL-0002"],
    );
  });
});

test("static audits resolve their own findings that are no longer detected", async () => {
  await withReports(async (config) => {
    await mergeFindings(config, [
      testFinding({
        source: "inspector",
        fingerprint: "static-1",
        evidence: ["demo/install/SKILL.md"],
      }),
    ]);
    const other = await mergeFindings(config, [], {
      scope: { source: "inspector", skills: new Set(["other/skill"]) },
    });
    assert.equal(other.resolved.length, 0);
    const result = await mergeFindings(config, [], {
      scope: { source: "inspector", skills: new Set(["demo/install"]) },
    });
    assert.deepEqual(
      result.resolved.map((item) => item.id),
      ["FTL-0001"],
    );
  });
});
