# Threads

Network id: `threads`. Flow: hosted callback page (paste flow). `--refresh-existing` renews the long-lived token without a browser, but only before it expires. After expiry, only the browser flow works.

## Required threads app setup

The user needs a Meta app with the Threads API enabled. Meta rejects `localhost` and `127.0.0.1` redirect URIs for this app type (`URL Blocked: This redirect failed because the redirect URI is not whitelisted`), so the app's OAuth redirect URI must be the shared hosted callback page in [`../auth-site/`](../auth-site/README.md):

```text
https://posthaste-tokenrefresh.netlify.app/callback
```

The helper uses this URI by default. Threads requires the redirect URI in the authorization request to match the app registration exactly, including host, path, and trailing slash. If Threads shows a redirect URI error, ask the user for the registered redirect URI and rerun with `--redirect-uri` set to exactly that URI. The helper stores the URI it used as `THREADS_REDIRECT_URI`, so later runs reuse it.

## Values

Required before the browser flow (option or dotenv):

* `THREADS_APP_ID` (`--app-id`)
* `THREADS_APP_SECRET` (`--app-secret`)

`THREADS_CLIENT_TOKEN` is an app credential that the helper does not need.

Required before `--refresh-existing`: `THREADS_ACCESS_TOKEN`.

Stored on success:

* `THREADS_ACCESS_TOKEN`
* `THREADS_USER_ID`
* `THREADS_ACCESS_TOKEN_EXPIRES_AT`
* `THREADS_USERNAME` when the API returns it
* `THREADS_APP_ID` and `THREADS_APP_SECRET` when they were given
* `THREADS_REDIRECT_URI` after a browser flow

Default scopes: `threads_basic,threads_content_publish`.

## Commands

Browser flow:

```bash
node skills/refresh-token/scripts/refresh-token.ts --network threads --write-env
```

Renew before expiry, without a browser:

```bash
node skills/refresh-token/scripts/refresh-token.ts --network threads --write-env --refresh-existing
```

Report the dotenv path, updated key names, user id, and expiry time. Then check readiness without publishing:

```bash
node skills/prepare-link/resources/post-crosspost.ts --ready --to threads
```
