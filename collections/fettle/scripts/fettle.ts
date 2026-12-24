#!/usr/bin/env node
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { inspectionFindings, inspectSkills } from "./audit.ts";
import { normaliseEvent, scrubSecrets } from "./capture.ts";
import { unlistedCollections } from "./collections.ts";
import { loadConfig, projectRoot } from "./config.ts";
import { detect } from "./detect.ts";
import {
  engineerContext,
  resolveSkill,
  storeProposal,
  validateProposal,
  writeFixture,
} from "./engineer.ts";
import {
  annotate,
  applyAnnotations,
  applyCommandFailures,
  correlate,
  coverageNotes,
  pruneAnnotations,
  readAnnotations,
  scanTranscripts,
} from "./evidence.ts";
import {
  changeFinding,
  type LifecycleAction,
  mergeFindings,
  readFindings,
  recordedFinding,
} from "./findings.ts";
import {
  draftIssue,
  findExistingIssue,
  type PlannedAction,
  planAction,
  publicationDecision,
  publishIssue,
  resolveRepository,
  runGitHub,
  storeDraft,
} from "./issues.ts";
import {
  compare,
  overhead,
  precision,
  readHistory,
  summariseDays,
  updateHistory,
} from "./metrics.ts";
import {
  loadScenarios,
  prove,
  recordVerdict,
  skillDirectory,
} from "./prove.ts";
import {
  loadCollections,
  stewardFindings,
  stewardProblems,
} from "./steward.ts";
import {
  appendEvent,
  pruneEvents,
  readEvents,
  writeReport,
} from "./storage.ts";
import type { FettleConfig, Finding, Inspection } from "./types.ts";

function parseSince(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const match = value.match(/^(\d+)([dh])$/);
  if (!match)
    throw new Error(
      "--since must use a whole number followed by d or h, for example 7d",
    );
  const amount = Number(match[1]);
  const milliseconds = amount * (match[2] === "d" ? 86_400_000 : 3_600_000);
  return new Date(Date.now() - milliseconds);
}

/** The value after a named option, for example `--reason <text>`. */
function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith("--"))
    throw new Error(`${name} requires a value`);
  return value;
}

async function stdinJson(): Promise<Record<string, unknown>> {
  let input = "";
  for await (const chunk of process.stdin) input += String(chunk);
  if (!input.trim()) return {};
  const parsed: unknown = JSON.parse(input);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error("Hook input must be a JSON object");
  return parsed as Record<string, unknown>;
}

/**
 * The directory where the user ran the command. npm runs a workspace script
 * in the workspace folder (`collections/fettle/`) and passes the directory
 * where npm itself was started as INIT_CWD.
 */
function commandDirectory(environment = process.env): string {
  return environment.npm_lifecycle_event && environment.INIT_CWD
    ? environment.INIT_CWD
    : process.cwd();
}

/**
 * The skill directory, or directory of skills, that a command argument names.
 * A `<collection>/<skill>` name of a configured skill comes first. Any other
 * path resolves against the directory where the command runs, not against
 * the Fettle folder.
 */
function targetDirectory(
  config: FettleConfig,
  target: string,
  cwd = commandDirectory(),
): string {
  const named = skillDirectory(config, target);
  if (named && existsSync(join(named, "SKILL.md"))) return named;
  return resolve(cwd, target);
}

/** Stops a command whose explicit path names no skill. */
function noSkillsError(target: string, directory: string): Error {
  return new Error(
    `No skills found for ${target}: ${directory} has no SKILL.md, and none of its folders has one. Give a skill folder, a skills folder, or a configured <collection>/<skill> name; relative paths start at the current directory.`,
  );
}

