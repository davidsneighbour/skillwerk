# Auth site

Static OAuth callback microsite for the `refresh-token` skill, deployed as one Netlify site and shared by every network whose app does not accept a loopback redirect URI. Threads (Meta) and Tumblr reject `localhost` and `127.0.0.1`, so they redirect to this page. Reddit uses a local loopback server and does not use this site.

## Design

* `callback.html` and `callback.js` run entirely in the browser. The script reads `code`, `state`, and `error` from the URL, shows them for copying, and makes no network requests (`connect-src 'none'`). Netlify serves static files only and stores nothing.
* The script is a separate same-origin file because the Content Security Policy (`script-src 'self'`) blocks inline scripts.
* The helper prefixes the OAuth `state` with the network id, for example `tumblr.<random>`, so the page can name the network. The random part protects the flow; the prefix is not secret.
* `netlify.toml` rewrites `/` to `/callback` (status 200) and sets security headers (`noindex`, `no-referrer`, a locked-down CSP).
* No secrets reach this site. Only the short-lived OAuth `code` and the `state` pass through the URL; the token exchange happens locally in `scripts/refresh-token.ts`.

## Currently deployed at

```text
https://posthaste-tokenrefresh.netlify.app
```

This URL is the `HOSTED_CALLBACK_URI` default in `scripts/oauth.ts`. Register its `/callback` path as the redirect URI in each hosted network's app:

```text
https://posthaste-tokenrefresh.netlify.app/callback
```

Netlify account: `quickies`. The `.netlify/` link state in this folder is ignored by Git. On a new machine, run `netlify link --id c77b009c-2b09-43dd-b807-019513602ba1` to reuse this site. A fresh `netlify sites:create` mints a new URL; if you do that, update `HOSTED_CALLBACK_URI`, this file, the network references, and the redirect URI in every hosted network's app.

## Deploying

All commands run from inside this directory.

First time only, to create a new site (only if the site above no longer exists):

```bash
cd skills/refresh-token/auth-site
netlify login
netlify sites:create --account-slug quickies
```

To redeploy after you edit `callback.html`, `callback.js`, or `netlify.toml`:

```bash
cd skills/refresh-token/auth-site
netlify deploy --prod --dir . --no-build
```

To confirm which Netlify site this folder is linked to:

```bash
cd skills/refresh-token/auth-site
netlify status
```
