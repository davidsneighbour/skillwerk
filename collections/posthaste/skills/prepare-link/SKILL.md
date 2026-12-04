---
name: prepare-link
description: Take a URL, pull its title/description/tags and the page's own article image (og:image, falling back to a screenshot), and draft a social post in Patrick's voice with topic hashtags derived from the linked page. Publishes through @humanwhocodes/crosspost or direct platform APIs only after explicit confirmation, attaches the selected image on networks that support images, and keeps a durable per-network log of what has already been posted so the same link is never reposted to the same network by accident. Use for `/prepare-link`, "post this link", "share this article", or "make a post about this page".
metadata:
  version: "1.14.0"
---

Turn a single URL into one confirmed social post: fetch the
page's own metadata and article image (a screenshot only as a fallback), draft an interesting long-form post
in Patrick's voice with topic hashtags, attach the selected image on networks that
support images, publish through `@humanwhocodes/crosspost` or direct platform
APIs only after explicit confirmation, and log each network so the URL does
not get reposted to the same place later.

## Resource paths

Resolve `POSTHASTE_RESOURCES` from this skill's actual base directory before running examples. For a Claude installation, this is commonly `POSTHASTE_RESOURCES="$HOME/.claude/skills/prepare-link/resources"`; other installers use a different skills directory. In this repository, use `POSTHASTE_RESOURCES="$PWD/collections/posthaste/skills/prepare-link/resources"`. Do not assume that a consuming project contains `skills/`.

<!-- cspell:ignore getaddrinfo ENOTFOUND EACCES ENOSPC mktemp nsec npub -->

## Credential values

The coordinator validates every selected target before publishing, including during `--dry-run`. Invalid formats are rejected without changing values. Diagnostics show variable names, source layers/files, and failed rules only. Bluesky app-password format is a warning because server authentication is authoritative.

