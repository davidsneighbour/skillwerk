# Bluesky setup

Checked on 2026-12-04 against the [Crosspost README](https://github.com/humanwhocodes/crosspost). Bluesky's own help pages could not be read, so the menu names come from the Crosspost README.

Bluesky needs no developer app. You use your handle and an app password. Never use your login password.

## What you have at the end

| Variable | Value |
| --- | --- |
| `BLUESKY_HOST` | The server of your account: `bsky.social` for accounts hosted by Bluesky, or the host of your own PDS. Never `bsky.app`. |
| `BLUESKY_IDENTIFIER` | Your current full handle (for example `name.bsky.social` or your own domain), without `@` |
| `BLUESKY_PASSWORD` | An app password in the form `xxxx-xxxx-xxxx-xxxx` |

## Steps

1. Sign in at [bsky.app](https://bsky.app).
2. Open **Settings**, then **Privacy and security**, then **App passwords**. The direct link is [bsky.app/settings/app-passwords](https://bsky.app/settings/app-passwords).
3. Click **Add app password**, enter a name such as `posthaste`, and click **Next**.
4. Copy the password into `BLUESKY_PASSWORD`, then click **Done**. Bluesky shows it only once.
5. Set `BLUESKY_IDENTIFIER` to the handle that your profile shows now. If you changed to a custom domain, the old handle no longer works.

## Check

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready --to bluesky
```

If the check fails with HTTP 401, check the handle, then delete the app password and make a new one.
