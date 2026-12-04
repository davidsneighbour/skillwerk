# Mastodon setup

<!-- cspell:ignore ENOTFOUND -->

Checked on 2026-12-04 against the [Crosspost README](https://github.com/humanwhocodes/crosspost) and the [Mastodon OAuth scopes](https://docs.joinmastodon.org/api/oauth-scopes/) page.

## What you have at the end

| Variable | Value |
| --- | --- |
| `MASTODON_HOST` | Bare host of your instance, for example `mas.to`. No `https://`, no path, no trailing slash. |
| `MASTODON_ACCESS_TOKEN` | Access token of an application on that instance |

## Steps

1. Sign in to your Mastodon instance in the browser.
2. Open the profile settings ("Edit profile" or "Preferences"), then **Development**.
3. Click **New application** and enter a name, for example `posthaste`.
4. In the scopes list, select:
   * `write:statuses` to post
   * `write:media` to attach images
   * `profile` (Mastodon 4.3 or newer) or `read:accounts`, so that the readiness check can read your account. Without it, the check fails with HTTP 403 even though posting works.
5. Click **Submit**, then open the new application.
6. Copy **Your access token** into `MASTODON_ACCESS_TOKEN`. You do not need the client key or client secret.
7. Set `MASTODON_HOST` to the host of the instance where you made the application. A token works only on that instance.

## Check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to mastodon
```

| Symptom | Fix |
| --- | --- |
| HTTP 401 | The token was revoked or belongs to another instance. Make a new application on the instance in `MASTODON_HOST`. |
| HTTP 403 | The token cannot read the account. Edit the application, add `profile` or `read:accounts`, and copy the new token. |
| `ENOTFOUND https` | Remove `https://` from `MASTODON_HOST`. |
