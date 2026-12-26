# Network reference

Reference material for [`SKILL.md`](../SKILL.md). Read only the part you need. The rules in SKILL.md apply here too: never print credential values, and never publish without explicit confirmation.

<!-- cspell:ignore getaddrinfo ENOTFOUND nsec npub -->
<!-- cspell:words modposts -->

## Credential formats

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
| `DISCORD_WEBHOOK_URL` | Complete URL `https://discord.com/api/webhooks/<id>/<token>`, without a query. | Use **Copy Webhook URL** in the server settings again. |

Run `node "$POSTHASTE_RESOURCES/post-crosspost.ts" --check --to mastodon,bluesky` to test access without posting; `--preflight` is an alias. No message is required. This performs Bluesky server discovery and session authentication, Mastodon credential verification, LinkedIn person lookup, Reddit account lookup (refreshing a token in memory when needed), Threads account lookup, and Tumblr owned-blog access checks. HTTP requests have a 15-second timeout and refuse redirects. All selected checks are attempted, and failures are reported together. Nostr checks the signing key offline (hex or `nsec1`, with checksum and range) and reads one event from each relay without signing. It passes when at least one relay can be read, because Crosspost succeeds when at least one relay accepts the post, and it warns about each other relay by host name: connection failed, no answer, refused, or "requires authentication" (NIP-42). It fails only when no relay can be read, and then names the cause for each relay. It cannot prove that a relay will accept a signed event.

Raw errors and their likely causes:

