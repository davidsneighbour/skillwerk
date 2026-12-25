---
name: posthaste
description: Route the Posthaste social publishing skill set, show the Posthaste setup overview with `info`, and check system and project requirements with `doctor`. Use when the user wants to draft, adapt, review, publish, or configure social media workflows with Posthaste, asks what Posthaste is set up for (networks, profile links, OAuth callback URL), or asks whether the system meets the Posthaste requirements, especially when choosing between link preparation, hashtag generation, configuration management, and social network credential helper skills.
metadata:
  version: "2.2.0"
  state: "experimental"
---

Use this router skill to choose the right Posthaste workflow.

Before handing an operational request to another Posthaste skill, use
`posthaste-config` discovery and merge rules to resolve available global and
project configuration. Pass only relevant resolved values to the consuming
skill. Explicit values in the current user request always take precedence over
configuration.

Posthaste works per project. A project must have a `.posthaste.toml` that sets `[credentials].use_global` before Posthaste publishes, checks credentials, or stores tokens; see the project setup requirement in `posthaste-config`. Drafting, hashtags, and structure work without project setup.

* Answer `/posthaste info`, and questions about which networks, accounts, or OAuth callback URLs Posthaste uses, with the [Info command](#info-command).
* Answer `/posthaste doctor`, and questions about whether this system or project meets the Posthaste requirements, with the [Doctor command](#doctor-command).
* Use `structure` when the user supplies a draft or notes and wants help choosing a post type, cleaning up the material, or applying a structured layout. It produces drafts only and does not start publication.
* Use `posthaste-config` when the user wants to inspect, validate, initialise,
  or edit Posthaste configuration, or when another Posthaste skill needs
  persistent user or project defaults resolved.
* Use `prepare-link` when the user supplies a URL and wants a social
  post drafted, adapted for network limits, checked against the posted log, or
  published after explicit confirmation. If the user names a configured network
  group, such as "post to the link networks" for `links`, pass that group on.
* Use the `prepare-link` readiness check when the user asks whether everything is ready or set up to post, or before a publishing run. See [Readiness, setup, and reauthentication](#readiness-setup-and-reauthentication).
* Hand every hashtag or tag request to `hashtags`. This includes requests for hashtags for a URL or supplied text, a specific number of tags, full mode, tag lists supplied for consistency, and the `extract` command.
* Use `refresh-token` with `--network reddit`, `threads`, or `tumblr` when a
  direct network integration needs credentials refreshed or created.

Never publish, write credentials, automate login, or click final publish
controls without explicit confirmation from the user.

## Info command

For `/posthaste info`, show an overview of the Posthaste setup. Do not start a draft or a publishing run. Run the `prepare-link` info helper; it works offline and makes no network requests:

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --info
```

Present the JSON result in this order:

1. **Project**: from `project`. Say whether this project is set up, show its config path and credential source (`global`, `project`, or `unset`) and the dotenv path that token helpers write to. If `problems` is not empty, show them and offer the project setup (see [Project setup](#project-setup)). When the project is not configured, say that no network is configured for this project, even if global credentials exist.
2. **Configuration**: global and project config paths and whether they exist, the dotenv path, the posted-log path, the workspace, the default networks, the network groups from `networkGroups`, and any `warnings`.
3. **Networks**: a table with one row for each network in `supportedNetworks`: enabled, configured (or the `missingEnv` names), transport, and the link from `profileLink`. Show a `target` link as the posting target (for Reddit, the subreddit), not as a profile. When `profileLink` has no URL, show its `note`.
4. **OAuth callback**: from `oauthRedirects`. Show every URL in `hostedCallbackUrls` as the URL to register as the OAuth redirect URI in the hosted networks' apps, then one row for each network: redirect URI, flow (`loopback` or `hosted`), source, whether `--refresh-existing` works, and the `registerAt` link. If `installed` is false, say that the `refresh-token` skill is not installed.

Offer the readiness check as the next step when a network is not configured. Profile links, redirect URIs, and environment variable names are not secret; never show token, secret, or key values.

## Doctor command

For `/posthaste doctor`, check that this system and the current project can run Posthaste. Do not start a draft or a publishing run. Run the `prepare-link` doctor helper:

```bash
node "$POSTHASTE_RESOURCES/doctor.ts"
```

Add `--offline` to skip the version lookups and the online token checks, or `--to <networks>` to check other networks than the configured ones. The doctor changes nothing: it does not install packages, create directories, change permissions, or edit `.gitignore`. It never prints credential values. The JSON result has a `summary` (`healthy`, and the number of checks that `pass`, `warn`, `fail`, or `skip`) and a list of `checks`, each with `area`, `name`, `status`, `detail`, and optional `actions`. The exit code is 0 when no check fails and 3 when a check fails.

The checks cover these areas:

1. **Dependencies**: Node.js (22.18 or later on the 22 line, or 24.2 or later), npx, the pinned Crosspost range, Git, OpenSSL (a warning only; it is needed only for an https loopback redirect URI), the `smol-toml` and `sharp` packages that the scripts import, and the `posthaste-config` skill, whose configuration code the `prepare-link` and `refresh-token` scripts import from the same skills directory. Online, it also compares the installed versions with the latest releases. A newer version gives a warning, not a failure. Without `smol-toml` or `posthaste-config`, the doctor stops after the dependency checks, because every other check loads the configuration.
2. **Configuration**: the merged configuration loads without errors or warnings, and the project is set up (`.posthaste.toml` with `[credentials].use_global`).
3. **Environment**: each dotenv file that Posthaste reads for this project exists with mode `0600`. Missing variables show in the network checks.
4. **Workspace**: the workspace (by default `.posthaste/`) exists, the user can read and write it, and no one else can write it.
5. **Version control**: Git ignores the workspace and every dotenv file in the project, and tracks none of them.
6. **Credentials**: the [readiness check](#readiness-setup-and-reauthentication) for each selected network, which covers missing variables, credential formats, token expiry, and the online token and scope checks. It runs only when the project is set up.

Present the result as a table grouped by area: check, status, and detail. List the `actions` of each failed check, then each warning. Ask before you run any action that changes a file, the Git index, a permission, or an installed package. For failed network checks, use the setup and reauthentication queues. For project problems, run [Project setup](#project-setup) first, then run the doctor again.

## Ask every question in the main conversation

The user sees only the main conversation reliably. Output of a subagent is often collapsed, so a question asked there can go unnoticed and block the run.

* Do not ask the user a question, or wait for a user action, inside a subagent. This includes reauthentication, browser login, OAuth consent, publish confirmation, image approval, and setup choices.
* Run interactive steps (token helpers with a browser round trip, publish confirmation, approvals) in the main agent, not in a subagent.
* When you give Posthaste work to a subagent, tell it to stop at the first step that needs the user and to return a list of pending questions and required user actions, with the network, the reason, and the exact command or link. The main agent then asks these questions in the main conversation.
* When a subagent result contains a pending question, a required user action, or a request for confirmation, show it in the main conversation before you do anything else. Never answer it on the user's behalf.

## Project setup

Run this when `/posthaste info` or the readiness check reports project problems (`summary.projectNeedsSetup` is true), before any network setup.

* No `.posthaste.toml`: offer `posthaste-config init project`. It always asks the credential source question.
* `.posthaste.toml` without `[credentials].use_global`: ask once, in the main conversation, whether this project uses the global `~/.env` credentials or only its own, and write the answer with `posthaste-config edit project` (its credential source step). When the project has no credentials of its own, recommend the global ones. Do not ask again in the same project once the key is written.

Then run the readiness check again.

## Readiness, setup, and reauthentication

Run the readiness check when the user asks whether everything is ready to post, at the start of a publishing run, and again directly before delivery if time has passed. A network that was ready hours ago can need reauthentication now.

```bash
node "$POSTHASTE_RESOURCES/post-crosspost.ts" --ready
```

`POSTHASTE_RESOURCES` is the `prepare-link` resources directory; see that skill for how to resolve it. Add `--to <networks>` to limit the check, or `--offline` to skip the online credential checks. The JSON result groups networks as `ready`, `needsSetup`, `needsReauth`, `checkFailed`, and `disabled`, lists local problems (workspace, npm cache), and gives concrete actions for each network. It never contains credential values. The exit code is 0 when everything is ready and 3 when something needs attention.

If `summary.projectNeedsSetup` is true, the result has no network rows; run [Project setup](#project-setup) first. Otherwise present the result as a short table with one row for each network: status, reason, and next step. Then handle the open items with the queues below.

### Setup queue

Use this queue for networks in `needsSetup`.

1. When more than one network needs setup, list them and ask which one to start with. Example: "Tumblr, Instagram, and Facebook need setup. Which one do you want to start with?" Offer "defer" for each network.
2. Work only on the selected network. Give step-by-step instructions with direct links: which page to open, what to click, which value to copy, and which variable in the dotenv file receives it. Use the actions from the readiness result and the matching refresh-token skill or the Meta publishing section of `prepare-link`.
3. When the user says the step is done, run the readiness check again for that network only (`--ready --to <network>`). Repeat step 2 until it passes or the user defers it.
4. Ask again with the networks that remain. Continue until every network is ready or deferred.
5. Remember deferred networks for the rest of the run and do not ask about them again. Deferred networks keep their drafts; they are only excluded from delivery.

### Reauthentication queue

Use the same pattern for networks in `needsReauth`, and for networks with a warning that their token expires soon.

1. List the networks that need reauthentication and ask which one to start with.
2. Prefer a refresh without a browser when the readiness result offers one (for example `--refresh-existing`). Ask for a browser round trip only when no refresh is possible, the refresh fails, or the grant lacks required scopes.
3. Run the token helper in the main agent, so its questions and links appear in the main conversation. Ask for explicit confirmation before a helper writes to the dotenv file.
4. Check the network again, then ask about the remaining networks until all pass or are deferred.

When both queues have entries, ask whether to start with setup or with reauthentication.

## Workspace and commits

Posthaste keeps drafts, images, metadata, approvals, posted logs, and verification records in the project workspace, by default `.posthaste/` in the project root. Setup adds the workspace to `.gitignore`. See `posthaste-config` for the `[workspace]` keys.

Every post has its own folder with all its files: `draft/<slug>/` before publication and `posted/<yyyy-mm-dd>-<slug>/` after the first successful publish. `prepare-link` defines the layout and moves the folder.

Never stage or commit workspace files unless `[workspace].commit = true` and the user explicitly asks for that commit. A general request such as "commit the changes" does not include workspace files. If the readiness check reports that Git does not ignore the workspace, or already tracks files in it, tell the user and ask before you change `.gitignore` or the Git index.

Credential files follow `posthaste-config`: load global `~/.env` only when the project sets `[credentials].use_global = true`, then project `.env`, then a different selected dotenv file. Preserve existing process environment variables above file values. Local files override matching global keys and retain all other global keys.
