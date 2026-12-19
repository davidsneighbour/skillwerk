# Detection rules

Every detector identifies its required evidence. Missing host evidence produces no causal claim.

## Runtime rules

* `FTL01` — repeated tool failure. Requires at least the configured number of failed events with the same operation and normalised error. Codex sends tool output to hooks without an exit code, so `observe --transcripts` reads failed commands from the Codex session files (`CommandExecution` items with status `failed` or a non-zero exit code, only `.jsonl` files below `~/.codex/sessions` or `$CODEX_HOME/sessions`). It marks the matching hook event as a failure and adds an event for a failed command without one.
* `FTL02` — instruction conflict. Requires an event tagged `instruction-conflict:`. Capture adds the tag (as a heuristic) when a tool error says that a hook, policy, rule, or permission blocked or denied the call. Claude Code sends no tool event for a call that its own permission system blocks, so most conflicts need a contextual review that adds the tag with `fettle tag`.
* `FTL03` — missing prerequisite. Requires a failed event classified as a missing tool, permission, file, or environment setting.
* `FTL04` — repeated user correction. Requires at least `detection.repetitionThreshold` prompt events tagged `user-correction:` with the same correction pattern for the same skill. Capture tags prompts that start with or contain correction phrases such as "stop", "don't", "that's wrong", "not what I asked", "I said", or "undo" (a heuristic). Correlation attributes the prompt to the most recent skill invocation of its execution.
* `FTL05` — skill invocation failure. Requires an event tagged `skill-invocation:`. Capture tags a failed `Skill` tool call. Claude Code rejects an unknown skill before any tool hook runs, so `observe --transcripts` reads `Unknown skill` errors from the session transcripts (only `.jsonl` files below Claude Code's `projects` directory, at most 50 MB each). A skipped skill cannot be detected from host events.
* `FTL06` — unnecessary interaction. Requires at least `detection.repetitionThreshold` events tagged `unnecessary-interaction:`. Correlation tags `AskUserQuestion` calls that ask the same question again in one execution (a heuristic). Whether the answer was already in permitted context needs a contextual review.
* `FTL07` — regression. Requires a resolved finding and new matching evidence that is newer than the resolution, or an event tagged `regression:`. A regression reopens the original finding with its ID.
* `FTL08` — excessive overhead. Requires measured tool-call or duration data above a configured threshold.

### Evidence sources

Tags and outcomes come from five sources. Host fields and annotations count as explicit evidence; a finding built only on heuristic tags has causality `hypothesis`.

* Host fields: tags in the hook payload.
* Capture heuristics: rules applied to one hook payload when it is stored.
* Correlation: rules applied to all events of an execution during `observe`, including skill attribution (`skillAttributed`).
* Transcripts: with `observe --transcripts`, unknown-skill errors from Claude Code transcripts and failed commands from Codex session files. Stored events are not changed.
* Annotations: `fettle tag <event-id> <tag> --reason <text>` after a contextual review. Annotations expire with the raw events.

`observe` notes each rule whose evidence the analysed events do not contain.

## Static rules

`fettle inspect` runs the deterministic checks and stores each problem as a finding with source `inspector`, causality `established`, and the file location as evidence. An error makes the skill invalid; a warning does not. When a later inspection of the same skill no longer finds a problem, Fettle resolves the finding.

* `FTL11` — invalid frontmatter (error). Missing frontmatter, a name that is not lower-case hyphen-case, longer than 64 characters, or different from the skill directory, a missing or too long description, a legacy `id`, `type`, or `title` field, or an unknown `metadata.state`. Mirrors `skills/fettle/schemas/skill-frontmatter.schema.json`.
* `FTL12` — missing or invalid skill version (error). `metadata.version` is missing, is not Semantic Versioning, or is not quoted.
* `FTL13` — dead reference (error). A relative Markdown link points to a missing file, or to a heading anchor that the target does not have. Links in code blocks and code spans are examples and are not checked.
* `FTL14` — reference outside the skill (warning). A link or script path leaves the skill directory. Plugin installations can follow it; a skill-only installation, such as the `skills` CLI, cannot. A plugin-only collection, which has `.claude-plugin/plugin.json` and no `skills.sh.json`, is always installed whole, so FTL14 reports only references that leave the collection.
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
