import assert from "node:assert/strict";
import { test } from "node:test";
import { changeFinding, mergeFindings } from "../scripts/findings.ts";
import {
  compare,
  type DaySummary,
  overhead,
  percentile,
  precision,
  readHistory,
  summariseDays,
  updateHistory,
} from "../scripts/metrics.ts";
import { testEvent, testFinding, withReports } from "./helpers.ts";

test("day summaries count events, failures, capture time, and finding evidence", () => {
  const events = [
    testEvent({
      id: "a",
      timestamp: "2026-12-01T10:00:00.000Z",
      captureMs: 40,
    }),
    testEvent({
      id: "b",
      timestamp: "2026-12-01T11:00:00.000Z",
      captureMs: 60,
      outcome: "success",
    }),
    testEvent({
      id: "c",
      timestamp: "2026-12-02T09:00:00.000Z",
      captureMs: 50,
    }),
  ];
  const days = summariseDays(events, [
    testFinding({ fingerprint: "f1", evidence: ["a", "c", "expired"] }),
  ]);
  assert.deepEqual(days, [
    {
      date: "2026-12-01",
      events: 2,
      failures: 1,
      captureMedianMs: 40,
      findings: { f1: 1 },
    },
    {
      date: "2026-12-02",
      events: 1,
      failures: 1,
      captureMedianMs: 50,
      findings: { f1: 1 },
    },
  ]);
});

test("history keeps days whose raw logs expired and replaces retained days", async () => {
  await withReports(async (config) => {
    await updateHistory(config, [
      { date: "2026-11-01", events: 5, failures: 1, findings: {} },
      { date: "2026-12-01", events: 1, failures: 0, findings: {} },
    ]);
    await updateHistory(config, [
      { date: "2026-12-01", events: 3, failures: 2, findings: { f1: 2 } },
    ]);
    const history = await readHistory(config);
    assert.deepEqual(
      history.map((item) => [item.date, item.events]),
      [
        ["2026-11-01", 5],
        ["2026-12-01", 3],
      ],
    );
  });
});

test("an invalid finding counts against precision and is never reopened", async () => {
  await withReports(async (config) => {
    const first = testEvent({
      id: "one",
      timestamp: "2026-12-01T10:00:00.000Z",
    });
    const candidate = testFinding({
      id: "",
      fingerprint: "fp",
      evidence: ["one"],
    });
    const opened = await mergeFindings(config, [candidate], {
      eventTimes: new Map([["one", first.timestamp]]),
    });
    const id = opened.opened[0]?.id ?? "";
    const invalid = await changeFinding(
      config,
      id,
      "invalidate",
      "Not a real failure",
    );
    assert.equal(invalid.status, "invalid");
    assert.equal(invalid.history?.at(-1)?.action, "invalidated");
    const later = await mergeFindings(
      config,
      [
        {
          ...candidate,
          evidence: ["two"],
          lastSeen: "2026-12-05T00:00:00.000Z",
        },
      ],
      { eventTimes: new Map([["two", "2026-12-05T00:00:00.000Z"]]) },
    );
    assert.equal(later.regressed.length, 0);
    assert.equal(later.findings[0]?.status, "invalid");
    assert.deepEqual(
      precision([
        ...later.findings,
        testFinding({ id: "FTL-0002", rule: "FTL01", status: "resolved" }),
        testFinding({ id: "FTL-0003", rule: "FTL03", status: "open" }),
      ]),
      [
        { rule: "FTL01", findings: 2, invalid: 1, precision: 0.5 },
        { rule: "FTL03", findings: 1, invalid: 0 },
      ],
    );
  });
});

test("overhead reports median, p95, and maximum capture time", () => {
  assert.equal(percentile([], 0.5), undefined);
  const events = [10, 20, 30, 40, 100].map((captureMs, index) =>
    testEvent({ id: String(index), captureMs }),
  );
  assert.deepEqual(overhead([...events, testEvent({ id: "old" })]), {
    samples: 5,
    medianMs: 30,
    p95Ms: 100,
    maximumMs: 100,
  });
});

test("before-and-after comparison states a correlation, not a cause", () => {
  const finding = testFinding({ id: "FTL-0009", fingerprint: "fp" });
  const history: DaySummary[] = [
    { date: "2026-12-01", events: 9, failures: 4, findings: { fp: 4 } },
    { date: "2026-12-02", events: 9, failures: 2, findings: { fp: 2 } },
    // The change day belongs to neither window.
    { date: "2026-12-03", events: 9, failures: 5, findings: { fp: 5 } },
    { date: "2026-12-04", events: 9, failures: 1, findings: { fp: 1 } },
    { date: "2026-12-05", events: 9, failures: 0, findings: {} },
  ];
  const result = compare(
    finding,
    history,
    { at: "2026-12-03T12:00:00.000Z", reference: "abc1234" },
    2,
    new Date("2026-12-10T00:00:00.000Z"),
  );
  assert.equal(result.verdict, "fewer");
  assert.deepEqual([result.before.perDay, result.after.perDay], [3, 0.5]);
  assert.match(
    result.statement,
    /went from 3 to 0\.5 per observed day after abc1234/,
  );
  assert.match(result.statement, /correlation/);
  assert.doesNotMatch(result.statement, /\bfixed\b|\bcaused by\b/);
  const early = compare(
    finding,
    history,
    { at: "2026-12-05T12:00:00.000Z" },
    2,
    new Date("2026-12-05T13:00:00.000Z"),
  );
  assert.equal(early.verdict, "insufficient data");
});
