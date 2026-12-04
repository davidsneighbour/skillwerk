---
name: reddit-refresh-token
description: Create a Reddit OAuth refresh token for the prepare-link direct Reddit poster using a local loopback callback server. Use when Reddit posting is missing REDDIT_REFRESH_TOKEN or REDDIT_ACCESS_TOKEN, when setting up Reddit OAuth for social posting, or when the user asks to generate Reddit credentials for prepare-link.
metadata:
  version: "1.2.0"
---

Generate a Reddit OAuth refresh token for the `prepare-link` Reddit
publisher without exposing the token in chat or terminal output.

## Bare invocation

If the user invokes `reddit-refresh-token` without more context, explain
that the skill can be used directly or as a sub-skill from
`prepare-link`, but the bundled script is not conversational. Tell
the user that a direct run opens Reddit in the browser, waits for the local
callback, writes the refresh token to `~/.env` only when `--write-env` is used,
and never prints the token.

Show this command shape:

```bash
node skills/reddit-refresh-token/scripts/create-reddit-refresh-token.ts \
  --write-env \
  --user-agent "prepare-link/1.0 by u/<reddit-username>" \
  --subreddit "<subreddit-name>"
```

Then ask whether the user wants to run the setup now.

## Run in the main conversation

Run this helper from the main agent, not from a subagent. Its browser step, its links, and the confirmation before `--write-env` must appear in the main conversation, where the user sees them. If a subagent finds that Reddit needs new credentials, it stops and returns that need to the main agent with the reason and the command to run. When several networks need new credentials, follow the reauthentication queue in the `posthaste` router: ask which network to start with, finish it, then ask about the rest.

## Safety model

Never print, paste, summarise, or otherwise reveal `REDDIT_REFRESH_TOKEN`,
`REDDIT_ACCESS_TOKEN`, `REDDIT_CLIENT_SECRET`, or authorization codes.

Use the bundled script:

```bash
node skills/reddit-refresh-token/scripts/create-reddit-refresh-token.ts
```

The script enforces the core safety checks:

* loopback-only redirect URI: `http://127.0.0.1`, `http://localhost`, or `http://[::1]`
* per-run random OAuth `state` with callback verification
* no token printing
* explicit `--write-env` before requesting a token
* private dotenv permissions; refuses to write if the file is group/other
  readable unless `--fix-permissions` is passed
* one local callback request, then server shutdown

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

The helper prints the redirect URI and where it came from before it opens the browser: a command-line option, the saved `REDDIT_REDIRECT_URI`, or the default. After a successful run it saves the URI as `REDDIT_REDIRECT_URI`, so later runs use the same one. The helper never changes the URI by itself.

If the port is already in use, the helper stops with a message that names the port. Do not stop the other program. Instead, choose a free port, add a second redirect URI with that port to the Reddit app (or change the registered one), and run again with `--redirect-uri` set to exactly that URI. If Reddit shows `invalid redirect_uri parameter`, ask the user for the registered redirect URI and rerun with `--redirect-uri`.

Required values:

* `REDDIT_CLIENT_ID`
* `REDDIT_CLIENT_SECRET`
* `REDDIT_USER_AGENT`
* `REDDIT_SUBREDDIT`

The user agent should be descriptive, for example:

```text
prepare-link/1.0 by u/<reddit-username>
```

### Scopes

Posting needs the scopes `identity submit`. When `REDDIT_AUTO_APPROVE=true`, the publisher also reads and approves the new post, which needs `identity submit read modposts` and moderator posts permission in the subreddit. Without `--scope`, the helper requests the right set for the current `REDDIT_AUTO_APPROVE` value. It warns when Reddit grants fewer scopes than requested.

A refresh never adds scopes. If you turn on auto-approval later, run the helper again. The `prepare-link` readiness check (`--ready`) reports a grant that lacks the needed scopes.

## Workflow

1. Confirm the user wants to write to `~/.env`. Writing outside the repository
   requires explicit approval in sandboxed Codex sessions.
2. Run the helper with existing env values when possible:

   ```bash
   node skills/reddit-refresh-token/scripts/create-reddit-refresh-token.ts \
     --write-env \
     --user-agent "prepare-link/1.0 by u/<reddit-username>" \
     --subreddit "<subreddit-name>"
   ```

3. If the browser cannot open, rerun with `--no-open` and ask the user to open
   the printed authorization URL manually. The URL must not contain secrets.
4. After Reddit redirects to the local callback page, report only the safe
   summary printed by the script: redirect URI, dotenv path, updated key
   names, granted scopes, and any warning about missing scopes.
5. Verify that Reddit is ready, without publishing:

   ```bash
   node skills/prepare-link/resources/post-crosspost.ts --ready --to reddit
   ```

Do not include the refresh token in the final answer. If setup succeeds, say
that `REDDIT_REFRESH_TOKEN` is stored and Reddit is configured.

## Non-interactive / agent-driven invocation

This script never reads `process.stdin` — it only waits for the browser to
hit the local loopback callback server. Do not redirect stdin from a named
pipe (`< fifo`) for this script: a plain read-only `open()` on a fifo blocks
in the shell before Node even starts, which would delay or hide the printed
authorization URL for no benefit, since nothing in this script ever consumes
that input.

Run it in the background instead, capture its output to a log file, and read
the authorization URL from that log as soon as it appears:

```bash
LOG=/path/to/scratch/reddit_oauth.log
rm -f "$LOG"
node skills/reddit-refresh-token/scripts/create-reddit-refresh-token.ts \
  --write-env --no-open \
  --user-agent "prepare-link/1.0 by u/<reddit-username>" \
  --subreddit "<subreddit-name>" \
  > "$LOG" 2>&1 &
```

Then read `$LOG` for the "Open this Reddit authorization URL in your
browser:" line and hand that URL to the user. Once they authorize in a real
browser, Reddit redirects straight to the loopback server on its own — no
further input from the agent is needed. Poll `$LOG` (or wait on the
background job) for the final "Stored Reddit OAuth values in" line or an
`Error:` line to know when it's done.

If `$LOG` ever shows the state-mismatch error below, it means a stale browser
tab from an earlier run hit this run's callback server before the real
authorization happened — rerun the command above and use the fresh URL it
prints, not an old tab:

```text
OAuth state mismatch — this callback doesn't match the authorization request
from this run. This usually happens when a browser tab from a
different/earlier run hits this callback server. Restart this command and
use the authorization URL it prints this time, not a previously opened
browser tab.
```

## Options

Use these when defaults do not match the Reddit app:

```bash
--client-id "<id>"
--client-secret "<secret>"
--host "localhost"
--port 8080
--callback-path "/callback"
--redirect-uri "http://127.0.0.1:8765/callback"
--scope "identity submit read modposts"
--dotenv "~/.env"
--fix-permissions
--no-open
```

Use `--fix-permissions` only when the user agrees to chmod the dotenv file to
`0600`.

## Credential file precedence

Read credentials from lowest to highest precedence: global `~/.env`, project `.env` in the current working project root, a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`, and existing process environment variables. Later files override matching keys, including empty values, while retaining unmatched global keys. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. Token helpers write only to the selected dotenv path, with their existing explicit write and permission checks.
