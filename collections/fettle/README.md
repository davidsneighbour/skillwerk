# Fettle

Fettle is a plugin-first engineering system for agent skills. It captures lightweight execution evidence, produces deduplicated findings, and supports five portable workflows: Inspector, Observer, Engineer, Prover, and Steward.

## Requirements

* Node.js 25 or later
* npm
* Claude Code 2.1.261 or later for native hook integration
* Codex CLI 0.157.0 or later for plugin discovery

## Set-up

```sh
npm install
npm run check
```

The repository root is both a Claude Code plugin and a Codex plugin. Claude Code discovers `hooks/hooks.json` and the skills automatically. Codex discovers the five skills; because Codex 0.157.0 does not register lifecycle hooks from `plugin.json`, use the explicit adapter documented in [Host integration](plugin/README.md).

## Commands

```sh
npm run fettle -- inspect [collection-or-skill | --all]
npm run fettle -- record < finding.json
npm run fettle -- observe [--since 7d]
npm run fettle -- engineer <finding-id> [--store < proposal.json | --write-fixture]
npm run fettle -- prove [<collection>/<skill> | collection-path | --all]
npm run fettle -- verdict <scenario-id> <case-id> pass|fail --note <text> [--model <name>]
npm run fettle -- steward [--all]
npm run fettle -- finding list [--status open|resolved]
npm run fettle -- finding show <finding-id>
npm run fettle -- finding resolve|reopen|delete <finding-id> --reason <text> [--ref <commit-or-issue>]
npm run fettle -- capture <host> <event-name>
```

Commands write generated data below `reports/`, which Git ignores.

### Inspection

`inspect` runs the static checks FTL11 to FTL17 (see [detection rules](resources/detection-rules.md)), stores each problem as a finding, and exits with status 1 when a skill has an error. Warnings do not make a skill invalid. The report lists every skill with its problems, line count, and estimated token count.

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

### Scenarios

`prove` checks the structure of each selected skill and runs the scenarios for it from `scenarios/<collection>/<skill>/*.json` (see the [scenario schema](schemas/scenario.schema.json)). A scenario has two separate parts:

* Deterministic assertions, which `prove` runs: `contains` and `not-contains` (a pattern in a skill file), `exists`, `frontmatter` (a pattern in a frontmatter value such as `description` or `metadata.version`), `inspection` (validity and forbidden static rules), and `detect` (the rules that a recorded NDJSON event file must or must not produce).
* Variable cases: a prompt, its context, and the expected behaviour. Fettle does not run them. An agent runs a case and records one verdict per run with `verdict`. The report shows the number of runs and passes for each case; one run is not proof of general behaviour.

`prove` exits with status 1 when a skill is structurally invalid or a deterministic assertion fails. Scenarios with `"status": "draft"` are listed but not run. `covers` names what a scenario tests: `instruction-conflict`, `tool-choice`, `error-handling`, `escalation`, or `regression`.

### Collection health

`steward` runs the collection rules FTL21 to FTL25 over every configured collection, Fettle included, and stores each problem as a finding. Its report counts skills, open findings of all personas, and problems by rule for each collection.

### Finding lifecycle

A finding is `open` or `resolved`. A detection that matches an open finding by fingerprint updates that finding and keeps its ID. Resolve a finding when a verified change fixes it, and give the change as `--ref`. When `observe` later finds evidence that is newer than the resolution, it reopens the finding as an FTL07 regression with the same ID, keeps the first rule in `originalRule`, and records the change in `history`. `delete` removes a finding; its ID is not used again.

Every lifecycle action needs a reason. Resolving or deleting a finding changes only Fettle's records, never a skill. Observation never grants permission to edit a skill or publish an issue.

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
| `github.publication` | `propose` | Issue publication mode. |

`automaticSkillModification` must be `false`. Fettle refuses to run with any other value.

## Documentation

* [Host integration](plugin/README.md)
* [Detection rules](resources/detection-rules.md)
* [Governance and privacy](resources/governance.md)
* [Event schema](schemas/event.schema.json)
* [Finding schema](schemas/finding.schema.json)
* [Report schema](schemas/report.schema.json)
* [Scenario schema](schemas/scenario.schema.json)
* [Proposal schema](schemas/proposal.schema.json)

The original concept plan and its open work are tracked in [#38](https://github.com/davidsneighbour/skillwerk/issues/38).
