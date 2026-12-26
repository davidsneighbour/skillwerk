<!-- cspell:words Planable -->

# AI skills for software engineering workflows

![clerkwork and foreman](../../.github/assets/images/skillwerk/clerkwork.png)

Clerkwork is a collection of reusable AI skills reflecting Patrick's engineering knowledge: dependency maintenance, GitHub issue triage, project tracking, and repository upkeep. The goal is to keep the routine parts of maintaining a repository consistent and portable across projects and AI assistants.

> Clerkwork is the collection. Foreman is its interface. Skills describe jobs. Foreman procedures describe supporting workflows. Categories organise the collection.

* [AI skills for software engineering workflows](#ai-skills-for-software-engineering-workflows)
* [Install](#install)
* [Update](#update)
* [Onboard a repository](#onboard-a-repository)
* [One-time repository upgrades](#one-time-repository-upgrades)
* [Shared vocabulary](#shared-vocabulary)
* [Configuration](#configuration)
* [Skills](#skills)
* [Procedures](#procedures)
* [The cabinet of @davidsneighbour's skills](#the-cabinet-of-davidsneighbours-skills)

## Install

Install the current Clerkwork skill set with:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/clerkwork/skills --yes
```

To install the collection as a Claude Code plugin instead, download `clerkwork.tar.gz` from the latest `clerkwork/v*` [release](https://github.com/davidsneighbour/skillwerk/releases), extract it, and add the extracted `clerkwork` folder as a local marketplace:

```bash
claude plugin marketplace add /path/to/clerkwork
claude plugin install clerkwork@clerkwork
```

The skills CLI installs the current state of the `main` branch. The plugin installs the released version.

## Update

Re-run the install command to refresh an existing install:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/clerkwork/skills --yes
```

Use `--global` when the skills should be available outside the current project.

For a plugin installation, replace the extracted folder with the new release, then run:

```bash
claude plugin marketplace update clerkwork
claude plugin update clerkwork@clerkwork
```

## Onboard a repository

After installing, use `/foreman onboard check` to inspect repository readiness, or `/foreman onboard` to implement an agreed setup. Foreman checks existing instructions, skill storage, delivery rules, and task tracking before changing anything. It preserves existing work and reports unresolved choices.

Onboarding is a bundled [Foreman procedure](skills/foreman/procedures/onboarding.md). `agent-align` owns instruction alignment, while other specialist skills own their respective jobs. Install those skills separately if needed; Foreman alone can inspect readiness and report missing capabilities. Onboarding does not impose branches, symlinks, ignored task files, or automatic publication on every repository.

## One-time repository upgrades

Use `/foreman upgrade check` to inspect pending changes to established repository conventions, `/foreman upgrade next` to apply one upgrade, or `/foreman upgrade through 20261209` to process a dated range. A bare `/foreman upgrade` reports status without changes. These are agent procedures, rather than shell commands or a background service.

Foreman bundles the [upgrade procedure](skills/foreman/procedures/repository-upgrades.md) and its dated catalogue. Each repository keeps its outcomes and latest fully resolved batch in `.github/clerkwork.toml`, or in its existing Clerkwork configuration. Records distinguish applied changes, requirements already satisfied, inapplicable upgrades, blocked work, and deferrals. The completion date never skips unresolved work. State is maintained by the agent and committed with the corresponding changes under the target repository's delivery policy.

The first batch is `20261209`: migrate legacy `CLAUDE.md` instructions to canonical `AGENTS.md`, preserving useful unique guidance through `agent-instructions-audit`. The batch date identifies the convention change; completion records use the actual execution time. Foreman can inspect tracking independently, but needs the installed specialist to perform the migration. The Cloudflare CLI transition is not in the catalogue; it needs a test repository first.

This mechanism handles one-time replacements of repository conventions. Recurring dependency updates, general cleanup, and health checks remain separate workflows. It does not run automatically during unrelated tasks or onboarding.

## Shared vocabulary

All Clerkwork skills use [the shared vocabulary](resources/vocabulary.md), including skills invoked directly. Each installed skill includes a copy, so project and project root always refer to the repository that the current task concerns and its top-level directory. To update the vocabulary, edit the collection-level source and run `node scripts/sync-clerkwork-vocabulary.ts` from the Skillwerk repository root; collection validation checks that all bundled copies match.

## Configuration

Clerkwork has no configuration options at present. See the [Clerkwork options](https://skillwerk.dnbhub.xyz/clerkwork/configuration/) and the [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md).

## Skills

Use `/foreman overview` when you do not remember a skill name. Foreman lists the complete collection by category and can narrow it with requests such as `/foreman git`, `/foreman project`, or route concrete jobs such as `/foreman packages`.

Use `/foreman packages` for a complete npm maintenance run: compatible grouped updates, safe vulnerability fixes, validation, commit, push, CI verification, unresolved-finding issues, and dependency or versioning PR review. Use `/foreman packages check` for inspection only, or `/foreman packages latest` to include major upgrades. The complete run does not authorise forced fixes, alert dismissal, or merging or closing PRs.

Foreman also bundles [focused procedures](skills/foreman/SKILL.md#procedures): CI diagnosis and monitoring, merge conflict resolution, pull request feedback, repository delivery, pull request preparation for review, claim verification, and maintainability review. These are available with Foreman alone. Delivery follows the target repository's documented branch policy, including direct-to-main and branch-and-pull-request workflows; it does not impose one policy across projects.

Skill names are intentionally flat. Categories organise the collection without becoming part of the invocation name, so individual skills remain independently installable and portable.

### Agent management

* [`coadjutor`](skills/coadjutor/SKILL.md) finds skills across all eight Skillwerk collections. Use `/coadjutor accessibility` to compare matching skills and choose one, or `/coadjutor overview` to browse collections. Its bundled catalogue works without installing the other collections; execution requires the selected skill to be available.

* `mcp-setup` lists curated MCP servers, checks client configuration, and sets up a selected server. Use `/foreman mcp`, `/foreman mcp check`, or `/foreman mcp setup mdn`. The default catalogue contains MDN, Chrome DevTools, and shadcn. Planable and SE Ranking are available only through explicit named requests; their companion skills are optional.
* `agent-align` creates or repairs the repository agent entry-point setup.
* `agent-instructions-audit` audits and optimises agent instruction architecture and context cost.

### Repository maintenance

* [`configurator`](skills/configurator/SKILL.md) inspects, installs and adapts individual development tool configurations using bundled defaults and project overrides. Use `/configurator secretlint check`, `/configurator secretlint setup`, or `/foreman configurator secretlint`. Secretlint is the first supported tool.
* `cspell-inline` applies the narrowest supported CSpell in-document directive for file-local spelling exceptions, accepted words, disabled lines or sections, regex filtering, compound words, and per-file dictionaries.
* `janitor` simplifies code, tests, documentation, and configuration through evidence-backed removal and focused refactoring. Use `/foreman janitor` for scoped cleanup or `/foreman janitor check` for findings only.
* `dependency-maintenance` safely maintains npm dependencies in a single-package repository or npm monorepo, and reviews the GitHub security findings of the repository.
* `manage-node-version-policy` audits and updates Node.js and npm version declarations against actively supported releases.
* `osv-scan` scans dependencies for known vulnerabilities, auto-applies safe fixes, and files issues for the rest.

### Project management

* `scratchpad` saves cross-repository findings in local `scratch/` notes. Use "scratch this to markdownlint-config", `/scratchpad into markdownlint-config`, or `/foreman scratchpad into markdownlint-config`. Slash command availability depends on the agent client.

* `project-state-report` reports what changed in a repository since a given time, including GitHub PR and issue activity.
* `project-task-triage` syncs the local TODO.md scratch pad with GitHub Issues and regenerates the local PROJECT.md dashboard.
* `resume-interrupted-work` manages a project-root RESUME.md handoff file that blocks new work until interrupted work is resolved.

### Repository governance

* `accessibility-review` guides accessible frontend implementation and systematic WCAG 2.2 AA reviews, with automated checks, manual verification, and evidence-based reporting. Use `/foreman accessibility` or invoke the skill directly. Its reusable baseline is bundled inside the skill.
* `behaviour-spec` creates, reviews, and generates tests from behaviour specifications.
* `dnbhq-configs` audits repository configuration and coordinates shared configuration maintenance.
* `quality-gate-organisation` organises repository quality-check commands.

### Git and GitHub

* [`repo`](skills/repo/SKILL.md) inspects GitHub repository information, lists repositories by topics, and previews or explicitly applies topic changes. Use `/repo [info] [owner/repo|repo]`, `/repo topics`, or `/foreman repo`. Without a target it resolves the current local Git repository. See the bundled [topics taxonomy](skills/repo/references/topics.md) for optional administration groups and listing examples.

* `commit` writes Git commit messages that follow the Conventional Commits specification.
* `issues` inspects, selects, and works through project issues using Patrick's GitHub-first workflow, while preserving the same principles on other issue systems where practical.
* `labels` analyses issue text and selects or applies labels from Patrick's category:value label taxonomy.

### Customer communication

* `whatsapp` reads scoped customer communication through the dedicated WhatsApp Web browser app, extracts work context, and drafts replies. Use `/foreman whatsapp` or invoke it directly. Sending and other message changes require explicit user instruction.

## Procedures

Procedures live inside Foreman and are loaded only for the requested workflow. They install with Foreman and have no separate manifest entries or sibling-skill dependencies.

| Request | Outcome |
| --- | --- |
| `foreman onboard` | Inspect and implement the agreed repository workflow. |
| `foreman onboard check` | Report readiness and unresolved choices without changes. |
| `foreman upgrade` or `foreman upgrade check` | Report pending one-time upgrades and recorded outcomes without changes. |
| `foreman upgrade next` | Apply and verify one pending upgrade, then record its outcome. |
| `foreman upgrade through YYYYMMDD` | Process unresolved upgrades through the selected batch date. |
| `foreman ci` | Inspect CI for the target pull request or branch. |
| `foreman fix ci` | Diagnose and correct an actionable failure within the authorised scope. |
| `foreman watch ci` | Monitor checks for the current head commit and report their result. |
| `foreman conflicts` | Resolve the active integration operation while preserving intended behaviour. |
| `foreman pr comments` | Summarise outstanding review feedback with links and context. |
| `foreman deliver` | Follow the target repository's direct or pull request delivery policy. |
| `foreman new branch and pr` | Apply branch-and-pull-request delivery where the repository permits it. |
| `foreman pr tidy` | Prepare reviewer guidance and identify obstacles to review. |
| `foreman verify <claim>` | Check a falsifiable claim with reproducible evidence. |
| `foreman review maintainability` | Report supported structural findings in the requested change range. |

Repository instructions define branch, validation, and delivery policy. The user's request defines the authorised actions. Inspection, watching checks, and summarising comments do not imply permission to edit code or publish changes. Existing specialist workflows, such as `foreman packages`, retain their own operating modes.

The incoming sketches were consolidated rather than published as ten new skills. The two CI sketches became one procedure. Verification permits direct observation for absolute claims and baseline comparisons for improvement claims. Maintainability review uses evidence of maintenance cost rather than arbitrary file-size limits. The interactive review canvas was omitted because its required renderer, styles, and template were absent. Chat-derived preference extraction was omitted because transcript access, privacy, evidence quality, and ownership of generated guidance need a separate design.

## The cabinet of @davidsneighbour's skills

| Exhibit | Skill |
| :---: | :--- |
| [![Apparatus](../../.github/assets/images/skillwerk/apparatus-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/apparatus) | **[Apparatus](https://github.com/davidsneighbour/skillwerk/tree/main/collections/apparatus):** A collection of practical, tool-driven skills for operating browsers, diagnostics, media utilities, and other reusable technical machinery. |
| [![Clerkwork](../../.github/assets/images/skillwerk/clerkwork-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/clerkwork) | **[Clerkwork](https://github.com/davidsneighbour/skillwerk/tree/main/collections/clerkwork):** It's an engineers world. Start your engines, maintain, contrive, and put in the works. |
| [![Fettle](../../.github/assets/images/skillwerk/fettle-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/fettle) | **[Fettle](https://github.com/davidsneighbour/skillwerk/tree/main/collections/fettle):** A plugin-first engineering system for agent skills. |
| [![Gallimaufry](../../.github/assets/images/skillwerk/gallimaufry-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gallimaufry) | **[Gallimaufry](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gallimaufry):** A miscellaneous collection of small AI skills and odd useful workflows. |
| [![Gazetteer](../../.github/assets/images/skillwerk/gazetteer-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gazetteer) | **[Gazetteer](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gazetteer):** Place-aware patterns for geographic content, local context, and location-rich publishing. |
| [![Idiolect](../../.github/assets/images/skillwerk/idiolect-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/idiolect) | **[Idiolect](https://github.com/davidsneighbour/skillwerk/tree/main/collections/idiolect):** Finding your own language in skill outputs. |
| [![Patternbook](../../.github/assets/images/skillwerk/patternbook-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/patternbook) | **[Patternbook](https://github.com/davidsneighbour/skillwerk/tree/main/collections/patternbook):** Patterns for better digital work. |
| [![Posthaste](../../.github/assets/images/skillwerk/posthaste-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste) | **[Posthaste](https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste):** A collection of skills to post to social media of all kinds. |
