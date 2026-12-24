import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { scrubSecrets } from "./capture.ts";
import { projectRoot } from "./config.ts";
import { readProposal, resolveSkill } from "./engineer.ts";
import { readFindings, writeFindings } from "./findings.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { skillDirectory } from "./prove.ts";
import { rules } from "./rules.ts";
import { reportsPath, writeJsonAtomic } from "./storage.ts";
import type { FettleConfig, FettleEvent, Finding } from "./types.ts";

export interface CommandResult {
  status: number;
  stdout: string;
  stderr: string;
}

/** Runs the GitHub CLI. Tests replace it with a fake. */
export type GitHubRunner = (
  args: string[],
  input?: string,
) => Promise<CommandResult>;

export const runGitHub: GitHubRunner = (args, input) =>
  new Promise((resolvePromise) => {
    const child = spawn("gh", args, {
      cwd: projectRoot,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) =>
      resolvePromise({ status: 127, stdout, stderr: error.message }),
    );
    child.on("close", (status) =>
      resolvePromise({ status: status ?? 1, stdout, stderr }),
    );
    child.stdin.end(input ?? "");
  });

export interface IssueDraft {
  finding: string;
  title: string;
  body: string;
  marker: string;
}

export type PlannedAction =
  | { action: "create" }
  | { action: "comment"; url: string; number: number; newOccurrences: number }
  | { action: "none"; reason: string };

const maximumListedEvidence = 20;

export function marker(finding: Finding): string {
  return `fettle-fingerprint: ${finding.fingerprint}`;
}

async function skillVersion(
  config: FettleConfig,
  skill: string | undefined,
): Promise<string | undefined> {
  const directory = skill ? skillDirectory(config, skill) : undefined;
  if (!directory) return undefined;
  try {
    return parseFrontmatter(await readFile(join(directory, "SKILL.md"), "utf8"))
      ?.mappings.get("metadata")
      ?.get("version")?.value;
  } catch {
    return undefined;
  }
}

function reproduction(finding: Finding, events: FettleEvent[]): string[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const evidence = finding.evidence.flatMap((id) => byId.get(id) ?? []);
  if (evidence.length === 0)
    return finding.evidence
      .slice(0, maximumListedEvidence)
      .map((item, index) => `${index + 1}. Inspect \`${item}\`.`);
  const groups = Map.groupBy(
    evidence,
    (event) => `${event.operation}\0${event.error ?? ""}`,
  );
  return [...groups.values()].map((group, index) => {
    const [first] = group;
    // Issues are published, so scrub secrets again: older events predate scrubbing.
    const error = first?.error
      ? ` failed with: \`${scrubSecrets(first.error).split("\n").join(" ").slice(0, 300)}\``
      : ` ended with outcome ${first?.outcome}`;
    return `${index + 1}. \`${scrubSecrets(first?.operation ?? "")}\`${error} (${group.length} time${group.length === 1 ? "" : "s"}, host ${first?.host}).`;
  });
}

