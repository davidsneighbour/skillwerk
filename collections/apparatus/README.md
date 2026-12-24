# AI skills for operating browsers and other technical machinery

Apparatus is a collection of practical, tool-driven skills for operating browsers, diagnostics, media utilities, and other reusable technical machinery.

* [Install](#install)
* [Update](#update)
* [Configuration](#configuration)
* [Skills](#skills)
* [Shared runtime](#shared-runtime)
* [The cabinet of @davidsneighbour's skills](#the-cabinet-of-davidsneighbours-skills)

## Install

Install the current Apparatus skill set with:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/apparatus/skills --yes
```

To install the collection as a Claude Code plugin instead, download `apparatus.tar.gz` from the latest `apparatus/v*` [release](https://github.com/davidsneighbour/skillwerk/releases), extract it, and add the extracted `apparatus` folder as a local marketplace:

```bash
claude plugin marketplace add /path/to/apparatus
claude plugin install apparatus@apparatus
```

The skills CLI installs the current state of the `main` branch. The plugin installs the released version.

## Update

Re-run the install command to refresh an existing install:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/apparatus/skills --yes
```

Use `--global` when the skills should be available outside the current project.

For a plugin installation, replace the extracted folder with the new release, then run:

```bash
claude plugin marketplace update apparatus
claude plugin update apparatus@apparatus
```

## Configuration

Set defaults for screenshots, such as the width, format, and output folder, in `.apparatus.toml` or in the `[apparatus]` table of `.skillwerk.toml`. See the [Apparatus options](https://skillwerk.dnbhub.xyz/apparatus/configuration/) and the [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md).

## Skills

* `web-screenshot` captures deterministic screenshots of web pages with a requested viewport, colour scheme, full-page or fixed-height behaviour, and output format.

## Shared runtime

A skill declares its executable requirements in `runtime.json`, but those dependencies are installed once per machine rather than into the consuming repository. Each skill bundles its own zero-dependency bootstrapper (for example `skills/web-screenshot/scripts/runtime.mjs`), which installs and reuses dependencies under a shared, skill-specific location such as:

```text
~/.local/share/apparatus/runtimes/<runtime-name>/
```

The bootstrapper itself uses only Node.js built-ins, so it needs no npm installation of its own. See a skill's own `README.md` for its exact runtime layout and root-override environment variable.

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
