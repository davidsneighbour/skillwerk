# Tumblr

Network id: `tumblr`. Flow: hosted callback page (paste flow). `--refresh-existing` renews the access token with the stored refresh token, without a browser. Try it first. The `prepare-link` coordinator runs it by itself before it publishes when the access token expires within 15 minutes.

## Required tumblr app setup

The user needs a Tumblr app at [tumblr.com/oauth/apps](https://www.tumblr.com/oauth/apps). Tumblr does not accept `localhost` or `127.0.0.1` redirect URIs for this app, so the app's OAuth2 redirect URL must be the shared hosted callback page in [`../auth-site/`](../auth-site/README.md):

```text
https://posthaste-tokenrefresh.netlify.app/callback
```

The helper uses this URI by default. Tumblr requires the redirect URI in the authorization request to match the app registration exactly, including host, path, and trailing slash. If Tumblr shows a redirect URI error, ask the user for the registered redirect URI and rerun with `--redirect-uri` set to exactly that URI. The helper stores the URI it used as `TUMBLR_REDIRECT_URI`, so later runs reuse it.

The former `tumblr-refresh-token` skill used its own site, `https://boisterous-wisp-bf8cd6.netlify.app/callback`. An app that still has that URI registered either needs the shared URI above, or a run with `--redirect-uri` set to the old URI while that site exists.

## Values

Required before the browser flow and before `--refresh-existing` (option or dotenv):

* `TUMBLR_CONSUMER_KEY` (`--consumer-key`)
* `TUMBLR_CONSUMER_SECRET` (`--consumer-secret`)

Also required before `--refresh-existing`: `TUMBLR_REFRESH_TOKEN`.

Optional: `TUMBLR_BLOG_IDENTIFIER` (`--blog-identifier`). Without it, the helper stores the primary blog from `/user/info`.

Stored on success:

* `TUMBLR_ACCESS_TOKEN`
* `TUMBLR_REFRESH_TOKEN`, because Tumblr returns a new one on every exchange
* `TUMBLR_ACCESS_TOKEN_EXPIRES_AT`
* `TUMBLR_BLOG_IDENTIFIER`
* `TUMBLR_CONSUMER_KEY` and `TUMBLR_CONSUMER_SECRET`
* `TUMBLR_REDIRECT_URI` after a browser flow

Default scopes: `basic write offline_access`.

## Commands

Renew without a browser:

```bash
node skills/refresh-token/scripts/refresh-token.ts --network tumblr --write-env --refresh-existing
```

Browser flow, when no refresh token is stored or Tumblr rejects it:

```bash
node skills/refresh-token/scripts/refresh-token.ts --network tumblr --write-env
```

Report the dotenv path, updated key names, blog identifier, and expiry time. Then check readiness without publishing:

```bash
node skills/prepare-link/resources/post-crosspost.ts --ready --to tumblr
```
