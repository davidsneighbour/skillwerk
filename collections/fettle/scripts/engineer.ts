import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { inspectSkills } from "./audit.ts";
import { scrubSecrets } from "./capture.ts";
import { collectionName } from "./collections.ts";
import {
  loadScenarios,
  type Scenario,
  skillDirectory,
  validateScenario,
} from "./prove.ts";
import { readJson, reportsPath, writeJsonAtomic } from "./storage.ts";
import type {
  FettleConfig,
  FettleEvent,
  Finding,
  Inspection,
} from "./types.ts";

export const authority =
  "Proposal only. A proposal, an issue, or a regression fixture is not permission to edit a skill; each change needs separate approval under dogma > rule > instruction.";

export interface ProposalChange {
  file: string;
  change: string;
  evidence: string[];
}

export interface ApplicableRule {
  level: "dogma" | "rule" | "instruction";
  source: string;
  statement: string;
  conflict: boolean;
}

export interface Proposal {
  version: 1;
  finding: string;
  skill?: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  summary: string;
  changes: ProposalChange[];
  evidence: string[];
  expectedBenefit: string;
  risks: string[];
  applicableRules: ApplicableRule[];
  regressionCriteria: string[];
  regressionFixture: string;
  authority: string;
}

function proposalPath(config: FettleConfig, id: string): string {
  return reportsPath(config, "proposals", `${id}.json`);
}

function draftScenarioPath(config: FettleConfig, id: string): string {
  return reportsPath(config, "proposals", `${id}.scenario.json`);
}

export function fixtureId(findingId: string): string {
  return `regression-${findingId.toLowerCase()}`;
}

/**
 * Resolves the affected skill of a finding to `<collection>/<skill>`. Observer
 * findings may name only the skill; it is matched against the configured
 * collections. Returns undefined when no configured skill matches.
 */
export function resolveSkill(
  config: FettleConfig,
  affected: string | undefined,
): string | undefined {
  if (!affected) return undefined;
  if (affected.includes("/")) {
    const directory = skillDirectory(config, affected);
    return directory && existsSync(join(directory, "SKILL.md"))
      ? affected
      : undefined;
  }
  // Skill names in events come from host payloads: never let one become a path.
  if (!/^[a-z0-9-]+$/.test(affected)) return undefined;
  const matches = config.collections
    .filter((root) => existsSync(join(root, affected, "SKILL.md")))
    .map((root) => `${collectionName(root)}/${affected}`);
  return matches.length === 1 ? matches[0] : undefined;
}

/** A draft regression scenario for a finding. The Engineer adds assertions that describe the fix. */
export function draftScenario(
  finding: Finding,
  skill: string,
  hasEvents: boolean,
): Scenario {
  const rule = finding.originalRule ?? finding.rule;
  const deterministic: Scenario["deterministic"] = [];
  if (hasEvents)
    deterministic.push({
      type: "detect",
      events: `${fixtureId(finding.id)}.events.ndjson`,
      expectRules: [rule],
      description: `The recorded evidence of ${finding.id} still produces ${rule}, so the detector keeps catching this failure.`,
    });
  if (finding.source === "inspector" || finding.source === "steward")
    deterministic.push({
      type: "inspection",
      forbidRules: [rule],
      description: `${finding.id}: the skill no longer has ${rule} problems.`,
    });
  return {
    version: 1,
    id: fixtureId(finding.id),
    skill,
    title: `Regression for ${finding.id}: ${finding.title}`,
    status: "draft",
    covers: ["regression"],
    finding: finding.id,
    deterministic,
    variable: [
      {
        id: "does-not-recur",
        prompt: `Repeat the task that produced ${finding.id}.`,
        context: finding.summary,
        expected: finding.acceptanceCriteria,
      },
    ],
  };
}

export interface EngineerContext {
  finding: Finding;
  skill?: string;
  events: FettleEvent[];
  missingEvidence: string[];
  inspection?: Inspection;
  proposal?: Proposal;
  draftScenario?: Scenario;
  template: Omit<Proposal, "revision" | "createdAt" | "updatedAt">;
  notes: string[];
}

