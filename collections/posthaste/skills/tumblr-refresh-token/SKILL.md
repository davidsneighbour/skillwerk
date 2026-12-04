---
name: tumblr-refresh-token
description: Create or refresh Tumblr OAuth2 credentials for the prepare-link direct Tumblr poster using a local loopback callback server. Use when Tumblr posting is missing TUMBLR_ACCESS_TOKEN, TUMBLR_REFRESH_TOKEN, or TUMBLR_BLOG_IDENTIFIER, when the Tumblr token has expired, or when the user asks to generate Tumblr credentials for prepare-link.
metadata:
  version: "1.1.0"
---

Generate or refresh Tumblr OAuth2 credentials for the
`prepare-link` Tumblr publisher without exposing tokens in chat or
terminal output.

## Bare invocation

If the user invokes `tumblr-refresh-token` without more context, explain
that the skill can be used directly or as a sub-skill from
`prepare-link`, but the bundled script is not conversational. Tell
the user that a direct run opens Tumblr in the browser, waits for the local
callback, writes token values to `~/.env` only when `--write-env` is used, and
never prints tokens or authorization codes.

Show this command shape:

```bash
node skills/tumblr-refresh-token/scripts/create-tumblr-refresh-token.ts \
  --write-env
```

Then ask whether the user wants to run the setup now.

## Run in the main conversation

Run this helper from the main agent, not from a subagent. Its browser step, its links, and the confirmation before `--write-env` must appear in the main conversation, where the user sees them. If a subagent finds that Tumblr needs new credentials, it stops and returns that need to the main agent with the reason and the command to run. Try `--refresh-existing` first; it needs no browser. When several networks need new credentials, follow the reauthentication queue in the `posthaste` router: ask which network to start with, finish it, then ask about the rest.

## Safety model

Never print, paste, summarise, or otherwise reveal `TUMBLR_ACCESS_TOKEN`,
`TUMBLR_REFRESH_TOKEN`, `TUMBLR_CONSUMER_SECRET`, short-lived access tokens, or
authorization codes.

Use the bundled script:

```bash
node skills/tumblr-refresh-token/scripts/create-tumblr-refresh-token.ts
```

The script enforces the core safety checks:

* redirect URI must be `http://` or `https://`; a hosted (non-loopback) URI
  must be `https://` and switches to the interactive paste flow instead of a
  local server
* per-run random OAuth `state` with callback verification, in both flows
* no token printing
* explicit `--write-env` before requesting or refreshing a token
* private dotenv permissions; refuses to write if the file is group/other
  readable unless `--fix-permissions` is passed
* one local callback request, then server shutdown

## Required tumblr app setup

The user needs a Tumblr app at:

```text
https://www.tumblr.com/oauth/apps
```

Tumblr does not accept `localhost`/`127.0.0.1` redirect URIs for this app, so
the app's OAuth callback URL must be the hosted callback microsite in
`auth-site/`, not a loopback URI. See
[`auth-site/README.md`](auth-site/README.md) for deployment and the current
live URL. Register the `/callback` path on that domain as the app's OAuth
Callback URL, e.g.:

```text
https://boisterous-wisp-bf8cd6.netlify.app/callback
```

Tumblr requires the redirect URI in the authorization request to match the app
registration exactly, including host, path, and trailing slash. Pass the same
URI to the helper with `--redirect-uri`; a non-loopback `--redirect-uri`
switches the helper from the local-server flow to the hosted flow: it opens
(or prints) the authorization URL, then prompts for the full callback URL
(or bare `code`) to paste from the hosted page once Tumblr redirects there.
If Tumblr shows a redirect URI error, ask the user for the registered
redirect URI and rerun with `--redirect-uri` matching it exactly.

Existing required app credentials in `~/.env`:

* `TUMBLR_CONSUMER_KEY`
* `TUMBLR_CONSUMER_SECRET`

Values created or refreshed by this helper:

* `TUMBLR_ACCESS_TOKEN`
* `TUMBLR_REFRESH_TOKEN`
* `TUMBLR_ACCESS_TOKEN_EXPIRES_AT`
* `TUMBLR_BLOG_IDENTIFIER`

Default scopes:

```text
basic write offline_access
```

## Workflow

1. Confirm the user wants to write to `~/.env`. Writing outside the repository
   requires explicit approval in sandboxed Codex sessions.
2. Run the helper with the hosted redirect URI (see
   [`auth-site/README.md`](auth-site/README.md) for the current deployed
   URL):

   ```bash
   node skills/tumblr-refresh-token/scripts/create-tumblr-refresh-token.ts \
     --write-env \
     --redirect-uri "https://boisterous-wisp-bf8cd6.netlify.app/callback"
   ```

