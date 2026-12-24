# Patternbook

![Patternbook](../../.github/assets/images/skillwerk/patternbook.png)

## Patterns for better digital work

Patternbook is a collection of reusable AI skills for digital design and presentation: design systems, branding, typography, colour, composition, interface patterns, responsive design, usability, accessibility, visual audits, consistency checks, and design recommendations. The goal is to keep design judgement consistent and portable across projects and AI assistants.

* [Patterns for better digital work](#patterns-for-better-digital-work)
* [Install](#install)
* [Update](#update)
* [Configuration](#configuration)
* [Skills](#skills)
* [The cabinet of @davidsneighbour's skills](#the-cabinet-of-davidsneighbours-skills)

## Install

Install the current Patternbook skill set with:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/patternbook/skills --yes
```

To install the collection as a Claude Code plugin instead, download `patternbook.tar.gz` from the latest `patternbook/v*` [release](https://github.com/davidsneighbour/skillwerk/releases), extract it, and add the extracted `patternbook` folder as a local marketplace:

```bash
claude plugin marketplace add /path/to/patternbook
claude plugin install patternbook@patternbook
```

The skills CLI installs the current state of the `main` branch. The plugin installs the released version.

## Update

Re-run the install command to refresh an existing install:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/patternbook/skills --yes
```

Use `--global` when the skills should be available outside the current project.

For a plugin installation, replace the extracted folder with the new release, then run:

```bash
claude plugin marketplace update patternbook
claude plugin update patternbook@patternbook
```

## Configuration

Patternbook has no configuration options at present. See the [Patternbook options](https://skillwerk.dnbhub.xyz/patternbook/configuration/) and the [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md).

## Skills

* `design-md-audit` audits and migrates existing DESIGN.md documents against the current official specification, using project evidence and the official linter.
* `patternbook` is a placeholder entry point. No operating instructions are defined yet.
* `stylesheet` applies Patternbook authoring rules (`CSS###`) whenever an agent writes, edits, or reviews CSS, SCSS, PostCSS, Tailwind classes, or inline styles.
* `visual-design` applies Patternbook visual design rules (`DSG###`) to colour, contrast, spacing, alignment, typography, borders, shadows, and depth when an agent designs, implements, or reviews interfaces.
* `accessible-design` applies Patternbook accessibility rules (`A11Y###`) to text contrast, non-text contrast of controls and states, disabled controls, and native `disabled` versus `aria-disabled`. Its rules take precedence over `DSG###` and `CSS###` rules.

### Rules

Skills can keep rules in a `rules/` directory, one rule per file, named `<id>-<slug>.md`. Each skill uses its own ID prefix, such as `CSS` or `DSG`, followed by a three-digit number. IDs are stable: do not renumber or reuse them, and deprecate rules instead of deleting them.

Each rule file has frontmatter with `id`, `title`, and `applies-when`. The sections Rule and Sources are required; Why, Do, Don't, Check, and Exceptions are optional. The owning `SKILL.md` lists every rule in a rule index, so the agent opens only the rules that match the current change. Agents report findings and applied rules by rule ID, for example `DSG020: Body copy computes to 14px.` See [`skills/stylesheet/`](skills/stylesheet/) and [`skills/visual-design/`](skills/visual-design/).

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