/** Collects what the Engineer needs, and writes the draft scenario and its evidence below reports/proposals/. */
export async function engineerContext(
  config: FettleConfig,
  finding: Finding,
  events: FettleEvent[],
): Promise<EngineerContext> {
  const skill = resolveSkill(config, finding.affectedSkill);
  const byId = new Map(events.map((event) => [event.id, event]));
  const evidenceEvents = finding.evidence.flatMap((id) => byId.get(id) ?? []);
  const notes: string[] = [];
  const missingEvidence =
    finding.source === "observer" || finding.source === undefined
      ? finding.evidence.filter((id) => !byId.has(id))
      : [];
  if (missingEvidence.length > 0)
    notes.push(
      `${missingEvidence.length} evidence event(s) are no longer retained; the proposal can cite their IDs but not their content.`,
    );
  let inspection: Inspection | undefined;
  let scenario: Scenario | undefined;
  if (skill) {
    const directory = skillDirectory(config, skill);
    if (directory)
      [inspection] = await inspectSkills(directory, config.inspection);
    scenario = draftScenario(finding, skill, evidenceEvents.length > 0);
    await writeJsonAtomic(draftScenarioPath(config, finding.id), scenario);
    if (evidenceEvents.length > 0)
      await writeFile(
        reportsPath(
          config,
          "proposals",
          `${fixtureId(finding.id)}.events.ndjson`,
        ),
        `${evidenceEvents.map((event) => JSON.stringify(event)).join("\n")}\n`,
        { encoding: "utf8", mode: 0o600 },
      );
  } else {
    notes.push(
      `The affected skill "${finding.affectedSkill ?? "(none)"}" does not match one configured skill, so no regression fixture was drafted.`,
    );
  }
  const proposal = await readJson<Proposal | undefined>(
    proposalPath(config, finding.id),
    undefined,
  );
  return {
    finding,
    ...(skill ? { skill } : {}),
    events: evidenceEvents,
    missingEvidence,
    ...(inspection ? { inspection } : {}),
    ...(proposal ? { proposal } : {}),
    ...(scenario ? { draftScenario: scenario } : {}),
    template: {
      version: 1,
      finding: finding.id,
      ...(skill ? { skill } : {}),
      summary: "",
      changes: [],
      evidence: finding.evidence,
      expectedBenefit: "",
      risks: [],
      applicableRules: [],
      regressionCriteria: finding.acceptanceCriteria,
      regressionFixture: fixtureId(finding.id),
      authority,
    },
    notes,
  };
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function texts(value: unknown, allowEmpty = false): value is string[] {
  return (
    Array.isArray(value) &&
    (allowEmpty || value.length > 0) &&
    value.every(text)
  );
}

/**
 * Validates a proposal for a finding. Evidence must come from the finding,
 * every change must cite evidence, and the regression fixture must exist as
 * a scenario or as the drafted fixture of this finding.
 */
export async function validateProposal(
  config: FettleConfig,
  finding: Finding,
  input: Record<string, unknown>,
): Promise<{
  proposal: Omit<Proposal, "revision" | "createdAt" | "updatedAt">;
  warnings: string[];
}> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const known = new Set(finding.evidence);
  if (input.finding !== undefined && input.finding !== finding.id)
    errors.push(`finding must be ${finding.id}`);
  if (!text(input.summary)) errors.push("summary is required");
  if (!text(input.expectedBenefit)) errors.push("expectedBenefit is required");
  const evidence = texts(input.evidence) ? input.evidence : finding.evidence;
  const invented = evidence.filter((item) => !known.has(item));
  if (invented.length > 0)
    errors.push(`evidence not in ${finding.id}: ${invented.join(", ")}`);
  const changes = Array.isArray(input.changes)
    ? (input.changes as Array<Record<string, unknown>>)
    : [];
  if (changes.length === 0)
    errors.push("changes must list at least one affected file");
  changes.forEach((change, index) => {
    if (!text(change.file) || !text(change.change))
      errors.push(`changes[${index}] needs file and change`);
    if (!texts(change.evidence))
      errors.push(`changes[${index}] must cite evidence`);
    else {
      const unknown = change.evidence.filter((item) => !known.has(item));
      if (unknown.length > 0)
        errors.push(
          `changes[${index}] cites evidence not in ${finding.id}: ${unknown.join(", ")}`,
        );
    }
  });
  const rules = Array.isArray(input.applicableRules)
    ? (input.applicableRules as Array<Record<string, unknown>>)
    : [];
  if (rules.length === 0)
    errors.push(
      "applicableRules must name at least one dogma, rule, or instruction",
    );
  rules.forEach((rule, index) => {
    if (!["dogma", "rule", "instruction"].includes(String(rule.level)))
      errors.push(
        `applicableRules[${index}].level must be dogma, rule, or instruction`,
      );
    if (!text(rule.source) || !text(rule.statement))
      errors.push(`applicableRules[${index}] needs source and statement`);
    if (typeof rule.conflict !== "boolean")
      errors.push(`applicableRules[${index}].conflict must be true or false`);
    else if (rule.conflict && rule.level !== "instruction")
      warnings.push(
        `The proposal conflicts with a ${String(rule.level)} (${String(rule.source)}); that ${String(rule.level)} needs its own explicit confirmation before any change.`,
      );
  });
  if (!texts(input.risks, true))
    errors.push("risks must be a list of strings (it can be empty)");
  const criteria = texts(input.regressionCriteria)
    ? input.regressionCriteria
    : finding.acceptanceCriteria;
  const fixture = text(input.regressionFixture)
    ? input.regressionFixture
    : fixtureId(finding.id);
  const scenarios = await loadScenarios(config.scenariosDirectory);
  if (
    !scenarios.some((item) => item.scenario.id === fixture) &&
    !(
      fixture === fixtureId(finding.id) &&
      existsSync(draftScenarioPath(config, finding.id))
    )
  )
    errors.push(
      `regressionFixture "${fixture}" is neither a scenario nor the drafted fixture of ${finding.id}; run \`fettle engineer ${finding.id}\` first`,
    );
  if (errors.length > 0)
    throw new Error(`Invalid proposal:\n- ${errors.join("\n- ")}`);
  const skill = resolveSkill(config, finding.affectedSkill);
  return {
    proposal: {
      version: 1,
      finding: finding.id,
      ...(skill ? { skill } : {}),
      summary: input.summary as string,
      changes: changes.map((change) => ({
        file: change.file as string,
        change: change.change as string,
        evidence: change.evidence as string[],
      })),
      evidence,
      expectedBenefit: input.expectedBenefit as string,
      risks: input.risks as string[],
      applicableRules: rules.map((rule) => ({
        level: rule.level as ApplicableRule["level"],
        source: rule.source as string,
        statement: rule.statement as string,
        conflict: rule.conflict as boolean,
      })),
      regressionCriteria: criteria,
      regressionFixture: fixture,
      authority,
    },
    warnings,
  };
}