3. If the browser cannot open, rerun with `--no-open` and ask the user to open
   the printed authorization URL manually. The URL must not contain secrets.
4. After Tumblr redirects to the hosted callback page, the script prompts for
   the full callback URL (or bare `code`); paste it from the browser or from
   the "Copy" button on the hosted page. Report only the safe summary printed
   by the script afterward: dotenv path, updated key names, blog identifier,
   and expiry time.
5. Verify the posting skill sees Tumblr as configured:

   ```bash
   node skills/prepare-link/resources/post-crosspost.ts --info
   ```

Do not include any token in the final answer. If setup succeeds, say that
`TUMBLR_ACCESS_TOKEN`, `TUMBLR_REFRESH_TOKEN`, and `TUMBLR_BLOG_IDENTIFIER`
are stored and Tumblr is configured.

## Non-interactive / agent-driven invocation

This script's hosted-flow path prompts on `process.stdin` for the pasted
callback URL or code (see [Required tumblr app setup](#required-tumblr-app-setup)).
Do not drive it with plain `< fifo` redirection: a read-only `open()` on a
named pipe blocks in the shell before Node even starts, which also blocks the
script's own printed authorization URL from ever appearing. An agent that
doesn't know this can end up feeding a stale callback into the pipe just to
unblock it, which the script then reads immediately on startup — producing a
confusing state-mismatch error instead of a real prompt.

Open the fifo for both reading and writing instead, so the shell's `open()`
returns immediately without waiting for a peer:

```bash
FIFO=/path/to/scratch/tumblr_stdin
LOG=/path/to/scratch/tumblr_oauth.log
rm -f "$FIFO" "$LOG"
mkfifo "$FIFO"
exec 3<>"$FIFO"          # non-blocking: opens read+write, doesn't wait for a peer
node skills/tumblr-refresh-token/scripts/create-tumblr-refresh-token.ts \
    --write-env --no-open \
    --redirect-uri "https://boisterous-wisp-bf8cd6.netlify.app/callback" \
    0<&3 > "$LOG" 2>&1 &   # run in background; script starts immediately
```

The script starts immediately, prints its authorization URL, and only then
blocks on `read()` waiting for a line — which can be supplied later, once the
real callback URL has actually been used:

```bash
echo "<pasted callback URL or code>" >&3
```

Read `$LOG` for the printed authorization URL first, hand it to the user, and
wait for them to confirm they authorized before writing to the fifo — never
write a previous run's callback into a new run's fifo. Prefer `--no-open`
plus the printed URL over the default browser auto-open when driving this
non-interactively, since auto-open gives the agent no way to confirm which
URL/state the human actually authorized against. Close the fifo when done
with `exec 3>&-`.

If `$LOG` ever shows the state-mismatch error below, the pasted callback came
from a different/earlier run — rerun the command above for a fresh `state`
and use the authorization URL it prints this time:

```text
OAuth state mismatch — the pasted callback doesn't match this run's
authorization request. This usually means the callback is from a
different/earlier run. Restart this command and use the authorization URL it
prints this time, not a previously opened browser tab.
```

## Refreshing an existing token

If `TUMBLR_REFRESH_TOKEN` already exists, refresh without opening a browser:

```bash
node skills/tumblr-refresh-token/scripts/create-tumblr-refresh-token.ts \
  --write-env \
  --refresh-existing
```

If the refresh fails because the refresh token is invalid, rerun the normal
browser OAuth flow.

## Options

Use these when defaults do not match the Tumblr app:

```bash
--consumer-key "<key>"
--consumer-secret "<secret>"
--redirect-uri "https://boisterous-wisp-bf8cd6.netlify.app/callback"  # hosted flow (default for this app)
--host "localhost"                        # loopback flow only, if Tumblr ever allows it again
--port 8080                               # loopback flow only
--callback-path "/callback"               # loopback flow only
--scope "basic write offline_access"
--blog-identifier "<blog-name-or-uuid>"
--dotenv "~/.env"
--refresh-existing
--fix-permissions
--no-open
```

A non-loopback `--redirect-uri` (any host other than `127.0.0.1`,
`localhost`, or `::1`) always switches to the hosted paste flow; loopback
options (`--host`, `--port`, `--callback-path`) only apply when falling back
to the local-server flow.

Use `--fix-permissions` only when the user agrees to chmod the dotenv file to
`0600`.

## Credential file precedence

Read credentials from lowest to highest precedence: global `~/.env`, project `.env` in the current working project root, a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`, and existing process environment variables. Later files override matching keys, including empty values, while retaining unmatched global keys. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. Token helpers write only to the selected dotenv path, with their existing explicit write and permission checks.
