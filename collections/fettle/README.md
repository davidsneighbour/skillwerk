# Fettle

Fettle is a plugin-first engineering system for agent skills. It captures lightweight execution evidence, produces deduplicated findings, and supports five portable workflows: Inspector, Observer, Engineer, Prover, and Steward.

## Requirements

* Node.js 25 or later
* npm
* Claude Code 2.1.261 or later for native hook integration
* Codex CLI 0.157.0 or later for plugin discovery; 0.177.4 or later for lifecycle hooks (see [Host integration](plugin/README.md))

## Installation

Fettle supports only installation as a plugin. The skills CLI copies single skill folders, but Fettle's skills link to shared files in `resources/`, and its hooks and scripts need the whole collection.

Download `fettle.tar.gz` from the latest `fettle/v*` release, extract it, and add the extracted `fettle` folder as a local marketplace:

```sh
# Claude Code
claude plugin marketplace add /path/to/fettle
claude plugin install fettle@fettle

# Codex CLI
codex plugin marketplace add /path/to/fettle
codex plugin add fettle@fettle
```

Codex reads the Claude Code marketplace file `.claude-plugin/marketplace.json`. To work on Fettle itself, see [Local development](plugin/README.md#local-development).

## Set-up

For development, work in a Skillwerk checkout and run the commands from the repository root:

```sh
npm install
npm run check -- --collection fettle
```

The collection folder `collections/fettle/` is both a Claude Code plugin and a Codex plugin. Claude Code discovers `hooks/hooks.json` and the skills automatically. Codex discovers the skills and, from 0.177.4, runs hooks files in the Claude Code format after you trust the hooks. Capture records which host sent each event. Codex hook events carry no exit code, so use `observe --transcripts` to find failed Codex commands. See [Host integration](plugin/README.md).

## Commands

Run these commands in `collections/fettle/`. From the repository root, use `npm run fettle --workspace collections/fettle -- <command>` instead.

A path argument (for `inspect`, `prove`, and `fixture`) starts at the directory where you run the command; through `npm run`, at the directory where you started npm. A `<collection>/<skill>` name, such as `clerkwork/agent-align`, names a skill of a configured collection from any directory. Without a path, `inspect` and `prove` use Fettle's own skills.

```sh
npm run fettle -- inspect [<collection>/<skill> | path | --all]
npm run fettle -- record < finding.json
npm run fettle -- observe [--since 7d] [--transcripts]
npm run fettle -- tag <event-id> <tag> --reason <text>
npm run fettle -- engineer <finding-id> [--store < proposal.json | --write-fixture]
npm run fettle -- issue <finding-id> [--publish [--approved]]
npm run fettle -- prove [<collection>/<skill> | path | --all]
npm run fettle -- verdict <scenario-id> <case-id> pass|fail --note <text> [--model <name>]
npm run fettle -- steward [--all]
npm run fettle -- finding list [--status open|resolved|invalid]
npm run fettle -- finding show <finding-id>
npm run fettle -- finding resolve|reopen|invalidate|delete <finding-id> --reason <text> [--ref <commit-or-issue>]
npm run fettle -- metrics [<finding-id> [--at <ISO time>] [--days 7] [--ref <change>]]
npm run fettle -- capture <host> <event-name>
```

Commands write generated data below `collections/fettle/reports/`, which Git ignores.

### Inspection

`inspect` runs the static checks FTL11 to FTL17 (see [detection rules](resources/detection-rules.md)), stores each problem as a finding, and exits with status 1 when a skill has an error. Warnings do not make a skill invalid. A path that is neither a skill folder nor a folder of skills is an error (status 1): Fettle then stores and resolves no findings, so a wrong path never looks like a clean result. The report lists every skill with its problems, line count, and estimated token count.

`record` reads one finding from standard input and stores it with source `review`. Use it for the results of a contextual review, for example:

```json
{
  "rule": "FTL18",
  "affectedSkill": "clerkwork/agent-align",
  "summary": "Step 2 and step 5 give different orders for the same check.",
  "evidence": ["clerkwork/agent-align/SKILL.md:24", "clerkwork/agent-align/SKILL.md:41"],
  "causality": "established"
}
```

### Proposals

`engineer <finding-id>` prepares a proposal. Its report holds the finding, the retained evidence events, the inspection of the affected skill, any stored proposal, a draft regression scenario, and a proposal template. The draft scenario and a copy of the evidence events go to `reports/proposals/`.

The `fettle-engineer` skill writes the proposal (see the [proposal schema](schemas/proposal.schema.json)) and stores it with `engineer <finding-id> --store < proposal.json`. Fettle refuses a proposal that cites evidence the finding does not have, has a change without evidence, names no applicable dogma, rule, or instruction, or has no regression fixture. A proposal that conflicts with a dogma or rule is stored with a warning: that dogma or rule needs its own explicit confirmation. Each finding has one proposal; storing again replaces it and increases `revision`.

`engineer <finding-id> --write-fixture` copies the draft regression scenario into `scenarios/<collection>/<skill>/` with status `draft`, and its evidence events without their raw payloads. Add assertions that describe the fix, review the events file before you commit it, and set the status to `active` when the fix is in place.

### GitHub issues

`issue <finding-id>` drafts a GitHub issue with the problem, the affected skill and version, the evidence, reproduction steps from the evidence events, the suspected cause, the proposed investigation (with the Engineer proposal, if one is stored), and acceptance criteria. It writes the draft to `reports/issues/<finding-id>.json`, searches the repository for an issue that already carries the finding's fingerprint marker, and reports the planned action: create, comment, or none. Error and command text is scrubbed for secrets again before it goes into a draft.

`issue <finding-id> --publish` creates the issue, or comments on the linked issue when the finding has new occurrences, and stores the link on the finding. Later recurrences comment on that issue instead of creating a new one. `github.publication` controls publication:

* `local`: never publish.
* `propose` (default): publish only with `--approved`, after a person has approved the draft.
* `automatic`: publish without `--approved` only when `github.repository` is set and the finding meets `github.automatic`: at least `minimumOccurrences` (default 3), a causality in `causality` (default `["established"]`), and, when `rules` is set, one of those rules.

Publishing uses the GitHub CLI (`gh`). Publishing an issue never gives permission to change a skill.

### Scenarios

`prove` checks the structure of each selected skill and runs the scenarios for it from `scenarios/<collection>/<skill>/*.json` (see the [scenario schema](schemas/scenario.schema.json)). A scenario has two separate parts:

* Deterministic assertions, which `prove` runs: `contains` and `not-contains` (a pattern in a skill file), `exists`, `frontmatter` (a pattern in a frontmatter value such as `description` or `metadata.version`), `inspection` (validity and forbidden static rules), and `detect` (the rules that a recorded NDJSON event file must or must not produce).
* Variable cases: a prompt, its context, and the expected behaviour. Fettle does not run them. An agent runs a case and records one verdict per run with `verdict`. The report shows the number of runs and passes for each case; one run is not proof of general behaviour.

`prove` exits with status 1 when a skill is structurally invalid or a deterministic assertion fails. Scenarios with `"status": "draft"` are listed but not run. `covers` names what a scenario tests: `instruction-conflict`, `tool-choice`, `error-handling`, `escalation`, or `regression`.

### Collection health

`steward` runs the collection rules FTL21 to FTL25 over every configured collection, Fettle included, and stores each problem as a finding. Its report counts skills, open findings of all personas, and problems by rule for each collection.

In this repository, the `Fettle audit` workflow (`.github/workflows/fettle-audit.yml`) runs `inspect --all` and `steward --all` every Monday and on manual dispatch. It keeps `reports/` as the `fettle-reports` artefact for 30 days and fails when inspection finds skill errors. It only reads the repository and never publishes issues.

### Finding lifecycle

A finding is `open`, `resolved`, or `invalid`. A detection that matches an open finding by fingerprint updates that finding and keeps its ID. Resolve a finding when a verified change fixes it, and give the change as `--ref`. When `observe` later finds evidence that is newer than the resolution, it reopens the finding as an FTL07 regression with the same ID, keeps the first rule in `originalRule`, and records the change in `history`. `invalidate` marks a false positive: detection never reopens an invalid finding, and `metrics` counts it against the precision of its rule. `delete` removes a finding; its ID is not used again.

Every lifecycle action needs a reason. Resolving or deleting a finding changes only Fettle's records, never a skill. Observation never grants permission to edit a skill or publish an issue.

### Metrics

`observe` keeps one summary per day in `reports/history.json`: events, failures, the median capture time, and the occurrences of each finding. A summary holds counts only, no payloads, so it stays after the raw events expire. `observe --since` reads only part of the events and does not update the history.

`metrics` without a finding ID reports:

* the history range and totals;
* findings by status;
* precision per rule: the share of judged (resolved or invalid) findings that were not marked invalid;
* hook overhead: the median, 95th percentile, and maximum `captureMs` of the retained events. `captureMs` is the time from the start of the capture process to the stored event, Node.js start-up included.

`metrics <finding-id>` compares how often the finding occurred per observed day in equal windows before and after a change. The change is the finding's resolution, or `--at` with an optional `--ref`. The change day belongs to neither window, and days without captured events do not count as zero. The result says `fewer`, `more`, `unchanged`, or `insufficient data`, and states a correlation only: Fettle does not control for other changes, so it never claims that the change caused the difference.

## Configuration

Fettle reads `fettle.json` from the collection root. To use a different file, for example a project-level override, set `FETTLE_CONFIG` to its path. Relative paths in the file resolve against the directory of the file. Values that the file does not set use these defaults:

| Setting | Default | Effect |
| --- | --- | --- |
| `scenariosDirectory` | `scenarios` | Directory of Prover scenarios. |
| `collections` | `["./skills"]` | Skills directories that `inspect --all` and `steward` audit. The Skillwerk copy lists all eight collections. When Fettle runs inside a `collections` directory, `steward` notes sibling collections that are missing from this list. |
| `observation.enabled` | `true` | Turns event capture on or off. |
| `observation.rawLogRetentionDays` | `7` | Raw event files older than this number of days are deleted. The first capture of a day and every `observe` run apply it. |
| `observation.maximumEventFileBytes` | `5000000` | Maximum size of one day's event file. When the limit is reached, Fettle writes one `capture-limit` marker and drops the other events of that day. |
| `observation.maximumFieldLength` | `2000` | Longer strings in a captured payload are cut before storage. |
| `observation.maximumEvents` | `10000` | Maximum number of events that one analysis reads, newest first. |
| `observation.redactKeys` | secret-like keys | Payload keys whose values are replaced with `[REDACTED]`, at any depth. |
| `detection.repetitionThreshold` | `2` | Occurrences needed before a repeated pattern becomes a finding. |
| `detection.overheadToolCallThreshold` | `30` | Events per execution above which FTL08 reports overhead. |
| `detection.overlapThreshold` | `0.5` | Description similarity from which FTL23 reports overlapping skills. |
| `inspection.maximumLines` | `500` | `SKILL.md` line count above which FTL16 warns. |
| `inspection.maximumEstimatedTokens` | `5000` | Estimated `SKILL.md` token count above which FTL16 warns. |
| `github.publication` | `propose` | Issue publication mode: `local`, `propose`, or `automatic`. |
| `github.repository` | from `gh repo view` | Repository for issues, as `owner/name`. Required for automatic publication. |
| `github.labels` | none | Labels for created issues. |
| `github.automatic` | see GitHub issues | Thresholds for automatic publication. |

`automaticSkillModification` must be `false`. Fettle refuses to run with any other value.

## Documentation

* [Host integration](plugin/README.md)
* [Detection rules](resources/detection-rules.md)
* [Governance and privacy](resources/governance.md)
* [End-to-end demonstration](resources/end-to-end.md)
* [Event schema](schemas/event.schema.json)
* [Finding schema](schemas/finding.schema.json)
* [Report schema](schemas/report.schema.json)
* [Scenario schema](schemas/scenario.schema.json)
* [Proposal schema](schemas/proposal.schema.json)

The original concept plan and its open work are tracked in [#38](https://github.com/davidsneighbour/skillwerk/issues/38).
