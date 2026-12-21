---
name: configurator
description: Inspect, install, configure, update, and repair development tools and libraries in the current project using tool-specific defaults and natural-language overrides. Use for configurator, Foreman requests to configure individual tools, or setting up Secretlint, its shared DNBHQ preset, ignore rules, npm scripts, Git hooks, and CI.
argument-hint: "<tool> [check|setup|update|repair|instructions]"
metadata:
  version: "1.0.0"
  state: "experimental"
---

## Shared vocabulary

Before applying this skill, read [the shared vocabulary](resources/vocabulary.md) and use its meanings for project, project root, skill, and collection.

## Select the operation

Read the [tool registry](references/registry.md). Load only the references for the requested tools; the registry is the single source of supported tools and aliases.

* Bare `configurator`, `help`, or `overview`: list supported tools and operations; make no changes.
* A tool name alone, `check`, or `audit`: inspect configuration and report findings without changes.
* `setup`, `install`, or "add the appropriate config": establish the selected tool using its defaults, adapted to the project and the request.
* `update`: update an existing setup within the project's dependency policy; ask before a major or incompatible migration.
* `repair`: correct supported configuration faults without unrelated upgrades.
* Natural-language changes such as "ignore generated fixtures" or "add CI integration": apply the named change, retaining existing behaviour outside its scope. If the tool is absent, disclose the required setup and obtain any missing installation approval.

Accept multiple named tools and process them separately in request order. Do not silently select additional tools. If a request names an unsupported tool, report the gap and offer to add a reference; do not invent a Skillwerk baseline. If the tool or requested action cannot be inferred, ask only for the missing choice.

## Common workflow

1. Identify the project root, relevant workspace, package manager, runtime and repository instructions. Check the working tree and preserve unrelated changes. Inspect package declarations, lockfiles, existing config (including alternate formats and inherited config), ignore files, scripts, hooks and CI only as applicable. Do not read unrelated credentials or excluded files.
2. Classify each tool as missing, partial, current, outdated, conflicting, invalid, not applicable or unknown, with evidence. A check stops after reporting findings and safe read-only checks using installed tools; do not install, initialise, format or run untrusted project code.
3. Read the selected reference and current authoritative documentation for the installed or intended version. Check prerequisites, supported config schema, package relationships and CLI flags. Do not guess when documentation or compatibility evidence is missing.
4. Resolve project-specific values, using the precedence below. Identify needed dependency changes, effective configuration and integrations. Make a focused plan; ask before destructive cleanup, security weakening, conflicting settings or uncertain scope. An explicit setup or installation request permits the named tool's required dependencies unless the project's instructions require separate consent. Otherwise ask before installing packages.
5. Merge or create the smallest valid config. Prefer an existing supported file and package manager rather than adding parallel configurations. Preserve comments where practical and keep intentional overrides. Integrate with existing quality gates, hooks and CI where requested or clearly required by the reference; don't introduce an unrelated hook manager, package manager, CI system or publishing workflow.
6. Validate using the actual locally installed tool, its documented read-only commands and a focused diff. Do not use a command that silently fetches an uninstalled package. Verify that scripts and integrations invoke the intended effective configuration. Separate tool execution errors from findings reported by a working tool. Check for duplicate rules, entries, hooks and dependencies.
7. Reinspect the resulting state against the same request. Repeating setup should produce no further changes when the requirements are already met. Never regenerate a lockfile, downgrade a dependency or rewrite equivalent configuration merely to force uniformity.

## Configuration precedence

Resolve settings from highest to lowest priority:

1. Mandatory project instructions and applicable security constraints.
2. Explicit user instructions for this invocation, consistent with those constraints.
3. Existing intentional project-specific settings.
4. The selected reference's preferred defaults, filling gaps rather than overriding deliberate project settings.
5. Supported upstream defaults where no local or bundled preference exists.

Treat current installed-version documentation as the authority for supported syntax and behaviour. For an upgrade, use the target version's documentation and migration guidance. Do not treat defaults as permission to weaken existing protections. A local override that conflicts with a required policy must be resolved explicitly.

## Boundaries

* Keep this skill self-contained. Do not require another skill to be installed.
* Managing a fleet of DNBHQ shared presets belongs to `dnbhq-configs`; this skill configures one or more explicitly selected tools, including their shared preset when applicable.
* Follow the project's existing quality-gate naming. Where absent, use `check` for aggregate read-only gates, `lint:<area>` for linting, `validate:<area>` for strict contracts and `audit:<area>` for risk assessments.
* Do not commit, push, publish, change credentials or apply unrelated configuration changes merely because setup was requested.

## Report

For each requested tool, report the initial state, applied or proposed changes, retained overrides, dependencies, integrations, validation results and any blocked or unresolved action. Distinguish checked, configured and verified. For an unchanged setup, report that no changes were needed. Do not print sensitive values.
