---
name: prepare-link
description: Take a URL, pull its title/description/tags and the page's own article image (og:image, falling back to a screenshot), and draft a social post in Patrick's voice with topic hashtags derived from the linked page. Publishes through @humanwhocodes/crosspost or direct platform APIs only after explicit confirmation, attaches the selected image on networks that support images, and keeps a durable per-network log of what has already been posted so the same link is never reposted to the same network by accident. Use for `/prepare-link`, "post this link", "share this article", or "make a post about this page".
metadata:
  version: "2.12.0"
  state: "experimental"
---

Turn a single URL into one confirmed social post: fetch the page's own metadata and article image (a screenshot only as a fallback), draft an interesting long-form post in Patrick's voice with topic hashtags, attach the selected image on networks that support images, publish through `@humanwhocodes/crosspost` or direct platform APIs only after explicit confirmation, and log each network so the URL does not get reposted to the same place later.

## Resource paths

Resolve `POSTHASTE_RESOURCES` from this skill's actual base directory before running examples. For a Claude installation, this is commonly `POSTHASTE_RESOURCES="$HOME/.claude/skills/prepare-link/resources"`; other installers use a different skills directory. In this repository, use `POSTHASTE_RESOURCES="$PWD/collections/posthaste/skills/prepare-link/resources"`. Do not assume that a consuming project contains `skills/`.

The scripts import shared configuration code from the `posthaste-config` skill, so it must be installed in the same skills directory as `prepare-link`. Installing the whole collection does this. If a script stops with `ERR_MODULE_NOT_FOUND` for a path that contains `posthaste-config`, run the doctor: it reports the missing skill and the install command. Do not install skills yourself; give the user the command and wait for confirmation.

<!-- cspell:ignore getaddrinfo ENOTFOUND EACCES ENOSPC mktemp nsec npub -->

## Credential values

