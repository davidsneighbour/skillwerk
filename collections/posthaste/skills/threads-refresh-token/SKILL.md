---
name: threads-refresh-token
description: Create or refresh a long-lived Threads API access token for the prepare-link direct Threads poster using a local loopback callback server. Use when Threads posting is missing THREADS_ACCESS_TOKEN or THREADS_USER_ID, when the long-lived Threads token has expired or is close to expiring, or when the user asks to generate Threads credentials for prepare-link.
metadata:
  version: "1.1.0"
---

Generate or refresh a long-lived Threads API access token for the
`prepare-link` Threads publisher without exposing tokens in chat or
terminal output.

## Bare invocation

If the user invokes `threads-refresh-token` without more context, explain
that the skill can be used directly or as a sub-skill from
`prepare-link`, but the bundled script is not conversational. Tell
the user that a direct run opens Threads in the browser, waits for the local
callback, writes the token values to `~/.env` only when `--write-env` is used,
and never prints tokens or authorization codes.

Show this command shape:

```bash
node skills/threads-refresh-token/scripts/create-threads-refresh-token.ts \
  --write-env
```

Then ask whether the user wants to run the setup now.

## Run in the main conversation

Run this helper from the main agent, not from a subagent. Its browser step, its links, and the confirmation before `--write-env` must appear in the main conversation, where the user sees them. If a subagent finds that Threads needs new credentials, it stops and returns that need to the main agent with the reason and the command to run. Before the token expires, try `--refresh-existing` first; it needs no browser. After expiry, only the browser flow works. When several networks need new credentials, follow the reauthentication queue in the `posthaste` router: ask which network to start with, finish it, then ask about the rest.

## Safety model

Never print, paste, summarise, or otherwise reveal `THREADS_ACCESS_TOKEN`,
`THREADS_APP_SECRET`, short-lived access tokens, long-lived access tokens, or
authorization codes.

Use the bundled script:

```bash
node skills/threads-refresh-token/scripts/create-threads-refresh-token.ts
```

The script enforces the core safety checks:

* redirect URI must be `http://` or `https://`; a hosted (non-loopback) URI
  must be `https://` and switches to the interactive paste flow instead of a
  local server
* per-run random OAuth `state` with callback verification, in both flows
* no token printing
* explicit `--write-env` before requesting or refreshing a token
* HTTPS loopback by default with a temporary self-signed certificate, because
  Threads blocks insecure login pages
* private dotenv permissions; refuses to write if the file is group/other
  readable unless `--fix-permissions` is passed
* one local callback request, then server shutdown

## Required threads app setup

The user needs a Meta app with Threads API enabled. Meta rejects
`localhost`/`127.0.0.1` redirect URIs for this app type
(`URL Blocked: This redirect failed because the redirect URI is not
whitelisted`), so the app's OAuth redirect URI must be the hosted callback
microsite in `auth-site/`, not a loopback URI. See
[`auth-site/README.md`](auth-site/README.md) for deployment and the current
live URL. Register the `/callback` path on that domain as the app's redirect
URI, e.g.:

```text
https://cute-starlight-2d4b0e.netlify.app/callback
```

Threads requires the redirect URI in the authorization request to match the
app registration exactly, including host, path, and trailing slash. Pass the
same URI to the helper with `--redirect-uri`; a non-loopback `--redirect-uri`
switches the helper from the local-server flow to the hosted flow: it opens
(or prints) the authorization URL, then prompts for the full callback URL
(or bare `code`) to paste from the hosted page once Threads redirects there.
If Threads shows a redirect URI error, ask the user for the registered
redirect URI and rerun with `--redirect-uri` matching it exactly.

Existing required app credentials in `~/.env`:

* `THREADS_APP_ID`
* `THREADS_APP_SECRET`
* `THREADS_CLIENT_TOKEN`

Values created or refreshed by this helper:

* `THREADS_ACCESS_TOKEN`
* `THREADS_USER_ID`
* `THREADS_ACCESS_TOKEN_EXPIRES_AT`
* `THREADS_USERNAME` when the API returns it

Default permissions:

