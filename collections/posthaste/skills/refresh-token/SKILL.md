---
name: refresh-token
description: Create or refresh OAuth credentials for the prepare-link direct publishers on Reddit, Threads, and Tumblr, through a local loopback server or the shared hosted callback page, without printing tokens. Use when a network is missing its token values, when a Threads or Tumblr token has expired or is close to expiry, when a Reddit grant lacks scopes, or when the user asks to set up or renew credentials for one of these networks.
metadata:
  version: "2.3.0"
  state: "experimental"
---

Create or refresh OAuth credentials for one network of the `prepare-link` direct publishers, without exposing tokens in chat or terminal output. One helper serves all networks; the network is chosen with `--network`.

## Supported networks

| Network | Flow | `--refresh-existing` | Reference |
| --- | --- | --- | --- |
| `reddit` | Local loopback server on `http://127.0.0.1:8765/callback` | No: the refresh token does not expire | [`references/reddit.md`](references/reddit.md) |
| `threads` | Shared hosted callback page, paste flow | Yes, before the token expires | [`references/threads.md`](references/threads.md) |
| `tumblr` | Shared hosted callback page, paste flow | Yes, with the stored refresh token | [`references/tumblr.md`](references/tumblr.md) |

Before you run the helper for a network, read its reference. It holds the app setup steps (sections "Required reddit app setup", "Required threads app setup", and "Required tumblr app setup"), the values the helper needs and stores, the scopes, and the exact commands. `node skills/refresh-token/scripts/refresh-token.ts --list-networks` lists the supported networks. To add a network, follow [`references/adding-a-network.md`](references/adding-a-network.md).

## Bare invocation

If the user invokes `refresh-token` without more context, explain that the skill can be used directly or as a sub-skill from `prepare-link`, but the bundled script is not conversational. Tell the user that a run opens the network's authorization page in the browser, waits for the callback (local server or pasted callback URL), writes the values to the dotenv file only when `--write-env` is used, and never prints tokens or authorization codes. Ask which network to set up, show its command from the reference, and ask whether to run it now.

## Run in the main conversation

Run this helper from the main agent, not from a subagent. Its browser step, its links, and the confirmation before `--write-env` must appear in the main conversation, where the user sees them. If a subagent finds that a network needs new credentials, it stops and returns that need to the main agent with the reason and the command to run. Where the network supports it, try `--refresh-existing` first; it needs no browser. When several networks need new credentials, follow the reauthentication queue in the `posthaste` router: ask which network to start with, finish it, then ask about the rest.

## Safety model

Never print, paste, summarise, or otherwise reveal access tokens, refresh tokens, client or app secrets, or authorization codes.

The helper enforces these checks:

* explicit `--write-env` before it requests or refreshes a token
* a per-run random OAuth `state`, checked in both flows; it starts with the network id, for example `tumblr.<random>`, so the hosted page can name the network
* a redirect URI with `http://` or `https://`; a loopback URI (`127.0.0.1`, `localhost`, `::1`) needs an explicit port, and a hosted URI must use `https://`
* no token or code output
* a private dotenv file: it refuses to write if the file is readable by group or others, unless `--fix-permissions` is passed
* one local callback request, then server shutdown
* network-specific options are accepted only for their network
* a set-up project: it stops unless the project has a `.posthaste.toml` that sets `[credentials].use_global`
* a target dotenv file that Git ignores: it refuses to write credentials into a repository file that Git would commit

## Requirements

The helper imports shared configuration code from the `posthaste-config` skill, so it must be installed in the same skills directory as `refresh-token`. Installing the whole collection does this. Without it, the helper stops with `ERR_MODULE_NOT_FOUND` for a path that contains `posthaste-config`. The `prepare-link` doctor reports the missing skill and the install command. Do not install skills yourself; give the user the command and wait for confirmation.

## Configuration