Never print, paste, or summarise credential values. The coordinator checks the format of every credential of the selected networks before it publishes, also during `--dry-run`. Diagnostics show variable names, source files, and failed rules only. The required formats and a table of raw errors with their causes are in [`resources/network-reference.md`](resources/network-reference.md#credential-formats).

Run `node "$POSTHASTE_RESOURCES/post-crosspost.ts" --check --to mastodon,bluesky` to test access without posting; `--preflight` is an alias. No message is required. All selected checks are attempted, and failures are reported together. The network reference describes what each check does.

Before a publishing run, and when the user asks whether everything is ready to post, run the readiness check described in [Readiness check](#readiness-check). It covers more than `--check`: setup, token expiry, and local problems.

Before a real publish to more than one remaining target, the coordinator runs preflight automatically. By default, any failed check stops the whole run before anything is published, and the error lists the networks that are ready. Do not drop a network on your own: ask the user in the main conversation whether to publish only to the ready networks. If they agree, rerun with `--skip-unready`, which skips the failing networks and publishes to the others. `--dry-run` checks formats locally and makes no online requests.

Preflight cannot guarantee that a later publish will succeed: write permissions, service changes, or rate limits can still cause a failure. Networks are independent, so a failure on one network does not stop the others. The coordinator reports every failure at the end with a safe cause and exits with status 1. Before you retry, check the failed account, because an ambiguous failure can still have published. The posted log skips the networks that succeeded, so a rerun posts only to the missing ones.

Failures on this computer are named as local problems before any network or credential cause: a read-only file system (`EROFS`), a full disk (`ENOSPC`), npm without write permission (`EACCES`), `npx` not found, or an npm registry or package-version error. When the npm cache is not writable and `npm_config_cache` is not set, the coordinator creates a new private temporary cache (mode `0700`) for that run, says so, and deletes it afterwards. Never point `npm_config_cache` at a fixed shared path such as one directly in `/tmp`: another user could prepare it with poisoned packages that npx then runs.

Raw subprocess output and response bodies are deliberately withheld from normal diagnostics because they can contain credentials. Check `--info` for source names and `--check` for safe cause-and-fix messages before collecting additional private trace detail.

## Readiness check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready
```

The readiness check answers "can I post now, and if not, what is missing?" for the selected networks. It selects networks like this: `--to` first, then `[posting].default_networks`, then every enabled network that has at least one credential variable set. Partly configured networks are included, because they are the ones that need setup.

It checks offline first: missing variables, credential formats, and stored expiry times (`THREADS_ACCESS_TOKEN_EXPIRES_AT` warns 7 days ahead, because an expired Threads token needs the browser flow; `TUMBLR_ACCESS_TOKEN_EXPIRES_AT` warns 15 minutes ahead). Then it runs the online `--check` for the networks that passed, unless `--offline` is given. It also checks the local workspace (exists, ignored by Git, no tracked files unless `[workspace].commit = true`) and, when a Crosspost network is selected, whether the npm cache is writable. A read-only npm cache (`EROFS`) makes every Crosspost network fail with a misleading network error; set `npm_config_cache` to a writable directory that only you can write to, for example `npm_config_cache="$(mktemp -d)"`, to fix it.

The JSON result has a `summary` (`ready`, `needsSetup`, `needsReauth`, `checkFailed`, `disabled`, `allReady`), one entry for each network with `status`, `reasons`, `actions`, `warnings`, and `online` (`passed`, `failed`, or `skipped`), the `localChecks`, and the `workspace` state. It never contains credential values. The exit code is 0 when everything is ready and 3 when something needs attention.

Show the result as a table with one row for each network (status, reason, next step). For click-by-click setup steps for each network, use the guides listed in [`resources/network-setup/README.md`](resources/network-setup/README.md). Then use the setup and reauthentication queues from the `posthaste` router: when more than one network needs attention, ask which one to start with, work on that network until it passes or the user defers it, then ask again about the rest. Run token helpers and other interactive steps in the main conversation, never in a subagent.

Run the check again directly before delivery when time has passed since the last check. A passed check does not guarantee that the publish succeeds.

## Doctor

```bash
node "$POSTHASTE_RESOURCES/doctor.ts"
```

The doctor checks the whole system, not only the networks: Node.js, npx, Crosspost, Git, OpenSSL, `smol-toml`, `sharp`, the `posthaste-config` skill, the configuration and project setup, dotenv file modes, the workspace and its permissions, the Git ignore state of the workspace and the dotenv files, and then this readiness check. It changes nothing and never prints credential values. See the Doctor command in the `posthaste` router for the checks and how to present them.

## Supported networks

This skill publishes through Crosspost to `mastodon`, `bluesky`, `linkedin`, and `nostr`, and through direct platform APIs to `reddit`, `threads`, `tumblr`, `facebook` (Facebook Page), `instagram` (professional account linked to that Page), and `discord` (one channel through a webhook). Nostr and Reddit posts get no image. Threads gets an image only from a public HTTPS URL. What each network does with text, links, and images, and which script implements it, is in [`resources/network-reference.md`](resources/network-reference.md#network-behaviour).

X (Twitter) and Patreon are never part of the default `post` command, the multi-network confirmation table, or the default posted-log dedup checks. Start them only when the user explicitly names them. See [X (Twitter) manual posting](#x-twitter-manual-posting) and [Patreon browser-assisted posting](#patreon-browser-assisted-posting).

Posthaste works per project: publishing, `--check`, `--verify`, and `--record-approval` stop unless the project has a `.posthaste.toml`, or a `[posthaste]` table in `.skillwerk.toml`, that sets `[credentials].use_global` (see the project setup requirement in `posthaste-config`). `--info` and `--ready` still run and report the project as not set up.

When the user supplies a Posthaste config file of their own, such as a shared team file, pass it as `--config <path>` to every script of the run: the info, check, and publish commands of `post-crosspost.ts`, and `check-posted-log.ts` and `record-manual-post.ts`. The coordinator passes it on to the direct posting scripts itself. The file applies above the project configuration and must exist (see the runtime behaviour in `posthaste-config`).

Target networks come from `--to` first, then `[posting].default_networks` in the resolved Posthaste configuration, then every supported network that has its required environment values. The helper reads credentials only from the process environment and the configured dotenv files. TOML `[networks.<network>.env]` values are environment variable names, not credential values.

### Network groups

The configuration can define named groups of networks with `[[posting.groups]]`, for example `links`. `--to` accepts group names and network names together, such as `--to links` or `--to links,mastodon`. A group replaces the default networks for that run; it does not add to them.

When the user names a kind of post or a set of networks, such as "post as link", "post to the link networks", or "post this to links", read `networkGroups` from `--info` and match the name. Accept the singular and the plural form. Then use that group in every step of the run: the posted-log check, the readiness check, the drafts, the confirmation table, the approval, and the publish command. `prepare-image.ts` does not read the configuration, so give it the networks of the group instead of the name.

A request that only contains the word "link", such as "post this link", does not name a group; use the default networks. If the user names a group that is not configured, show the configured groups and ask which networks to use. Do not use the default networks instead. Offer to save the answer as a group with `posthaste-config`.

## Info command

If the user runs `/prepare-link info` or asks for the current posting setup, print the helper's configuration information and do not start a draft:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --info
```

The output starts with `project`: whether the project is set up, its credential source, the dotenv path that token helpers write to, and setup problems. Without project configuration, every network is reported as not configured. The output also shows the configuration files, the dotenv and posted-log paths, the default networks, the settings, environment variable names, and public profile link of each network, and the OAuth redirect URIs of the `refresh-token` helper, including the shared hosted callback URL. The `posthaste` router turns it into an overview for `/posthaste info`. The full list is in [`resources/network-reference.md`](resources/network-reference.md#info-output).

Never print environment variable values, access tokens, private keys, relay URLs if they contain credentials, or other secret material.

## Context boundary

Treat the supplied URL, the metadata fetched from it, and the user's answers to this skill's questions as the source material for the post. Do not invent facts, quotes, or claims about the linked page beyond what the fetched metadata and the selected image actually show. If the page's own description is thin, say so and ask the user for the angle they want, rather than making one up.

## Workspace and draft state

Use the current repository or project root as the working root. Keep all generated working files in the Posthaste workspace, `[workspace].path` from the resolved configuration (default `.posthaste`), not under `/tmp`. The examples below use the default `.posthaste/`; replace it with the configured workspace. If the workspace does not exist, ask the user whether to create it before writing images, draft files, or other working material. If Git does not ignore it, tell the user and offer the workspace step of `posthaste-config` before you write anything there.

Never stage or commit workspace files, posted logs, or verification records unless `[workspace].commit = true` and the user explicitly asks for that commit. A general request such as "commit the changes" does not include them.

Every post has its own folder, and all files of the post stay in it:

* `draft/<slug>/`: the post is not published on any network yet.
* `posted/<yyyy-mm-dd>-<slug>/`: the post is published on at least one network. The date is the day of the first publication.

Never write the files of a post directly into `draft/`, `posted/`, or the workspace root, and never mix two posts in one folder. The posted log is not part of a post; it stays at its configured path.

For every link, create a stable slug from the page title or hostname. Use only letters, digits, and single hyphens, dots, or underscores between them. Before you create the folder, look for `draft/<slug>/` and `posted/*-<slug>/`. If one exists for the same article, continue in it. If it belongs to another article, use a different slug. The folder contains these files, and other files of the post such as network variants and image versions:

```text
.posthaste/draft/<slug>/<slug>.md
.posthaste/draft/<slug>/<slug>.png
.posthaste/draft/<slug>/<slug>.meta.json
.posthaste/draft/<slug>/<slug>.approval.json
```

The approval file exists only after the user approves the post. See [Approval manifest](#approval-manifest).

After the first successful publish, move the folder as described in [Move the posted folder](#move-the-posted-folder). The examples in this skill use the draft folder; for a post that was moved, replace `.posthaste/draft/<slug>/` with its `posted/` folder. File names do not change.

Older runs kept drafts in `.posthaste/prepare-link/` or `scratch/prepare-link/`. If the user refers to such a draft, read it from there. Ask before you move its files into a `draft/` or `posted/` folder.

The Markdown file is the source of truth for the exact post text after it exists. It must contain only the post text, including URL and hashtags; do not store notes, metadata, front matter, tables, or instructions in that file after a draft or rework is complete. If the user edits that file manually, read the file again before showing any new table, publishing, or rephrasing. When a `rephrase` or `rewrite` request arrives, first read the current file; if the file contains extra instructions in addition to post text, use those instructions for the rework, then overwrite the file so it contains only the new post text.

## Required input

If no URL followed the command, ask: `What URL do you want to post about?`

Reject non-`http(s)` URLs and ask for a corrected one.

## Workflow

1. **Fetch page metadata.**

   ```bash
   node "$POSTHASTE_RESOURCES/fetch-link-metadata.ts" \
     --url "<url>" \
     --sidecar .posthaste/draft/<slug>/<slug>.meta.json
   ```

   This returns JSON with `title`, `description`, `siteName`, `canonicalUrl`, `finalUrl`, `ogImage`, `ogImageAlt`, `ogImageSource`, and `tags` (from the page's own `keywords` meta tag and any `article:tag` entries). Use `canonicalUrl` (falling back to `finalUrl`) as the stable identifier for dedup and logging in the next step. Always pass `--sidecar` using the same `<slug>` as the draft file, so `post-crosspost.ts` can default the Reddit title to this page's own `title` instead of the draft's first line (see [Network length handling](#network-length-handling)).

   If the fetch fails (network error, non-2xx status, timeout), report the failure and ask the user how to proceed. Do not fabricate metadata to route around a failed fetch.

2. **Check the posted log before doing any more work.**

   ```bash
   node "$POSTHASTE_RESOURCES/check-posted-log.ts" \
     --url "<canonicalUrl>"
   ```

   To check specific target networks, pass:

   ```bash
    --to mastodon,bluesky,linkedin,nostr,reddit,threads,tumblr
   ```

   If the URL was already posted to some networks, surface the posted and missing network lists. Already-posted networks do not block posting to missing networks. For example, if a draft was already posted to Mastodon and the user says `post to bluesky linkedin nostr`, use the same workspace draft and image, then publish only to Bluesky, LinkedIn, and Nostr. Do not silently repost to a network that is already logged unless the user explicitly asks to force a repost.

3. **Choose the image.**

   Use this order. See [Image handling](#image-handling) for details.

   1. The page's own article image: `ogImage` from step 1 (from `og:image`, or `twitter:image` when there is no `og:image`). This is the default.
   2. Another image from the article, such as its header image, when the user names one or when `ogImage` is missing or unusable.
   3. A screenshot of the page, only when no usable page image exists, when the page image fails the format or size check, or when the user asks for one.

   Take a screenshot only for case 3:

   ```bash
   node "$POSTHASTE_RESOURCES/screenshot-site.ts" \
     --url "<url>" \
     --output .posthaste/draft/<slug>/<slug>.png
   ```

   Use the workspace path described above. Default viewport is 1280x800; pass `--full-page` only if the user asks for the whole page rather than the fold. Known limitation: cookie-consent banners and other overlays are not dismissed automatically, since that needs page-specific JavaScript. Show the selected image in the review table before asking for publish confirmation, so the user can catch a wrong, banner-dominated, or broken image and ask for another one instead of publishing it blind.

4. **Get topic hashtags from the `hashtags` skill.**

   Do not create hashtags in this skill. Use the `hashtags` skill with the canonical URL (or final URL) as the input, in limited mode with its default of 5 tags, and in its lowercase `#` hashtag format. For example, `"open source"` becomes `#opensource` and `"TypeScript"` becomes `#typescript`. Use the tags it returns, in its order, as the hashtags for the post. Metadata tags from step 1 are not a source for hashtags, and do not tell the user that hashtags came from metadata or were missing from it.

   If the user asks for a different number of hashtags, pass that number to `hashtags`. If `hashtags` returns fewer than 5 tags, use only those tags and do not add filler tags. If `hashtags` returns an `ERROR:` line, or the page is too thin to support useful hashtags, show the error and ask the user for the desired angle or for readable content rather than publishing with filler tags.

5. **Draft the post.**

   Use the fetched title, description, and your own reading of the page's subject to write one interesting, concrete social post — a specific detail or a point of view, not just a restated headline or "Check this out:". Avoid hype, clickbait phrasing, and unsupported claims. Include the `canonicalUrl` (or `finalUrl`) in the post text so readers can reach the source. Write in Patrick's voice: plain-spoken, specific, sceptical of hype, direct, British English by default. If a voice-editing skill is available in this session, prefer running the draft through it before presenting it; otherwise apply that same profile directly.

   Default length target:

   ```text
   target: 400-450 characters on the first draft
   hard ceiling: 500 characters (Mastodon)
   ```

   Keep the complete Mastodon draft, including the URL and hashtags, within 500 characters. Aim for 400-450 characters on the first draft to leave room for edits. The same default draft targets Mastodon and LinkedIn, so use the Mastodon ceiling even though LinkedIn allows more. Do not pad a thin link just to hit the target. Use shorter network-specific variants for networks with tighter limits.

   Write the exact draft, including URL and hashtags, to:

   ```text
   .posthaste/draft/<slug>/<slug>.md
   ```

   This default draft should target Mastodon and LinkedIn. Bluesky and Nostr have much shorter limits, so if the default draft is too long and either network is a target, create shorter variants at:

   ```text
   .posthaste/draft/<slug>/<slug>.bluesky.md
   .posthaste/draft/<slug>/<slug>.nostr.md
   ```

   Keep the same URL and appropriate topic hashtags in short variants unless there is no room. If there is not enough room for all hashtags, remove them from the end of the list first, because `hashtags` returns them in order of priority. Nostr is text-only through Crosspost, so its variant should stand on its own without relying on an attached image. If a network-specific file exists, treat it as the source of truth for that network and read it again before publishing or rephrasing.

6. **Present the draft for confirmation.**

   Do not use a fenced code block for the review. Show a Markdown table with two columns: `label` and `text`. The left-column labels must be:

   * `post`
   * `hashtags`
   * `image`
   * `alt text`

   The `post` row must show the exact post text from the draft file, the character count, and a link to the draft file when it exists. Preserve paragraph breaks in the table cell with `<br><br>` if needed. The `hashtags` row must list the selected lowercase hashtags exactly as they appear in the post. The `image` row must include a small rendered preview, the image source (page image with its URL, other article image, or screenshot with the fallback reason), and a link to the image URL or local file. When a network gets its own version, list each version with its network, a preview, its operations, and its approval state. Do not show raw `<img>` markup, escaped HTML, or a code span in place of the preview. Use the renderer's actual image mechanism (Markdown image syntax, raw HTML only when it renders as an image, an image attachment, or the available local-image display tool) so the user can see the image before confirming. The `alt text` row must show the exact alt text that would be sent with the image.

   When multiple networks are available, include network readiness in the `post` row or an additional `networks` row: configured networks, already posted networks, missing networks, which message file each network will use, and character counts against each network's limit.

   After the table, ask for the next step and show these command options:

   ```text
   edit <slug>
   edit post
   edit hashtags
   edit image
   edit alt-text
   rephrase <instructions>
   rewrite <instructions>
   post
   post to mastodon
   post to bluesky linkedin
   post to nostr
   post to reddit
   post to threads tumblr
   post to discord
   cancel
   ```

   Treat the command names as exact commands. The editable slugs are `post`, `hashtags`, `image`, and `alt-text`. `post` publishes to every configured supported network that has not already been logged for the URL. `post to <network...>` publishes only to the named network or networks. `rephrase` and `rewrite` are aliases for the same revision flow.

7. **Read the posts back.** After publishing, run `post-crosspost.ts --verify --record` for the article and report each network's status apart from the publish result. See [Read posts back](#read-posts-back). Do not post again because a post is `ambiguous` or `unverified`; ask the user to check the account.

8. **Move the folder to `posted/`.** When at least one network published the post, run `move-posted.ts`. See [Move the posted folder](#move-the-posted-folder).

## Image handling

The page's own article image is the default attachment. `fetch-link-metadata.ts` returns it as `ogImage`, an absolute `http(s)` URL taken from `og:image:secure_url`, `og:image`, `og:image:url`, `twitter:image`, or `twitter:image:src`, in that order. `ogImageSource` names the tag it came from. A screenshot often shows only navigation and a cover image, so use it only as the fallback described in step 3.

Pass the page image to the publishing helper with `--image-url`. Crosspost 1.1.0 or newer downloads the URL for Mastodon, Bluesky, and LinkedIn. Before anything is published, the helper downloads the URL once to check it and uploads that temporary file to Tumblr. Crosspost accepts only PNG, JPEG, and GIF images up to 20 MB from `http:` or `https:` URLs. Tumblr also accepts WebP. If the page image uses another format or is larger than 20 MB, the helper stops before it publishes anything. Tell the user this in the review table, and offer another article image or a screenshot.

Never replace an approved article image with a screenshot, or with any other image, without asking. When you fall back to a screenshot, state the reason in the `image` row, for example "no og:image on the page" or "og:image is WebP and Mastodon is selected".

Alt text describes the selected image, not the page. A page image is often a title card: describe what it shows, including any text in it. If `ogImageAlt` exists, start from it and check it against the image. To look at the image, you may save a copy to `.posthaste/draft/<slug>/<slug>.page-image.<ext>`; publishing still uses `--image-url`. For a screenshot, describe what it actually shows (page title or section), not content outside the capture. Never invent alt text that does not match the image. Keep the image credit when the page names a photographer or source, for example in the alt text or the post.

If the user wants a different image, collect a local image path or a public image URL, and alt text for it. Use `--image` for a local path and `--image-url` for a URL. Never pass both.

### Image versions for each network

Networks have different image limits: format, file size, aspect ratio, and pixel count. [`resources/image-requirements.md`](resources/image-requirements.md) lists them with sources; `resources/image-rules.ts` holds the values the helpers use. Check the selected image against every selected network that takes images before you show the review table.

Prerequisite: `resources/prepare-image.ts` needs the `sharp` package in the current project. Check whether `node_modules/sharp` exists, or run the doctor, which reports whether `sharp` loads. If it does not, do not install it yourself. Give the user `npm install --save-dev sharp` and wait until they confirm the install.

1. **Get a local copy.** For a page image, save a copy to `.posthaste/draft/<slug>/<slug>.page-image.<ext>`. Keep the original file unchanged.
2. **Check it.** This writes nothing:

   ```bash
   node "$POSTHASTE_RESOURCES/prepare-image.ts" \
     --input .posthaste/draft/<slug>/<slug>.page-image.jpg \
     --to mastodon,bluesky,instagram
   ```

   Each network gets a list of `issues`. An empty list means the original fits.
3. **Make versions for the networks that need them.** Crop by default. Pad (add borders) only when the user asks for it, with `--fit pad` and optionally `--pad-colour #rrggbb`. Use `--position top|bottom|left|right` when the centre crop would cut off the subject.

   ```bash
   node "$POSTHASTE_RESOURCES/prepare-image.ts" \
     --input .posthaste/draft/<slug>/<slug>.page-image.jpg \
     --to mastodon,bluesky,instagram \
     --write --out-dir .posthaste/draft/<slug> --slug <slug> \
     --alt "<alt text>" --credit "<credit, if any>"
   ```

   This writes `<slug>.<network>.jpg` (or `.png`) only for networks that need a version, and the manifest `<slug>.images.json`. The manifest records the source and each version: SHA-256, dimensions, bytes, format, every operation (crop box, padding, resize, encoder settings), whether the encoding is lossy, the alt text, the credit, and the approval state. EXIF orientation is applied, colours are converted to sRGB, and metadata such as GPS location is removed.
4. **Show every version and ask for approval.** Show each version with a rendered preview, its network, and its operations, next to the original. A crop removes part of the image, so the user must see it. If the user rejects a crop, offer another `--position` or `--fit pad`. Never use generative editing, never redraw or invent content, and never retouch documentary photos.
5. **Record the approval** after the user approves the versions:

   ```bash
   node "$POSTHASTE_RESOURCES/prepare-image.ts" \
     --approve --manifest .posthaste/draft/<slug>/<slug>.images.json \
     --to instagram
   ```

   This refuses a version whose file changed after it was written.
6. **Publish with the versions.** Pass each approved version with `--image-for <network>=<path>`, in addition to the common `--image` or `--image-url` for the other networks. For Instagram, the user must upload the exact approved file to a public HTTPS location; pass that URL with `--instagram-image-url` and the local file with `--image-for instagram=<path>`. The helper checks that both have the same bytes.

Before anything is published, the coordinator checks the format and file size of the image that each selected network will receive, including a downloaded `--image-url`. If one does not fit, for example a Bluesky image over 2,000,000 bytes, nothing is published and the error names the network. Aspect ratio and pixel count are checked by `prepare-image.ts` and, for Instagram, by the Meta adapter.

## Confirmation protocol

Ask for confirmation in the main conversation. If a subagent prepared the post, it must return the review table and stop; the main agent shows the table and asks.

Accept clear publishing instructions such as:

* `post`
* `publish`
* `send it`
* `post this version`

Treat requests to revise the text, change hashtags, change the image, or cancel as not being publishing confirmation.

Immediately before publishing, read the draft file again and restate the exact post text and image details in the review table format. Never publish without explicit confirmation.

When the user says `edit post`, ask them to edit the linked draft file or provide replacement text. When they are done, read the file again and show the table again. When the user says `edit hashtags`, update the hashtags in the draft file so the file remains the exact publishable post, then show the table again. If the user asks for new or more hashtags instead of supplying them, get them from the `hashtags` skill as in step 4. When the user says `edit image`, collect or create a replacement image path, update the image row, and show the table again. When the user says `edit alt-text`, collect replacement alt text and show the table again.

When the user says `rephrase <instructions>` or `rewrite <instructions>`, read the current draft file or relevant network-specific draft file, revise only the post text according to the user's conditions, keep the URL and appropriate hashtags unless the instruction says otherwise, write the revised post back to the same draft file, and show the table again. If the draft file contains additional instructions because the user edited them into it, combine those instructions with the command conditions for the rewrite, then overwrite the file with only the revised post. Never publish without explicit confirmation.

### Approval manifest

Directly after the user approves the post, record what they approved. Use the same draft, image, and alt-text options as the publish command, and `--to` with the networks the drafts are for. This can include networks that still need setup or that the user wants to post to later:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" \
  --message-file .posthaste/draft/<slug>/<slug>.md \
  --image-url "<ogImage>" \
  --image-alt "<approved alt text>" \
  --source-url "<canonicalUrl>" \
  --to mastodon,bluesky,threads \
  --record-approval .posthaste/draft/<slug>/<slug>.approval.json
```

This publishes nothing and needs no credentials. The manifest stores the canonical URL, the approved networks, the SHA-256 of the exact text for each network (after network files such as `<slug>.bluesky.md` are applied), the SHA-256 of the image each network gets (a local file, or the bytes downloaded from an image URL), and the alt text. It never contains credentials.

Then publish with `--approval .posthaste/draft/<slug>/<slug>.approval.json`. Directly before the first network is published, the coordinator compares everything again. If a draft, an image, the alt text, or the canonical URL changed, nothing is published and the error names the network and the changed item. Show the user the current version. Record the approval again only after the user approves it again; never record it again only to get past the check.

The approved networks and the networks of one run are separate lists. With `--approval`, `--to` names the networks for this run and must contain approved networks only. Without `--to`, the run uses all approved networks. Approved networks that are not in the run and not in the posted log are reported as pending; they do not block the run. A dry run does not download image URLs, so it compares their images only in a real run.

Use the manifest whenever time passes between approval and publishing, for example when you prepare several articles first and publish them later, or when a network needs setup or reauthentication first. Never take a list of networks from one site as a default for another.

## Publishing

Credentials come from the dotenv files and the process environment, as described in [Credential file precedence](#credential-file-precedence). The default variable names, renaming through TOML, and the Reddit, Threads, and Tumblr token details are in [`resources/network-reference.md`](resources/network-reference.md#environment-variables). When a token is missing or expired, use the companion `refresh-token` skill in the main conversation with `--network reddit`, `--network threads` (an expired Threads token needs the browser flow), or `--network tumblr` (try `--refresh-existing` first). Before it publishes to Tumblr, the coordinator refreshes a token that expires within 15 minutes by itself.

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" \
  --message-file .posthaste/draft/<slug>/<slug>.md \
  --image-url "<ogImage>" \
  --image-alt "Concise description of the selected image" \
  --source-url "<canonicalUrl>" \
  --canonical-url "<canonicalUrl>" \
  --approval .posthaste/draft/<slug>/<slug>.approval.json
```

Leave out `--approval` only when no approval was recorded, and then publish only directly after the user's confirmation. See [Approval manifest](#approval-manifest).

Use `--to mastodon`, `--to bluesky,linkedin`, `--to nostr`, `--to reddit,threads,tumblr`, or similar when the user names specific networks, and `--to <group>` when the user names a [network group](#network-groups). If the user says only `post`, omit `--to` so the helper publishes to every configured supported network that is not already logged.

If a Bluesky or Nostr variant exists at `<slug>.bluesky.md` or `<slug>.nostr.md`, the helper uses it automatically. You can also pass explicit network-specific files:

```bash
--message-file-bluesky .posthaste/draft/<slug>/<slug>.bluesky.md
--message-file-nostr .posthaste/draft/<slug>/<slug>.nostr.md
--message-file-reddit .posthaste/draft/<slug>/<slug>.reddit.md
--message-file-threads .posthaste/draft/<slug>/<slug>.threads.md
--message-file-tumblr .posthaste/draft/<slug>/<slug>.tumblr.md
--message-file-discord .posthaste/draft/<slug>/<slug>.discord.md
```

For a screenshot or another local image, replace the `--image-url` line with `--image .posthaste/draft/<slug>/<slug>.png`. The helper rejects `--image` together with `--image-url`, requires `--image-alt` for both, and pins `@humanwhocodes/crosspost@^1.1.0` so that npx does not reuse an older cached release without `--image-url`.

The helper skips `--image`, `--image-url`, and `--image-alt` for Nostr and Reddit. Threads uses only a public image URL, as described in the [network reference](resources/network-reference.md#network-behaviour). Reddit uses a link post by default rather than uploading the image as media, then adds the long post text as a comment.

Pass `--force` only when the user explicitly wants to repost to a network that is already logged. Pass `--no-log` only if the user explicitly does not want this post tracked.

The script itself appends one event per attempted network to the posted log, for a published post and for a failed attempt; no separate logging step is needed. Only published posts count as already posted. The log path is `[paths].posted_log`, by default `~/.local/share/posthaste-prepare-link/posted.jsonl`. Pass `--log-path`, or the same `--config` file, to both the check and publish scripts together if the user wants another location. Deleting the log deletes the duplicate-tracking history. If the global configuration sets `[hooks].after_event`, that program receives each logged event; a warning about the hook does not mean that publishing failed, so never publish again because of it. The record format is in the [network reference](resources/network-reference.md#posted-log-records).

### LinkedIn token renewal

LinkedIn access tokens last 60 days. If Crosspost fails for LinkedIn with `401 Failed to retrieve person URN`, the token likely expired or lacks `openid` and `profile`. Guide the user through part 2 of [`resources/network-setup/linkedin.md`](resources/network-setup/linkedin.md), then rerun the same `post to linkedin` command. Do not repost to networks that already succeeded.

## Network length handling

Use these default limits when preparing and checking drafts:

| Network | Limit | Draft file |
| --- | ---: | --- |
| `mastodon` | 500 | `<slug>.md` |
| `bluesky` | 300 | `<slug>.bluesky.md` when needed |
| `linkedin` | 3000 | `<slug>.md` |
| `nostr` | 280 | `<slug>.nostr.md` when needed |
| `reddit` | 40000 body, 300 title | `<slug>.reddit.md` when needed |
| `threads` | 500 | `<slug>.threads.md` when needed |
| `tumblr` | 4096 conservative helper limit | `<slug>.tumblr.md` when needed |
| `facebook` | 3000 conservative helper limit | `<slug>.facebook.md` when needed |
| `instagram` | 2200 | `<slug>.instagram.md` when needed |
| `discord` | 2000 | `<slug>.discord.md` when needed |

The helper enforces these limits before publishing. If the main draft is too long for Bluesky, Nostr, Threads, or Tumblr, create or ask the user to edit the matching network-specific file before posting there.

For Reddit's title, `post-crosspost.ts` defaults `--title` to the `title` field in the `<slug>.meta.json` sidecar written in step 1 (the page's own fetched title), not the draft's first line. That sidecar is only consulted when no explicit `--title` is passed. Pass `--title` explicitly to override it — for example when the page's title is missing, generic (e.g. "Home"), or the user asks for something else — or when publishing straight to `resources/post-reddit.ts` without going through `post-crosspost.ts` and therefore without sidecar lookup.

## Meta publishing

Facebook (Page text, link, and single-photo posts) and Instagram (a single JPEG for the professional account linked to the Page) use direct Meta adapters through the coordinator. When either needs setup, guide the user through [`resources/network-setup/meta.md`](resources/network-setup/meta.md) one part at a time, in the main conversation. The user types the token and IDs into the dotenv file: never ask them to paste a token into the conversation, and never run the token exchange request, because it contains the app secret. Image rules, the public Instagram image URL, and the adapter behaviour are in [`resources/network-reference.md`](resources/network-reference.md#meta-publishing). Obtain fresh owner approval for the final text, target, image, and alt text before using any real publishing command.

## X (twitter) manual posting

X's posting API requires a paid developer tier, so this skill never calls it. Only start this flow when the user explicitly names Twitter or X, and follow [`resources/x-manual-posting.md`](resources/x-manual-posting.md). It builds a web-intent link that the user opens and posts by hand. It needs `twitter-text` and `smol-toml` in the project; do not install them yourself. Never tell the user that the post was published. Record it with `record-manual-post.ts --network x` only after the user sends the URL of the published post.

## Patreon browser-assisted posting

Patreon has no public post-creation API for third-party apps. Only start this flow when the user explicitly names Patreon, and follow [`resources/patreon-posting.md`](resources/patreon-posting.md). It fills a new draft in a visible browser through the Playwright MCP tools. Never automate the login, and never read, store, or fill a Patreon username or password: the user logs in by hand. Never click Publish, Post, Submit, or an equivalent control in the composer, whatever confirmation the user gives in this flow. Record the post with `record-manual-post.ts --network patreon` only after the user publishes it and sends its URL.

## Final checks

Before publishing, verify:

* the final post text matches the version the user approved
* the final post text was read from the draft file after the user's latest edit, rephrase, or confirmation
* the post is within each target network's character range
* any network-specific draft was read from its file after the user's latest edit, rephrase, or confirmation
* the selected hashtags came from the `hashtags` skill or from the user, are present in the post text, lowercase, and genuinely relevant, not generic filler
* the selected image is the page's article image, or the review table states why another image or a screenshot is used
* the image fits every selected network, or an approved version from `prepare-image.ts` is passed with `--image-for` for each network that needs one
* the image exists or its URL is reachable, has alt text that describes it, and was shown to the user before this confirmation step
* the URL was checked against the posted log for the target networks, and if a target network was already posted, the user explicitly chose to force a repost
* no secrets, tokens, credentials, or private paths are exposed
* the user explicitly confirmed publishing

If a check fails, do not publish. Explain the issue and ask for the smallest needed correction.

After successful publishing, return each network result:

```text
Published:
- mastodon: <URL>
- bluesky: <URL>
- linkedin: <URL>
- nostr: <URL>
- reddit: <URL>
- threads: <URL or unknown>
- tumblr: <URL>
- discord: <URL or unknown>
```

If no URL can be extracted for a network, report `unknown`; the post is still logged for that network, so a duplicate check will still work.

### Read posts back

A successful publish call means only that the network accepted the request. After publishing, read the posts back and report the result for each network separately from the publish result:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --verify \
  --source-url "<source URL>" --canonical-url "<canonical URL>"
```

`--verify` never publishes, retries, or removes a record. Each network gets one status: `verified`, `ambiguous`, `unverified`, or `submitted`. Never post again because a post is `ambiguous` or `unverified`; ask the user to check the account. `--record` appends the results to the posted log, and the duplicate check ignores them. The exit code is 3 when a network is `ambiguous` or `unverified`. The meaning of each status, what each network reads, and the report format are in [`resources/read-back.md`](resources/read-back.md).

### Move the posted folder

After the publish run and the read-back, move the folder of the post out of `draft/`:

```bash
node "$POSTHASTE_RESOURCES/move-posted.ts" --slug <slug>
```

This moves `.posthaste/draft/<slug>/` with all its files to `.posthaste/posted/<yyyy-mm-dd>-<slug>/` and prints the new path in `to`. Pass `--date <yyyy-mm-dd>` when the first publication was not today, and the same `--config` file as the rest of the run. The helper never overwrites a folder.

* Move the folder when at least one network published the post, also when other networks failed or are pending. An `ambiguous` or `unverified` read-back does not prevent the move.
* Do not move it after a dry run, a cancelled post, or a run in which every network failed.
* For X and Patreon, move it only after `record-manual-post.ts` recorded the post.
* When you publish the post to more networks later, use the files in the `posted/` folder. Do not move the folder back and do not change its date. The approval stays valid, because it compares hashes and not paths.

Use the new path in the final report and in every later link to the files.

## Cleanup

Keep the draft file after publishing, rephrasing, or cancellation. Keep any local image file as long as it is linked from the review table or useful for audit. A cancelled post stays in `draft/`. Do not move either file to `/tmp`, and do not commit them (see [Workspace and draft state](#workspace-and-draft-state)).

## Credential file precedence

Read credentials from lowest to highest precedence: global `~/.env` (only when the project sets `[credentials].use_global = true`), project `.env` in the current working project root, a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`, and existing process environment variables. Later files override matching keys, including empty values, while retaining unmatched keys from earlier files. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. Token helpers write only to the selected dotenv path, with their existing explicit write and permission checks. Files of a project cannot combine their own host or variable names with credentials of the user; see [Credentials of the user and files of the project](../posthaste-config/SKILL.md#credentials-of-the-user-and-files-of-the-project).

## Optional browser launcher

Posthaste opens links with the system browser when `[browser].launcher` is absent. A configured launcher is an argument array executed directly, without a shell. Network-specific `[networks.<network>].browser` overrides `[browser].default`; use network key `x` for X/Twitter. See [the browser configuration](../posthaste-config/SKILL.md#browser-configuration) for validation and examples. Configured launch failures stop the command; they never fall back to another browser profile. Only the global configuration `~/.config/posthaste/config.toml` may set `[browser].launcher`, because the launcher is a program that Posthaste runs. A project `.posthaste.toml` or a `--config` file that sets it stops the command with an error.

The adapter opens links for OAuth and X web intents. `--no-open` still prints the OAuth link, and X opens only with `--open`. It does not attach browser automation tools to the selected profile. For browser-assisted Patreon work, select the configured profile in the available browser tool; do not claim that launching a URL gives the tool control of that browser.
