# Detection rules

Every detector identifies its required evidence. Missing host evidence produces no causal claim.

## Runtime rules

* `FTL01` — repeated tool failure. Requires at least the configured number of failed events with the same operation and normalised error.
* `FTL02` — instruction conflict. Requires an event explicitly tagged with both the action and the conflicting instruction reference.
* `FTL03` — missing prerequisite. Requires a failed event classified as a missing tool, permission, file, or environment setting.
* `FTL04` — repeated user correction. Requires repeated prompt events explicitly tagged as corrections for the same skill and behaviour.
* `FTL05` — skill invocation failure. Requires an expected skill and evidence that it was skipped, unavailable, or invoked incorrectly.
* `FTL06` — unnecessary interaction. Requires repeated requests for a fact already identified in permitted context.
* `FTL07` — regression. Requires a resolved finding and new matching evidence that is newer than the resolution, or an event tagged `regression:`. A regression reopens the original finding with its ID.
* `FTL08` — excessive overhead. Requires measured tool-call or duration data above a configured threshold.

## Static rules

`fettle inspect` runs the deterministic checks and stores each problem as a finding with source `inspector`, causality `established`, and the file location as evidence. An error makes the skill invalid; a warning does not. When a later inspection of the same skill no longer finds a problem, Fettle resolves the finding.

* `FTL11` — invalid frontmatter (error). Missing frontmatter, a name that is not lower-case hyphen-case, longer than 64 characters, or different from the skill directory, a missing or too long description, a legacy `id`, `type`, or `title` field, or an unknown `metadata.state`. Mirrors `skills/fettle/schemas/skill-frontmatter.schema.json`.
* `FTL12` — missing or invalid skill version (error). `metadata.version` is missing, is not Semantic Versioning, or is not quoted.
* `FTL13` — dead reference (error). A relative Markdown link points to a missing file, or to a heading anchor that the target does not have. Links in code blocks and code spans are examples and are not checked.
* `FTL14` — reference outside the skill (warning). A link or script path leaves the skill directory. Plugin installations can follow it; a skill-only installation, such as the `skills` CLI, cannot.
* `FTL15` — missing referenced script (warning). A command such as `node scripts/x.ts` names a script that exists neither in the skill nor at the collection root.
* `FTL16` — excessive skill context (warning). `SKILL.md` is longer than `inspection.maximumLines` or its estimated size (characters divided by four) is above `inspection.maximumEstimatedTokens`.
* `FTL17` — unfinished placeholder (error). `SKILL.md` contains `[TODO]` or `[TODO: …]`.

Some problems need judgement, not pattern matching. The `fettle-inspect` skill reviews them and stores each result with `fettle record` (source `review`, causality `hypothesis` unless the evidence establishes the cause):

* `FTL18` — unclear or conflicting instructions. Two steps require incompatible actions, or a step cannot be followed without guessing.
* `FTL19` — authority hierarchy conflict. The skill tells the agent to override a dogma or rule, or to resolve a conflict silently, against `dogma > rule > instruction`.

## Collection rules

`fettle steward` audits all configured collections, Fettle included, and stores each problem as a finding with source `steward`. It resolves its findings when a later audit no longer finds them. The owner of a finding is the collection in its `affectedSkill`.

* `FTL21` — duplicate skill name (error). Two skills in the configured collections use the same `name`.
* `FTL22` — cross-collection dependency. A runtime import or sourced script that resolves into a sibling collection is an error, because collections must install on their own. A Markdown link into a sibling collection, or a `collections/<other>/` repository path, is a warning.
* `FTL23` — overlapping skill responsibility (warning, hypothesis). Two descriptions share at least `detection.overlapThreshold` of their content words (Jaccard similarity). Compare the instructions before recommending consolidation.
* `FTL24` — orphan resource (warning). A file in a skill's `references/`, `resources/`, `assets/`, `examples/`, `templates/`, `instructions/`, or `rules/` directory is not named by any other file of the skill. Test files are not counted.
* `FTL25` — unregistered or obsolete skill. A skill that `skills.sh.json` or the Claude marketplace does not list is an error. A description that marks the skill as deprecated, obsolete, or superseded, and a skill directory without `SKILL.md`, are warnings.

## Evidence and causality

One failure is an observation, not a defective skill. Findings say `hypothesis` when evidence supports correlation but not causation.
