# Gallimaufry

![Gallimaufry](../../.github/assets/images/skillwerk/gallimaufry.png)

## A miscellaneous collection of useful AI skills

Gallimaufry is a collection of reusable AI skills for miscellaneous AI asset
maintenance and small specialised workflows: useful things that do not belong
cleanly in Apparatus, Clerkwork, Gazetteer, Idiolect, Patternbook, or Posthaste.

* [A miscellaneous collection of useful AI skills](#a-miscellaneous-collection-of-useful-ai-skills)
* [Install](#install)
* [Update](#update)
* [Configuration](#configuration)
* [Skills](#skills)
* [The cabinet of @davidsneighbour's skills](#the-cabinet-of-davidsneighbours-skills)

## Install

Install the current Gallimaufry skill set with:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/gallimaufry/skills --yes
```

To install the collection as a Claude Code plugin instead, download `gallimaufry.tar.gz` from the latest `gallimaufry/v*` [release](https://github.com/davidsneighbour/skillwerk/releases), extract it, and add the extracted `gallimaufry` folder as a local marketplace:

```bash
claude plugin marketplace add /path/to/gallimaufry
claude plugin install gallimaufry@gallimaufry
```

The skills CLI installs the current state of the `main` branch. The plugin installs the released version.

## Update

Re-run the install command to refresh an existing install:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/gallimaufry/skills --yes
```

Use `--global` when the skills should be available outside the current project.

For a plugin installation, replace the extracted folder with the new release, then run:

```bash
claude plugin marketplace update gallimaufry
claude plugin update gallimaufry@gallimaufry
```

## Configuration

Set defaults for the `baseline-modernise` scanner, such as the target and the source folders, in `.gallimaufry.toml` or in the `[gallimaufry]` table of `.skillwerk.toml`. See the [Gallimaufry options](https://skillwerk.dnbhub.xyz/gallimaufry/configuration/) and the [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md).

## Skills

* [gallimaufry](skills/gallimaufry/SKILL.md) routes requests to the matching collection skill.
* [explain](skills/explain/SKILL.md) explains topics, code, documents, and errors for a stated age, knowledge level, or audience.

* [baseline-modernise](skills/baseline-modernise/SKILL.md) scans frontend source for modernisation candidates, records Baseline data provenance, and supports separate manual runtime verification.

* [astro](skills/astro/SKILL.md) builds and reviews Astro components and architecture, and guides parity-first website migrations. It loads task-specific references and supports optional delegation for independent work.

* [bias-check](skills/bias-check/SKILL.md) finds cognitive biases in a text or at a URL, quotes the biased passages, names and explains each bias, and offers an unbiased version where one is possible.

* `distil` extracts the useful core from social-media, promotional, and other rhetorically presented material, puts it into context, and turns what survives into a reusable framework or prompt where justified. A quick mode gives a critical extraction; a deep mode interrogates the source and keeps faithful capture, critical scrutiny, and reusable knowledge separate.
* `dnb-reference` adds or updates strict references frontmatter on AI asset
  files from supplied HTTP or HTTPS URLs.
* `scqa-rewrite` rewrites emails and messages using Situation, Complication, Question, and Answer while preserving the original meaning and tone.

## The cabinet of @davidsneighbour's skills

| Exhibit | Skill |
| :---: | :--- |
| [![Apparatus](../../.github/assets/images/skillwerk/apparatus-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/apparatus) | **[Apparatus:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/apparatus)** A collection of practical, tool-driven skills for operating browsers, diagnostics, media utilities, and other reusable technical machinery. |
| [![Clerkwork](../../.github/assets/images/skillwerk/clerkwork-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/clerkwork) | **[Clerkwork:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/clerkwork)** It's an engineers world. Start your engines, maintain, contrive, and put in the works. |
| [![Fettle](../../.github/assets/images/skillwerk/fettle-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/fettle) | **[Fettle:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/fettle)** A plugin-first engineering system for agent skills. |
| [![Gallimaufry](../../.github/assets/images/skillwerk/gallimaufry-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gallimaufry) | **[Gallimaufry:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gallimaufry)** A miscellaneous collection of small AI skills and odd useful workflows. |
| [![Gazetteer](../../.github/assets/images/skillwerk/gazetteer-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gazetteer) | **[Gazetteer:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/gazetteer)** Place-aware patterns for geographic content, local context, and location-rich publishing. |
| [![Idiolect](../../.github/assets/images/skillwerk/idiolect-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/idiolect) | **[Idiolect:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/idiolect)** Finding your own language in skill outputs. |
| [![Patternbook](../../.github/assets/images/skillwerk/patternbook-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/patternbook) | **[Patternbook:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/patternbook)** Patterns for better digital work. |
| [![Posthaste](../../.github/assets/images/skillwerk/posthaste-thumb.png)](https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste) | **[Posthaste:](https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste)** A collection of skills to post to social media of all kinds. |
