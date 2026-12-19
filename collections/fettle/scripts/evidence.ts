// Producers of the evidence tags that FTL02, FTL04, FTL05, and FTL06 need.
// Capture heuristics look at one hook payload. Correlation looks at all
// events of an execution. Transcript scanning reads errors that Claude Code
// reports only in the session transcript. Annotations hold tags that a
// contextual review adds. Tags from heuristics are listed in heuristicTags,
// so findings built only on them say `hypothesis`.

import { createReadStream } from "node:fs";
import { appendFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { fingerprint, reportsPath, retentionCutoff } from "./storage.ts";
import type { FettleConfig, FettleEvent } from "./types.ts";

export const tagPrefixes = [
  "instruction-conflict:",
  "missing-prerequisite:",
  "user-correction:",
  "skill-invocation:",
  "unnecessary-interaction:",
  "regression:",
] as const;

const correctionPatterns: Array<[string, RegExp]> = [
  ["stop", /^\s*(?:stop|halt|wait)\b/i],
  ["do-not", /^\s*(?:no[,.!]?\s+)?(?:don't|do not|never)\b/i],
  ["wrong", /\b(?:that's|that is|this is) (?:wrong|not right|incorrect)\b/i],
  ["not-what-i-asked", /\bnot what I (?:asked|wanted|meant)\b/i],
  ["i-said", /\bI (?:said|told you|already said)\b/i],
  ["again", /\b(?:again|still) (?:wrong|failing|broken|not working)\b/i],
  ["undo", /^\s*(?:undo|revert|roll back)\b/i],
];

const conflictPattern =
  /\b(?:blocked by (?:a |the )?(?:hook|policy|rule|permission)|denied by (?:a |the )?(?:hook|policy|rule|permission)|not allowed by (?:a |the )?(?:policy|rule)|violates (?:a |the )?(?:rule|policy|instruction))\b/i;

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** The skill name without a plugin prefix: `fettle:fettle-inspect` becomes `fettle-inspect`. */
export function skillName(value: string): string {
  return value.split(":").at(-1) ?? value;
}

/**
 * Adds tags that one hook payload supports. Returns the event with tags and
 * heuristicTags set; a Skill tool call also sets the event's skill.
 */
export function applyCaptureHeuristics(
  event: FettleEvent,
  payload: Record<string, unknown>,
): FettleEvent {
  const tags: string[] = [];
  const input = record(payload.tool_input);
  if (payload.tool_name === "Skill" && typeof input?.skill === "string") {
    event.skill = skillName(input.skill);
    if (event.outcome === "failure")
      tags.push(`skill-invocation:${event.skill}:failed`);
  }
  if (typeof payload.prompt === "string") {
    const match = correctionPatterns.find(([, pattern]) =>
      pattern.test(payload.prompt as string),
    );
    if (match) tags.push(`user-correction:${match[0]}`);
  }
  if (
    event.outcome === "failure" &&
    event.error &&
    conflictPattern.test(event.error)
  )
    tags.push(`instruction-conflict:${event.operation}`);
  if (tags.length > 0) {
    event.tags = [...new Set([...(event.tags ?? []), ...tags])];
    event.heuristicTags = [
      ...new Set([...(event.heuristicTags ?? []), ...tags]),
    ];
  }
  return event;
}

function questionText(event: FettleEvent): string | undefined {
  if (event.data.tool_name !== "AskUserQuestion") return undefined;
  const questions = record(event.data.tool_input)?.questions;
  if (!Array.isArray(questions)) return undefined;
  const text = questions
    .map((item) => record(item)?.question)
    .filter((item): item is string => typeof item === "string")
    .join(" | ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return text || undefined;
}

/**
 * Correlates events within each execution, oldest first. Events without a
 * skill are attributed to the most recent skill invocation of their
 * execution (a hypothesis, marked with skillAttributed). Identical questions
 * asked twice or more in one execution get an unnecessary-interaction tag.
 */
export function correlate(events: FettleEvent[]): FettleEvent[] {
  const result = events.map((event) => ({ ...event }));
  for (const group of Map.groupBy(
    result,
    (event) => event.executionId,
  ).values()) {
    group.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    let active: string | undefined;
    const questions = new Map<string, FettleEvent[]>();
    for (const event of group) {
      if (event.data.tool_name === "Skill" && event.skill) {
        if (event.outcome !== "failure") active = event.skill;
      } else if (!event.skill && active) {
        event.skill = active;
        event.skillAttributed = true;
      }
      const question = questionText(event);
      if (question)
        questions.set(question, [...(questions.get(question) ?? []), event]);
    }
    for (const [question, asked] of questions) {
      if (asked.length < 2) continue;
      const tag = `unnecessary-interaction:${fingerprint(question).slice(0, 12)}`;
      for (const event of asked) {
        event.tags = [...new Set([...(event.tags ?? []), tag])];
        event.heuristicTags = [
          ...new Set([...(event.heuristicTags ?? []), tag]),
        ];
      }
    }
  }
  return result;
}

const maximumTranscriptBytes = 50_000_000;
const unknownSkill = /<tool_use_error>Unknown skill: ([^<]+)<\/tool_use_error>/;

/** Transcript directories Fettle may read: Claude Code's projects and Codex's sessions directories only. */
function transcriptRoots(): string[] {
  const claude = process.env.CLAUDE_CONFIG_DIR ?? resolve(homedir(), ".claude");
  const codex = process.env.CODEX_HOME ?? resolve(homedir(), ".codex");
  return [resolve(claude, "projects"), resolve(codex, "sessions")];
}

/** A failed shell command from a Codex session file. */
export interface CommandFailure {
  id: string;
  executionId: string;
  timestamp: string;
  host: string;
  command: string;
  exitCode?: number;
  output: string;
}

/** The command text as the hook payload shows it: `bash -lc "<cmd>"` becomes `<cmd>`. */
function commandText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return undefined;
  const parts = value.filter(
    (item): item is string => typeof item === "string",
  );
  if (parts.length !== value.length) return undefined;
  const [, flag, command] = parts;
  return parts.length === 3 && flag && command && ["-c", "-lc"].includes(flag)
    ? command
    : parts.join(" ");
}

/**
 * Reads a failed `CommandExecution` item from one Codex session line. Codex
 * sends `tool_response` to hooks as plain output without an exit code, so
 * the session file is the only record that a command failed.
 */
function commandFailure(
  entry: Record<string, unknown>,
  source: FettleEvent,
): CommandFailure | undefined {
  const payload = record(entry.payload);
  const item = record(payload?.item);
  if (
    entry.type !== "event_msg" ||
    payload?.type !== "item_completed" ||
    item?.type !== "CommandExecution"
  )
    return undefined;
  const exitCode =
    typeof item.exit_code === "number" ? item.exit_code : undefined;
  if (item.status !== "failed" && (exitCode === undefined || exitCode === 0))
    return undefined;
  const command = commandText(item.command);
  if (!command) return undefined;
  return {
    id: `transcript-${String(item.id ?? fingerprint(JSON.stringify(item)))}`,
    executionId: source.executionId,
    timestamp:
      typeof entry.timestamp === "string" ? entry.timestamp : source.timestamp,
    host: source.host,
    command,
    ...(exitCode === undefined ? {} : { exitCode }),
    output:
      typeof item.aggregated_output === "string" ? item.aggregated_output : "",
  };
}

/**
 * Marks the hook event of each failed command as a failure. A failure
 * matches the earliest unmatched event of the same execution whose
 * `tool_input.command` is the same command. A failure without a matching
 * event becomes a new event. `clean` scrubs and bounds the error text.
 */
export function applyCommandFailures(
  events: FettleEvent[],
  failures: CommandFailure[],
  clean: (text: string) => string,
): FettleEvent[] {
  const result = events.map((event) => ({ ...event }));
  const matched = new Set<FettleEvent>();
  const ordered = [...result].sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp),
  );
  for (const failure of failures) {
    const error = clean(
      failure.output.trim() ||
        `Command failed with exit code ${failure.exitCode ?? "unknown"}`,
    );
    const event = ordered.find(
      (item) =>
        !matched.has(item) &&
        item.executionId === failure.executionId &&
        record(item.data.tool_input)?.command === failure.command,
    );
    if (event) {
      matched.add(event);
      event.outcome = "failure";
      event.error = error;
      continue;
    }
    result.push({
      id: failure.id,
      timestamp: failure.timestamp,
      host: failure.host,
      executionId: failure.executionId,
      kind: "tool-failure",
      outcome: "failure",
      operation: "Bash",
      error,
      data: {},
    });
  }
  return result;
}

/**
 * Reads the transcripts of the given executions and returns one event for
 * each `Unknown skill` error. Claude Code rejects such a call before any tool
 * hook runs, so the transcript is its only record. It also returns the failed
 * shell commands of Codex session files (see `applyCommandFailures`). Only
 * `.jsonl` files below Claude Code's projects directory or Codex's sessions
 * directory and below 50 MB are read.
 */
export async function scanTranscripts(
  events: FettleEvent[],
  roots = transcriptRoots(),
): Promise<{
  events: FettleEvent[];
  failures: CommandFailure[];
  read: number;
  skipped: string[];
}> {
  const paths = new Map<string, FettleEvent>();
  for (const event of events) {
    const path = event.data.transcript_path;
    if (typeof path === "string" && !paths.has(path)) paths.set(path, event);
  }
  const found: FettleEvent[] = [];
  const failures: CommandFailure[] = [];
  const skipped: string[] = [];
  let read = 0;
  for (const [path, source] of paths) {
    const absolute = resolve(path);
    if (
      !absolute.endsWith(".jsonl") ||
      !roots.some((root) => absolute.startsWith(`${root}${sep}`))
    ) {
      skipped.push(`${path}: outside the transcript directory`);
      continue;
    }
    try {
      if ((await stat(absolute)).size > maximumTranscriptBytes) {
        skipped.push(`${path}: larger than 50 MB`);
        continue;
      }
    } catch {
      skipped.push(`${path}: not found`);
      continue;
    }
    read += 1;
    const lines = createInterface({
      input: createReadStream(absolute, "utf8"),
      crlfDelay: Number.POSITIVE_INFINITY,
    });
    for await (const line of lines) {
      const command = line.includes('"CommandExecution"');
      if (
        !command &&
        (!line.includes("Unknown skill") || !line.includes('"tool_result"'))
      )
        continue;
      let entry: Record<string, unknown>;
      try {
        entry = JSON.parse(line) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (command) {
        const failure = commandFailure(entry, source);
        if (failure) failures.push(failure);
        continue;
      }
      if (entry.type !== "user") continue;
      const content = record(entry.message)?.content;
      for (const part of Array.isArray(content) ? content : []) {
        const item = record(part);
        const name =
          typeof item?.content === "string"
            ? item.content.match(unknownSkill)?.[1]
            : undefined;
        if (!item || !name) continue;
        const skill = skillName(name.trim());
        const tag = `skill-invocation:${skill}:unavailable`;
        found.push({
          id: `transcript-${String(item.tool_use_id ?? fingerprint(line))}`,
          timestamp:
            typeof entry.timestamp === "string"
              ? entry.timestamp
              : source.timestamp,
          host: source.host,
          executionId: source.executionId,
          kind: "skill-unavailable",
          outcome: "failure",
          operation: "Skill",
          skill,
          error: `Unknown skill: ${name.trim()}`,
          tags: [tag],
          data: {},
        });
      }
    }
  }
  return { events: found, failures, read, skipped };
}

export interface Annotation {
  eventId: string;
  tag: string;
  reason: string;
  at: string;
}

function annotationsPath(config: FettleConfig): string {
  return reportsPath(config, "annotations.ndjson");
}

/** Records a tag for an event after a contextual review. Such tags count as established evidence. */
export async function annotate(
  config: FettleConfig,
  annotation: Annotation,
): Promise<void> {
  if (
    !tagPrefixes.some(
      (prefix) =>
        annotation.tag.startsWith(prefix) &&
        annotation.tag.length > prefix.length,
    )
  )
    throw new Error(
      `tag must start with one of ${tagPrefixes.join(", ")} and name the behaviour`,
    );
  if (!annotation.reason.trim()) throw new Error("tag requires --reason");
  const path = annotationsPath(config);
  await mkdir(dirname(path), { recursive: true });
  await appendFile(path, `${JSON.stringify(annotation)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

export async function readAnnotations(
  config: FettleConfig,
): Promise<Annotation[]> {
  try {
    return (await readFile(annotationsPath(config), "utf8"))
      .split("\n")
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as Annotation];
        } catch {
          return [];
        }
      });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/** Removes annotations older than the raw-event retention period, like the events they describe. */
export async function pruneAnnotations(
  config: FettleConfig,
  now = new Date(),
): Promise<number> {
  const annotations = await readAnnotations(config);
  const cutoff = retentionCutoff(config, now);
  const kept = annotations.filter((item) => item.at.slice(0, 10) >= cutoff);
  if (kept.length !== annotations.length)
    await writeFile(
      annotationsPath(config),
      kept.map((item) => `${JSON.stringify(item)}\n`).join(""),
      {
        encoding: "utf8",
        mode: 0o600,
      },
    );
  return annotations.length - kept.length;
}

export function applyAnnotations(
  events: FettleEvent[],
  annotations: Annotation[],
): FettleEvent[] {
  const byEvent = Map.groupBy(annotations, (item) => item.eventId);
  return events.map((event) => {
    const tags = byEvent.get(event.id)?.map((item) => item.tag);
    return tags
      ? { ...event, tags: [...new Set([...(event.tags ?? []), ...tags])] }
      : event;
  });
}

/** Notes on rules whose evidence the analysed events do not contain. */
export function coverageNotes(
  events: FettleEvent[],
  transcriptsScanned: boolean,
): string[] {
  const notes: string[] = [];
  if (!events.some((event) => event.kind === "user-prompt"))
    notes.push(
      "FTL04: no user-prompt events in range, so repeated corrections cannot be detected.",
    );
  if (
    !events.some(
      (event) =>
        event.data.tool_name === "Skill" || event.kind === "skill-unavailable",
    )
  )
    notes.push(
      transcriptsScanned
        ? "FTL05: no skill invocations in range."
        : "FTL05: no skill invocations in range. Claude Code reports unknown skills only in the transcript; run `observe --transcripts` to read them.",
    );
  if (!events.some((event) => event.data.tool_name === "AskUserQuestion"))
    notes.push(
      "FTL06: no AskUserQuestion events in range, so repeated questions cannot be detected.",
    );
  if (!transcriptsScanned && events.some((event) => event.host === "codex"))
    notes.push(
      "FTL01 and FTL03: Codex sends tool output to hooks without an exit code (checked with 0.177.4), so its failed commands look successful. Run `observe --transcripts` to read them from the Codex session files.",
    );
  notes.push(
    "FTL02: Claude Code sends no tool event for a call that its permission system blocks (checked with 2.1.348), so heuristics see only denials that a tool reports as an error. Add other conflicts with `fettle tag`.",
  );
  return notes;
}
