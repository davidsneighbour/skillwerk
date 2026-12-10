# Canonical agent instructions

* ID: `20261209-01`
* Name: `canonical-agent-instructions`
* Batch: `20261209`
* Responsible skill: `agent-instructions-audit`, optimise mode
* Dependencies: none

## Applicability

This upgrade replaces repository-owned legacy Claude instruction entry points with canonical `AGENTS.md` instructions. Its batch date identifies the historical convention; it does not claim that a repository was upgraded on that date.

Inspect first-party instruction files at the project root and in nested instruction scopes, including `CLAUDE.md`, `.claude/CLAUDE.md`, and `CLAUDE.local.md`, subject to the repository's protected paths. Include existing `AGENTS.md` files and discoverable instruction pointers when assessing each affected scope. Exclude dependencies, vendored code, generated output, installed skill copies, other repositories, and protected paths. Do not follow symlinks outside the target repository. Do not inspect personal or secret local instructions without authorisation.

* If no repository agent instructions exist, record `not-applicable` with evidence. This upgrade does not introduce agent instructions into a repository that has none.
* If canonical instructions exist and all completion checks already pass, record `already-satisfied`.
* If legacy instructions exist, migrate them even when `AGENTS.md` is missing; the specialist may create it to preserve their useful content.
* If canonical-only instructions are incomplete, repair the migration-related gaps within scope or record a blocker. Do not use the absence of `CLAUDE.md` alone as proof of completion.

If applicable instruction files are protected or unreadable, or repository policy still requires a legacy adapter, report the conflict and leave the upgrade blocked. Do not declare inapplicability merely because migration is not currently allowed.

## Changes

Read the installed `agent-instructions-audit` entry point and its required resources. An explicit execution request for this upgrade authorises its instruction migration in optimise mode, subject to target repository rules. Inspection mode never authorises edits.

Let the specialist classify and preserve useful unique content, consolidate duplicate instructions, place canonical guidance in the appropriate scopes, repair affected pointers, and remove obsolete repository Claude entry points only after preservation is verified. Limit optimisation to what is needed for this migration. Keep unrelated instruction rewrites and new skill extraction outside the upgrade; unresolved preservation choices are blockers.

Preserve scope: nested guidance must not become universal merely because it moves. Do not replace legacy files with thin adapters or symlinks. Do not delete the whole `.claude` directory, Claude settings, integrations, or skills as part of removing instruction files. If a legacy instruction file is itself a symlink, preserve its repository-relevant instructions and remove only the link after verification; never edit or delete an external target.

## Completion checks

Record `applied` or `already-satisfied` only when all applicable checks pass:

1. Each meaningful legacy instruction has been accounted for as preserved, duplicate, or obsolete, with evidence for removing obsolete content. Useful unique guidance exists in canonical instruction files or their discoverable references.
2. Each affected instruction scope has a canonical `AGENTS.md` entry point or remains correctly served by a parent entry point. Preserved local guidance retains its scope, required instruction frontmatter is valid, and reference triggers remain discoverable.
3. No repository-owned legacy Claude instruction entry point remains in the inspected first-party scopes. Protected candidate instruction files, or candidates that have not been inspected, are reported as blockers, rather than silently excluded to claim completion.
4. Active repository instruction pointers resolve to the canonical files. Historical prose and unrelated mentions of Claude do not need replacement.
5. Relevant target-repository instruction, Markdown, and link checks pass. Inspect the final diff to confirm preservation and scope, including existing user changes. Record the inspected scope, preservation evidence, and checks in the outcome.

If execution stops after a partial move, record `blocked` with the remaining files or failed checks. On retry, compare current canonical and legacy files before continuing; do not reintroduce removed boilerplate or discard already preserved guidance.
