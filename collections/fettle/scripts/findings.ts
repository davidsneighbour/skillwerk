import { isRuleId, rules } from "./rules.ts";
import {
  fingerprint,
  readJson,
  reportsPath,
  writeJsonAtomic,
} from "./storage.ts";
import type { FettleConfig, Finding, FindingChange } from "./types.ts";

/** Most recent evidence references kept on one finding. `occurrences` keeps the full count. */
export const maximumEvidence = 200;

interface Sequence {
  last: number;
}

export function findingsPath(config: FettleConfig): string {
  return reportsPath(config, "findings.json");
}

function sequencePath(config: FettleConfig): string {
  return reportsPath(config, "finding-sequence.json");
}

export async function readFindings(config: FettleConfig): Promise<Finding[]> {
  return readJson<Finding[]>(findingsPath(config), []);
}

export async function writeFindings(
  config: FettleConfig,
  findings: Finding[],
): Promise<void> {
  await writeJsonAtomic(findingsPath(config), findings);
}

function idNumber(id: string): number {
  const value = Number(id.slice(4));
  return Number.isFinite(value) ? value : 0;
}

/**
 * Returns the next free finding number. The sequence file keeps numbers of
 * deleted findings in use, so an ID never names two different findings.
 */
async function nextNumber(
  config: FettleConfig,
  findings: Finding[],
): Promise<number> {
  const sequence = await readJson<Sequence>(sequencePath(config), { last: 0 });
  return (
    Math.max(
      sequence.last,
      ...findings.map((finding) => idNumber(finding.id)),
      0,
    ) + 1
  );
}

export function formatId(value: number): string {
  return `FTL-${String(value).padStart(4, "0")}`;
}

function record(finding: Finding, change: FindingChange): void {
  finding.history = [...(finding.history ?? []), change];
}

export interface MergeOptions {
  /** Event timestamps by event ID. With them, only evidence newer than the finding counts as new. */
  eventTimes?: Map<string, string>;
  /**
   * For static audits: the source that produced the detections and the skills it
   * covered. Open findings of that source for those skills that were not
   * detected again are resolved, because the audit no longer finds them.
   */
  scope?: { source: "inspector" | "steward"; skills: Set<string> };
  now?: Date;
}

export interface MergeResult {
  findings: Finding[];
  opened: Finding[];
  recurred: Finding[];
  regressed: Finding[];
  resolved: Finding[];
}

function newEvidence(
  candidate: Finding,
  existing: Finding,
  after: string,
  eventTimes: Map<string, string> | undefined,
): string[] {
  const known = new Set(existing.evidence);
  return candidate.evidence.filter((reference) => {
    const time = eventTimes?.get(reference);
    return time ? time > after : !known.has(reference);
  });
}

function addEvidence(
  finding: Finding,
  candidate: Finding,
  fresh: string[],
): void {
  finding.evidence = [...new Set([...finding.evidence, ...fresh])].slice(
    -maximumEvidence,
  );
  finding.occurrences += fresh.length;
  if (candidate.lastSeen > finding.lastSeen)
    finding.lastSeen = candidate.lastSeen;
}

/**
 * Merges detections into the stored findings. A detection that matches an
 * open finding by fingerprint updates it and keeps its ID. A detection with
 * evidence that is newer than the resolution of a resolved finding reopens
 * that finding as an FTL07 regression, again with the same ID.
 */
export async function mergeFindings(
  config: FettleConfig,
  detected: Finding[],
  options: MergeOptions = {},
): Promise<MergeResult> {
  const now = (options.now ?? new Date()).toISOString();
  const findings = await readFindings(config);
  let number = await nextNumber(config, findings);
  const result: MergeResult = {
    findings,
    opened: [],
    recurred: [],
    regressed: [],
    resolved: [],
  };
  const seen = new Set<string>();
  for (const candidate of detected) {
    if (seen.has(candidate.fingerprint)) continue;
    seen.add(candidate.fingerprint);
    const match = findings.find(
      (finding) => finding.fingerprint === candidate.fingerprint,
    );
    if (!match) {
      const finding: Finding = {
        ...candidate,
        id: formatId(number),
        history: [{ at: now, action: "opened" }],
      };
      number += 1;
      findings.push(finding);
      result.opened.push(finding);
      continue;
    }
    // A finding marked invalid is a false positive: detection never reopens it.
    if (match.status === "invalid") continue;
    if (match.status === "open") {
      const fresh = newEvidence(
        candidate,
        match,
        match.lastSeen,
        options.eventTimes,
      );
      if (fresh.length === 0) continue;
      addEvidence(match, candidate, fresh);
      record(match, { at: now, action: "recurred" });
      result.recurred.push(match);
      continue;
    }
    const resolvedAt = match.resolution?.at ?? match.lastSeen;
    const fresh = newEvidence(candidate, match, resolvedAt, options.eventTimes);
    if (fresh.length === 0 || candidate.lastSeen <= resolvedAt) continue;
    addEvidence(match, candidate, fresh);
    match.status = "open";
    if (match.rule !== "FTL07") {
      match.originalRule = match.rule;
      match.rule = "FTL07";
      match.title = `Regression: ${match.title}`;
    }
    record(match, {
      at: now,
      action: "regressed",
      reason: `Detected again after resolution on ${resolvedAt}.`,
      ...(match.resolution?.reference
        ? { reference: match.resolution.reference }
        : {}),
    });
    delete match.resolution;
    result.regressed.push(match);
  }
  if (options.scope) {
    const { source, skills } = options.scope;
    for (const finding of findings) {
      if (
        finding.status === "open" &&
        finding.source === source &&
        finding.affectedSkill !== undefined &&
        skills.has(finding.affectedSkill) &&
        !seen.has(finding.fingerprint)
      ) {
        const reason = `No longer detected by ${source}.`;
        finding.status = "resolved";
        finding.resolution = { at: now, reason };
        record(finding, { at: now, action: "resolved", reason });
        result.resolved.push(finding);
      }
    }
  }
  await writeFindings(config, findings);
  await writeJsonAtomic(sequencePath(config), { last: number - 1 });
  return result;
}

