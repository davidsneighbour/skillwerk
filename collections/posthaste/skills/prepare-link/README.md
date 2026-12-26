# Direct network credentials

This note records the practical credential setup for
`prepare-link`. The skill itself is the source of truth for the
posting workflow; this file is only a quick operator map.

## Readiness

Run `node resources/post-crosspost.ts --ready` to see, for each selected network, whether it is ready, needs setup, or needs reauthentication, and which local problems (workspace, npm cache) block a run. Add `--offline` to skip online checks. The result is JSON without credential values; exit code 3 means something needs attention.

## Images

The page's own article image is the default. `resources/prepare-image.ts` (needs `sharp` in the project) checks an image against each network's limits and writes approved versions for networks that need them; pass them with `--image-for <network>=<path>`. Limits and sources are in `resources/image-requirements.md`.

## Approval

After the user approves a post, `node resources/post-crosspost.ts --record-approval <slug>.approval.json` (with the same draft and image options) stores the SHA-256 of the text and image for each network, the alt text, and the canonical URL. A publish with `--approval <slug>.approval.json` checks all of it again directly before the first network and publishes nothing when something changed. `--to` then names the networks for this run; it must be a subset of the approved networks.

## Workspace folders

Every post has its own folder in the workspace: `draft/<slug>/` until it is published, then `posted/<yyyy-mm-dd>-<slug>/`. `node resources/move-posted.ts --slug <slug>` moves it after the first successful publish.

## Working networks

* Mastodon through Crosspost
* Bluesky through Crosspost
* LinkedIn through Crosspost
* Nostr through Crosspost
* Reddit through `resources/post-reddit.ts`
* Threads through `resources/post-threads.ts`
* Tumblr through `resources/post-tumblr.ts`
* Discord (one channel through a webhook) through `resources/post-discord.ts`

Reddit uses:

```bash
node skills/refresh-token/scripts/refresh-token.ts --network reddit --write-env
```

It stores `REDDIT_REFRESH_TOKEN` in `~/.env` without printing it.

Threads and Tumblr both reject `localhost`/`127.0.0.1` OAuth redirect URIs, so the same helper uses one shared hosted Netlify callback page for them instead of a local loopback server. See `skills/refresh-token/auth-site/README.md` for the deployed callback URL and deploy commands.

```bash
node skills/refresh-token/scripts/refresh-token.ts --network threads --write-env
node skills/refresh-token/scripts/refresh-token.ts --network tumblr --write-env
```

Both store their tokens in `~/.env` without printing them. The hosted
callback page is a static, client-side-only page; it never stores or
transmits the OAuth `code`/`state` anywhere itself.

Threads text posts do not reliably auto-attach a link preview via the API,
so `post-crosspost.ts` passes `--canonical-url`/`--source-url` through as
`--link-attachment` for Threads automatically. Tumblr posts support an
optional `--image`/`--image-alt` local file attachment via NPF multipart
upload. When `post-crosspost.ts` receives `--image-url`, it downloads the image once before anything is published, checks its format, and uploads that temporary file to Tumblr.

Crosspost networks accept `--image` for a local file or `--image-url` for a public `http:` or `https:` image URL, for example the page's `og:image`. The helper pins `@humanwhocodes/crosspost@^1.1.0`, the first release with `--image-url`. Crosspost accepts only PNG, JPEG, and GIF images up to 20 MB. A WebP image works for Tumblr alone, but the helper stops before publishing when a Crosspost network is also selected.

## Browser-Assisted networks (not an API integration)

* Patreon through Playwright MCP, driven live by the agent — see
  [Patreon browser-assisted posting](resources/patreon-posting.md).

Patreon has no public post-creation API for third-party apps and no stable
composer URL — clicking Patreon's own Post nav button mints a fresh draft
with a one-time URL every time, so that URL can never be stored or reused.
The flow clicks that button itself instead. `.env` only needs
`PATREON_LOGIN_URL` (optional, overrides the default login page) and
`PATREON_DASHBOARD_URL` (optional, only if the post-login landing page does
not already show the Post nav button). No Patreon username or password is
ever stored — login happens by hand in the automated browser window, and the
skill always stops before the final Publish click.