/** Stores the one proposal of a finding. Storing again replaces it and increases its revision. */
export async function storeProposal(
  config: FettleConfig,
  proposal: Omit<Proposal, "revision" | "createdAt" | "updatedAt">,
  now = new Date(),
): Promise<Proposal> {
  const path = proposalPath(config, proposal.finding);
  const previous = await readJson<Proposal | undefined>(path, undefined);
  const stored: Proposal = {
    ...proposal,
    revision: (previous?.revision ?? 0) + 1,
    createdAt: previous?.createdAt ?? now.toISOString(),
    updatedAt: now.toISOString(),
  };
  await writeJsonAtomic(path, stored);
  return stored;
}

export async function readProposal(
  config: FettleConfig,
  id: string,
): Promise<Proposal | undefined> {
  return readJson<Proposal | undefined>(proposalPath(config, id), undefined);
}

/**
 * Reduces an event to the fields that detectors read, for a fixture that may
 * be committed: no raw payload, secrets scrubbed from the operation and error,
 * and execution IDs replaced with placeholders that keep their grouping.
 */
export function fixtureEvent(
  event: FettleEvent,
  executions: Map<string, string>,
): FettleEvent {
  if (!executions.has(event.executionId))
    executions.set(event.executionId, `execution-${executions.size + 1}`);
  return {
    id: event.id,
    timestamp: event.timestamp,
    host: event.host,
    executionId: executions.get(event.executionId) ?? "execution",
    kind: event.kind,
    outcome: event.outcome,
    operation: scrubSecrets(event.operation),
    ...(event.skill ? { skill: event.skill } : {}),
    ...(event.error ? { error: scrubSecrets(event.error) } : {}),
    ...(event.tags ? { tags: event.tags } : {}),
    ...(event.durationMs !== undefined ? { durationMs: event.durationMs } : {}),
    data: {},
  };
}

/**
 * Copies the drafted regression fixture of a finding into the scenarios
 * directory, as a draft scenario for the Prover, with its evidence events
 * minus their raw payloads. Refuses to overwrite an existing scenario file.
 */
export async function writeFixture(
  config: FettleConfig,
  finding: Finding,
): Promise<string> {
  const draft = draftScenarioPath(config, finding.id);
  const scenario = await readJson<Scenario | undefined>(draft, undefined);
  if (!scenario)
    throw new Error(
      `No drafted fixture for ${finding.id}; run \`fettle engineer ${finding.id}\` first`,
    );
  validateScenario(scenario, draft);
  const root = resolve(config.scenariosDirectory);
  const target = resolve(
    root,
    ...scenario.skill.split("/"),
    `${scenario.id}.json`,
  );
  if (!target.startsWith(`${root}${sep}`))
    throw new Error(`Fixture path leaves the scenarios directory: ${target}`);
  if (existsSync(target)) throw new Error(`Scenario already exists: ${target}`);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(scenario, null, 2)}\n`, "utf8");
  const events = reportsPath(
    config,
    "proposals",
    `${scenario.id}.events.ndjson`,
  );
  const executions = new Map<string, string>();
  if (existsSync(events)) {
    const minimal = (await readFile(events, "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((line) =>
        JSON.stringify(
          fixtureEvent(JSON.parse(line) as FettleEvent, executions),
        ),
      );
    // Owner-only until a person has reviewed the file and decided to commit it.
    await writeFile(
      join(dirname(target), basename(events)),
      `${minimal.join("\n")}\n`,
      {
        encoding: "utf8",
        mode: 0o600,
      },
    );
  }
  return target;
}
