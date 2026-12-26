# AI-assisted social publishing, posthaste

![Posthaste](../../.github/assets/images/skillwerk/posthaste.png)

Posthaste is a collection of reusable AI skills for drafting, adapting, reviewing, and publishing social media content. Let's keep social publishing workflows focused, portable, and easy to use across projects and AI assistants.

* [AI-assisted social publishing, posthaste](#ai-assisted-social-publishing-posthaste)
* [Install](#install)
* [Update](#update)
* [Configuration](#configuration)
* [Readiness](#readiness)
* [Networks](#networks)
  * [Crosspost networks](#crosspost-networks)
  * [X/Twitter manual posting](#xtwitter-manual-posting)
  * [Token-authenticated networks](#token-authenticated-networks)
* [Skills](#skills)
* [The cabinet of @davidsneighbour's skills](#the-cabinet-of-davidsneighbours-skills)

## Install

Install the current Posthaste skill set with:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste/skills --yes
```

Install the full skill set together. The skills are intentionally
interconnected: posting, configuration, voice checks, hashtag retrieval, and
network token helpers depend on each other for the complete workflow. In
particular, the scripts of `prepare-link` and `refresh-token` import shared
configuration code from `posthaste-config`, so it must be installed in the same
skills directory. Without it, those scripts stop with `ERR_MODULE_NOT_FOUND`,
and the doctor reports the missing skill.

To install the collection as a Claude Code plugin instead, download `posthaste.tar.gz` from the latest `posthaste/v*` [release](https://github.com/davidsneighbour/skillwerk/releases), extract it, and add the extracted `posthaste` folder as a local marketplace:

```bash
claude plugin marketplace add /path/to/posthaste
claude plugin install posthaste@posthaste
```

The skills CLI installs the current state of the `main` branch. The plugin installs the released version.

## Update

Re-run the install command to refresh an existing install:

```bash
npx skills add https://github.com/davidsneighbour/skillwerk/tree/main/collections/posthaste/skills --yes
```

Use `--global` when the skills should be available outside the current project.

For a plugin installation, replace the extracted folder with the new release, then run:

```bash
claude plugin marketplace update posthaste
claude plugin update posthaste@posthaste
```

## Configuration

Posthaste works per project. Every project that publishes, checks credentials, or stores tokens needs a local configuration, `.posthaste.toml` or the `[posthaste]` table of `.skillwerk.toml`, that sets `[credentials].use_global`: `true` loads the global `~/.env` under the project credentials, `false` uses only the project's own `.env` (for example for test accounts), which Git must ignore. `posthaste-config init project` asks this question once. Without project setup, `/posthaste info` reports the project and every network as not configured, and publishing stops.

The [Posthaste options](https://skillwerk.dnbhub.xyz/posthaste/configuration/) list every setting with its values and default. The [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md) describes the rules for all collections. Posthaste reads these files, and each file overrides the files above it:

| path | notes |
| --- | --- |
| ~/.config/skillwerk/config.toml | global, table `[posthaste]` |
| ~/.config/posthaste/config.toml | global |
| .skillwerk.toml | project, table `[posthaste]` |
| .posthaste.toml | project |

An explicitly supplied config file overrides project settings, environment-specific overrides such as `CROSSPOST_DOTENV` override the files, and explicit command, argument, or user-request values from the chat override all configuration. To add an explicitly supplied config file, pass it with `--config <path>` to any script that loads the configuration; the file must exist. `post-crosspost.ts` passes it on to the direct posting scripts and the Tumblr token refresh that it starts. Unknown settings are errors.

The commands in this README run from the `collections/posthaste/` folder of a Skillwerk checkout. In an installation, replace `skills/` with the directory that holds the installed skills.

Run `node skills/prepare-link/resources/post-crosspost.ts --info` (with `--config <path>` for an explicit file) to see which files were found, the effective values, and where each value came from. The output shows environment variable names, never their values.

Run `node skills/prepare-link/resources/doctor.ts` (or `/posthaste doctor`) to check that the system and the project meet the requirements: Node.js, npx, Git, OpenSSL, the `smol-toml` and `sharp` packages, the `posthaste-config` skill, the project setup, dotenv file modes, the `.posthaste/` workspace and its permissions, Git ignore rules for `.env` and `.posthaste/`, and every network's tokens. It changes nothing and never prints credential values.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 320
---
flowchart TD
  defaults("Skill-owned defaults")
  global("Global config<br/>~/.config/skillwerk/config.toml,<br/>then ~/.config/posthaste/config.toml")
  project("Project config<br/>.skillwerk.toml,<br/>then .posthaste.toml")
  explicitFile("Explicit config file<br/>when provided")
  environment("Environment layer<br/>process variables, dotenv values,<br/>CROSSPOST_DOTENV")
  request("Explicit runtime request<br/>CLI flags, command arguments,<br/>chat instructions")
  effective("Effective Posthaste settings")

  defaults --> global --> project --> explicitFile --> environment --> request --> effective
```

Example:

```toml
version = 1

[posting]
default_networks = [
  "mastodon",
  "bluesky",
  "linkedin",
]

[[posting.groups]]
name = "links"
networks = ["mastodon", "bluesky", "linkedin", "reddit"]

[paths]
dotenv = "~/.env"
posted_log = "~/.local/share/posthaste-prepare-link/posted.jsonl"

[workspace]
path = ".posthaste"
commit = false

[credentials]
use_global = true

[networks.reddit]
enabled = true

[networks.reddit.env]
access_token = "REDDIT_ACCESS_TOKEN"
client_id = "REDDIT_CLIENT_ID"
client_secret = "REDDIT_CLIENT_SECRET"
refresh_token = "REDDIT_REFRESH_TOKEN"
```

Use `posthaste-config` to inspect, validate, initialise, or edit these files. The setup workflow can ask for values such as default posting networks, custom paths, and environment-variable name overrides.

A `[[posting.groups]]` entry names a list of networks for one kind of post. With the example above, "post this to the link networks" or `--to links` uses the networks of the group `links`, and a plain `post` still uses `default_networks`. You can define as many groups as you need. A list of groups in a project file replaces the global list.

Project setup creates a local workspace, `.posthaste/` by default, for drafts, images, metadata, approvals, and posting records, and adds it to `.gitignore` after confirmation. The `[workspace]` table sets its `path` and whether Posthaste may ever `commit` its files (default `false`). Even with `commit = true`, Posthaste commits workspace files only when you explicitly ask.

Every post has its own folder with all its files. The folder moves when the post is published on the first network:

```text
.posthaste/draft/<slug>/
.posthaste/posted/<yyyy-mm-dd>-<slug>/
```

Setup also asks where posting logs are stored. Project configuration defaults to project-local storage and suggests `.posthaste/posted.jsonl` for the posted log. Deleting the workspace also deletes the duplicate-tracking history. Global configuration defaults to the system-wide path `~/.local/share/posthaste-prepare-link/posted.jsonl`. Both scopes accept other paths. Relative paths resolve against the project root, so `check` warns about relative paths in global configuration. The `info` and `check` commands never ask questions.

The global configuration can name a program that runs after each event in the posted log (`[hooks].after_event`), for example to give new posts to another tool. Hooks in a project configuration are ignored. See [the event hook](skills/posthaste-config/SKILL.md#event-hook).

Do not store passwords, access tokens, refresh tokens, client secrets, private keys, or other credentials in the TOML files. Configuration may contain the names of environment variables that hold those values; credentials themselves remain in environment-backed secret storage such as the configured `~/.env` file.

## Readiness

Ask "is everything ready to post?" or run the readiness check directly:

```bash
node skills/prepare-link/resources/post-crosspost.ts --ready
```

It reports each selected network as ready, needing setup, needing reauthentication, or failing its check, with the next step for each. It also reports local problems, such as a workspace that Git does not ignore or an npm cache that is not writable. When several networks need attention, Posthaste asks which one to start with, finishes that network, and then asks about the rest. Questions and browser steps always appear in the main conversation, not inside a subagent.

## Approval before publishing

When you approve a post, `prepare-link` records what you approved in `.posthaste/draft/<slug>/<slug>.approval.json`: the text and image for each network as SHA-256 hashes, the alt text, and the article URL. When it publishes later, it checks these again first. If a draft or image changed in the meantime, nothing is published until you approve the new version. You can approve drafts for more networks than you publish to in one run; the others stay pending.

## Networks

Posthaste separates networks by how much setup and automation they can safely support. Configure the easy Crosspost-backed networks first, keep X/Twitter manual, then add the direct API networks that need a token helper flow.

### Crosspost networks

`prepare-link` can publish confirmed posts through [`@humanwhocodes/crosspost`](https://github.com/humanwhocodes/crosspost) for these networks:

* Mastodon: set `MASTODON_ACCESS_TOKEN` and `MASTODON_HOST`.
* Bluesky: set `BLUESKY_HOST`, `BLUESKY_IDENTIFIER`, and `BLUESKY_PASSWORD`.
* LinkedIn: set `LINKEDIN_ACCESS_TOKEN`.
* Nostr: set `NOSTR_PRIVATE_KEY` and `NOSTR_RELAYS`.

These are the easiest networks to enable because they use the shared Crosspost transport. Store their values in the configured dotenv file: `~/.env` with `use_global = true`, or the project `.env`, and use `posting.default_networks` to decide which of them run by default.

### X/Twitter manual posting

X/Twitter is intentionally not part of automated posting. When the user asks to post to Twitter or X, use the prepared text and image from `prepare-link`, then run the manual intent helper:

```bash
node skills/prepare-link/resources/post-twitter-intent.ts \
  --message-file ./message.txt \
  --url https://example.com/post \
  --open
```

Review the opened X/Twitter compose window, attach the image manually if needed, and click the final post button only after explicit confirmation. Log the result in the posted-log workflow so future runs know the link has already been handled for Twitter/X.

### Token-authenticated networks

Reddit, Threads, Tumblr, Facebook Pages, Instagram professional accounts, and Discord use direct API integrations instead of Crosspost. Reddit, Threads, and Tumblr share the companion `refresh-token` skill. Meta app authorisation and a Page access token are separate setup steps. Discord needs only the webhook URL of a channel in `DISCORD_WEBHOOK_URL`; see the [Discord setup guide](skills/prepare-link/resources/network-setup/discord.md).

* Reddit uses `refresh-token --network reddit` to create a refresh token through a local loopback server. Posting needs either `REDDIT_ACCESS_TOKEN`, `REDDIT_USER_AGENT`, and `REDDIT_SUBREDDIT`, or `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REFRESH_TOKEN`, `REDDIT_USER_AGENT`, and `REDDIT_SUBREDDIT`.
* Threads uses `refresh-token --network threads` to create or refresh a long-lived access token through the shared hosted callback page. Posting needs `THREADS_ACCESS_TOKEN` and `THREADS_USER_ID`; app setup also uses `THREADS_APP_ID` and `THREADS_APP_SECRET`.
* Tumblr uses `refresh-token --network tumblr` to create or refresh OAuth2 credentials through the shared hosted callback page. Posting needs `TUMBLR_ACCESS_TOKEN` and `TUMBLR_BLOG_IDENTIFIER`; app setup also uses `TUMBLR_CONSUMER_KEY`, `TUMBLR_CONSUMER_SECRET`, and often `TUMBLR_REFRESH_TOKEN`.

Facebook needs `FACEBOOK_PAGE_ACCESS_TOKEN` and `FACEBOOK_PAGE_ID`; Instagram also needs `INSTAGRAM_USER_ID`. The shared Meta adapters verify the Page and linked professional account, support non-publishing checks and offline dry runs, and use the existing duplicate log. Instagram requires a publicly hosted JPEG within its image limits. When other networks use a local approved image, pass its hosted counterpart with `--instagram-image-url`; the bytes must match before real publication. See the `prepare-link` skill for the complete workflow.

After setting up any of these networks, verify what Posthaste can see:

```bash
node skills/prepare-link/resources/post-crosspost.ts --info
```

## Skills

* `posthaste` routes the social publishing skill set.
* `structure` selects a post type, cleans up a supplied draft, and applies reusable layouts; experimental and draft-only.
* `posthaste-config` loads, validates, merges, and creates layered TOML configuration.
* `prepare-link` drafts and publishes confirmed social posts from URLs.
* `hashtags` generates hashtags from a URL or supplied text: 5 by default, a requested number, or all relevant tags in full mode, as plain tags or social-ready `#` hashtags. The `posthaste` router hands all hashtag requests to this skill.
* `unsplash` searches, previews, selects, and tracks Unsplash photos with required attribution.
* `voice` edits, rewrites, and reviews prose so it keeps the author's voice.
* `refresh-token` creates or refreshes OAuth credentials for direct Reddit, Threads, and Tumblr posting. Each network has a provider module and a setup reference, so new networks can be added.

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