function report(
  persona: string,
  scope: string,
  summary: object,
  findings: Finding[] = [],
  notes: string[] = [],
) {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    persona,
    scope,
    summary,
    findings,
    notes,
  };
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  const config = await loadConfig({ localFiles: command !== "capture" });
  if (command === "capture") {
    if (!config.observation.enabled) return;
    const [host = "unknown", kind = "unknown"] = args;
    const event = normaliseEvent(host, kind, await stdinJson(), config);
    // Hook overhead: the time since this process started, so Node.js start-up counts too.
    event.captureMs = Math.round(process.uptime() * 1000);
    await appendEvent(config, event);
    return;
  }
  if (command === "inspect") {
    const all = args.includes("--all");
    const target = all
      ? undefined
      : args.find((item) => !item.startsWith("--"));
    const scope = all
      ? "all configured collections"
      : (target ?? "Fettle's own skills");
    // Without a path, inspect Fettle's own skills wherever the command runs.
    const directory = all
      ? undefined
      : target === undefined
        ? resolve(projectRoot, "skills")
        : targetDirectory(config, target);
    const inspections =
      directory === undefined
        ? (
            await Promise.all(
              config.collections.map((root) =>
                inspectSkills(root, config.inspection),
              ),
            )
          ).flat()
        : await inspectSkills(directory, config.inspection);
    // An explicit path without skills is a mistake, not a clean result.
    // Stop before any finding is stored or resolved.
    if (target !== undefined && directory && inspections.length === 0)
      throw noSkillsError(target, directory);
    const detected = inspectionFindings(inspections);
    const merged = await mergeFindings(config, detected, {
      scope: {
        source: "inspector",
        skills: new Set(inspections.map((item) => item.skill)),
      },
    });
    const result = report(
      "inspector",
      scope,
      {
        inspected: inspections.length,
        valid: inspections.filter((item) => item.valid).length,
        errors: inspections
          .flatMap((item) => item.problems)
          .filter((item) => item.severity === "error").length,
        warnings: inspections
          .flatMap((item) => item.problems)
          .filter((item) => item.severity === "warning").length,
        opened: merged.opened.map((item) => item.id),
        resolved: merged.resolved.map((item) => item.id),
        inspections,
      },
      merged.findings.filter(
        (finding) =>
          finding.source === "inspector" &&
          finding.status === "open" &&
          inspections.some((item) => item.skill === finding.affectedSkill),
      ),
      [
        "Deterministic checks only. Clarity, conflicting requirements, and the dogma > rule > instruction hierarchy need a contextual review; record its results with `fettle record`.",
      ],
    );
    console.log(JSON.stringify(result, null, 2));
    await writeReport(config, "inspector", result);
    if (inspections.some((item) => !item.valid)) process.exitCode = 1;
    return;
  }
  if (command === "record") {
    const input = await stdinJson();
    const finding = recordedFinding(input);
    const merged = await mergeFindings(config, [finding]);
    const stored = merged.findings.find(
      (item) => item.fingerprint === finding.fingerprint,
    );
    console.log(JSON.stringify(stored, null, 2));
    return;
  }
  if (command === "observe") {
    const pruned = await pruneEvents(config);
    await pruneAnnotations(config);
    const sinceIndex = args.indexOf("--since");
    const stored = await readEvents(
      config,
      parseSince(sinceIndex >= 0 ? args[sinceIndex + 1] : undefined),
    );
    const scanTranscriptsToo = args.includes("--transcripts");
    const transcripts = scanTranscriptsToo
      ? await scanTranscripts(stored)
      : { events: [], failures: [], read: 0, skipped: [] };
    // Qualify bare skill names as <collection>/<skill> when exactly one
    // configured collection has the skill, so that findings match the names
    // that inspect, engineer, and steward use.
    const qualified = new Map<string, string | undefined>();
    const events = correlate(
      applyAnnotations(
        applyCommandFailures(
          [...stored, ...transcripts.events],
          transcripts.failures,
          (text) =>
            scrubSecrets(text).slice(0, config.observation.maximumFieldLength),
        ),
        await readAnnotations(config),
      ),
    ).map((event) => {
      if (!event.skill) return event;
      if (!qualified.has(event.skill))
        qualified.set(event.skill, resolveSkill(config, event.skill));
      const skill = qualified.get(event.skill);
      return skill ? { ...event, skill } : event;
    });
    const detected = detect(events, config);
    const merged = await mergeFindings(config, detected, {
      eventTimes: new Map(events.map((event) => [event.id, event.timestamp])),
    });
    const findings = merged.findings;
    // Day summaries outlive the raw logs. A partial read (--since) would undercount, so skip it then.
    if (sinceIndex < 0)
      await updateHistory(config, summariseDays(events, findings));
    const result = report(
      "observer",
      sinceIndex >= 0 ? `since ${args[sinceIndex + 1]}` : "all retained events",
      {
        events: events.length,
        detected: detected.length,
        opened: merged.opened.map((item) => item.id),
        recurred: merged.recurred.map((item) => item.id),
        regressed: merged.regressed.map((item) => item.id),
        open: findings.filter((item) => item.status === "open").length,
      },
      detected,
      [
        ...(pruned.length > 0
          ? [
              `Removed ${pruned.length} expired raw event file(s): ${pruned.join(", ")}.`,
            ]
          : []),
        ...(scanTranscriptsToo
          ? [
              `Read ${transcripts.read} transcript(s); found ${transcripts.events.length} unknown-skill error(s) and ${transcripts.failures.length} failed Codex command(s).`,
              ...transcripts.skipped.map(
                (item) => `Transcript skipped: ${item}`,
              ),
            ]
          : []),
        ...coverageNotes(events, scanTranscriptsToo),
        ...(sinceIndex >= 0
          ? [
              "History not updated: --since reads only part of the retained events.",
            ]
          : []),
      ],
    );
    console.log(JSON.stringify(result, null, 2));
    await writeReport(config, "observer", result);
    return;
  }
  if (command === "engineer") {
    const id = args.find((item) => !item.startsWith("--"));
    if (!id) throw new Error("engineer requires a finding ID");
    const finding = (await readFindings(config)).find((item) => item.id === id);
    if (!finding) throw new Error(`Finding not found: ${id}`);
    if (args.includes("--store")) {
      const { proposal, warnings } = await validateProposal(
        config,
        finding,
        await stdinJson(),
      );
      const stored = await storeProposal(config, proposal);
      const result = report(
        "engineer",
        id,
        { proposal: stored },
        [finding],
        warnings,
      );
      console.log(JSON.stringify(result, null, 2));
      await writeReport(config, "engineer", result);
      return;
    }
    if (args.includes("--write-fixture")) {
      const path = await writeFixture(config, finding);
      console.log(
        JSON.stringify(
          { finding: id, scenario: path, status: "draft" },
          null,
          2,
        ),
      );
      return;
    }
    const context = await engineerContext(
      config,
      finding,
      await readEvents(config),
    );
    const result = report(
      "engineer",
      id,
      {
        skill: context.skill ?? null,
        evidenceEvents: context.events,
        missingEvidence: context.missingEvidence,
        inspection: context.inspection ?? null,
        storedProposal: context.proposal ?? null,
        draftScenario: context.draftScenario ?? null,
        template: context.template,
      },
      [finding],
      [
        ...context.notes,
        `Write the proposal from the template and store it with \`fettle engineer ${id} --store < proposal.json\`.`,
      ],
    );
    console.log(JSON.stringify(result, null, 2));
    await writeReport(config, "engineer", result);
    return;
  }
  if (command === "prove") {
    const explicit = args.find((item) => !item.startsWith("--"));
    const target = explicit ?? "Fettle's own skills";
    let inspections: Inspection[];
    if (args.includes("--all"))
      inspections = (
        await Promise.all(
          config.collections.map((root) =>
            inspectSkills(root, config.inspection),
          ),
        )
      ).flat();
    else {
      // Without a path, prove Fettle's own skills wherever the command runs.
      const directory =
        explicit === undefined
          ? resolve(projectRoot, "skills")
          : targetDirectory(config, explicit);
      inspections = await inspectSkills(directory, config.inspection);
      if (explicit !== undefined && inspections.length === 0)
        throw noSkillsError(explicit, directory);
    }
    if (inspections.length === 0)
      throw new Error(`No skills found for ${target}`);
    const proof = await prove(
      config,
      inspections.map((item) => item.skill),
      await loadScenarios(config.scenariosDirectory),
    );
    const invalid = inspections.filter((item) => !item.valid);
    const failed = proof.deterministic.failed + invalid.length;
    const result = report(
      "prover",
      args.includes("--all") ? "all configured collections" : target,
      {
        deterministic: {
          passed:
            proof.deterministic.passed + inspections.length - invalid.length,
          failed,
          structure: inspections.map((item) => ({
            skill: item.skill,
            valid: item.valid,
          })),
          scenarios: proof.deterministic.results,
        },
        variable: proof.variable,
        drafts: proof.drafts,
      },
      [],
      [
        ...invalid.flatMap((item) =>
          item.problems
            .filter((problem) => problem.severity === "error")
            .map((problem) => `${item.skill}: ${problem.message}`),
        ),
        ...proof.deterministic.results
          .filter((item) => !item.passed)
          .map((item) => `${item.scenario}[${item.index}]: ${item.message}`),
      ],
    );
    console.log(JSON.stringify(result, null, 2));
    await writeReport(config, "prover", result);
    if (failed > 0) process.exitCode = 1;
    return;
  }
  if (command === "verdict") {
    const [scenarioId, caseId, outcome] = args;
    if (!scenarioId || !caseId || !outcome)
      throw new Error(
        "verdict requires <scenario-id> <case-id> pass|fail --note <text>",
      );
    const scenario = (await loadScenarios(config.scenariosDirectory)).find(
      (item) => item.scenario.id === scenarioId,
    );
    if (!scenario?.scenario.variable?.some((item) => item.id === caseId))
      throw new Error(`Variable case not found: ${scenarioId} ${caseId}`);
    const model = option(args, "--model");
    const verdict = {
      at: new Date().toISOString(),
      scenario: scenarioId,
      case: caseId,
      result: outcome as "pass" | "fail",
      note: option(args, "--note") ?? "",
      ...(model ? { model } : {}),
    };
    await recordVerdict(config, verdict);
    console.log(JSON.stringify(verdict, null, 2));
    return;
  }
  if (command === "steward") {
    const collections = await loadCollections(config.collections);
    const problems = stewardProblems(
      collections,
      config.detection.overlapThreshold,
    );
    const merged = await mergeFindings(config, stewardFindings(problems), {
      scope: {
        source: "steward",
        skills: new Set([
          ...collections.flatMap((collection) =>
            collection.skills.map((skill) => skill.skill),
          ),
          ...problems.map((problem) => problem.skill),
        ]),
      },
    });
    const notes = [
      ...config.collections
        .filter((root) => !existsSync(root))
        .map((root) => `Configured collection not found: ${root}`),
      ...(await unlistedCollections(config)).map(
        (name) =>
          `Collection ${name} has skills but is not in the configured collections.`,
      ),
      "Overlap (FTL23) compares descriptions only. Treat it as a lead and compare the instructions before recommending consolidation.",
    ];
    const open = merged.findings.filter(
      (finding) =>
        finding.status === "open" && finding.affectedSkill !== undefined,
    );
    const result = report(
      "steward",
      args.includes("--all")
        ? "all configured collections"
        : "configured collections",
      {
        collections: collections.map((collection) => ({
          name: collection.name,
          path: collection.root,
          skills: collection.skills.length,
          openFindings: open.filter((finding) =>
            finding.affectedSkill?.startsWith(`${collection.name}/`),
          ).length,
          problems: Object.fromEntries(
            [
              ...Map.groupBy(
                problems.filter((problem) =>
                  problem.skill.startsWith(`${collection.name}/`),
                ),
                (problem) => problem.rule,
              ),
            ].map(([rule, group]) => [rule, group.length]),
          ),
        })),
        totalSkills: collections.reduce(
          (total, collection) => total + collection.skills.length,
          0,
        ),
        errors: problems.filter((problem) => problem.severity === "error")
          .length,
        warnings: problems.filter((problem) => problem.severity === "warning")
          .length,
        opened: merged.opened.map((item) => item.id),
        resolved: merged.resolved.map((item) => item.id),
      },
      merged.findings.filter(
        (finding) => finding.source === "steward" && finding.status === "open",
      ),
      notes,
    );
    console.log(JSON.stringify(result, null, 2));
    await writeReport(config, "steward", result);
    return;
  }
  if (command === "tag") {
    const [eventId, tag] = args;
    if (!eventId || !tag)
      throw new Error("tag requires <event-id> <tag> --reason <text>");
    const annotation = {
      eventId,
      tag,
      reason: option(args, "--reason") ?? "",
      at: new Date().toISOString(),
    };
    await annotate(config, annotation);
    console.log(JSON.stringify(annotation, null, 2));
    return;
  }
  if (command === "metrics") {
    const id = args.find(
      (item) => !item.startsWith("--") && /^FTL-/.test(item),
    );
    const findings = await readFindings(config);
    const history = await readHistory(config);
    if (id) {
      const finding = findings.find((item) => item.id === id);
      if (!finding) throw new Error(`Finding not found: ${id}`);
      const at = option(args, "--at") ?? finding.resolution?.at;
      if (!at)
        throw new Error(
          `${id} has no resolution; give the change time with --at <ISO time>`,
        );
      const days = Number(option(args, "--days") ?? "7");
      if (!Number.isInteger(days) || days < 1)
        throw new Error("--days must be a whole number of 1 or more");
      const reference =
        option(args, "--ref") ??
        (option(args, "--at") ? undefined : finding.resolution?.reference);
      const comparison = compare(
        finding,
        history,
        { at, ...(reference ? { reference } : {}) },
        days,
      );
      const result = report(
        "metrics",
        id,
        comparison,
        [],
        [
          "Rates count occurrences per observed day. Days without captured events are not counted as zero.",
          `Findings keep at most 200 evidence events, so very frequent findings can be undercounted.`,
        ],
      );
      console.log(JSON.stringify(result, null, 2));
      await writeReport(config, "metrics", result);
      return;
    }
    const events = await readEvents(config);
    const result = report(
      "metrics",
      "all findings and retained events",
      {
        history: {
          days: history.length,
          ...(history.length > 0
            ? { from: history[0]?.date, to: history.at(-1)?.date }
            : {}),
          events: history.reduce((sum, item) => sum + item.events, 0),
          failures: history.reduce((sum, item) => sum + item.failures, 0),
        },
        findings: {
          open: findings.filter((item) => item.status === "open").length,
          resolved: findings.filter((item) => item.status === "resolved")
            .length,
          invalid: findings.filter((item) => item.status === "invalid").length,
        },
        precision: precision(findings),
        overhead: overhead(events),
      },
      [],
      [
        "Precision is the share of judged (resolved or invalid) findings that were not marked invalid. Open findings are not judged.",
        "Overhead is the time from the start of the capture process to the stored event, including Node.js start-up.",
      ],
    );
    console.log(JSON.stringify(result, null, 2));
    await writeReport(config, "metrics", result);
    return;
  }
  if (command === "finding") {
    const [action = "list", id] = args;
    if (action === "list") {
      const status = option(args, "--status");
      const findings = (await readFindings(config)).filter(
        (finding) => !status || finding.status === status,
      );
      console.log(JSON.stringify(findings, null, 2));
      return;
    }
    if (!id) throw new Error(`finding ${action} requires a finding ID`);
    if (action === "show") {
      const finding = (await readFindings(config)).find(
        (item) => item.id === id,
      );
      if (!finding) throw new Error(`Finding not found: ${id}`);
      console.log(JSON.stringify(finding, null, 2));
      return;
    }
    if (!["resolve", "reopen", "invalidate", "delete"].includes(action))
      throw new Error(
        `Unknown finding action: ${action}. Use list, show, resolve, reopen, invalidate, or delete.`,
      );
    const finding = await changeFinding(
      config,
      id,
      action as LifecycleAction,
      option(args, "--reason") ?? "",
      option(args, "--ref"),
    );
    console.log(JSON.stringify({ action, finding }, null, 2));
    return;
  }
  if (command === "issue") {
    const id = args.find((item) => !item.startsWith("--"));
    if (!id) throw new Error("issue requires a finding ID");
    const finding = (await readFindings(config)).find((item) => item.id === id);
    if (!finding) throw new Error(`Finding not found: ${id}`);
    const events = await readEvents(config);
    if (args.includes("--publish")) {
      const published = await publishIssue(
        config,
        runGitHub,
        finding,
        events,
        args.includes("--approved"),
      );
      console.log(JSON.stringify({ finding: id, ...published }, null, 2));
      return;
    }
    const draft = await draftIssue(config, finding, events);
    const path = await storeDraft(config, draft);
    const notes: string[] = [];
    let plan: PlannedAction | undefined;
    if (config.github.publication !== "local") {
      try {
        const repository = await resolveRepository(config, runGitHub);
        plan = planAction(
          finding,
          finding.issue
            ? undefined
            : await findExistingIssue(runGitHub, repository, finding),
        );
      } catch (error) {
        notes.push(
          `Duplicate check against GitHub not run: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    const decision = publicationDecision(config, finding, false);
    console.log(
      JSON.stringify(
        {
          finding: id,
          draft: path,
          title: draft.title,
          body: draft.body,
          planned: plan ?? { action: "unknown" },
          publication: decision,
          notes,
        },
        null,
        2,
      ),
    );
    return;
  }
  if (command === "fixture") {
    const fixture = args[0];
    if (!fixture) throw new Error("fixture requires an NDJSON file");
    for (const line of (
      await readFile(resolve(commandDirectory(), fixture), "utf8")
    )
      .split("\n")
      .filter(Boolean))
      await appendEvent(config, JSON.parse(line));
    return;
  }
  throw new Error(
    `Unknown command: ${command ?? "(none)"}. Use inspect, observe, engineer, issue, prove, verdict, steward, finding, metrics, record, tag, capture, or fixture.`,
  );
}

main().catch((error: unknown) => {
  console.error(
    `fettle: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