export type LifecycleAction = "resolve" | "reopen" | "invalidate" | "delete";

/**
 * Resolves, reopens, invalidates (marks as a false positive), or deletes one finding. Every action needs a reason; a
 * reference such as a commit, pull request, or issue is optional. Returns the
 * changed finding, or the deleted one.
 */
export async function changeFinding(
  config: FettleConfig,
  id: string,
  action: LifecycleAction,
  reason: string,
  reference?: string,
  now = new Date(),
): Promise<Finding> {
  if (!reason.trim()) throw new Error(`${action} requires --reason`);
  const findings = await readFindings(config);
  const index = findings.findIndex((finding) => finding.id === id);
  const finding = findings[index];
  if (!finding) throw new Error(`Finding not found: ${id}`);
  const at = now.toISOString();
  const extra = reference ? { reference } : {};
  if (action === "delete") {
    const number = await nextNumber(config, findings);
    findings.splice(index, 1);
    await writeFindings(config, findings);
    await writeJsonAtomic(sequencePath(config), { last: number - 1 });
    return finding;
  }
  if (action === "resolve" || action === "invalidate") {
    const status = action === "resolve" ? "resolved" : "invalid";
    if (finding.status === status)
      throw new Error(`${id} is already ${status}`);
    finding.status = status;
    finding.resolution = { at, reason, ...extra };
    record(finding, {
      at,
      action: action === "resolve" ? "resolved" : "invalidated",
      reason,
      ...extra,
    });
  } else {
    if (finding.status === "open") throw new Error(`${id} is already open`);
    finding.status = "open";
    delete finding.resolution;
    record(finding, { at, action: "reopened", reason, ...extra });
  }
  await writeFindings(config, findings);
  return finding;
}

function strings(value: unknown): string[] | undefined {
  return Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string" && item.trim())
    ? value
    : undefined;
}

/**
 * Validates a finding from a contextual review (read from standard input)
 * and fills the fields that Fettle owns.
 */
export function recordedFinding(
  input: Record<string, unknown>,
  now = new Date(),
): Finding {
  const { rule, affectedSkill, summary, causality } = input;
  if (!isRuleId(rule))
    throw new Error(`rule must be one of ${Object.keys(rules).join(", ")}`);
  if (typeof affectedSkill !== "string" || !affectedSkill.includes("/"))
    throw new Error(
      "affectedSkill must name the skill as <collection>/<skill>",
    );
  if (typeof summary !== "string" || !summary.trim())
    throw new Error("summary is required");
  const evidence = strings(input.evidence);
  if (!evidence)
    throw new Error(
      "evidence must list at least one file location, event ID, or other reference",
    );
  if (
    causality !== undefined &&
    !["established", "hypothesis", "unknown"].includes(String(causality))
  )
    throw new Error("causality must be established, hypothesis, or unknown");
  const title =
    typeof input.title === "string" && input.title.trim()
      ? input.title
      : rules[rule].title;
  const at = now.toISOString();
  return {
    id: "FTL-0000",
    fingerprint: fingerprint(rule, affectedSkill, title.toLowerCase()),
    rule,
    source: "review",
    title,
    status: "open",
    causality: (causality as Finding["causality"] | undefined) ?? "hypothesis",
    affectedSkill,
    firstSeen: at,
    lastSeen: at,
    occurrences: 1,
    evidence,
    summary,
    ...(typeof input.suspectedCause === "string"
      ? { suspectedCause: input.suspectedCause }
      : {}),
    proposedInvestigation:
      typeof input.proposedInvestigation === "string" &&
      input.proposedInvestigation.trim()
        ? input.proposedInvestigation
        : "Review the evidence with the skill owner before proposing a change.",
    acceptanceCriteria: strings(input.acceptanceCriteria) ?? [
      "A contextual review no longer finds this problem.",
    ],
  };
}
