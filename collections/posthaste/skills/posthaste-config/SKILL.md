---
name: posthaste-config
description: Load, merge, validate, explain, or create Posthaste TOML configuration. Use when another Posthaste skill needs user or project defaults, when the user asks what Posthaste configuration is active, or when the user wants to initialise or change global or project Posthaste settings, including the required project setup (`.posthaste.toml` and its `[credentials].use_global` credential source).
metadata:
  version: "4.3.0"
  state: "experimental"
---

Manage persistent, non-secret configuration shared by Posthaste skills.

Posthaste configuration is layered on top of defaults owned by each consuming
skill. This skill owns config discovery, precedence, safety rules, validation,
and interactive setup. It does not redefine another skill's built-in defaults.

## Configuration files

Support these locations, from lowest to highest precedence:

```text
~/.config/skillwerk/config.toml   global, table [posthaste]
~/.config/posthaste/config.toml   global
.skillwerk.toml                   project, table [posthaste]
.posthaste.toml                   project
```

A Skillwerk file configures several collections. Its Posthaste settings are below `posthaste`, for example `[posthaste.posting]`; the Posthaste files hold the same settings at the top level. Where a Posthaste skill asks for a `.posthaste.toml`, a `[posthaste]` table in `.skillwerk.toml` is equally valid.

