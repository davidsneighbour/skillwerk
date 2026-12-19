import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { normaliseEvent } from "../scripts/capture.ts";
import { detect } from "../scripts/detect.ts";
import {
  annotate,
  applyAnnotations,
  correlate,
  coverageNotes,
  pruneAnnotations,
  readAnnotations,
  scanTranscripts,
} from "../scripts/evidence.ts";
import type { FettleEvent } from "../scripts/types.ts";
import { testConfig, withReports } from "./helpers.ts";

const config = testConfig();

function capture(
  kind: string,
  payload: Record<string, unknown>,
  at: string,
): FettleEvent {
  return normaliseEvent(
    "claude",
    kind,
    { session_id: "run", timestamp: at, ...payload },
    config,
  );
}

test("a Skill call sets the skill, and later events are attributed to it", () => {
  const skill = capture(
    "tool-result",
    { tool_name: "Skill", tool_input: { skill: "clerkwork:agent-align" } },
    "2026-10-01T00:00:00.000Z",
  );
  assert.equal(skill.skill, "agent-align");
  const later = capture(
    "tool-failure",
    { tool_name: "Bash", error: "failed" },
    "2026-10-01T00:01:00.000Z",
  );
  const [, attributed] = correlate([skill, later]);
  assert.equal(attributed?.skill, "agent-align");
  assert.equal(attributed?.skillAttributed, true);
});

test("repeated corrections for the same skill produce an FTL04 hypothesis", () => {
  const events = [
    capture(
      "tool-result",
      { tool_name: "Skill", tool_input: { skill: "agent-align" } },
      "2026-10-01T00:00:00.000Z",
    ),
    capture(
      "user-prompt",
      { prompt: "No, don't create CLAUDE.md." },
      "2026-10-01T00:01:00.000Z",
    ),
    capture(
      "user-prompt",
      { prompt: "Thanks, continue." },
      "2026-10-01T00:02:00.000Z",
    ),
    capture(
      "user-prompt",
      { prompt: "Do not touch package.json." },
      "2026-10-01T00:03:00.000Z",
    ),
  ];
  assert.deepEqual(events[1]?.heuristicTags, ["user-correction:do-not"]);
  assert.equal(events[2]?.tags, undefined);
  const findings = detect(correlate(events), config).filter(
    (finding) => finding.rule === "FTL04",
  );
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.affectedSkill, "agent-align");
  assert.equal(findings[0]?.causality, "hypothesis");
  assert.equal(findings[0]?.occurrences, 2);
});

test("policy denials in tool errors produce an FTL02 hypothesis; an annotation establishes it", async () => {
  const denied = capture(
    "tool-failure",
    { tool_name: "Bash", error: "Command blocked by hook: no network" },
    "2026-10-01T00:00:00.000Z",
  );
  const [heuristic] = detect([denied], config).filter(
    (finding) => finding.rule === "FTL02",
  );
  assert.equal(heuristic?.causality, "hypothesis");

  await withReports(async (reports) => {
    const plain = capture(
      "tool-result",
      { tool_name: "Edit" },
      "2026-10-01T00:00:00.000Z",
    );
    await assert.rejects(
      annotate(reports, {
        eventId: plain.id,
        tag: "guess:x",
        reason: "r",
        at: "2026-10-01T00:00:00.000Z",
      }),
      /must start with/,
    );
    await assert.rejects(
      annotate(reports, {
        eventId: plain.id,
        tag: "instruction-conflict:AGENTS.md",
        reason: " ",
        at: "2026-10-01T00:00:00.000Z",
      }),
      /--reason/,
    );
    await annotate(reports, {
      eventId: plain.id,
      tag: "instruction-conflict:AGENTS.md#commits",
      reason: "The edit committed without the required issue reference.",
      at: new Date().toISOString(),
    });
    const annotated = applyAnnotations([plain], await readAnnotations(reports));
    const [finding] = detect(annotated, reports).filter(
      (item) => item.rule === "FTL02",
    );
    assert.equal(finding?.causality, "established");
    await annotate(reports, {
      eventId: "old",
      tag: "regression:FTL-0001",
      reason: "old",
      at: "2026-01-01T00:00:00.000Z",
    });
    assert.equal(await pruneAnnotations(reports), 1);
  });
});

test("the same question asked twice in one execution produces FTL06", () => {
  const ask = (at: string) =>
    capture(
      "tool-result",
      {
        tool_name: "AskUserQuestion",
        tool_input: { questions: [{ question: "Which  branch?" }] },
      },
      at,
    );
  const events = correlate([
    ask("2026-10-01T00:00:00.000Z"),
    ask("2026-10-01T00:05:00.000Z"),
  ]);
  const [finding] = detect(events, config).filter(
    (item) => item.rule === "FTL06",
  );
  assert.equal(finding?.occurrences, 2);
  assert.equal(finding?.causality, "hypothesis");
  assert.equal(
    detect(correlate([ask("2026-10-01T00:00:00.000Z")]), config).filter(
      (item) => item.rule === "FTL06",
    ).length,
    0,
  );
});

test("unknown-skill errors are read from transcripts inside the allowed directory only", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-transcripts-"));
  try {
    const projects = join(root, "projects", "demo");
    await mkdir(projects, { recursive: true });
    const transcript = join(projects, "session.jsonl");
    const errorLine = {
      type: "user",
      timestamp: "2026-10-01T00:00:05.000Z",
      message: {
        content: [
          {
            type: "tool_result",
            content:
              "<tool_use_error>Unknown skill: plugin:missing-skill</tool_use_error>",
            is_error: true,
            tool_use_id: "use-1",
          },
        ],
      },
    };
    await writeFile(
      transcript,
      `${JSON.stringify({ type: "assistant" })}\n${JSON.stringify(errorLine)}\n`,
    );
    const outside = join(root, "elsewhere.jsonl");
    await writeFile(outside, `${JSON.stringify(errorLine)}\n`);
    const source = (path: string, id: string): FettleEvent => ({
      ...capture(
        "execution-end",
        { transcript_path: path },
        "2026-10-01T00:01:00.000Z",
      ),
      id,
    });
    const result = await scanTranscripts(
      [source(transcript, "a"), source(outside, "b")],
      [join(root, "projects")],
    );
    assert.equal(result.read, 1);
    assert.match(result.skipped[0] ?? "", /outside the transcript directory/);
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0]?.skill, "missing-skill");
    const [finding] = detect(result.events, config).filter(
      (item) => item.rule === "FTL05",
    );
    assert.equal(finding?.causality, "established");
    assert.equal(finding?.affectedSkill, "missing-skill");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("coverage notes name rules without evidence", () => {
  const notes = coverageNotes([], false);
  assert.ok(notes.some((note) => note.startsWith("FTL04")));
  assert.ok(notes.some((note) => note.includes("observe --transcripts")));
  assert.ok(notes.some((note) => note.startsWith("FTL06")));
  assert.ok(notes.some((note) => note.startsWith("FTL02")));
});
