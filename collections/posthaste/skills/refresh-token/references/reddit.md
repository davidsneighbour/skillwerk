# Reddit

Network id: `reddit`. Flow: local loopback server. Reddit has no `--refresh-existing` flow: its refresh token does not expire, and the `prepare-link` publisher gets access tokens from it by itself. Run the browser flow again to replace the grant, for example to add scopes.

## Required reddit app setup

<!-- cspell:words modposts -->

Give the user these steps. Screen names come from the Reddit app preferences page and are **unverified**; if the page looks different, follow what it shows.

1. Sign in to Reddit with the account that will post, and open [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps).
2. Click the button that creates an app. Its label is "create app" or starts with "are you a developer?".
3. Enter a name, for example `posthaste`. Select the type **script**.
4. In **redirect uri**, enter exactly `http://127.0.0.1:8765/callback`, unless port 8765 is already in use on this computer (see below).
5. Click **create app**. Reddit may first ask you to accept its developer terms or to register for API access; do that if asked.
6. Copy the client ID (the short string under the app name) into `REDDIT_CLIENT_ID` and the value labelled **secret** into `REDDIT_CLIENT_SECRET`. Type them into the dotenv file yourself; never paste them into the chat.

Reddit requires the redirect URI in the authorization request to match the app registration exactly, including host, port, path, and trailing slash.

If the port is already in use, the helper stops with a message that names the port. Do not stop the other program. Instead, choose a free port, add a second redirect URI with that port to the Reddit app (or change the registered one), and run again with `--redirect-uri` set to exactly that URI. If Reddit shows `invalid redirect_uri parameter`, ask the user for the registered redirect URI and rerun with `--redirect-uri`.

## Values

Required before the run (option or dotenv):

* `REDDIT_CLIENT_ID` (`--client-id`)
* `REDDIT_CLIENT_SECRET` (`--client-secret`)
* `REDDIT_USER_AGENT` (`--user-agent`), a descriptive value such as `prepare-link/1.0 by u/<reddit-username>`

Optional: `REDDIT_SUBREDDIT` (`--subreddit`).

Stored on success: the values above, `REDDIT_REFRESH_TOKEN`, and `REDDIT_REDIRECT_URI`.

## Scopes

Posting needs the scopes `identity submit`. When `REDDIT_AUTO_APPROVE=true`, the publisher also reads and approves the new post, which needs `identity submit read modposts` and moderator posts permission in the subreddit. Without `--scope`, the helper requests the right set for the current `REDDIT_AUTO_APPROVE` value. It warns when Reddit grants fewer scopes than requested.

A refresh never adds scopes. If you turn on auto-approval later, run the browser flow again. The `prepare-link` readiness check (`--ready`) reports a grant that lacks the needed scopes.

## Command

```bash
node skills/refresh-token/scripts/refresh-token.ts \
  --network reddit \
  --write-env \
  --user-agent "prepare-link/1.0 by u/<reddit-username>" \
  --subreddit "<subreddit-name>"
```

Report the redirect URI, dotenv path, updated key names, granted scopes, and any warning about missing scopes. Then check readiness without publishing:

```bash
node skills/prepare-link/resources/post-crosspost.ts --ready --to reddit
```