```text
threads_basic,threads_content_publish
```

## Workflow

1. Confirm the user wants to write to `~/.env`. Writing outside the repository
   requires explicit approval in sandboxed Codex sessions.
2. Run the helper with the hosted redirect URI (see
   [`auth-site/README.md`](auth-site/README.md) for the current deployed
   URL):

   ```bash
   node skills/threads-refresh-token/scripts/create-threads-refresh-token.ts \
     --write-env \
     --redirect-uri "https://cute-starlight-2d4b0e.netlify.app/callback"
   ```

3. If the browser cannot open, rerun with `--no-open` and ask the user to open
   the printed authorization URL manually. The URL must not contain secrets.
4. After Threads redirects to the hosted callback page, the script prompts
   for the full callback URL (or bare `code`); paste it from the browser or
   from the "Copy" button on the hosted page. Report only the safe summary
   printed by the script afterward: dotenv path, updated key names, user id,
   and expiry time.
5. Verify the posting skill sees Threads as configured:

   ```bash
   node skills/prepare-link/resources/post-crosspost.ts --info
   ```

Do not include any token in the final answer. If setup succeeds, say that
`THREADS_ACCESS_TOKEN` and `THREADS_USER_ID` are stored and Threads is
configured.

## Non-interactive / agent-driven invocation

This script's hosted-flow path prompts on `process.stdin` for the pasted
callback URL or code (see [Required threads app setup](#required-threads-app-setup)).
Do not drive it with plain `< fifo` redirection: a read-only `open()` on a
named pipe blocks in the shell before Node even starts, which also blocks the
script's own printed authorization URL from ever appearing. An agent that
doesn't know this can end up feeding a stale callback into the pipe just to
unblock it, which the script then reads immediately on startup — producing a
confusing state-mismatch error instead of a real prompt.

Open the fifo for both reading and writing instead, so the shell's `open()`
returns immediately without waiting for a peer:

```bash
FIFO=/path/to/scratch/threads_stdin
LOG=/path/to/scratch/threads_oauth.log
rm -f "$FIFO" "$LOG"
mkfifo "$FIFO"
exec 3<>"$FIFO"          # non-blocking: opens read+write, doesn't wait for a peer
node skills/threads-refresh-token/scripts/create-threads-refresh-token.ts \
    --write-env --no-open \
    --redirect-uri "https://cute-starlight-2d4b0e.netlify.app/callback" \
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

## Refreshing an existing long-lived token

If `THREADS_ACCESS_TOKEN` already exists and has not fully expired, refresh it
without opening a browser:

```bash
node skills/threads-refresh-token/scripts/create-threads-refresh-token.ts \
  --write-env \
  --refresh-existing
```

If the refresh fails because the token is expired or invalid, rerun the normal
browser OAuth flow.

## Options

Use these when defaults do not match the Threads app:

```bash
--app-id "<id>"
--app-secret "<secret>"
--redirect-uri "https://cute-starlight-2d4b0e.netlify.app/callback"  # hosted flow (default for this app)
--host "localhost"                        # loopback flow only, if Meta ever allows it again
--port 8080                               # loopback flow only
--callback-path "/callback"               # loopback flow only
--https-key "./localhost-key.pem"         # loopback flow only
--https-cert "./localhost-cert.pem"       # loopback flow only
--scope "threads_basic,threads_content_publish"
--dotenv "~/.env"
--refresh-existing
--fix-permissions
--no-open
```

A non-loopback `--redirect-uri` (any host other than `127.0.0.1`,
`localhost`, or `::1`) always switches to the hosted paste flow; loopback
options (`--host`, `--port`, `--callback-path`, `--https-key`,
`--https-cert`) only apply when falling back to the local-server flow.

Use `--fix-permissions` only when the user agrees to chmod the dotenv file to
`0600`.

## Credential file precedence

Read credentials from lowest to highest precedence: global `~/.env`, project `.env` in the current working project root, a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`, and existing process environment variables. Later files override matching keys, including empty values, while retaining unmatched global keys. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. Token helpers write only to the selected dotenv path, with their existing explicit write and permission checks.