Values come from the option, then the process environment, then the dotenv files (see [Credential file precedence](#credential-file-precedence)). The project's `[credentials].use_global` decides where tokens are stored: with `true`, in `~/.env`; with `false`, in the project `.env`. `[paths].dotenv` or `--dotenv` select another file. `--config <path>` adds an explicitly supplied Posthaste config file above the project configuration; the file must exist. Each network maps semantic keys to environment variable names, with defaults in its provider. Users rename them in the Posthaste configuration:

```toml
[networks.tumblr.env]
redirect_uri = "TUMBLR_REDIRECT_URI"
blog_identifier = "TUMBLR_BLOG_IDENTIFIER"
```

The redirect URI comes from `--redirect-uri`, then the saved `<NETWORK>_REDIRECT_URI`, then the network default. The helper prints the URI and its source before it opens the browser, and stores the URI it used after a successful browser flow, so later runs use the same one. The helper never changes the URI by itself.

The hosted networks share one callback page in [`auth-site/`](auth-site/README.md), deployed at `https://posthaste-tokenrefresh.netlify.app/callback`. Register that URI in each hosted network's app.

## Workflow

1. Read the network's reference. Make sure the app exists and its required values are in the dotenv file or are given as options.
2. Confirm that the project is set up and that the user wants to write to the dotenv file that `--info` reports as `project.dotenvPath`. Writing outside the repository requires explicit approval in sandboxed Codex sessions.
3. For Threads before expiry and for Tumblr, run `--refresh-existing` first:

   ```bash
   node skills/refresh-token/scripts/refresh-token.ts --network <network> --write-env --refresh-existing
   ```

4. Otherwise, or if the refresh fails because the token is expired or rejected, run the browser flow:

   ```bash
   node skills/refresh-token/scripts/refresh-token.ts --network <network> --write-env
   ```

   Add the network options from its reference, for example `--user-agent` and `--subreddit` for Reddit.

5. If the browser cannot open, rerun with `--no-open` and give the user the printed authorization URL. The URL contains no secrets.
6. Loopback flow: the network redirects to the local server, and the helper continues by itself. Hosted flow: the helper asks for the full callback URL (or the bare `code`); the user copies it from the browser address bar or the "Copy" button on the hosted page.
7. Report only the safe summary the helper prints: redirect URI, dotenv path, updated key names, and the network's summary lines (user id, blog identifier, expiry time, granted scopes, warnings).
8. Check readiness without publishing:

   ```bash
   node skills/prepare-link/resources/post-crosspost.ts --ready --to <network>
   ```

Do not include any token in the final answer. If setup succeeds, name the stored keys and say that the network is configured.

## Non-interactive or agent-driven invocation

The loopback flow never reads standard input. Run it in the background, write its output to a log file, and read the authorization URL from the log:

```bash
LOG=/path/to/scratch/reddit_oauth.log
rm -f "$LOG"
node skills/refresh-token/scripts/refresh-token.ts \
  --network reddit --write-env --no-open \
  > "$LOG" 2>&1 &
```

Give the URL to the user. After they authorize in a real browser, the network redirects to the loopback server; no further input is needed. Wait for the "Stored Reddit OAuth values in" line or an `Error:` line.

The hosted flow reads the pasted callback URL from standard input. Do not use plain `< fifo` redirection: a read-only `open()` on a named pipe blocks in the shell before Node starts, so the authorization URL never appears. Open the pipe for reading and writing instead:

```bash
FIFO=/path/to/scratch/oauth_stdin
LOG=/path/to/scratch/oauth.log
rm -f "$FIFO" "$LOG"
mkfifo "$FIFO"
exec 3<>"$FIFO"          # opens read+write and does not wait for a peer
node skills/refresh-token/scripts/refresh-token.ts \
  --network tumblr --write-env --no-open \
  0<&3 > "$LOG" 2>&1 &
```

Read the authorization URL from `$LOG`, give it to the user, and wait until they confirm that they authorized. Then write the callback URL they give you:

```bash
echo "<pasted callback URL or code>" >&3
```

Never write the callback from an earlier run into a new run's pipe. Prefer `--no-open` and the printed URL, so you know which state the user authorized. Close the pipe with `exec 3>&-` when done.

If the log shows an `OAuth state mismatch` error, the callback came from a different or earlier run (a stale browser tab, or an old pasted URL). Rerun the command and use the authorization URL it prints this time.

## Options

```bash
--network <name>        # required: reddit, threads, or tumblr
--write-env             # required: store the values in the dotenv file
--refresh-existing      # renew without a browser, where supported
--redirect-uri "<uri>"  # must match the app registration exactly
--scope "<scopes>"      # in the network's own format
--dotenv "~/.env"
--https-key "./key.pem" --https-cert "./cert.pem"  # https loopback URI only
--fix-permissions
--no-open
--timeout-ms 300000
--list-networks
--help                  # with --network, shows only that network's options
```

Network options: Reddit `--client-id`, `--client-secret`, `--user-agent`, `--subreddit`; Threads `--app-id`, `--app-secret`; Tumblr `--consumer-key`, `--consumer-secret`, `--blog-identifier`.

Use `--fix-permissions` only when the user agrees to chmod the dotenv file to `0600`.

## Credential file precedence

Read credentials from lowest to highest precedence: global `~/.env` (only when the project sets `[credentials].use_global = true`), project `.env` in the current working project root, a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`, and existing process environment variables. Later files override matching keys, including empty values, while retaining unmatched keys from earlier files. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. The helper writes only to the selected dotenv path, with its explicit write and permission checks. Files of a project cannot combine their own host or variable names with credentials of the user; see [Credentials of the user and files of the project](../posthaste-config/SKILL.md#credentials-of-the-user-and-files-of-the-project).

## Optional browser launcher

Posthaste opens links with the system browser when `[browser].launcher` is absent. A configured launcher is an argument array executed directly, without a shell. Network-specific `[networks.<network>].browser` overrides `[browser].default`; use network key `x` for X/Twitter. See [the browser configuration](../posthaste-config/SKILL.md#browser-configuration) for validation and examples. Configured launch failures stop the command; they never fall back to another browser profile. Only the global configuration `~/.config/posthaste/config.toml` may set `[browser].launcher`, because the launcher is a program that Posthaste runs. A project `.posthaste.toml` or a `--config` file that sets it stops the command with an error.

The adapter opens links for OAuth and X web intents. `--no-open` still prints the OAuth link, and X opens only with `--open`. It does not attach browser automation tools to the selected profile. For browser-assisted Patreon work, select the configured profile in the available browser tool; do not claim that launching a URL gives the tool control of that browser.
