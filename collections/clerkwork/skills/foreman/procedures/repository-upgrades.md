# Track one-time repository upgrades

Use this procedure for dated, one-time replacements of repository conventions. Foreman owns selection, tracking, and completion reporting; installed specialist skills own the changes. Read the [bundled catalogue](../upgrades/catalogue.md), then only the selected upgrade definitions. This procedure and its catalogue install with Foreman; they require no repository-root tooling.

Keep recurring package updates, routine fixes, general cleanup, and health checks in their established workflows. Do not add the Cloudflare CLI transition before a test repository has established its migration and verification steps. Do not run upgrades automatically during unrelated tasks or onboarding.

## Select the operation

| Request | Operation |
| --- | --- |
| `foreman upgrade` or `foreman upgrade check` | Inspect the catalogue, repository, and recorded state; report pending work without writing files. |
| `foreman upgrade next` | Attempt the earliest unresolved upgrade once, then stop. |
| `foreman upgrade through YYYYMMDD` | Attempt unresolved upgrades in date and sequence order through that published batch, inclusive. |

An upgrade execution request authorises the selected migration and its tracking changes, subject to the target repository's instructions. It does not authorise unrelated refactoring, tool installation, deployment, or publication. Follow the target's own review, commit, and delivery rules.

Before execution, identify the target project root, read its instructions, resolve any required handoff, and inspect the branch, working tree, and stashes. Preserve unrelated changes. Use the installed specialist's complete entry point and required resources. If the specialist is unavailable, report the missing skill and record the selected upgrade as blocked; do not install it or duplicate its implementation inside Foreman.

Reject malformed dates and dates absent from the catalogue before changing anything. A missing state file means not assessed; inspect the actual repository rather than assuming it needs every migration. Checking status must not create a state file or mark an upgrade complete.

## Repository-owned state

Use `.github/clerkwork.toml` by default. If repository instructions already identify a Clerkwork configuration file, use its equivalent `clerkwork.upgrades` section instead of creating a second authority. Preserve unrelated keys and comments. Report conflicting state files or an unsupported schema version before execution; do not silently merge or reset them.

The agent reads and updates this TOML state as part of the procedure. No separate runtime or automatic updater is implied. Use the available TOML parser to check syntax after writing; report an unavailable parser as a validation limitation.

```toml
[clerkwork.upgrades]
schema_version = 1
completed_through = "20261209"

[clerkwork.upgrades.records."20261209-01"]
name = "canonical-agent-instructions"
status = "applied"
completed_at = "2026-12-10T10:30:00+07:00"
evidence = "Unique instructions preserved; instruction links checked; no legacy project instruction files remain in scope."
```

This is an example, not a completion record to copy into a repository before assessment. `schema_version` describes the tracking format; `completed_through` describes upgrade coverage. Keep the completion date empty (`""`) until the first whole batch is resolved. Store date values as quoted strings. Use the actual completion time with a timezone offset, never the migration's historical date.

Each record is keyed by its immutable catalogue ID and has its catalogue `name` and one status:

| Status | Meaning | Resolves the upgrade? |
| --- | --- | --- |
| `applied` | Changes made and all completion checks passed. | Yes |
| `already-satisfied` | Completion checks passed before changes were needed. | Yes |
| `not-applicable` | The definition's applicability check excludes this repository. | Yes |
| `blocked` | Execution or verification could not finish. | No |
| `deferred` | The user explicitly postponed this upgrade. | No |

Resolved records require `completed_at` and concise `evidence` of the checks or inapplicability. Unresolved records require `last_attempt_at` and a `reason`, omit `completed_at`, and preserve useful progress or failure evidence. Do not record `applied` merely because files were edited. Lack of permission, missing tooling, and lack of evidence are blockers, not inapplicability.

Record only a selected execution attempt or an explicit deferral. Do not persist hypothetical outcomes during inspection. Write each outcome after its checks, then parse and inspect the updated state. Include tracking and the related changes in the same coherent commit when the target's policy permits it. If interrupted before recording, recover from the actual files on the next run.

## Execute gradually and resume safely

1. Match records to the published catalogue by ID and name. Check the status, required fields, timestamp format, and completion date. Report unknown IDs, malformed records, or a completion date unsupported by resolved records before writing state. If state comes from a newer catalogue, update the installed skill separately rather than downgrading the state.
2. Select unresolved or unrecorded entries within the requested range. Do not select recorded deferrals again unless the user explicitly asks to retry those entries; they continue to hold back the completion date. For `next`, report an earliest deferred entry and stop instead of silently moving past it. A blocked entry can be retried once per execution request.
3. Check each definition's applicability and dependencies against the current repository. Record inapplicability only when the definition permits it and the evidence supports it. For applicable entries, check whether the required final state already exists before editing.
4. If changes are needed, hand off to the responsible installed specialist within the migration's scope. Re-read affected files when resuming; preserve partial useful changes and avoid repeating completed edits. Never blindly replace files or delete unique instructions.
5. Perform the definition's completion checks and the target's relevant validation. A failed or unavailable required check leaves the upgrade blocked. Record the verified outcome immediately before moving to another entry.
6. Recompute `completed_through` from the full catalogue and resolved records: advance only through consecutive complete date batches from the beginning. Every entry in each included batch must resolve. Never jump past missing, blocked, or deferred entries, including entries earlier than the requested range. Later independent entries may complete and retain their records while this date stays behind.
7. For a range, continue independent entries after a blocker; block dependent entries with the prerequisite's ID. Stop when the selected range is exhausted, instructions require a decision, or continued work would affect unrelated changes. Report what remains without claiming the whole range is complete.

Retain resolved records across runs. They establish completion at the recorded time, not perpetual compliance. Do not silently repeat successful one-time migrations; report observed regressions separately, and reinspect only when requested or when evidence shows the recorded scope or applicability has changed.

## Catalogue maintenance

IDs use `YYYYMMDD-NN`, ordered by date and then a two-digit sequence. The date identifies the convention batch, not execution. Keep published IDs, names, and definitions immutable. Publish corrections as new migrations with later IDs and explicit dependencies where necessary. Do not append to an already published date batch or backdate later additions: existing completion dates must retain their meaning. `20261209` is the initial historical batch, deliberately before the introduction of tracking on 10 December 2026.

Each definition must identify applicability, the responsible skill, dependencies, scoped changes, and verifiable completion conditions. Admit only one-time convention replacements with a concrete migration and checks; a proposed tool change alone is not a migration definition.

Report the target repository, inspected catalogue batch, state location, per-entry outcome and evidence, completion date, unresolved blockers or deferrals, and the next useful command. Distinguish verified completion from proposed work, missing checks, and uncommitted changes.