The [Posthaste options](https://skillwerk.dnbhub.xyz/posthaste/configuration/) list every key with its values and default, and the [complete Skillwerk configuration guide](https://github.com/davidsneighbour/skillwerk/blob/main/docs/configuration.md) describes the rules for all collections. The bundled schema `resources/skillwerk-config.schema.json` is the offline source of the same options.

Resolve the project files from the current project or repository root, not from the installed Posthaste skill directory.

If a caller explicitly provides a config file, treat that as an additional
explicit config layer above project configuration. Do not silently invent other
config locations.

## Project setup requirement

Posthaste works per project. A project is set up only when both are true:

1. The project root has a `.posthaste.toml`, or a `.skillwerk.toml` with a `[posthaste]` table.
2. That file sets `[credentials].use_global` to `true` or `false`.

Without project setup, `/posthaste info` and the `prepare-link` info output report the project and every network as not configured, and the readiness check reports the project as needing setup. Publishing, credential checks, read-back, and `refresh-token` stop with a message that points to `init project` or `edit project`. Global configuration still applies as a lower layer, but it never sets up a project by itself.

`[credentials].use_global` decides where credentials come from:

* `true`: the global `~/.env` loads first, and project credentials override matching keys. Token helpers write to `~/.env` unless `[paths].dotenv` selects another file.
* `false`: only project credentials load: the project `.env` and a project-local file selected by `[paths].dotenv`. The global `~/.env` is never read. Token helpers write to the project `.env` (or the selected file), which Git must ignore.

Process environment variables still take precedence over every dotenv file in both modes, so CI runs and explicit exports keep working. The key is a project decision: a value in global configuration is ignored with a warning.

## Precedence

Resolve values from lowest to highest precedence:

```text
consuming skill defaults
< global ~/.config/skillwerk/config.toml, table [posthaste]
< global ~/.config/posthaste/config.toml
< project .skillwerk.toml, table [posthaste]
< project .posthaste.toml
< explicitly supplied config file
< explicit command, argument, or user request
```

Merge TOML tables recursively. Later scalar and array values replace earlier
values; do not concatenate arrays unless the consuming skill explicitly defines
that behaviour for a particular key.

A config file must not contain the keys `__proto__`, `constructor`, or `prototype`; the loader stops with an error.

A missing config file is valid and contributes no values. A malformed config
file is an error: report its path and the parse problem instead of silently
ignoring it.

## Configuration ownership

Each consuming skill owns:

* its built-in defaults
* the config keys it understands
* validation rules specific to those keys
* environment variable names used when no override is configured
* the storage paths it reads, such as logs or caches, and their system-wide defaults

`posthaste-config` owns:

* config discovery and precedence
* generic TOML parsing and merge semantics
* safe creation and editing of config files
* generic structural and secret-safety validation
* reporting where effective values came from

Do not copy network character limits, API endpoints, supported transports,
credential values, or other implementation metadata into configuration merely
because a skill already knows them.

## Shared configuration schema

The schema is strict: an unknown key, table, or network is an error, and so is a value of the wrong type. A new key needs a change of the schema. This example shows the main keys:

```toml
version = 1

[posting]
default_networks = ["mastodon", "bluesky", "linkedin"]

[[posting.groups]]
name = "links"
networks = ["mastodon", "bluesky", "linkedin", "reddit"]

[paths]
dotenv = "~/.env"
posted_log = "~/.local/share/posthaste-prepare-link/posted.jsonl"

[workspace]
path = ".posthaste"
commit = false

[credentials]
use_global = true

[networks.reddit]
enabled = true

[networks.reddit.env]
access_token = "REDDIT_ACCESS_TOKEN"
client_id = "REDDIT_CLIENT_ID"
client_secret = "REDDIT_CLIENT_SECRET"
refresh_token = "REDDIT_REFRESH_TOKEN"
user_agent = "REDDIT_USER_AGENT"
subreddit = "REDDIT_SUBREDDIT"
```

Each `[[posting.groups]]` entry is a named list of networks for one kind of post, in addition to `default_networks`:

* `name`: the word that selects the group, such as `links`. Use lowercase letters, digits, and hyphens, and start with a letter. It must not be the name of a network, and each name can occur only once.
* `networks`: the networks of the group. Networks that a person posts to by hand (X and Patreon) are not valid here.

A group applies only when the user names it. `--to links` and `--to links,mastodon` work in every `prepare-link` script that loads the configuration. Groups are an array, so a list in a later file replaces the whole list: to add a group in a project, repeat the global groups that the project still needs.

The `[workspace]` table controls where Posthaste keeps its working material and whether that material may be committed:

* `path`: the project workspace for drafts, images and image variants, metadata sidecars, approvals, and run records. Default `.posthaste`. The default starts at the project root, so every project has its own workspace. A relative path starts at the folder of the file that sets it, so set another workspace in the project configuration. Each post has its own folder in the workspace: `draft/<slug>/`, then `posted/<yyyy-mm-dd>-<slug>/` after publication.
* `commit`: whether workspace files may be committed. Default `false`. Even when it is `true`, commit workspace files only when the user explicitly asks for that commit.

The `[networks.<network>.env]` table maps semantic credential/configuration names
to environment variable names. Its values are environment variable names, not
credentials.

## Runtime behaviour

The TypeScript runtime loader lives at:

```text
skills/posthaste-config/resources/config.ts
```

It uses the shared Skillwerk loader `resources/skillwerk-config.ts` for discovery, parsing, merging, and validation. Run that file directly to print the effective values, the file that set each value, and the files that were checked.

Executable TypeScript scripts should import that module rather than duplicating
TOML parsing, config discovery, merge logic, provenance handling, or shared
validation.

The loader parses TOML with the `smol-toml` package, which it loads only when a configuration file exists. If the package is missing, the script stops with the instruction `npm install --save-dev smol-toml` for the current project. Give the user that command and wait for confirmation; do not install it yourself.

The shared network catalogue includes Facebook Pages and Instagram professional accounts. Their publishing transport and account requirements belong to `prepare-link`; environment-name mappings use the existing `[networks.<network>.env]` tables.

The schema also restricts where a key is valid: `[credentials].use_global` only in project configuration, and `[browser].launcher` and `[hooks]` only in global configuration.

The runtime loader applies these layers: consuming skill defaults, global TOML,
project TOML from the current working directory, an `explicit` layer for an
explicitly supplied config file, an `environment` layer for documented
environment overrides such as `CROSSPOST_DOTENV`, and a `cli` layer for
explicit arguments. Merging copies tables, so a later layer never changes the
defaults object of the consuming skill.

Pass an explicitly supplied file to the loader as `explicitConfigPath`. Every runtime script that loads Posthaste configuration accepts it as `--config <path>`: the `prepare-link` coordinator `post-crosspost.ts`, `check-posted-log.ts`, `record-manual-post.ts`, the direct posting scripts (`post-reddit.ts`, `post-threads.ts`, `post-tumblr.ts`, `post-facebook.ts`, `post-instagram.ts`), `post-twitter-intent.ts`, `doctor.ts`, and `refresh-token.ts`. The coordinator passes the file on to the direct posting scripts and the Tumblr token refresh that it starts, and the doctor passes it on to its readiness check. A relative path resolves against the working directory. Unlike the global and project files, a missing explicit file is an error, because the user asked for it; a malformed one reports its path. Relative `[paths]` values inside the file also resolve against the working directory, not against the file's folder. `[credentials].use_global` stays a project setting: a value in the explicit file is ignored with a warning. An explicit file must not set `[browser].launcher` (see [Browser configuration](#browser-configuration)). `post-crosspost.ts --info` reports `explicitConfigPath`, `explicitConfigPresent`, and `explicit` as the provenance of the values the file sets.

The loader exports `DEFAULT_POSTED_LOG_PATH`, the system-wide posted-log default, `SUGGESTED_PROJECT_POSTED_LOG_PATH`, the project-local suggestion (`.posthaste/posted.jsonl`), and `DEFAULT_WORKSPACE_PATH` (`.posthaste`). Use these values in setup instead of copying the paths.

The loader exports `projectSetup(config)`, which returns whether the project is configured, its credential source (`global`, `project`, or `unset`), the dotenv path that token helpers write to, and actionable `problems`. `assertProjectSetup(config, action)` throws with those problems; consuming scripts call it before they publish, check credentials, or write tokens. When the project has not chosen global credentials and no layer sets `[paths].dotenv`, the effective dotenv path is the project `.env`. `resources/dotenv.ts` takes a `useGlobal` option; pass `config.credentials.useGlobal === true`.

`resources/workspace.ts` exports `inspectWorkspace()`. It reports whether the workspace exists, whether Git ignores it, how many workspace files Git already tracks, and the problems that need a user decision. It never writes, stages, or removes anything. The `prepare-link` readiness check uses it.

The loader returns absolute paths. A relative path in a configuration file starts at the folder of that file, a relative path from the environment or the command line starts at the current working directory, and `~/` is the home folder. A relative path in project configuration is therefore project-local, and one in global configuration is the same folder for every project.

`prepare-link` treats a default network that is disabled by
`[networks.<network>].enabled = false` as invalid configuration. This makes a
contradictory configuration fail before publishing instead of silently narrowing
the target set. The same rule applies to a network that is selected explicitly
with `--to`. The error names where the selection and the `enabled` value came
from.

## Secret safety

TOML configuration MUST NOT contain credential values.

Never write or recommend writing:

* passwords
* access or refresh tokens
* OAuth authorization codes
* client secrets
* private keys
* API secrets or keys that grant private access
* session cookies

Environment variable names are safe configuration. For example:

```toml
[networks.mastodon.env]
access_token = "MASTODON_ACCESS_TOKEN"
```

is valid, while this is not:

```toml
[networks.mastodon]
access_token = "actual-token-value"
```

When validating `[*.env]` tables, require values to look like environment
variable names: uppercase ASCII letters, digits, and underscores, beginning
with a letter or underscore. Flag suspicious credential-like values elsewhere
in the TOML and ask the user to move them to the configured dotenv/secret
store. Do not repeat a suspected secret value in the response.

## Commands

Interpret these command forms when this skill is invoked directly:

```text
/posthaste-config info
/posthaste-config check
/posthaste-config init
/posthaste-config init global
/posthaste-config init project
/posthaste-config edit
/posthaste-config edit global
/posthaste-config edit project
```

Natural-language equivalents are valid.

### `info`

Load all available layers and report:

* whether the project is set up (see [Project setup requirement](#project-setup-requirement)), its credential source, and the dotenv path token helpers write to
* global config path and whether it exists
* project config path and whether it exists
* any explicitly supplied config path
* configuration version
* effective shared configuration
* provenance for each effective value when practical
* for each storage path, whether it is project-local (relative, or inside the project root) or system-wide
* warnings from generic validation

`info` never asks questions and never writes files.

Never print credential values from environment variables or dotenv files.
Environment variable names may be printed.

When another skill calls `posthaste-config`, return the merged configuration
plus provenance in a form the caller can use. Do not turn an internal config
lookup into a questionnaire unless required configuration is missing.

### `check`

Load the same layers as `info`, then validate them without modifying files.
Check at least:

1. TOML parses successfully.
2. `version`, when present, is the supported integer version `1`.
3. `[posting].default_networks`, when present, is an array of non-empty strings. Each `[[posting.groups]]` entry has a unique `name` and at least one network.
4. `[paths]` values, when present, are non-empty strings.
5. `[networks.<name>]`, when present, is a table.
6. `[networks.<name>.env]` values are plausible environment variable names.
7. no obvious secret values appear to be stored directly in config.
8. consuming-skill validation is applied for keys owned by the caller.
9. relative paths start at the folder of the file that sets them.
10. `[workspace].path`, when present, is a non-empty string, and `[workspace].commit`, when present, is a boolean.
11. for project configuration, the workspace exists and Git ignores it, unless `[workspace].commit` is `true`. Report tracked workspace files as a warning.
12. the project has a `.posthaste.toml` that sets `[credentials].use_global`. Report a missing file or key as an error with the `init project` or `edit project` fix.
13. with `use_global = false`, Git ignores the project dotenv file.

`check` never asks questions and never writes files.

Distinguish errors from warnings. Unknown keys are errors. The message names the
file and the key, but not the value.

### `init`

Create configuration through a questionnaire-style conversation.

If the scope was not supplied, ask first:

```text
Where should this configuration apply?
- global: ~/.config/posthaste/config.toml
- project: <project-root>/.posthaste.toml
```

If a `.skillwerk.toml` or `~/.config/skillwerk/config.toml` already holds a `[posthaste]` table for that scope, offer to edit it instead of adding a second file.

Then inspect whether the target file already exists. Never overwrite an existing
file without explicit confirmation; use `edit` semantics instead.

Ask only questions that produce persistent configuration. Prefer short,
concrete questions and accept free-form answers as well as listed choices.
Question order should normally be:

1. For project configuration: choose the credential source. Follow the credential source step below. Always ask it; never skip it because a global `~/.env` exists.
2. Which networks should `post` target by default when none are named? Does the user also want named groups, such as `links`, for other kinds of posts?
3. For project configuration: set up the workspace. Follow the workspace step below.
4. Should the default dotenv path differ from the one the credential source implies?
5. Where should posting logs and caches be stored? Follow the storage location step below.
6. For configured networks, are any default environment variable names
   overridden?
7. Are there network- or skill-specific non-secret settings to add?

Skip questions whose answer is already known from the existing config or the
user's invocation. Do not ask the user to enter credential values.

Before writing, show the complete TOML that will be written and its destination,
then require explicit confirmation. Create parent directories when necessary
only after confirmation.

Write only values that differ from built-in defaults or that the user explicitly
wants persisted. This keeps global and project files small and makes future
changes to built-in defaults observable.

After writing, run the equivalent of `check` and report the resulting effective
configuration. Then offer the `prepare-link` readiness check (`post-crosspost.ts --ready`), so the user sees which networks still need setup. The `posthaste` router describes the setup queue for those networks.

### `edit`

Load the selected config file and ask what the user wants to change. Preserve
unrelated keys and comments where the available editing mechanism permits it.
Apply the same secret-safety rules and require confirmation before writing.
Run `check` after the change.

Run the storage location step when the user asks to change where logs or caches are stored, or when the selected file does not set a storage path and the user did not limit the edit to other settings. Do not ask again about storage paths that the file already sets, unless the user asks to change them.

## Credential source step

Use this step in `init project`, and in `edit project` when the file does not set `[credentials].use_global`. Ask it once per project; after the answer is written, do not ask again unless the user wants to change it.

1. Find out, without reading values, whether the project already has its own credentials: check whether the project `.env` (or the file in `[paths].dotenv`) exists and which Posthaste variable names it sets.
2. Ask:

   ```text
   Where should this project get its social network credentials?
   - global: use ~/.env, with project .env values overriding matching keys
   - project: use only this project's .env; ~/.env is never read
   ```

   If the project has no credentials of its own, recommend `global` and say that without it no network is configured. If it has its own credentials, for example test accounts, recommend `project`.
3. Write `[credentials]` with `use_global = true` or `use_global = false`, with the rest of the file after confirmation.
4. With `false`, check that Git ignores the project dotenv file. If it does not, show the `.gitignore` line (for example `.env`) and add it after confirmation. `refresh-token` refuses to write credentials into a file that Git does not ignore.

## Workspace step

Use this step in `init project`, and in `edit` when the user asks to change the workspace or the project has no workspace yet. Keep drafts and posting records out of the repository unless the user explicitly wants them committed.

1. Show the workspace path (`DEFAULT_WORKSPACE_PATH`, `.posthaste`, unless configured) and ask whether to keep it.
2. Ask whether Posthaste may ever commit workspace files:

   ```text
   Should Posthaste ever commit drafts and posting records?
   - no (default): keep the workspace local and ignored by Git
   - yes: allow commits, but only when you explicitly ask for one
   ```

   Write `[workspace].commit = true` only when the user answers yes. Write `[workspace].path` only when it differs from the default.

3. Run `inspectWorkspace()` and act on each problem, always after confirmation:
   * The workspace does not exist: create the directory.
   * Git does not ignore it and commits are not allowed: add `<path>/` (with the trailing slash) to the project `.gitignore`. Show the line before you add it. Do not ignore `.posthaste.toml`; it holds non-secret configuration and stays tracked.
   * Git already tracks workspace files: explain that `git rm -r --cached -- <path>` removes them from the index and keeps the local files. Run it only after explicit confirmation, and do not commit the result unless the user asks.
4. If drafts or a posted log exist in an old layout (`.posthaste/prepare-link/`, `scratch/prepare-link/`, or `scratch/posthaste/posted.jsonl`), list them and ask whether to move them. Put the files of each post in its own `draft/<slug>/` folder, or in `posted/<yyyy-mm-dd>-<slug>/` with the date of the first publication when the posted log has the article. Never move or delete them without confirmation. When the posted log moves, update `[paths].posted_log` in the same change, so the duplicate history stays connected.

A project dotenv file inside the workspace, such as `.posthaste/.env`, is also ignored by Git. If the user wants project credentials there, set `[paths].dotenv` to that path.

## Storage location step

Use this step in `init` and `edit`. It applies to every storage path that a consuming skill reads. At present, only `prepare-link` reads one: `[paths].posted_log`, the duplicate-tracking log. No Posthaste skill reads a cache path, so do not ask for or write cache keys. When a consuming skill adds a cache path, apply this step to that path too.

If the selected file already sets a storage path, show the current value and whether it is project-local or system-wide. Keep it unless the user asks to change it.

### Project configuration

Ask where to store posting logs and caches:

```text
Where should Posthaste store posting logs and caches for this project?
- project (default): inside <project-root>
- system-wide: under your home directory, shared by all projects
```

If the user selects project storage, ask for each path immediately. Do not wait for the user to ask. Suggest `SUGGESTED_PROJECT_POSTED_LOG_PATH` (`.posthaste/posted.jsonl`) for the posted log, and tell the user:

```text
The posted log is the duplicate-tracking history. prepare-link uses it to skip networks that already have a link. If you delete the workspace, you also delete this history, and Posthaste can post the same link again. Back up the workspace if you want to keep the history.
```

Write project-local paths relative to the project root. Check whether Git ignores the chosen path. If it does not, tell the user that the log can be committed, and ask whether to keep the path.

If the user selects system-wide storage, suggest the consuming skill's system-wide default, `DEFAULT_POSTED_LOG_PATH` for the posted log, and accept another absolute or `~/` path. Write a path only when it differs from the value that the project inherits from defaults and global configuration, or when the user asks to pin it.

### Global configuration

Do not offer project storage. Show the system-wide default for each storage path, for the posted log `DEFAULT_POSTED_LOG_PATH`, and ask whether to keep it or use another path. Prefer an absolute or `~/` path. A relative path starts at the folder of the global configuration file, not at the project. If the user wants storage inside one project, recommend project configuration for that path.

## Questionnaire behaviour

Use the host agent's native interactive-question capability when available. If
no structured question UI exists, ask the same questions conversationally.
The skill must work in both environments.

Do not store questionnaire answers in agent memory as a substitute for writing
the requested config. Agent memory may help draft prose or recall preferences,
but operational Posthaste defaults come from explicit configuration.

## Use from other posthaste skills

A consuming skill should use this sequence:

1. Define its own typed defaults internally.
2. Invoke or follow `posthaste-config` discovery and merge rules.
3. Select only the config keys that skill understands.
4. Validate those keys using its own rules.
5. Apply explicit command/request values last.
6. Read credential values only from the resulting environment-variable names.

Conceptually:

```text
effective = merge(
  skillDefaults,
  globalConfig,
  projectConfig,
  explicitConfig,
  explicitRequest,
)
```

When reporting configuration, distinguish the environment variable name from
whether that variable is currently set. Never expose its value.

## Failure handling

If config cannot be read or parsed, report the exact file path and actionable
error. Do not fall back past a malformed higher-precedence file as though it did
not exist.

If a configured project root cannot be determined, use the current working
directory as the project root and say so. Do not search arbitrary parent or home
directories for additional `.posthaste.toml` files.

If a write is requested outside the current workspace or repository, obtain any
confirmation required by the host environment before writing.

## Credential file precedence

Read credentials from lowest to highest precedence:

1. global `~/.env`, only when the project sets `[credentials].use_global = true`
2. project `.env` in the current working project root
3. a different file selected by `[paths].dotenv`, `CROSSPOST_DOTENV`, or `--dotenv`
4. existing process environment variables

Later files override matching keys, including empty values, while retaining unmatched keys from earlier files. Missing files are valid; other read errors must be reported. Never read `.env` from the installed skill directory. Keep local credential files ignored by Git, and never print credential values. Token helpers write only to the selected dotenv path, with their explicit write and permission checks. A project without setup (see [Project setup requirement](#project-setup-requirement)) loads no global credentials and cannot publish.

### Credentials of the user and files of the project

A repository can come from another person, so its files must not send credentials of the user to another place. Two rules apply, and the scripts stop before a request when a project breaks one:

* **Host:** when a file of the project sets the host of Mastodon or Bluesky, the other credentials of that network must also come from a file of the project. The same applies to a file that the project selects in another folder, through `[paths].dotenv` or a `.env` link, unless the credentials are in that same file. A host that is equal to the value in the global `~/.env`, the environment, or a file that you select with `--dotenv` is allowed.
* **Variable names:** when a project configuration changes a name in `[networks.<network>.env]`, the value must come from a file inside the project. The global configuration and an explicit `--config` file can select any variable.

The credentials in the process environment, the global `~/.env`, and every file outside the project, also through a symbolic link, belong to the user. Never go around a rule by copying a credential of the user into the project unless the user asks for it.

### Dotenv template

Start a new credential file from the [dotenv template](resources/template.env). Every line in it is a comment: it shows the variable names and formats for Mastodon, Bluesky, LinkedIn, the Discord webhook, and some networks that only Crosspost supports. For Nostr, Reddit, Threads, Tumblr, Facebook, and Instagram, the prepare-link coordinator's `--info` output lists the required variable names in `requiredEnvOptions`.

1. Copy the template to the dotenv path that `/posthaste info` reports as `project.dotenvPath`: the project `.env` with `use_global = false`, or `~/.env` with `use_global = true`. Never overwrite an existing dotenv file; add only the missing keys to it.
2. Set the file mode to 600 (`chmod 600 <file>`) before any value goes in.
3. Make sure that Git ignores the file. Never commit it.
4. The user uncomments the needed keys and enters the values directly in the file. Never ask for credential values in the conversation, and never print them.

## Credential troubleshooting

Credential layers load in this order: global `~/.env` (only with `use_global = true`), project `.env`, then a different configured or explicit `--dotenv` file. Later files override matching keys only. Existing process environment variables take precedence over every file. Run the prepare-link coordinator with `--info --to mastodon,bluesky` to list the source file or process environment for each required variable without values. The coordinator warns when project overrides cover only some credential keys for a target, which can mix accounts.

Project dotenv files written for other tools often use full URLs where Posthaste requires bare hosts. Delete duplicate project keys when they should use the global defaults. The [dotenv template](resources/template.env) shows the expected formats, such as `MASTODON_HOST="mas.to"` and `BLUESKY_HOST="bsky.social"`. Keep real credentials ignored by Git.

For safe diagnosis, use `--dry-run` to check shape locally (scheme, trailing slash, full handle dot, DID prefix, and app-password pattern), `--info` to inspect provenance, and `--check` for non-publishing API checks. Never print dotenv contents or use shell tracing. If comparing files, parse them with `resources/dotenv.ts` and report only whether the selected values are equal; never report the values themselves. Use the parser so quotes, `export` prefixes, and inline comments are handled consistently. In a value without quotes, a `#` with white space before it starts a comment (`KEY=123  # note` gives `123`); a `#` without white space before it is part of the value. Put quotes around a value that contains a space and then a `#`. In double quotes, a backslash before `$`, `"`, a backtick, or another backslash is an escape and is removed, as in Bash; `refresh-token` writes values in this form. Single quotes keep every backslash. `--check` tests the host through a read endpoint and reports safe causes without response bodies or tokens.

## Optional browser launcher

Posthaste opens links with the system browser when `[browser].launcher` is absent. A configured launcher is an argument array executed directly, without a shell. Network-specific `[networks.<network>].browser` overrides `[browser].default`; use network key `x` for X/Twitter. See [the browser configuration](../posthaste-config/SKILL.md#browser-configuration) for validation and examples. Configured launch failures stop the command; they never fall back to another browser profile. Only the global configuration `~/.config/posthaste/config.toml` may set `[browser].launcher`, because the launcher is a program that Posthaste runs. A project `.posthaste.toml` or a `--config` file that sets it stops the command with an error.

The adapter opens links for OAuth and X web intents. `--no-open` still prints the OAuth link, and X opens only with `--open`. It does not attach browser automation tools to the selected profile. For browser-assisted Patreon work, select the configured profile in the available browser tool; do not claim that launching a URL gives the tool control of that browser.

## Event hook

`[hooks].after_event` runs a program of the user after each event that Posthaste writes to the posted log, for example to give the event to another tool. It is optional. Set it only in the global configuration `~/.config/posthaste/config.toml`:

```toml
[hooks]
after_event = ["/absolute/path/to/program", "--flag"]
```

The value is an array of the program and its arguments, and it runs without a shell. The program is a name in `PATH`, or a path that starts with `/` or `~/`; other relative paths are errors. A leading `~/` also expands in arguments. The program starts in the home folder, receives the event as one JSON line on standard input, and must end within 10 seconds. Its output is not shown.

A hook never changes the result of publishing: if the program fails, hangs, or does not exist, Posthaste shows a warning and continues. The event stays in the posted log, so the user can process the log again later.

A project `.posthaste.toml` or a `--config` file can come from a repository. The loader ignores `[hooks]` in these files and adds a warning. When you edit project configuration, never write a hook there. Write a hook to the global file only when the user names the program.

## Browser configuration

The browser adapter is optional. Do not add local workstation commands or profile names to distributed defaults.

The launcher is a workstation setting. Set it only in the global configuration `~/.config/posthaste/config.toml`:

```toml
[browser]
launcher = ["/absolute/path/to/browser-launcher", "--browser", "{browser}", "--url", "{url}"]
default = "Social"
```

A project file travels with its repository, and an explicitly supplied config file can come from one. If a project `.posthaste.toml` or a `--config` file sets `[browser].launcher`, the loader stops with an error that names the file and the global configuration path. It does not ignore the value or fall back to another launcher, even when the global configuration also sets one. When you edit project configuration, never write a launcher there; offer to move it to the global file instead.

Profile names can be set in any configuration layer, because they are only single arguments to the trusted launcher:

```toml
[browser]
default = "Social"

[networks.reddit]
browser = "Community"
```

`launcher` must be a non-empty array of non-empty strings, with a literal executable in its first entry and at least one `{url}` placeholder. Only `{url}` and `{browser}` are accepted; unmatched braces and other placeholders are errors. Placeholder values remain single arguments, including spaces, quotes, and shell punctuation. The executable must be available through `PATH` or an absolute path; shell functions, shell expansion, and `~` expansion are not supported. The executable must exit after handing the URL to the browser, and return a non-zero status on failure.

`default` and each network's `browser` must be non-empty strings. When `{browser}` is used, the selected network must have a profile override or a default profile. A launcher that has no `{browser}` placeholder needs no profile. Without `launcher`, the system browser opens even if profile names are configured. Invalid configuration and launch failures are explicit errors. The existing merge rules apply to `default` and to network overrides; `launcher` comes only from the global layer.

For a dotfiles browser starter, use its absolute `browser-starter.ts` path as the command, `--browser` with the configured label, and `--url` with the URL. Exact label matching lets a local configuration use `Poster` rather than `Profile 5`.