| Variable | Required format | Fix |
| --- | --- | --- |
| `MASTODON_HOST` | Bare host, such as `mas.to`; no scheme, path, or trailing slash. A port is permitted when needed. | Remove `https://` and any trailing `/`. |
| `BLUESKY_HOST` | Bare PDS/API host, such as `bsky.social`; never `bsky.app`. | Use `bsky.social` or your account's PDS host. |
| `BLUESKY_IDENTIFIER` | Current full handle with a dot, a `did:plc:` or `did:web:` DID, or an email address; no leading `@`. | Use the current profile handle. A custom domain replaces the old handle. |
| `BLUESKY_PASSWORD` | App password `xxxx-xxxx-xxxx-xxxx` (warning only). | Create one at [Bluesky app-password settings](https://bsky.app/settings/app-passwords). |
| `NOSTR_PRIVATE_KEY` | Private key as 64 hex characters or as an `nsec1` key. Never the public `npub1` key. | Copy the private key again from your Nostr client. |
| `NOSTR_RELAYS` | Comma-separated `wss://` relay URLs, no quotes around each relay. | Write `wss://a.example,wss://b.example`, not `"wss://a.example","wss://b.example"`. |
| `REDDIT_SUBREDDIT` | Name without `r/` or `/r/`. | Remove the prefix. |
| `TUMBLR_BLOG_IDENTIFIER` | Blog name or host without a scheme or path. | Remove `https://` and any path. |

Run `node "$POSTHASTE_RESOURCES/post-crosspost.ts" --check --to mastodon,bluesky` to test access without posting; `--preflight` is an alias. No message is required. This performs Bluesky server discovery and session authentication, Mastodon credential verification, LinkedIn person lookup, Reddit account lookup (refreshing a token in memory when needed), Threads account lookup, and Tumblr owned-blog access checks. HTTP requests have a 15-second timeout and refuse redirects. All selected checks are attempted, and failures are reported together. Nostr checks the signing key offline (hex or `nsec1`, with checksum and range) and reads one event from each relay without signing. It passes when at least one relay can be read, because Crosspost succeeds when at least one relay accepts the post, and it warns about each other relay by host name: connection failed, no answer, refused, or "requires authentication" (NIP-42). It fails only when no relay can be read, and then names the cause for each relay. It cannot prove that a relay will accept a signed event.

Before a publishing run, and when the user asks whether everything is ready to post, run the readiness check described in [Readiness check](#readiness-check). It covers more than `--check`: setup, token expiry, and local problems.

Before a real publish to more than one remaining target, the coordinator runs preflight automatically. By default, any failed check stops the whole run before anything is published, and the error lists the networks that are ready. Do not drop a network on your own: ask the user in the main conversation whether to publish only to the ready networks. If they agree, rerun with `--skip-unready`, which skips the failing networks and publishes to the others. `--dry-run` checks formats locally and makes no online requests.

Preflight cannot guarantee that a later publish will succeed: write permissions, service changes, or rate limits can still cause a failure. Networks are independent, so a failure on one network does not stop the others. The coordinator reports every failure at the end with a safe cause and exits with status 1. Before you retry, check the failed account, because an ambiguous failure can still have published. The posted log skips the networks that succeeded, so a rerun posts only to the missing ones.

Failures on this computer are named as local problems before any network or credential cause: a read-only file system (`EROFS`), a full disk (`ENOSPC`), npm without write permission (`EACCES`), `npx` not found, or an npm registry or package-version error. When the npm cache is not writable and `npm_config_cache` is not set, the coordinator creates a new private temporary cache (mode `0700`) for that run, says so, and deletes it afterwards. Never point `npm_config_cache` at a fixed shared path such as one directly in `/tmp`: another user could prepare it with poisoned packages that npx then runs.

| Raw error | Likely cause | Fix |
| --- | --- | --- |
| `getaddrinfo EAI_AGAIN https` or `ENOTFOUND https` | Host contains a scheme. | Remove `https://`. |
| `getaddrinfo ENOTFOUND` | Host typo or connection failure. | Check the host and connection. |
| `JSON.parse`, `Unexpected token <`, or non-JSON response | HTML from a web host, path, or trailing slash. | Use the bare API host and run `--check`. |
| Bluesky `401 Failed to create session` | Old handle after a custom-domain change or revoked app password. | Use the current full handle or DID, and create a new app password. |
| LinkedIn `401 Failed to retrieve person URN` | Expired or invalid access token. | Follow the LinkedIn renewal section below. |
| Mastodon `401` | Revoked token or token for another instance. | Create a token on the instance named by `MASTODON_HOST`. |
| Mastodon `403` in `--check` | The token has no scope to read the account. | Add `profile` or `read:accounts` to the application ([guide](resources/network-setup/mastodon.md)). |
| Reddit "grant is missing scopes" | `REDDIT_AUTO_APPROVE=true`, but the grant lacks `read` or `modposts`. | Run the `reddit-refresh-token` skill again; a refresh does not add scopes. |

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

## Supported networks

This skill currently publishes through Crosspost to:

* `mastodon`
* `bluesky`
* `linkedin`
* `nostr`

It publishes through direct platform APIs, not Crosspost, to:

* `reddit`
* `threads`
* `tumblr`
* `facebook` (Facebook Page)
* `instagram` (professional account linked to that Page)

Nostr support uses short text notes only. Crosspost requires Node.js v22 or
newer, `NOSTR_PRIVATE_KEY`, and `NOSTR_RELAYS`; this repository already targets
a newer Node version. Do not attach images to Nostr posts.

The direct Reddit integration does not attach images.
Tumblr attaches the image as an uploaded local file. Reddit defaults to a link post that points at the source URL;
after the link post is created, it adds the long post text as a top-level
comment. Pass `--reddit-no-comment` only when the Reddit post should be just
the link card, and pass `--reddit-post-type self` only when a Reddit self/text
post is desired.
Threads attaches an image only from a public HTTPS URL: `--threads-image-url`, or the shared `--image-url`. Without one, Threads gets a text post with a link card. An image post has no link card, so put the link in the Threads text; the helper warns when it is missing. Alt text is required. When an approved local version exists (`--image-for threads=<path>` or `--image`), the public file must have the same bytes; the helper downloads and compares it before anything is published.

The Threads helper creates a media container, reads its status until it is `FINISHED` (at most about 5 minutes), publishes once, and reads the permalink from the API. A container in `ERROR` or `EXPIRED` is never published. If the permalink lookup fails after publishing, the post ID is kept and the URL is recorded as `unknown`; do not post again to get a link. Errors show the HTTP status, Graph error code, subcode, and message, never the token.

X (Twitter) is not a supported network above and is never included in the
default `post` command or the multi-network confirmation table. The X API
requires a paid tier to publish, so this skill does not call it at all. See
[X (Twitter) manual posting](#x-twitter-manual-posting) below for the
link-based workaround, which only activates when the user explicitly names
Twitter or X.

Patreon is likewise never included in the default `post` command, the
multi-network confirmation table, or the default posted-log dedup checks;
a published Patreon post is recorded afterwards with `record-manual-post.ts`. Patreon has
no public post-creation API for third-party apps and no stable composer URL
to navigate to directly, so this skill drives a real browser through
Playwright instead: it clicks Patreon's own Post button to mint a new draft,
fills it in, and stops before the publish button. See
[Patreon browser-assisted posting](#patreon-browser-assisted-posting) below,
which only activates when the user explicitly names Patreon.

Keep unsupported-network implementations isolated in their own resource
scripts. `post-crosspost.ts` is the coordinator for network selection,
message-file routing, duplicate logging, and Crosspost-backed networks. Direct
API platform details live in:

* `resources/post-reddit.ts`
* `resources/post-threads.ts`
* `resources/post-tumblr.ts`
* `resources/post-facebook.ts`
* `resources/post-instagram.ts`
* `resources/meta-api.ts` (shared Meta requests, identity checks, and image validation)

When a direct network breaks, patch and test the matching platform script
first. The coordinator should only pass CLI arguments, run the script, parse
its JSON result, and record the posted URL. The coordinator invokes these
direct scripts with `node` so they do not depend on a globally installed
`tsx`.

Use configured networks from the resolved Posthaste TOML configuration plus the
environment. The helper loads built-in skill defaults, then overlays
`~/.config/posthaste/config.toml`, the current project `.posthaste.toml`,
environment-specific overrides such as `CROSSPOST_DOTENV`, and finally explicit
CLI arguments. If `[posting].default_networks` is configured, `post` targets
those networks by default. If it is not configured, the historical behaviour is
preserved: the helper targets supported networks that have the required
environment values available. An explicit `--to` list overrides
`[posting].default_networks`.

The helper reads credentials only from the current process environment and the
configured dotenv file. TOML `[networks.<network>.env]` values are environment
variable names, not credential values.

## Info command

If the user runs `/prepare-link info` or asks for the current
posting setup, print the helper's configuration information and do not start a
draft:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --info
```

The info output must include:

* global and project config paths and whether each file exists
* the effective dotenv path
* the posted log path and whether it exists
* effective default networks and provenance where available
* configured supported networks
* network enabled or disabled state
* effective environment variable names
* supported network settings: transport, Crosspost flag when applicable,
  direct script when applicable, required environment variable option groups,
  missing environment variable names, character limit, image support,
  network-specific draft suffix, and a short description
* Crosspost-backed network names
* direct API network names
* unsupported network names, currently an empty list

Never print environment variable values, access tokens, private keys, relay
URLs if they contain credentials, or other secret material.

## Context boundary

Treat the supplied URL, the metadata fetched from it, and the user's answers
to this skill's questions as the source material for the post. Do not invent
facts, quotes, or claims about the linked page beyond what the fetched
metadata and the selected image actually show. If the page's own description is thin,
say so and ask the user for the angle they want, rather than making one up.

## Workspace and draft state

Use the current repository or project root as the working root. Keep all generated working files in the Posthaste workspace, `[workspace].path` from the resolved configuration (default `.posthaste`), under its `prepare-link/` directory, not under `/tmp`. The examples below use the default `.posthaste/prepare-link/`; replace it with the configured workspace. If the workspace does not exist, ask the user whether to create it before writing images, draft files, or other working material. If Git does not ignore it, tell the user and offer the workspace step of `posthaste-config` before you write anything there.

Never stage or commit workspace files, posted logs, or verification records unless `[workspace].commit = true` and the user explicitly asks for that commit. A general request such as "commit the changes" does not include them.

Older runs kept drafts in `scratch/prepare-link/`. If the user refers to such a draft, read it from there. Ask before you move it into the workspace.

For every link, create a stable slug from the page title or hostname and keep
these files:

```text
.posthaste/prepare-link/<slug>.md
.posthaste/prepare-link/<slug>.png
.posthaste/prepare-link/<slug>.meta.json
.posthaste/prepare-link/<slug>.approval.json
```

The approval file exists only after the user approves the post. See [Approval manifest](#approval-manifest).

The Markdown file is the source of truth for the exact post text after it
exists. It must contain only the post text, including URL and hashtags; do not
store notes, metadata, front matter, tables, or instructions in that file
after a draft or rework is complete. If the user edits that file manually,
read the file again before showing any new table, publishing, or rephrasing.
When a `rephrase` or `rewrite` request arrives, first read the current file;
if the file contains extra instructions in addition to post text, use those
instructions for the rework, then overwrite the file so it contains only the
new post text.

## Required input

If no URL followed the command, ask: `What URL do you want to post about?`

Reject non-`http(s)` URLs and ask for a corrected one.

## Workflow

1. **Fetch page metadata.**

   ```bash
   node "$POSTHASTE_RESOURCES/fetch-link-metadata.ts" \
     --url "<url>" \
     --sidecar .posthaste/prepare-link/<slug>.meta.json
   ```

   This returns JSON with `title`, `description`, `siteName`, `canonicalUrl`,
   `finalUrl`, `ogImage`, `ogImageAlt`, `ogImageSource`, and `tags` (from the page's own `keywords` meta tag
   and any `article:tag` entries). Use `canonicalUrl` (falling back to
   `finalUrl`) as the stable identifier for dedup and logging in the next
   step. Always pass `--sidecar` using the same `<slug>` as the draft file, so
   `post-crosspost.ts` can default the Reddit title to this page's own
   `title` instead of the draft's first line (see
   [Network length handling](#network-length-handling)).

   If the fetch fails (network error, non-2xx status, timeout), report the
   failure and ask the user how to proceed. Do not fabricate metadata to
   route around a failed fetch.

2. **Check the posted log before doing any more work.**

   ```bash
   node "$POSTHASTE_RESOURCES/check-posted-log.ts" \
     --url "<canonicalUrl>"
   ```

   To check specific target networks, pass:

   ```bash
    --to mastodon,bluesky,linkedin,nostr,reddit,threads,tumblr
   ```

   If the URL was already posted to some networks, surface the posted and
   missing network lists. Already-posted networks do not block posting to
   missing networks. For example, if a draft was already posted to Mastodon and
   the user says `post to bluesky linkedin nostr`, use the same workspace draft
   and image, then publish only to Bluesky, LinkedIn, and Nostr. Do not
   silently repost to a network that is already logged unless the user
   explicitly asks to force a repost.

3. **Choose the image.**

   Use this order. See [Image handling](#image-handling) for details.

   1. The page's own article image: `ogImage` from step 1 (from `og:image`, or `twitter:image` when there is no `og:image`). This is the default.
   2. Another image from the article, such as its header image, when the user names one or when `ogImage` is missing or unusable.
   3. A screenshot of the page, only when no usable page image exists, when the page image fails the format or size check, or when the user asks for one.

   Take a screenshot only for case 3:

   ```bash
   node "$POSTHASTE_RESOURCES/screenshot-site.ts" \
     --url "<url>" \
     --output .posthaste/prepare-link/<slug>.png
   ```

   Use the workspace path described above. Default viewport is
   1280x800; pass `--full-page` only if the user asks for the whole page
   rather than the fold. Known limitation: cookie-consent banners and other
   overlays are not dismissed automatically, since that needs page-specific
   JavaScript. Show the selected image in the review table before
   asking for publish confirmation, so the user can catch a wrong, banner-dominated,
   or broken image and ask for another one instead of publishing it blind.

4. **Get topic hashtags from the `hashtags` skill.**

   Do not create hashtags in this skill. Use the `hashtags` skill with the canonical URL (or final URL) as the input, in limited mode with its default of 5 tags, and in its lowercase `#` hashtag format. For example, `"open source"` becomes `#opensource` and `"TypeScript"` becomes `#typescript`. Use the tags it returns, in its order, as the hashtags for the post. Metadata tags from step 1 are not a source for hashtags, and do not tell the user that hashtags came from metadata or were missing from it.

   If the user asks for a different number of hashtags, pass that number to `hashtags`. If `hashtags` returns fewer than 5 tags, use only those tags and do not add filler tags. If `hashtags` returns an `ERROR:` line, or the page is too thin to support useful hashtags, show the error and ask the user for the desired angle or for readable content rather than publishing with filler tags.

5. **Draft the post.**

   Use the fetched title, description, and your own reading of the page's
   subject to write one interesting, concrete social post — a specific
   detail or a point of view, not just a restated headline or "Check this
   out:". Avoid hype, clickbait phrasing, and unsupported claims. Include the
   `canonicalUrl` (or `finalUrl`) in the post text so readers can reach the
   source. Write in Patrick's voice: plain-spoken, specific, sceptical of
   hype, direct, British English by default. If a voice-editing skill is
   available in this session, prefer running the draft through it before
   presenting it; otherwise apply that same profile directly.

   Default length target:

   ```text
   target: 400-450 characters on the first draft
   hard ceiling: 500 characters (Mastodon)
   ```

   Keep the complete Mastodon draft, including the URL and hashtags, within 500 characters. Aim for 400-450 characters on the first draft to leave room for edits. The same default draft targets Mastodon and LinkedIn, so use the Mastodon ceiling even though LinkedIn allows more. Do not pad a thin link just to hit the target. Use shorter network-specific variants for networks with tighter limits.

   Write the exact draft, including URL and hashtags, to:

   ```text
   .posthaste/prepare-link/<slug>.md
   ```

   This default draft should target Mastodon and LinkedIn. Bluesky and Nostr
   have much shorter limits, so if the default draft is too long and either
   network is a target, create shorter variants at:

   ```text
   .posthaste/prepare-link/<slug>.bluesky.md
   .posthaste/prepare-link/<slug>.nostr.md
   ```

   Keep the same URL and appropriate topic hashtags in short variants unless
   there is no room. If there is not enough room for all hashtags, remove them from the end of the list first, because `hashtags` returns them in order of priority. Nostr is text-only through Crosspost, so its variant
   should stand on its own without relying on an attached image. If a
   network-specific file exists, treat it as the source of truth for that
   network and read it again before publishing or rephrasing.

6. **Present the draft for confirmation.**

   Do not use a fenced code block for the review. Show a Markdown table with
   two columns: `label` and `text`. The left-column labels must be:

   * `post`
   * `hashtags`
   * `image`
   * `alt text`

   The `post` row must show the exact post text from the draft file, the
   character count, and a link to the draft file when it exists. Preserve
   paragraph breaks in the table cell with `<br><br>` if needed. The `hashtags`
   row must list the selected lowercase hashtags exactly as they appear in the
   post. The `image` row must include a small rendered preview, the image source
   (page image with its URL, other article image, or screenshot with the
   fallback reason), and a link to the image URL or local file. When a network
   gets its own version, list each version with its network, a preview, its
   operations, and its approval state. Do not show raw `<img>` markup, escaped HTML, or a code
   span in place of the preview. Use the renderer's actual image mechanism
   (Markdown image syntax, raw HTML only when it renders as an image, an image
   attachment, or the available local-image display tool) so the user can see
   the image before confirming. The `alt text` row must show the exact
   alt text that would be sent with the image.

   When multiple networks are available, include network readiness in the
   `post` row or an additional `networks` row: configured networks, already
   posted networks, missing networks, which message file each network will use,
   and character counts against each network's limit.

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
   cancel
   ```

   Treat the command names as exact commands. The editable slugs are `post`,
   `hashtags`, `image`, and `alt-text`. `post` publishes to every configured
   supported network that has not already been logged for the URL. `post to
   <network...>` publishes only to the named network or networks. `rephrase`
   and `rewrite` are aliases for the same revision flow.

7. **Read the posts back.** After publishing, run `post-crosspost.ts --verify
   --record` for the article and report each network's status apart from the
   publish result. See [Read posts back](#read-posts-back). Do not post again
   because a post is `ambiguous` or `unverified`; ask the user to check the
   account.

## Image handling

The page's own article image is the default attachment. `fetch-link-metadata.ts` returns it as `ogImage`, an absolute `http(s)` URL taken from `og:image:secure_url`, `og:image`, `og:image:url`, `twitter:image`, or `twitter:image:src`, in that order. `ogImageSource` names the tag it came from. A screenshot often shows only navigation and a cover image, so use it only as the fallback described in step 3.

Pass the page image to the publishing helper with `--image-url`. Crosspost 1.1.0 or newer downloads the URL for Mastodon, Bluesky, and LinkedIn. Before anything is published, the helper downloads the URL once to check it and uploads that temporary file to Tumblr. Crosspost accepts only PNG, JPEG, and GIF images up to 20 MB from `http:` or `https:` URLs. Tumblr also accepts WebP. If the page image uses another format or is larger than 20 MB, the helper stops before it publishes anything. Tell the user this in the review table, and offer another article image or a screenshot.

Never replace an approved article image with a screenshot, or with any other image, without asking. When you fall back to a screenshot, state the reason in the `image` row, for example "no og:image on the page" or "og:image is WebP and Mastodon is selected".

Alt text describes the selected image, not the page. A page image is often a title card: describe what it shows, including any text in it. If `ogImageAlt` exists, start from it and check it against the image. To look at the image, you may save a copy to `.posthaste/prepare-link/<slug>.page-image.<ext>`; publishing still uses `--image-url`. For a screenshot, describe what it actually shows (page title or section), not content outside the capture. Never invent alt text that does not match the image. Keep the image credit when the page names a photographer or source, for example in the alt text or the post.

If the user wants a different image, collect a local image path or a public image URL, and alt text for it. Use `--image` for a local path and `--image-url` for a URL. Never pass both.

### Image versions for each network

Networks have different image limits: format, file size, aspect ratio, and pixel count. [`resources/image-requirements.md`](resources/image-requirements.md) lists them with sources; `resources/image-rules.ts` holds the values the helpers use. Check the selected image against every selected network that takes images before you show the review table.

Prerequisite: `resources/prepare-image.ts` needs the `sharp` package in the current project. Check whether `node_modules/sharp` exists. If it does not, do not install it yourself. Give the user `npm install --save-dev sharp` and wait until they confirm the install.

1. **Get a local copy.** For a page image, save a copy to `.posthaste/prepare-link/<slug>.page-image.<ext>`. Keep the original file unchanged.
2. **Check it.** This writes nothing:

   ```bash
   node "$POSTHASTE_RESOURCES/prepare-image.ts" \
     --input .posthaste/prepare-link/<slug>.page-image.jpg \
     --to mastodon,bluesky,instagram
   ```

   Each network gets a list of `issues`. An empty list means the original fits.
3. **Make versions for the networks that need them.** Crop by default. Pad (add borders) only when the user asks for it, with `--fit pad` and optionally `--pad-colour #rrggbb`. Use `--position top|bottom|left|right` when the centre crop would cut off the subject.

   ```bash
   node "$POSTHASTE_RESOURCES/prepare-image.ts" \
     --input .posthaste/prepare-link/<slug>.page-image.jpg \
     --to mastodon,bluesky,instagram \
     --write --out-dir .posthaste/prepare-link --slug <slug> \
     --alt "<alt text>" --credit "<credit, if any>"
   ```

   This writes `<slug>.<network>.jpg` (or `.png`) only for networks that need a version, and the manifest `<slug>.images.json`. The manifest records the source and each version: SHA-256, dimensions, bytes, format, every operation (crop box, padding, resize, encoder settings), whether the encoding is lossy, the alt text, the credit, and the approval state. EXIF orientation is applied, colours are converted to sRGB, and metadata such as GPS location is removed.
4. **Show every version and ask for approval.** Show each version with a rendered preview, its network, and its operations, next to the original. A crop removes part of the image, so the user must see it. If the user rejects a crop, offer another `--position` or `--fit pad`. Never use generative editing, never redraw or invent content, and never retouch documentary photos.
5. **Record the approval** after the user approves the versions:

   ```bash
   node "$POSTHASTE_RESOURCES/prepare-image.ts" \
     --approve --manifest .posthaste/prepare-link/<slug>.images.json \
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

Treat requests to revise the text, change hashtags, change the image, or
cancel as not being publishing confirmation.

Immediately before publishing, read the draft file again and restate the exact
post text and image details in the review table format. Never publish without
explicit confirmation.

When the user says `edit post`, ask them to edit the linked draft file or
provide replacement text. When they are done, read the file again and show the
table again. When the user says `edit hashtags`, update the hashtags in the
draft file so the file remains the exact publishable post, then show the table
again. If the user asks for new or more hashtags instead of supplying them, get them from the `hashtags` skill as in step 4. When the user says `edit image`, collect or create a replacement image
path, update the image row, and show the table again. When the user says
`edit alt-text`, collect replacement alt text and show the table again.

When the user says `rephrase <instructions>` or `rewrite <instructions>`,
read the current draft file or relevant network-specific draft file, revise
only the post text according to the user's conditions, keep the URL and
appropriate hashtags unless the instruction says otherwise, write the revised
post back to the same draft file, and show the table again. If the draft file
contains additional instructions because the user edited them into it, combine
those instructions with the command conditions for the rewrite, then overwrite
the file with only the revised post.
Never publish without explicit confirmation.

### Approval manifest

Directly after the user approves the post, record what they approved. Use the same draft, image, and alt-text options as the publish command, and `--to` with the networks the drafts are for. This can include networks that still need setup or that the user wants to post to later:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" \
  --message-file .posthaste/prepare-link/<slug>.md \
  --image-url "<ogImage>" \
  --image-alt "<approved alt text>" \
  --source-url "<canonicalUrl>" \
  --to mastodon,bluesky,threads \
  --record-approval .posthaste/prepare-link/<slug>.approval.json
```

This publishes nothing and needs no credentials. The manifest stores the canonical URL, the approved networks, the SHA-256 of the exact text for each network (after network files such as `<slug>.bluesky.md` are applied), the SHA-256 of the image each network gets (a local file, or the bytes downloaded from an image URL), and the alt text. It never contains credentials.

Then publish with `--approval .posthaste/prepare-link/<slug>.approval.json`. Directly before the first network is published, the coordinator compares everything again. If a draft, an image, the alt text, or the canonical URL changed, nothing is published and the error names the network and the changed item. Show the user the current version. Record the approval again only after the user approves it again; never record it again only to get past the check.

The approved networks and the networks of one run are separate lists. With `--approval`, `--to` names the networks for this run and must contain approved networks only. Without `--to`, the run uses all approved networks. Approved networks that are not in the run and not in the posted log are reported as pending; they do not block the run. A dry run does not download image URLs, so it compares their images only in a real run.

Use the manifest whenever time passes between approval and publishing, for example when you prepare several articles first and publish them later, or when a network needs setup or reauthentication first. Never take a list of networks from one site as a default for another.

## Publishing

The CLI session is expected to expose whichever environment variables are
needed for the configured target networks. These are the built-in default
environment variable names; TOML may override the names under
`[networks.<network>.env]`:

```text
MASTODON_ACCESS_TOKEN
MASTODON_HOST
BLUESKY_HOST
BLUESKY_IDENTIFIER
BLUESKY_PASSWORD
LINKEDIN_ACCESS_TOKEN
NOSTR_PRIVATE_KEY
NOSTR_RELAYS
REDDIT_ACCESS_TOKEN
REDDIT_USER_AGENT
REDDIT_SUBREDDIT
REDDIT_CLIENT_ID
REDDIT_CLIENT_SECRET
REDDIT_REFRESH_TOKEN
THREADS_APP_ID
THREADS_APP_SECRET
THREADS_CLIENT_TOKEN
THREADS_ACCESS_TOKEN
THREADS_USER_ID
THREADS_ACCESS_TOKEN_EXPIRES_AT
THREADS_USERNAME
TUMBLR_ACCESS_TOKEN
TUMBLR_REFRESH_TOKEN
TUMBLR_ACCESS_TOKEN_EXPIRES_AT
TUMBLR_BLOG_IDENTIFIER
FACEBOOK_PAGE_ACCESS_TOKEN
FACEBOOK_PAGE_ID
INSTAGRAM_USER_ID
META_GRAPH_API_VERSION
```

The default dotenv path is `~/.env`. The TOML key `[paths].dotenv` overrides
it, a `CROSSPOST_DOTENV` value already set in the environment overrides the
TOML value, and the explicit `--dotenv` argument overrides all of them. The
helper then runs Crosspost with `CROSSPOST_DOTENV` set to this effective path,
so Crosspost and the direct scripts read the same file.

Crosspost reads fixed variable names such as `MASTODON_ACCESS_TOKEN`. When TOML
renames one of these variables, for example
`[networks.mastodon.env] access_token = "POSTHASTE_MASTODON_TOKEN"`, the helper
copies the value of the configured variable to the name Crosspost reads, in the
Crosspost child process only. `--dry-run` prints the name mapping, never the
value.

The TOML key `[paths].posted_log` controls the posted-log path used by
`post-crosspost.ts`, `check-posted-log.ts`, and `record-manual-post.ts`;
explicit `--log-path` overrides it. Without `--to`, `check-posted-log.ts`
reports against `[posting].default_networks` when it is configured, otherwise
against all supported networks that TOML does not disable. It checks the
manual networks `x` and `patreon` only when `--to` names them.

If `[posting].default_networks` names a network disabled with
`[networks.<network>].enabled = false`, the runtime treats that as invalid
configuration and exits before publishing. An explicit `--to` that names a
disabled network also exits before publishing.

For Reddit, either provide a current `REDDIT_ACCESS_TOKEN` plus
`REDDIT_USER_AGENT` and `REDDIT_SUBREDDIT`, or provide
`REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REFRESH_TOKEN`,
`REDDIT_USER_AGENT`, and `REDDIT_SUBREDDIT` so the helper can refresh an
access token before posting. Optional `REDDIT_FLAIR_ID` is passed through when
present. Reddit posts default to link posts using `--canonical-url`, falling
back to `--source-url`; use `--reddit-link-url` to override the target or
`--reddit-post-type self` to publish a self/text post instead. For Reddit link
posts, the helper submits the link first, then posts the draft text as a
top-level comment on the new Reddit post. Use `--reddit-no-comment` to skip
that comment.

<!-- cspell:words modposts -->

Optional `REDDIT_AUTO_APPROVE=true` (semantic environment key `auto_approve`) enables approval only for the post just submitted. It defaults to false. Before submitting, the helper verifies the authenticated account and its moderator `posts` or `all` permission in the configured subreddit. After submission, it reads that exact post ID and checks its author and subreddit before calling `/api/approve`. It never scans the moderation queue or approves another account's posts. This needs OAuth scopes `identity submit read modposts`; reauthorise through `reddit-refresh-token --scope "identity submit read modposts"` if the existing grant lacks them. Dry runs show the option without API calls. Approval or comment failure after submission is returned alongside the successful post URL so duplicate history still records the submission; inspect moderation state before retrying. These checks cannot prove `modposts` is granted until the approval call succeeds.

If Reddit is missing `REDDIT_REFRESH_TOKEN`, use the companion
`reddit-refresh-token` skill. It runs a local loopback OAuth callback
server, verifies `state`, never prints the refresh token, and writes it to the
configured dotenv file only when explicitly run with `--write-env`.

For Threads, `THREADS_APP_ID`, `THREADS_APP_SECRET`, and
`THREADS_CLIENT_TOKEN` are app credentials, not enough to publish by
themselves. Posting needs `THREADS_ACCESS_TOKEN` and `THREADS_USER_ID`.
Optional `THREADS_ACCESS_TOKEN_EXPIRES_AT` records when the current long-lived
token expires. The helper stops when it is in the past and warns when it expires
within 7 days; refresh it with `threads-refresh-token --refresh-existing`
before then, because an expired token needs the browser flow. The public URL
comes from the API permalink, never from `THREADS_USERNAME` and an ID.

If Threads is missing `THREADS_ACCESS_TOKEN` or `THREADS_USER_ID`, or the
stored long-lived token is expired, use the companion
`threads-refresh-token` skill. It runs a local loopback OAuth callback
server, verifies `state`, exchanges the short-lived token for a long-lived
Threads token, never prints tokens, and writes the needed values to the
configured dotenv file only when explicitly run with `--write-env`. If an
existing long-lived token is still refreshable, run the companion with
`--refresh-existing` to refresh it without a browser round trip.

For Tumblr, `TUMBLR_CONSUMER_KEY` and `TUMBLR_CONSUMER_SECRET` are app
credentials, not enough for this direct OAuth2 workflow. Posting needs
`TUMBLR_ACCESS_TOKEN` and `TUMBLR_BLOG_IDENTIFIER`. Optional
`TUMBLR_ACCESS_TOKEN_EXPIRES_AT` records when the current access token
expires. Tumblr access tokens last about 40 minutes. Before publishing to
Tumblr, the coordinator checks this time: when the token has expired or expires
within 15 minutes, it runs `tumblr-refresh-token --refresh-existing --write-env`
with the configured dotenv file. This needs `TUMBLR_REFRESH_TOKEN`,
`TUMBLR_CONSUMER_KEY`, and `TUMBLR_CONSUMER_SECRET`, and a private (`0600`)
dotenv file. The new tokens are stored, not kept only in memory, because
Tumblr returns a new refresh token and does not document whether the old one
stays valid. If the refresh fails, Tumblr fails preflight with the next step.

If Tumblr is missing `TUMBLR_ACCESS_TOKEN`, `TUMBLR_REFRESH_TOKEN`, or
`TUMBLR_BLOG_IDENTIFIER`, or the stored token is expired, use the companion
`tumblr-refresh-token` skill. It runs a local loopback OAuth callback
server, verifies `state`, never prints tokens, and writes the needed values to
the configured dotenv file only when explicitly run with `--write-env`. If an
existing refresh token is available, run the companion with
`--refresh-existing` to refresh without a browser round trip.

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" \
  --message-file .posthaste/prepare-link/<slug>.md \
  --image-url "<ogImage>" \
  --image-alt "Concise description of the selected image" \
  --source-url "<canonicalUrl>" \
  --canonical-url "<canonicalUrl>" \
  --approval .posthaste/prepare-link/<slug>.approval.json
```

Leave out `--approval` only when no approval was recorded, and then publish only directly after the user's confirmation. See [Approval manifest](#approval-manifest).

Use `--to mastodon`, `--to bluesky,linkedin`, `--to nostr`, `--to
reddit,threads,tumblr`, or similar when the user names specific networks. If
the user says only `post`, omit `--to` so the helper publishes to every
configured supported network that is not already logged.

If a Bluesky or Nostr variant exists at `<slug>.bluesky.md` or
`<slug>.nostr.md`, the helper uses it automatically. You can also pass
explicit network-specific files:

```bash
--message-file-bluesky .posthaste/prepare-link/<slug>.bluesky.md
--message-file-nostr .posthaste/prepare-link/<slug>.nostr.md
--message-file-reddit .posthaste/prepare-link/<slug>.reddit.md
--message-file-threads .posthaste/prepare-link/<slug>.threads.md
--message-file-tumblr .posthaste/prepare-link/<slug>.tumblr.md
```

For a screenshot or another local image, replace the `--image-url` line with `--image .posthaste/prepare-link/<slug>.png`. The helper rejects `--image` together with `--image-url`, requires `--image-alt` for both, and pins `@humanwhocodes/crosspost@^1.1.0` so that npx does not reuse an older cached release without `--image-url`.

The helper skips `--image`, `--image-url`, and `--image-alt` for Nostr and Reddit. Threads uses only a public image URL, as described in [Supported networks](#supported-networks). Reddit uses a link post by default rather than uploading the
image as media, then adds the long post text as a comment.

Pass `--force` only when the user explicitly wants to repost to a network that
is already logged. Pass `--no-log` only if the user explicitly does not want
this post tracked.

On success, the script itself appends a per-network record to the posted log —
no separate logging step is needed. The log defaults to:

```text
~/.local/share/posthaste-prepare-link/posted.jsonl
```

one JSON object per line. New records include a `networks` object keyed by
network name, with the public `url` and, when known, the platform post `id`.
For Mastodon, the URL comes from a read of the new status (Crosspost can report
a URL with a numeric account ID); if that read fails, the Crosspost URL is kept
with a warning. For Nostr, the URL is the `nostr:note1...` ID that Crosspost
reports. Older Mastodon-only records with `mastodonUrl` are still treated
as Mastodon posts. If the log file has no final newline, the next record
starts on a new line. Pass `--log-path` to both the check and publish scripts
together if the user wants a non-default log location.

To change the log location permanently, set `[paths].posted_log` with `posthaste-config`. Project setup can store the log in the project workspace, for example in `.posthaste/posted.jsonl`. A relative path resolves against the current working directory, which is the project root when you run from there. Deleting the log deletes the duplicate-tracking history.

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

The helper enforces these limits before publishing. If the main draft is too
long for Bluesky, Nostr, Threads, or Tumblr, create or ask the user to edit the
matching network-specific file before posting there.

For Reddit's title, `post-crosspost.ts` defaults `--title` to the `title`
field in the `<slug>.meta.json` sidecar written in step 1 (the page's own
fetched title), not the draft's first line. That sidecar is only consulted
when no explicit `--title` is passed. Pass `--title` explicitly to override it
— for example when the page's title is missing, generic (e.g. "Home"), or the
user asks for something else — or when publishing straight to
`resources/post-reddit.ts` without going through `post-crosspost.ts` and
therefore without sidecar lookup.

## Meta publishing

Use the direct Meta adapters through the coordinator, with network-specific draft files and the existing per-network posted log. Facebook supports Page text/link and single-photo posts. Instagram supports a single JPEG for a professional account linked to the configured Facebook Page. Neither adapter is an OAuth setup helper, and neither changes credentials.

Set `FACEBOOK_PAGE_ACCESS_TOKEN` and `FACEBOOK_PAGE_ID`; Instagram also needs `INSTAGRAM_USER_ID`. These names can be mapped through TOML like the other networks. Use a Page token, not the Facebook user token from an initial login.

When Facebook or Instagram needs setup, guide the user through [`resources/network-setup/meta.md`](resources/network-setup/meta.md) one part at a time, in the main conversation: Instagram professional account and Page link, Meta app, Page token and IDs, then the check. Show the steps of one part, wait until the user says it is done, then continue. The user types the token and IDs into the dotenv file; never ask them to paste a token into the conversation, and never run the token exchange request, because it contains the app secret. After the last part, run `--ready --to facebook,instagram`. If a check fails, use the guide's troubleshooting table. The optional `META_GRAPH_API_VERSION` overrides the validated default `v27.0`. Keep all actual values in the caller's configured dotenv file. Run `--check --to facebook,instagram` to verify the Page token identity and the linked professional Instagram account without publishing. The Instagram check reads only the documented IG User fields `id` and `username`; the professional account type follows from the Page link, because only a professional account can be the Page's `instagram_business_account`. This does not prove publish permissions.

Use `--image` for an approved local Facebook photo, or `--image-url` for public HTTPS media. Both need approved alt text. Facebook local images are limited conservatively to 4 MB and JPEG, PNG, or GIF. Instagram requires public HTTPS JPEG media, at most 8 MB, with an aspect ratio from 4:5 to 1.91:1. Do not crop, resize, convert, or substitute the approved image without the user's approval. Make network versions only as described in [Image versions for each network](#image-versions-for-each-network).

For Instagram, use the common `--image-url` when all selected networks can share that hosted image. If other networks use `--image`, supply its public counterpart with `--instagram-image-url`. The helper checks local JPEG dimensions before publishing and, for a real publication, downloads and validates the public JPEG and requires its bytes to match the approved local file. A local screenshot is not uploaded or hosted automatically. A dry run makes no network requests and cannot verify the public asset's availability; real publication checks it before any selected network is published.

The adapters use bounded requests, verify account identity, and do not retry a failed publish automatically. Instagram creates a media container, waits a bounded time for processing, then publishes once and looks up the permalink. If a publication response is ambiguous, inspect the target account before retrying. If publication succeeds but a permalink lookup fails, retain the returned ID and result instead of reposting to obtain a link. Facebook returns a stable fallback URL; Instagram records an unknown URL when necessary.

Reference [Meta's content publishing guide](https://developers.facebook.com/documentation/instagram-platform/content-publishing), [Instagram image requirements](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media), and [Page photos](https://developers.facebook.com/docs/graph-api/reference/page/photos). Obtain fresh owner approval for the final text, target, image, and alt text before using any real publishing command.

## X (twitter) manual posting

X's posting API requires a paid developer tier, so this skill never calls it
and X/Twitter is not part of the `post` command, the network readiness table,
or the default posted-log dedup checks described above. A post that the user
published is recorded afterwards (step 5), and `check-posted-log.ts --to x`
finds it. Only start this flow when the
user explicitly names Twitter or X, for example "post this to twitter" or
"post to x" — never offer it as part of the default network list.

Prerequisites: `resources/post-twitter-intent.ts` needs two npm packages in the current project:

* `twitter-text` validates message length with X's weighted-character algorithm. Without it, step 2 exits with a one-line message that asks for `npm install --save-dev twitter-text`.
* `smol-toml` is loaded through the shared Posthaste config loader that the script imports. Without it, step 2 fails with a raw `ERR_MODULE_NOT_FOUND` stack trace for `smol-toml`, not with an install hint.

Before step 2, check whether both packages exist in the current project's `node_modules`. If one is missing, do not install it yourself. Give the user the commands for the missing packages, and wait until they confirm that the install is done:

```bash
npm install -D smol-toml
npm install -D twitter-text
```

1. Check whether the existing draft (`<slug>.md`) already fits in 280
   characters including the URL and hashtags. If it does not, write a short
   variant to:

   ```text
   .posthaste/prepare-link/<slug>.twitter.md
   ```

   Keep the `canonicalUrl` (or `finalUrl`) in the text itself — that is the
   only way an image preview can appear, since the intent link below cannot
   attach a local file. X only renders a card image if the linked page
   exposes its own `og:image`/`twitter:image` metadata; if the fetched
   metadata from step 1 had no `ogImage`, tell the user the tweet will be
   text-and-link only, with no image preview.

   Do not eyeball the 280-character budget by counting the raw text. X counts
   length using its own weighted-character algorithm, which the next step
   validates for real, but the most common trap worth avoiding while drafting
   is: X auto-detects any bare domain-like substring as a link and always
   counts it as exactly 23 characters, no matter how long or short it really
   is. A brand name that happens to read like a domain (e.g. "Footer.design")
   trips this even when it is only mentioned in prose, not meant as a link —
   it gets t.co-shortened to 23 characters same as the real URL, which can
   inflate the total well past what a plain character count suggests. Prefer
   not repeating the site's own domain-styled name in the body text when the
   real URL is already in the post.

2. Build the web-intent link:

   ```bash
   node "$POSTHASTE_RESOURCES/post-twitter-intent.ts" \
     --message-file .posthaste/prepare-link/<slug>.twitter.md
   ```

   This validates the message with X's own weighted-length algorithm (via the
   official `twitter-text` package), not a raw character count, and prints
   JSON with `intentUrl`, `characters` (raw), `weightedLength` (what X
   actually enforces), `maxChars` (280 by default), `detectedUrls` (every
   substring X will treat as a link, including accidental domain-like
   mentions), and `opened`. The script fails if `weightedLength` is over the
   limit and lists `detectedUrls` in the error so the cause is visible;
   shorten or reword the `.twitter.md` variant and rerun rather than
   truncating on its behalf or trusting a manual character count.

3. Ask the user whether to open the link now or just receive it:

   * To open a browser directly, add `--open` to the same command.
   * Otherwise, hand the printed `intentUrl` to the user as a Markdown link
     so they can open it themselves.

   Either way, the user still has to review the prefilled compose dialog and
   press "Post" themselves — nothing is published automatically.

4. Do not record anything yet and do not tell the user the post was
   published. Report only that the intent link was generated (and opened, if
   requested); the actual publish happens outside this session.

5. When the user sends the URL of the published post, record it so that the
   duplicate check knows about it. Match it to the article by the source URL
   of the most recent `.twitter.md` draft in this conversation; if that is not
   clear, ask which article it belongs to. Then run:

   ```bash
   node "$POSTHASTE_RESOURCES/record-manual-post.ts" \
     --url "<source URL>" --network x \
     --post-url "https://x.com/<user>/status/<id>"
   ```

   The helper accepts `x.com` and `twitter.com` links, stores the post as
   `https://x.com/<user>/status/<id>` with `manual: true`, and refuses a second
   record for the same article unless `--force` is given. It never publishes.

## Patreon browser-assisted posting

Patreon has no public API for creating posts on a third-party app's behalf,
so this skill never calls a Patreon API and Patreon is not part of the `post`
command, the network readiness table, or the default posted-log dedup checks
described above. A post that the user published is recorded afterwards
(step 12), and `check-posted-log.ts --to patreon` finds it. Only start this flow when the user explicitly names
Patreon, for example "post this to patreon" or "post to patreon" — never
offer it as part of the default network list.

This flow drives a real, visible browser through the Playwright MCP tools
available in this session (not a spawned Node script) so it can fill the
actual composer form. It never automates the login step and never stores or
reads a Patreon username or password anywhere, including `.env`: login pages
are exactly where sites run bot detection (CAPTCHA, device checks, 2FA), a
scripted login risks getting the account flagged or locked, and a stored
password is a full-account credential, far more sensitive than the
post-scoped session it would replace. The human always completes login by
hand in the automated browser window.

Patreon has no stable "new post" composer URL to store and reuse: clicking
the Post nav button (the sidebar item with the `IconPosts` icon and the
label "Post") mints a brand-new draft with a fresh, one-time URL every time
it is clicked. Never save, hardcode, or reuse a composer URL observed from a
previous run — always reach the composer by clicking the Post button, and
always locate that button by its accessible role and name from a live
snapshot, never by CSS class name. Patreon's class names in the rendered DOM
(for example `sc-c7e2141-1`, `frEUhw`) are build-hashed and churn on every
deploy, so a selector copied from one session will not survive to the next.

1. **Resolve configuration.**

   ```bash
   node "$POSTHASTE_RESOURCES/patreon-config.ts"
   ```

   This reads `PATREON_LOGIN_URL` (optional, defaults to
   `https://www.patreon.com/login`) and `PATREON_DASHBOARD_URL` (optional, no
   default) from the configured dotenv file and prints `{ network, loginUrl,
   dashboardUrl }`. `PATREON_DASHBOARD_URL` only needs to be set if the page
   Patreon lands you on right after login does not already show the Post nav
   button — for example if the account also has a fan-facing landing page.
   Leave it unset and rely on step 4's fallback unless a run demonstrates it
   is needed.

2. **Open the browser and check login state.** Navigate to `loginUrl` in a
   visible (non-headless) browser session. Take a snapshot. If the page
   already shows a creator-area page rather than a login form, the existing
   session is still valid — skip to step 4.

3. **Hand off for manual login.** If a login form is showing, tell the user
   the browser is open on Patreon's login page and ask them to log in
   themselves (credentials, 2FA, CAPTCHA, whatever Patreon asks for), then
   reply with something like `go ahead` when done. Do not read, fill, or
   guess at any username or password field yourself. Wait for that reply
   before continuing; do not poll or retry login-state checks in a loop.

4. **Reach a page with the Post nav button.** Take a snapshot of the current
   page. If it shows the Post nav button, stay here. If not and
   `dashboardUrl` was resolved in step 1, navigate there and snapshot again.
   If the button still is not visible, ask the user to navigate to a
   creator-area page where it is, then continue.

5. **Click Post to mint a new draft.** Click the Post nav button found in
   step 4. This immediately creates a new post on Patreon's side and
   navigates to its one-time composer URL — treat that URL as disposable,
   never reused across runs. If this flow is cancelled or fails after this
   click, tell the user an empty draft may have been left in their Patreon
   posts list and that they may want to delete it manually.

6. **Derive the title, body, and tags from the draft.** Take a snapshot of
   the fresh composer to see the live fields — do not rely on selectors from
   a previous run, since Patreon's DOM can change between sessions. Start
   from the draft text at `<slug>.md` (or a `<slug>.patreon.md` variant, same
   convention as the other networks' short variants, if the user wants
   Patreon-specific wording), but do not paste it in verbatim:

   * **Title.** Write a short, distinct headline, not the draft's full first
     paragraph verbatim — a full sentence lifted as-is reads as an oversized
     wall of bold text in Patreon's composer. Target roughly 70-80
     characters, one line, no trailing period. For example, a draft opening
     with "Footer.design is a whole gallery for the bit of the website
     people usually treat as the cupboard under the stairs: useful…"
     becomes a title like "footer.design - a collection of design
     inspirations for website footers". Use the user's own title if they
     gave one instead.
   * **Body.** Use the rest of the draft text, excluding the trailing
     hashtag line (a line consisting only of `#tag #tag ...`) — those move
     to the tags field in the next bullet instead of staying in the post
     text. Do not edit the underlying `<slug>.md` file to remove the
     hashtag line; this exclusion only applies to what gets typed into the
     Patreon body field.
   * **Tags.** Take the same hashtags, strip the leading `#` from each, and
     enter them one at a time into the composer's "Add tags" field.

   If the composer exposes a file/image upload control, attach the
   selected image as a local file (a saved copy of the page image, or the
   screenshot `<slug>.png`) — clicking the toolbar's Image button opens an
   in-panel picker with its own "Browse" button; that inner "Browse" button
   is what triggers the actual native file chooser Playwright can hand
   files to, not the toolbar button itself. If no image control is found in
   the snapshot, skip the image and say so in the report rather than failing
   the run.

7. **Confirm the URL is a real link, not plain text.** Patreon's editor has
   auto-linked a bare URL on its own line asynchronously in testing, a
   second or two after typing — take a snapshot after a short wait and check
   whether the URL now appears as a `link` node with the right `href`. Only
   if it is still plain text after that, select it (click into the line,
   `End`, `Shift+Home`) and use the toolbar's Link control to link it
   manually. When deleting the hashtag line from the body (previous step),
   removing the trailing empty paragraph can occasionally touch the
   paragraph above it — take a snapshot afterward and confirm the URL
   paragraph is still intact with its link before moving on.

8. **Add the post to the creator's "Links" collection, if it already
   exists.** Open the "Add to collection" control and check its current
   selection. If a collection named "Links" is already listed, select it
   (leave it selected if the account setup already defaults to it). If no
   such collection exists yet, tell the user rather than creating a new
   collection yourself — creating a persistent, audience-visible collection
   is a bigger step than selecting an existing one and should be a decision
   the user makes explicitly.

9. **Show the filled form for review.** Take a fresh snapshot or screenshot
   of the composer after filling it and present it to the user the same way
   the confirmation table shows other networks' drafts, so they can see
   exactly what was typed into the live page.

10. **Stop before publishing.** Never click Publish, Post, Submit, or any
    equivalent control in the Patreon composer, no matter what confirmation
    phrase the user gives in this flow — publishing is always a manual click
    the human makes themselves. Leave the browser tab open on the filled
    composer and tell the user it is ready for them to review and publish.

11. **Do not log this as posted yet.** The skill never confirms that the
    post went live, so do not write a Patreon record now. Report only that
    the draft was filled in and is ready for manual review and publishing,
    not that it was published.

12. **Record it when the user sends the URL.** After the user publishes and
    sends the post URL, record it:

    ```bash
    node "$POSTHASTE_RESOURCES/record-manual-post.ts" \
      --url "<source URL>" --network patreon \
      --post-url "https://www.patreon.com/posts/<slug>-<id>"
    ```

## Final checks

Before publishing, verify:

* the final post text matches the version the user approved
* the final post text was read from the draft file after the user's latest
  edit, rephrase, or confirmation
* the post is within each target network's character range
* any network-specific draft was read from its file after the user's latest
  edit, rephrase, or confirmation
* the selected hashtags came from the `hashtags` skill or from the user, are present in the post text, lowercase, and genuinely relevant, not generic filler
* the selected image is the page's article image, or the review table states why
  another image or a screenshot is used
* the image fits every selected network, or an approved version from
  `prepare-image.ts` is passed with `--image-for` for each network that needs one
* the image exists or its URL is reachable, has alt text that describes it, and
  was shown to the user before this confirmation step
* the URL was checked against the posted log for the target networks, and if a
  target network was already posted, the user explicitly chose to force a repost
* no secrets, tokens, credentials, or private paths are exposed
* the user explicitly confirmed publishing

If a check fails, do not publish. Explain the issue and ask for the smallest
needed correction.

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
```

If no URL can be extracted for a network, report `unknown`; the post is still
logged for that network, so a duplicate check will still work.

### Read posts back

A successful publish call means only that the network accepted the request.
After publishing, read the posts back and report the result for each network
separately from the publish result:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --verify \
  --source-url "<source URL>" --canonical-url "<canonical URL>"
```

`--verify` takes the latest logged post per network for the article (limit it
with `--to`), reads it through the network's API, and prints JSON. It never
publishes, retries, or removes a record. Each network gets one status:

* `verified`: the post exists, belongs to the configured account, contains the
  article link, and every image has alt text.
* `ambiguous`: the post was not found (deleted, not public, or a wrong ID), or
  it belongs to another account, has no article link, or has an image without
  alt text. Check the account before you do anything; never post again only
  because of this status.
* `unverified`: the read failed, for example because of a network error or an
  expired token. The post can still exist.
* `submitted`: the network has no read-back. LinkedIn allows reading member
  posts only to approved partners; X and Patreon posts are recorded by hand.
  Records with the URL `unknown` are also `submitted`.

What each network reads:

| Network | Read | Account check |
| --- | --- | --- |
| Mastodon | `GET /api/v1/statuses/:id` | status account equals `verify_credentials` |
| Bluesky | `getPosts` on `public.api.bsky.app`, by DID | author DID equals the resolved `BLUESKY_IDENTIFIER` |
| Threads | media fields `owner`, `text`, `link_attachment_url`, `alt_text`, `permalink` | owner equals `THREADS_USER_ID` |
| Tumblr | `GET /v2/blog/{blog}/posts/{id}` (NPF blocks) | read from the configured blog |
| Reddit | `GET /api/info` (needs the `read` scope) | author equals `/api/v1/me`, subreddit equals `REDDIT_SUBREDDIT` |
| Facebook | post fields `permalink_url`, `message`, `from`, and `/attachments` | `from` equals `FACEBOOK_PAGE_ID` |
| Instagram | media fields `media_type`, `permalink`, `owner`, `alt_text` | owner equals `INSTAGRAM_USER_ID`; captions have no links, so the link is not checked |
| Nostr | `REQ` by event ID on each relay in `NOSTR_RELAYS` | event `pubkey` equals the public key of `NOSTR_PRIVATE_KEY` |

Reddit refuses the read with HTTP 403 when the grant has no `read` scope; the
result then names the `reddit-refresh-token` command with the right scopes.

`--record` appends one line with the results to the posted log. That line has a
`verification` object and no `networks` object, so the duplicate check ignores
it. The exit code is 3 when a network is `ambiguous` or `unverified`. Report:

```text
Read back:
- mastodon: verified <public URL>
- reddit: unverified (<reason>)
- linkedin: submitted
```

## Cleanup

Keep the draft file after publishing, rephrasing, or cancellation. Keep any
local image file as long as it is linked from the review table or useful for
audit. Do not move either file to `/tmp`, and do not commit them (see [Workspace and draft state](#workspace-and-draft-state)).

## Credential file precedence

Read credentials from lowest to highest precedence: global `~/.env`, project `.env` in the current working project root, a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`, and existing process environment variables. Later files override matching keys, including empty values, while retaining unmatched global keys. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. Token helpers write only to the selected dotenv path, with their existing explicit write and permission checks.