| Raw error | Likely cause | Fix |
| --- | --- | --- |
| `getaddrinfo EAI_AGAIN https` or `ENOTFOUND https` | Host contains a scheme. | Remove `https://`. |
| `getaddrinfo ENOTFOUND` | Host typo or connection failure. | Check the host and connection. |
| `JSON.parse`, `Unexpected token <`, or non-JSON response | HTML from a web host, path, or trailing slash. | Use the bare API host and run `--check`. |
| Bluesky `401 Failed to create session` | Old handle after a custom-domain change or revoked app password. | Use the current full handle or DID, and create a new app password. |
| LinkedIn `401 Failed to retrieve person URN` | Expired or invalid access token. | Follow [LinkedIn token renewal](../SKILL.md#linkedin-token-renewal). |
| Mastodon `401` | Revoked token or token for another instance. | Create a token on the instance named by `MASTODON_HOST`. |
| Mastodon `403` in `--check` | The token has no scope to read the account. | Add `profile` or `read:accounts` to the application ([guide](network-setup/mastodon.md)). |
| Reddit "grant is missing scopes" | `REDDIT_AUTO_APPROVE=true`, but the grant lacks `read` or `modposts`. | Run the `refresh-token` skill with `--network reddit` again; a refresh does not add scopes. |

## Network behaviour

Nostr support uses short text notes only. Crosspost requires Node.js v22 or newer, `NOSTR_PRIVATE_KEY`, and `NOSTR_RELAYS`; this repository already targets a newer Node version. Do not attach images to Nostr posts.

The direct Reddit integration does not attach images. Tumblr attaches the image as an uploaded local file. Reddit defaults to a link post that points at the source URL; after the link post is created, it adds the long post text as a top-level comment. Pass `--reddit-no-comment` only when the Reddit post should be just the link card, and pass `--reddit-post-type self` only when a Reddit self/text post is desired. Threads attaches an image only from a public HTTPS URL: `--threads-image-url`, or the shared `--image-url`. Without one, Threads gets a text post with a link card. An image post has no link card, so put the link in the Threads text; the helper warns when it is missing. Alt text is required. When an approved local version exists (`--image-for threads=<path>` or `--image`), the public file must have the same bytes; the helper downloads and compares it before anything is published.

The Threads helper creates a media container, reads its status until it is `FINISHED` (at most about 5 minutes), publishes once, and reads the permalink from the API. A container in `ERROR` or `EXPIRED` is never published. If the permalink lookup fails after publishing, the post ID is kept and the URL is recorded as `unknown`; do not post again to get a link. Errors show the HTTP status, Graph error code, subcode, and message, never the token.

Discord posts one message to the channel of the webhook. The webhook decides the channel, name, and picture. Mentions such as `@everyone` stay plain text and notify nobody. An image is uploaded with its alt text, and Discord then shows no link preview, because the preview usually repeats the same article image. Without an image, Discord makes the preview itself. A failed or unclear request is never repeated. Crosspost also has a webhook option, but it cannot block mentions and does not report the link of the message, so Posthaste does not use it.

Keep unsupported-network implementations isolated in their own resource scripts. `post-crosspost.ts` is the coordinator for network selection, message-file routing, duplicate logging, and Crosspost-backed networks. Direct API platform details live in:

* `resources/post-reddit.ts`
* `resources/post-threads.ts`
* `resources/post-tumblr.ts`
* `resources/post-facebook.ts`
* `resources/post-instagram.ts`
* `resources/post-discord.ts` and `resources/discord-api.ts`
* `resources/meta-api.ts` (shared Meta requests, identity checks, and image validation)

When a direct network breaks, patch and test the matching platform script first. The coordinator should only pass CLI arguments, run the script, parse its JSON result, and record the posted URL. The coordinator invokes these direct scripts with `node` so they do not depend on a globally installed `tsx`.

Use configured networks from the resolved Posthaste TOML configuration plus the environment. The helper loads built-in skill defaults, then overlays the global files (`~/.config/skillwerk/config.toml`, then `~/.config/posthaste/config.toml`), the project files (`.skillwerk.toml`, then `.posthaste.toml`), environment-specific overrides such as `CROSSPOST_DOTENV`, and finally explicit CLI arguments. If `[posting].default_networks` is configured, `post` targets those networks by default. If it is not configured, the historical behaviour is preserved: the helper targets supported networks that have the required environment values available. An explicit `--to` list overrides `[posting].default_networks`. The list can contain the names of `[[posting.groups]]`, which expand to their networks.

The helper reads credentials only from the current process environment and the configured dotenv file. TOML `[networks.<network>.env]` values are environment variable names, not credential values.

## Environment variables

The CLI session is expected to expose whichever environment variables are needed for the configured target networks. These are the built-in default environment variable names; TOML may override the names under `[networks.<network>.env]`:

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
DISCORD_WEBHOOK_URL
META_GRAPH_API_VERSION
```

Every network also accepts an optional public profile link, `<NETWORK>_PROFILE_URL` (semantic key `profile_url`, for example `MASTODON_PROFILE_URL`). It must be a full `https://` URL. `--info` shows it, or a link derived from stored public values when it is not set.

The default dotenv path is `~/.env` when the project sets `[credentials].use_global = true`, and the project `.env` otherwise. The global `~/.env` loads only with `use_global = true`. The TOML key `[paths].dotenv` overrides the default, a `CROSSPOST_DOTENV` value already set in the environment overrides the TOML value, and the explicit `--dotenv` argument overrides all of them. The helper passes only the variables of the selected networks to Crosspost, and Crosspost does not read a dotenv file itself. Other variables in a dotenv file, such as `NODE_OPTIONS`, proxy settings, or `npm_config_*`, have no effect; set them in the process environment. The helper runs `npx` outside the project folder, so a project `.npmrc` or a local Crosspost copy is not used.

Crosspost reads fixed variable names such as `MASTODON_ACCESS_TOKEN`. When TOML renames one of these variables, for example `[networks.mastodon.env] access_token = "POSTHASTE_MASTODON_TOKEN"`, the helper copies the value of the configured variable to the name Crosspost reads, in the Crosspost child process only. `--dry-run` prints the name mapping, never the value.

The TOML key `[paths].posted_log` controls the posted-log path used by `post-crosspost.ts`, `check-posted-log.ts`, and `record-manual-post.ts`; explicit `--log-path` overrides it. Without `--to`, `check-posted-log.ts` reports against `[posting].default_networks` when it is configured, otherwise against all supported networks that TOML does not disable. It checks the manual networks `x` and `patreon` only when `--to` names them.

If `[posting].default_networks` names a network disabled with `[networks.<network>].enabled = false`, the runtime treats that as invalid configuration and exits before publishing. An explicit `--to` that names a disabled network also exits before publishing.

## Reddit

For Reddit, either provide a current `REDDIT_ACCESS_TOKEN` plus `REDDIT_USER_AGENT` and `REDDIT_SUBREDDIT`, or provide `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REFRESH_TOKEN`, `REDDIT_USER_AGENT`, and `REDDIT_SUBREDDIT` so the helper can refresh an access token before posting. Optional `REDDIT_FLAIR_ID` is passed through when present. Reddit posts default to link posts using `--canonical-url`, falling back to `--source-url`; use `--reddit-link-url` to override the target or `--reddit-post-type self` to publish a self/text post instead. For Reddit link posts, the helper submits the link first, then posts the draft text as a top-level comment on the new Reddit post. Use `--reddit-no-comment` to skip that comment.

Optional `REDDIT_AUTO_APPROVE=true` (semantic environment key `auto_approve`) enables approval only for the post just submitted. It defaults to false. Before submitting, the helper verifies the authenticated account and its moderator `posts` or `all` permission in the configured subreddit. After submission, it reads that exact post ID and checks its author and subreddit before calling `/api/approve`. It never scans the moderation queue or approves another account's posts. This needs OAuth scopes `identity submit read modposts`; reauthorise through `refresh-token --network reddit --scope "identity submit read modposts"` if the existing grant lacks them. Dry runs show the option without API calls. Approval or comment failure after submission is returned alongside the successful post URL so duplicate history still records the submission; inspect moderation state before retrying. These checks cannot prove `modposts` is granted until the approval call succeeds.

If Reddit is missing `REDDIT_REFRESH_TOKEN`, use the companion `refresh-token` skill with `--network reddit`. It runs a local loopback OAuth callback server, verifies `state`, never prints the refresh token, and writes it to the configured dotenv file only when explicitly run with `--write-env`.

## Threads

For Threads, `THREADS_APP_ID`, `THREADS_APP_SECRET`, and `THREADS_CLIENT_TOKEN` are app credentials, not enough to publish by themselves. Posting needs `THREADS_ACCESS_TOKEN` and `THREADS_USER_ID`. Optional `THREADS_ACCESS_TOKEN_EXPIRES_AT` records when the current long-lived token expires. The helper stops when it is in the past and warns when it expires within 7 days; refresh it with `refresh-token --network threads --refresh-existing` before then, because an expired token needs the browser flow. The public URL comes from the API permalink, never from `THREADS_USERNAME` and an ID.

If Threads is missing `THREADS_ACCESS_TOKEN` or `THREADS_USER_ID`, or the stored long-lived token is expired, use the companion `refresh-token` skill with `--network threads`. It uses the shared hosted callback page, verifies `state`, exchanges the short-lived token for a long-lived Threads token, never prints tokens, and writes the needed values to the configured dotenv file only when explicitly run with `--write-env`. If an existing long-lived token is still refreshable, run the companion with `--refresh-existing` to refresh it without a browser round trip.

## Tumblr

For Tumblr, `TUMBLR_CONSUMER_KEY` and `TUMBLR_CONSUMER_SECRET` are app credentials, not enough for this direct OAuth2 workflow. Posting needs `TUMBLR_ACCESS_TOKEN` and `TUMBLR_BLOG_IDENTIFIER`. Optional `TUMBLR_ACCESS_TOKEN_EXPIRES_AT` records when the current access token expires. Tumblr access tokens last about 40 minutes. Before publishing to Tumblr, the coordinator checks this time: when the token has expired or expires within 15 minutes, it runs `refresh-token --network tumblr --refresh-existing --write-env` with the configured dotenv file. This needs `TUMBLR_REFRESH_TOKEN`, `TUMBLR_CONSUMER_KEY`, and `TUMBLR_CONSUMER_SECRET`, and a private (`0600`) dotenv file. The new tokens are stored, not kept only in memory, because Tumblr returns a new refresh token and does not document whether the old one stays valid. If the refresh fails, Tumblr fails preflight with the next step.

If Tumblr is missing `TUMBLR_ACCESS_TOKEN`, `TUMBLR_REFRESH_TOKEN`, or `TUMBLR_BLOG_IDENTIFIER`, or the stored token is expired, use the companion `refresh-token` skill with `--network tumblr`. It uses the shared hosted callback page, verifies `state`, never prints tokens, and writes the needed values to the configured dotenv file only when explicitly run with `--write-env`. If an existing refresh token is available, run the companion with `--refresh-existing` to refresh without a browser round trip.

## Meta publishing

Use the direct Meta adapters through the coordinator, with network-specific draft files and the existing per-network posted log. Facebook supports Page text/link and single-photo posts. Instagram supports a single JPEG for a professional account linked to the configured Facebook Page. Neither adapter is an OAuth setup helper, and neither changes credentials.

Set `FACEBOOK_PAGE_ACCESS_TOKEN` and `FACEBOOK_PAGE_ID`; Instagram also needs `INSTAGRAM_USER_ID`. These names can be mapped through TOML like the other networks. Use a Page token, not the Facebook user token from an initial login.

When Facebook or Instagram needs setup, guide the user through [`resources/network-setup/meta.md`](network-setup/meta.md) one part at a time, in the main conversation: Instagram professional account and Page link, Meta app, Page token and IDs, then the check. Show the steps of one part, wait until the user says it is done, then continue. The user types the token and IDs into the dotenv file; never ask them to paste a token into the conversation, and never run the token exchange request, because it contains the app secret. After the last part, run `--ready --to facebook,instagram`. If a check fails, use the guide's troubleshooting table. The optional `META_GRAPH_API_VERSION` overrides the validated default `v27.0`; an empty or missing value uses the default. Keep all actual values in the caller's configured dotenv file. Run `--check --to facebook,instagram` to verify the Page token identity and the linked professional Instagram account without publishing. The Instagram check reads only the documented IG User fields `id` and `username`; the professional account type follows from the Page link, because only a professional account can be the Page's `instagram_business_account`. This does not prove publish permissions.

Use `--image` for an approved local Facebook photo, or `--image-url` for public HTTPS media. Both need approved alt text. Facebook local images are limited conservatively to 4 MB and JPEG, PNG, or GIF. Instagram requires public HTTPS JPEG media, at most 8 MB, with an aspect ratio from 4:5 to 1.91:1. Do not crop, resize, convert, or substitute the approved image without the user's approval. Make network versions only as described in [Image versions for each network](../SKILL.md#image-versions-for-each-network).

For Instagram, use the common `--image-url` when all selected networks can share that hosted image. If other networks use `--image`, supply its public counterpart with `--instagram-image-url`. The helper checks local JPEG dimensions before publishing and, for a real publication, downloads and validates the public JPEG and requires its bytes to match the approved local file. A local screenshot is not uploaded or hosted automatically. A dry run makes no network requests and cannot verify the public asset's availability; real publication checks it before any selected network is published.

The adapters use bounded requests, verify account identity, and do not retry a failed publish automatically. Instagram creates a media container, waits a bounded time for processing, then publishes once and looks up the permalink. If a publication response is ambiguous, inspect the target account before retrying. If publication succeeds but a permalink lookup fails, retain the returned ID and result instead of reposting to obtain a link. Facebook returns a stable fallback URL; for Instagram, the log then has the media ID and no URL.

Reference [Meta's content publishing guide](https://developers.facebook.com/documentation/instagram-platform/content-publishing), [Instagram image requirements](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media), and [Page photos](https://developers.facebook.com/docs/graph-api/reference/page/photos). Obtain fresh owner approval for the final text, target, image, and alt text before using any real publishing command.

## Posted log records

The script itself appends one line per attempted network to the posted log; no separate logging step is needed. The log defaults to:

```text
~/.local/share/posthaste-prepare-link/posted.jsonl
```

Each new line is one JSON event of schema version 1 ([`activity-event.v1.schema.json`](activity-event.v1.schema.json), a copy of the PosterBoy specification):

* `publication.created`: the network confirmed the post. Only this type counts for the duplicate check.
* `publication.failed`: the network was attempted and failed. It holds a `failure` with a fixed `message` (the detail from the network is shown only in the terminal) and a `code` (`auth`, `rate-limit`, `network`, `validation`, `rejected`, or `unknown`), and the length and hash of the text, never the text itself. Preflight failures and skipped networks are not attempts and are not logged.

Every event has an `id`, `occurredAt`, `producer`, `source` (`url`, `canonicalUrl`), and `publication` (`network` and, when known, `url` and `remoteId`). Events from one publish command share a `runId`. A value that is not known is left out. `publication.created` holds the complete published text in `content.text`, so do not publish a log of posts to closed groups. Notes for networks:

* Mastodon: the URL comes from a read of the new status (Crosspost can report a URL with a numeric account ID); if that read fails, the Crosspost URL is kept with a warning.
* Bluesky: after the post, the helper opens one more session to read the DID and the current handle of the account. `remoteId` is the AT URI, which stays valid when the handle changes. If that read fails, the entry has no `remoteId` and a warning is shown. An e-mail address in `BLUESKY_IDENTIFIER` is never logged.
* LinkedIn: `remoteId` is the URN that LinkedIn returned.
* Nostr: `remoteId` is the event ID in hexadecimal form. The `nostr:note1...` address is in `extensions.posthaste.uri`.
* Reddit: `remoteId` is the fullname (`t3_...`). The text comment of a link post is in `publication.parts`, with its own fullname (`t1_...`). If only the comment fails, the post is logged without the comment and the command ends with an error. Do not post again; add the comment by hand. The log then holds no text, because the text is not public.
* Discord: `remoteId` is the message ID. If the server ID cannot be read after the post, the entry has no `url` and a warning is shown. The webhook URL is never logged.
* X and Patreon: posts recorded by hand have `extensions.posthaste.manual` set to `true`.

The log is append-only, and older lines are never rewritten. Lines from earlier releases, with a `networks` object or only `mastodonUrl`, still count for the duplicate check. Releases before this format stop with an error when they read a log with new lines, and they publish nothing; update Posthaste instead of going back. Unreadable lines are skipped. `check-posted-log.ts` and `--info` report `logLines`: the number of legacy lines, events by type, events of a newer version, and skipped lines. If the log file has no final newline, the next event starts on a new line. Pass `--log-path` to both the check and publish scripts together if the user wants a non-default log location.

After each new line, the program in `[hooks].after_event` of the global configuration receives the event as one JSON line (see [the event hook](../../posthaste-config/SKILL.md#event-hook)). Dry runs, `--no-log`, and read-back records do not start it. `--info` shows the program as `afterEventProgram`.

To change the log location permanently, set `[paths].posted_log` with `posthaste-config`. Project setup can store the log in the project workspace, for example in `.posthaste/posted.jsonl`. A relative path in a configuration file starts at the folder of that file, so in `.posthaste.toml` it starts at the project root. Deleting the log deletes the duplicate-tracking history.

## Info output

The info output must include:

* global and project config paths and whether each file exists
* the explicit config path from `--config` and whether one was given (`explicitConfigPath`, `explicitConfigPresent`)
* the effective dotenv path
* the posted log path, whether it exists, and its line counts (`logLines`)
* effective default networks and provenance where available
* `networkGroups`: the configured groups and their networks
* configured supported networks
* network enabled or disabled state
* effective environment variable names
* supported network settings: transport, Crosspost flag when applicable, direct script when applicable, required environment variable option groups, missing environment variable names, character limit, image support, network-specific draft suffix, and a short description
* Crosspost-backed network names
* direct API network names
* unsupported network names, currently an empty list
* `profileLink` for each network: a public `url` with `kind` (`profile`, or `target` for the Reddit subreddit) and `source` (`configured` from `<NETWORK>_PROFILE_URL`, or `derived` from the stored Bluesky handle, Threads username, Tumblr blog, or Facebook Page ID), or a `note` that names the variable to set
* `oauthRedirects`: whether the `refresh-token` skill is installed, the shared hosted callback URLs, and for each network its redirect URI, flow (`loopback` or `hosted`), source (`default` or the saved variable), whether `--refresh-existing` works, and where to register the URI

Profile links and redirect URIs are public and may be printed. Never print other environment variable values, access tokens, private keys, relay URLs if they contain credentials, or other secret material.
