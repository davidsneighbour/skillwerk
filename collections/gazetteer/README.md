# AI skills for search visibility and content discovery

Gazetteer is a collection of reusable AI skills for search visibility and content discovery: technical SEO, local SEO, content optimisation, metadata, structured data, entities, locations, service areas, internal linking, crawlability, indexing, and search-result presentation. Describe it. Place it. Make it findable.

* [Install](#install)
* [Update](#update)
* [Configuration](#configuration)
* [Skills](#skills)
* [The cabinet of @davidsneighbour's skills](#the-cabinet-of-davidsneighbours-skills)

## Install

Install the current Gazetteer skill set with:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/gazetteer/skills --yes
```

To install the collection as a Claude Code plugin instead, download `gazetteer.tar.gz` from the latest `gazetteer/v*` [release](https://github.com/davidsneighbour/skillwerk/releases), extract it, and add the extracted `gazetteer` folder as a local marketplace:

```bash
claude plugin marketplace add /path/to/gazetteer
claude plugin install gazetteer@gazetteer
```

The skills CLI installs the current state of the `main` branch. The plugin installs the released version.

## Update

Re-run the install command to refresh an existing install:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/gazetteer/skills --yes
```

Use `--global` when the skills should be available outside the current project.

For a plugin installation, replace the extracted folder with the new release, then run:

```bash
claude plugin marketplace update gazetteer
claude plugin update gazetteer@gazetteer
```

## Configuration

Set the location of blog posts and the limits of Mastodon posts in `.gazetteer.toml` or in the `[gazetteer]` table of `.skillwerk.toml`. See the [Gazetteer options](https://skillwerk.dnbhub.xyz/gazetteer/configuration/) and the [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md).

## Skills

* [gazetteer](skills/gazetteer/SKILL.md) routes requests to the matching skill.
* [gazetteer-audit](skills/gazetteer-audit/SKILL.md): Website audits covering launch readiness, technical SEO, accessibility, security, privacy, and resilience.
* [gazetteer-lighthouse-audit](skills/gazetteer-lighthouse-audit/SKILL.md): Reproducible Lighthouse measurements for a live HTTP or HTTPS URL.
* [gazetteer-llm-visibility](skills/gazetteer-llm-visibility/SKILL.md): Readable website content, Markdown alternatives, and measured AI discovery experiments.
* [gazetteer-structured-data](skills/gazetteer-structured-data/SKILL.md): Discover Schema.org opportunities in content and implement accurate JSON-LD, including common and domain-specific entity types.
* [blog-draft-meta-matter](skills/blog-draft-meta-matter/SKILL.md): Title, slug, description, and summary options before saving a blog draft.
* [blog-draft-materialise](skills/blog-draft-materialise/SKILL.md): Create or move a draft with selected metadata using repository publishing configuration.
* [markdown-formatting](skills/markdown-formatting/SKILL.md): Choose the Markdown flavour and follow the target renderer and project style.
* [gazetteer-voice](skills/gazetteer-voice/SKILL.md): Edit or review prose in Patrick's voice while preserving meaning and evidence.
* [interface-design](skills/interface-design/SKILL.md): Product interface direction, hierarchy, tokens, states, and design reviews.
* [interface-engineering](skills/interface-engineering/SKILL.md): Focused UI implementation and polish for typography, surfaces, motion, and performance.
* [post-into-void](skills/post-into-void/SKILL.md): Draft a Mastodon post from explicitly supplied text; publish only after confirmation.
* [post-session-into-void](skills/post-session-into-void/SKILL.md): Draft a Mastodon post from the current session; publish only after confirmation.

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
