import assert from "node:assert/strict";
import { test } from "node:test";
import { detect } from "../scripts/detect.ts";
import { mergeFindings, readFindings } from "../scripts/findings.ts";
import {
  draftIssue,
  type GitHubRunner,
  publicationDecision,
  publishIssue,
} from "../scripts/issues.ts";
import type { FettleEvent } from "../scripts/types.ts";
import { testEvent, testFinding, withReports } from "./helpers.ts";

function failures(ids: string[], day = 1): FettleEvent[] {
  return ids.map((id, index) =>
    testEvent({
      id,
      timestamp: `2026-10-0${day}T00:0${index}:00.000Z`,
      operation: "npm install",
      error: "network denied",
      skill: "demo/install",
    }),
  );
}

function fakeGitHub(existing: Array<{ number: number; url: string }> = []) {
  const calls: Array<{ args: string[]; input?: string }> = [];
  const runner: GitHubRunner = async (args, input) => {
    calls.push({ args, ...(input === undefined ? {} : { input }) });
    if (args[0] === "issue" && args[1] === "list")
      return { status: 0, stdout: JSON.stringify(existing), stderr: "" };
    if (args[0] === "issue" && args[1] === "create")
      return {
        status: 0,
        stdout: "https://github.com/example/skills/issues/77\n",
        stderr: "",
      };
    if (args[0] === "issue" && args[1] === "comment")
      return { status: 0, stdout: "", stderr: "" };
    return { status: 1, stdout: "", stderr: "unexpected call" };
  };
  return { runner, calls };
}

test("the draft holds every section and the fingerprint marker", async () => {
  await withReports(async (config) => {
    const events = failures(["a", "b"]);
    const [finding] = (await mergeFindings(config, detect(events, config)))
      .opened;
    if (!finding) throw new Error("no finding");
    const draft = await draftIssue(config, finding, events);
    for (const heading of [
      "Problem",
      "Affected skill",
      "Evidence",
      "Reproduction",
      "Suspected cause",
      "Proposed investigation",
      "Acceptance criteria",
    ])
      assert.match(draft.body, new RegExp(`## ${heading}`));
    assert.match(
      draft.body,
      /`npm install` failed with: `network denied` \(2 times/,
    );
    assert.match(draft.body, /does not approve a change to the skill/);
    assert.match(
      draft.body,
      new RegExp(`fettle-fingerprint: ${finding.fingerprint}`),
    );
    assert.match(draft.title, /\(FTL-0001\)$/);
  });
});

test("publication follows the configured mode", () => {
  const finding = testFinding({ occurrences: 2, causality: "hypothesis" });
  const base = {
    ...withoutReports(),
    github: { publication: "local" as const },
  };
  assert.equal(publicationDecision(base, finding, true).allowed, false);
  const propose = { ...base, github: { publication: "propose" as const } };
  assert.equal(publicationDecision(propose, finding, false).allowed, false);
  assert.equal(publicationDecision(propose, finding, true).allowed, true);
  const automatic = {
    ...base,
    github: {
      publication: "automatic" as const,
      repository: "example/skills",
      automatic: { minimumOccurrences: 3 },
    },
  };
  assert.match(
    publicationDecision(automatic, finding, false).reason,
    /below 3; causality hypothesis/,
  );
  assert.equal(
    publicationDecision(
      automatic,
      { ...finding, occurrences: 3, causality: "established" },
      false,
    ).allowed,
    true,
  );
});

function withoutReports() {
  return {
    version: 1 as const,
    collections: [],
    reportsDirectory: "reports",
    scenariosDirectory: "scenarios",
    observation: {
      enabled: true,
      rawLogRetentionDays: 7,
      maximumEvents: 100,
      maximumEventFileBytes: 1000,
      maximumFieldLength: 100,
      redactKeys: [],
    },
    detection: {
      repetitionThreshold: 2,
      overheadToolCallThreshold: 30,
      overlapThreshold: 0.5,
    },
    inspection: { maximumLines: 500, maximumEstimatedTokens: 5000 },
    automaticSkillModification: false as const,
  };
}

test("one approved issue is created, and recurrences comment on it", async () => {
  await withReports(
    async (config) => {
      const first = failures(["a", "b"]);
      const [finding] = (await mergeFindings(config, detect(first, config)))
        .opened;
      if (!finding) throw new Error("no finding");
      const github = fakeGitHub();
      await assert.rejects(
        publishIssue(config, github.runner, finding, first, false),
        /explicit approval/,
      );
      const created = await publishIssue(
        config,
        github.runner,
        finding,
        first,
        true,
      );
      assert.equal(created.action, "create");
      assert.deepEqual(
        github.calls.map((call) => call.args.slice(0, 2).join(" ")),
        ["issue list", "issue create"],
      );
      assert.ok(github.calls[1]?.args.includes("needs-triage"));
      const [linked] = await readFindings(config);
      assert.equal(linked?.issue?.number, 77);

      if (!linked) throw new Error("no stored finding");
      const unchanged = await publishIssue(
        config,
        github.runner,
        linked,
        first,
        true,
      );
      assert.equal(unchanged.action, "none");

      const more = [...first, ...failures(["c"], 2)];
      await mergeFindings(config, detect(more, config), {
        eventTimes: new Map(more.map((event) => [event.id, event.timestamp])),
      });
      const [recurring] = await readFindings(config);
      if (!recurring) throw new Error("no stored finding");
      const commented = await publishIssue(
        config,
        github.runner,
        recurring,
        more,
        true,
      );
      assert.equal(commented.action, "comment");
      assert.match(
        github.calls.at(-1)?.input ?? "",
        /1 new occurrence\(s\) of FTL-0001/,
      );
      assert.equal(
        (await readFindings(config))[0]?.issue?.reportedOccurrences,
        3,
      );
    },
    {
      github: {
        publication: "propose",
        repository: "example/skills",
        labels: ["needs-triage"],
      },
    },
  );
});

test("an issue that already carries the fingerprint is updated, not duplicated", async () => {
  await withReports(
    async (config) => {
      const events = failures(["a", "b"]);
      const [finding] = (await mergeFindings(config, detect(events, config)))
        .opened;
      if (!finding) throw new Error("no finding");
      const github = fakeGitHub([
        { number: 12, url: "https://github.com/example/skills/issues/12" },
      ]);
      const result = await publishIssue(
        config,
        github.runner,
        finding,
        events,
        true,
      );
      assert.equal(result.action, "comment");
      assert.equal(result.url, "https://github.com/example/skills/issues/12");
      assert.ok(!github.calls.some((call) => call.args[1] === "create"));
    },
    { github: { publication: "propose", repository: "example/skills" } },
  );
});

test("drafts scrub secrets from every field before publication", async () => {
  await withReports(async (config) => {
    const token = `ghp${"_"}${"Zz9".repeat(12)}`;
    const finding = testFinding({
      summary: `The run printed ${token}.`,
      suspectedCause: `password=${"hunter".concat("2")}`,
      evidence: ["event"],
    });
    const draft = await draftIssue(config, finding, []);
    assert.doesNotMatch(draft.body, /Zz9Zz9|hunter2/);
    assert.match(draft.body, /fettle-fingerprint: fingerprint/);
  });
});