/** Builds the issue title and body for a finding. */
export async function draftIssue(
  config: FettleConfig,
  finding: Finding,
  events: FettleEvent[],
): Promise<IssueDraft> {
  const skill =
    resolveSkill(config, finding.affectedSkill) ?? finding.affectedSkill;
  const version = await skillVersion(config, skill);
  const proposal = await readProposal(config, finding.id);
  const listed = finding.evidence.slice(-maximumListedEvidence);
  const title = `${skill ? `${skill.split("/").at(-1)}: ` : ""}${finding.title.charAt(0).toLowerCase()}${finding.title.slice(1)} (${finding.id})`;
  const investigation = [finding.proposedInvestigation];
  if (proposal) {
    investigation.push(
      "",
      `Engineer proposal (revision ${proposal.revision}): ${proposal.summary}`,
      "",
    );
    for (const change of proposal.changes)
      investigation.push(`* \`${change.file}\`: ${change.change}`);
  }
  const body = [
    "## Problem",
    "",
    finding.summary,
    "",
    "## Affected skill",
    "",
    skill
      ? `\`${skill}\`, version ${version ? `\`${version}\`` : "unknown"}.`
      : "No skill is linked to this finding.",
    "",
    "## Evidence",
    "",
    `* Rule: ${finding.rule} ${rules[finding.rule].title}${finding.originalRule ? ` (first detected as ${finding.originalRule})` : ""}.`,
    `* Causality: ${finding.causality}.`,
    `* Occurrences: ${finding.occurrences}, first seen ${finding.firstSeen}, last seen ${finding.lastSeen}.`,
    `* Evidence references${finding.evidence.length > listed.length ? ` (latest ${listed.length} of ${finding.evidence.length})` : ""}: ${listed.map((item) => `\`${item}\``).join(", ")}.`,
    "",
    "## Reproduction",
    "",
    ...reproduction(finding, events),
    "",
    "## Suspected cause",
    "",
    finding.suspectedCause ??
      (finding.causality === "established"
        ? "The evidence establishes the cause stated in the problem."
        : "Unknown. Treat any cause as a hypothesis until evidence establishes it."),
    "",
    "## Proposed investigation",
    "",
    ...investigation,
    "",
    "## Acceptance criteria",
    "",
    ...(proposal?.regressionCriteria ?? finding.acceptanceCriteria).map(
      (item) => `* [ ] ${item}`,
    ),
    "",
    "---",
    "",
    `Fettle finding ${finding.id}. Publishing this issue does not approve a change to the skill; any change needs separate approval.`,
    "",
    `<!-- ${marker(finding)} -->`,
    "",
  ].join("\n");
  // Every field above can hold captured or agent-written text, and the issue is
  // published: scrub the assembled title and body as a whole.
  return {
    finding: finding.id,
    title: scrubSecrets(title),
    body: scrubSecrets(body),
    marker: marker(finding),
  };
}

export interface ExistingIssue {
  number: number;
  url: string;
  state?: string;
}

/** Searches the repository for an issue that carries the finding's fingerprint marker. */
export async function findExistingIssue(
  runner: GitHubRunner,
  repository: string,
  finding: Finding,
): Promise<ExistingIssue | undefined> {
  const result = await runner([
    "issue",
    "list",
    "--repo",
    repository,
    "--state",
    "all",
    "--search",
    `"${marker(finding)}" in:body`,
    "--json",
    "number,url,state",
    "--limit",
    "5",
  ]);
  if (result.status !== 0)
    throw new Error(
      `Could not search GitHub issues: ${result.stderr.trim() || "gh failed"}`,
    );
  const [match] = JSON.parse(result.stdout || "[]") as ExistingIssue[];
  return match;
}

export async function resolveRepository(
  config: FettleConfig,
  runner: GitHubRunner,
): Promise<string> {
  if (config.github.repository) return config.github.repository;
  const result = await runner([
    "repo",
    "view",
    "--json",
    "nameWithOwner",
    "--jq",
    ".nameWithOwner",
  ]);
  const name = result.stdout.trim();
  if (result.status !== 0 || !name)
    throw new Error(
      "Set github.repository in the global Fettle configuration; the GitHub CLI could not determine the repository",
    );
  return name;
}

export function planAction(
  finding: Finding,
  existing: ExistingIssue | undefined,
): PlannedAction {
  const linked =
    finding.issue ??
    (existing
      ? { url: existing.url, number: existing.number, reportedOccurrences: 0 }
      : undefined);
  if (!linked) return { action: "create" };
  const newOccurrences = finding.occurrences - linked.reportedOccurrences;
  if (newOccurrences <= 0)
    return {
      action: "none",
      reason: `${linked.url} already reports all ${finding.occurrences} occurrence(s).`,
    };
  return {
    action: "comment",
    url: linked.url,
    number: linked.number,
    newOccurrences,
  };
}

/**
 * Decides whether the configuration lets this finding be published now.
 * `local` never publishes; `propose` needs human approval; `automatic`
 * publishes without approval only when every configured threshold is met
 * and a repository is set explicitly.
 */
export function publicationDecision(
  config: FettleConfig,
  finding: Finding,
  approved: boolean,
): { allowed: boolean; reason: string } {
  const { publication, automatic, repository } = config.github;
  if (publication === "local")
    return {
      allowed: false,
      reason: "github.publication is local; Fettle does not publish issues.",
    };
  if (approved)
    return { allowed: true, reason: "A human approved this publication." };
  if (publication === "propose")
    return {
      allowed: false,
      reason:
        "github.publication is propose; show the draft and publish only after explicit approval (--approved).",
    };
  const limits = {
    minimumOccurrences: 3,
    causality: ["established"],
    ...automatic,
  };
  const failures = [
    ...(repository ? [] : ["github.repository is not set"]),
    ...(finding.occurrences >= limits.minimumOccurrences
      ? []
      : [
          `${finding.occurrences} occurrence(s), below ${limits.minimumOccurrences}`,
        ]),
    ...(limits.causality.includes(finding.causality)
      ? []
      : [
          `causality ${finding.causality} is not in ${limits.causality.join(", ")}`,
        ]),
    ...(!limits.rules || limits.rules.includes(finding.rule)
      ? []
      : [`rule ${finding.rule} is not enabled for automatic publication`]),
  ];
  return failures.length === 0
    ? {
        allowed: true,
        reason: "The finding meets the automatic publication thresholds.",
      }
    : {
        allowed: false,
        reason: `Automatic publication thresholds not met: ${failures.join("; ")}. Publish only after explicit approval (--approved).`,
      };
}

function recurrenceComment(finding: Finding, newOccurrences: number): string {
  const latest = finding.evidence.slice(
    -Math.min(newOccurrences, maximumListedEvidence),
  );
  return scrubSecrets(
    [
      `Fettle observed ${newOccurrences} new occurrence(s) of ${finding.id} (${finding.occurrences} in total, last seen ${finding.lastSeen}).`,
      "",
      `Status: ${finding.status}${finding.rule === "FTL07" ? ", reopened as an FTL07 regression after a resolution" : ""}.`,
      `Latest evidence: ${latest.map((item) => `\`${item}\``).join(", ")}.`,
      "",
      "This comment does not approve a change to the skill.",
    ].join("\n"),
  );
}

export interface PublishResult {
  action: PlannedAction["action"];
  url?: string;
  reason: string;
}

/** Creates the issue, or comments on the linked one for a recurrence, and stores the link on the finding. */
export async function publishIssue(
  config: FettleConfig,
  runner: GitHubRunner,
  finding: Finding,
  events: FettleEvent[],
  approved: boolean,
  now = new Date(),
): Promise<PublishResult> {
  const decision = publicationDecision(config, finding, approved);
  if (!decision.allowed) throw new Error(decision.reason);
  const repository = await resolveRepository(config, runner);
  const existing = finding.issue
    ? undefined
    : await findExistingIssue(runner, repository, finding);
  const plan = planAction(finding, existing);
  if (plan.action === "none") return { action: "none", reason: plan.reason };
  let url: string;
  let number: number;
  if (plan.action === "create") {
    const draft = await draftIssue(config, finding, events);
    const args = [
      "issue",
      "create",
      "--repo",
      repository,
      "--title",
      draft.title,
      "--body-file",
      "-",
    ];
    for (const label of config.github.labels ?? []) args.push("--label", label);
    const result = await runner(args, draft.body);
    url = result.stdout.trim().split("\n").at(-1) ?? "";
    number = Number(url.match(/\/issues\/(\d+)$/)?.[1]);
    if (result.status !== 0 || !Number.isInteger(number))
      throw new Error(
        `Could not create the issue: ${result.stderr.trim() || result.stdout.trim()}`,
      );
  } else {
    const result = await runner(
      [
        "issue",
        "comment",
        String(plan.number),
        "--repo",
        repository,
        "--body-file",
        "-",
      ],
      recurrenceComment(finding, plan.newOccurrences),
    );
    if (result.status !== 0)
      throw new Error(
        `Could not comment on ${plan.url}: ${result.stderr.trim()}`,
      );
    url = plan.url;
    number = plan.number;
  }
  const findings = await readFindings(config);
  const stored = findings.find((item) => item.id === finding.id);
  if (stored) {
    stored.issue = {
      url,
      number,
      repository,
      publishedAt: stored.issue?.publishedAt ?? now.toISOString(),
      updatedAt: now.toISOString(),
      reportedOccurrences: finding.occurrences,
    };
    await writeFindings(config, findings);
  }
  return { action: plan.action, url, reason: decision.reason };
}

/** Writes the draft to reports/issues/<finding-id>.json for review. */
export async function storeDraft(
  config: FettleConfig,
  draft: IssueDraft,
): Promise<string> {
  const path = reportsPath(config, "issues", `${draft.finding}.json`);
  await writeJsonAtomic(path, draft);
  return path;
}
