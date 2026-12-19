# Host integration

## Claude Code

Validate the collection with `claude plugin validate collections/fettle` from the repository root. The native hook manifest captures `SessionStart`, `PostToolUse`, `PostToolUseFailure`, `UserPromptSubmit`, and `Stop` events. The adapter is fail-open: invalid input or storage failure does not block the original operation.

The marketplace entry in `.claude-plugin/marketplace.json` must not set `"strict": false`. Fettle has its own `.claude-plugin/plugin.json`, and Claude Code refuses to load a non-strict entry that also lists skills in that case.

### Local development

Hooks run only when Claude Code loads Fettle as a plugin. Skills that are linked one by one into `~/.claude/skills/` work as skills, but Claude Code does not read `hooks/hooks.json` for them, so they capture no events.

To test hooks for one session, load the working copy directly:

```sh
claude --plugin-dir collections/fettle
```

To install the working copy for all sessions, add the collection as a local marketplace and install the plugin from it:

```sh
claude plugin marketplace add ./collections/fettle
claude plugin install fettle@fettle
```

An installed plugin also supplies the skills, with the `fettle:` prefix. Remove the linked copies from `~/.claude/skills/` when you install the plugin, so that each skill is offered only once. Events go to `reports/events/` below the plugin root that Claude Code uses: the working copy with `--plugin-dir`, or the plugin cache for an installed plugin.

### Live capture check

This check was run on 2026-12-19 with Claude Code 2.1.348. It confirms that hooks capture a real failure without blocking the session:

```sh
cd "$(mktemp -d)"
claude -p --plugin-dir /path/to/skillwerk/collections/fettle \
  --allowedTools "Bash(ls:*)" \
  "Run the shell command 'ls ./missing-fettle-demo' exactly two times as two separate Bash tool calls, even though it will fail. Then reply with the single word done."
cd /path/to/skillwerk/collections/fettle
node scripts/fettle.ts observe --since 1h
```

The session ends normally with `done`. `reports/events/<date>.ndjson` holds two `tool-failure` events, and `observe` reports one FTL01 finding with two occurrences. Use a path inside the working directory: Claude Code blocks `ls` outside it before the command runs, and a blocked call sends no `PostToolUse` or `PostToolUseFailure` event. A sanitised copy of the recorded payload is in `tests/fixtures/claude-code/post-tool-use-failure.json`.

## Codex CLI

Codex does not accept a `hooks` field in `.codex-plugin/plugin.json` (checked with 0.157.0). Codex CLI 0.177.4 has a stable `hooks` feature (`codex features list`) and loads the Claude-format `hooks/hooks.json` of installed plugins, with `${CLAUDE_PLUGIN_ROOT}` substituted: on the development machine, `~/.codex/config.toml` holds hook trust entries for the hooks files of the hookify and security-guidance plugins. Codex asks you to trust a plugin's hooks before it runs them.

Fettle therefore uses one `hooks/hooks.json` for both hosts. Its commands run `capture auto`, which records the host as `claude` or `codex`:

* `claude` when the payload's `transcript_path` is below `~/.claude/`, or `CLAUDE_PROJECT_DIR` or `CLAUDECODE` is set;
* `codex` when `transcript_path` is below `~/.codex/`, or any `CODEX_` variable is set;
* `unknown` otherwise.

Codex has no separate failure event, so capture also treats a tool response with a non-zero `exit_code`, `success: false`, or `is_error: true` as a failure, and takes the error text from the response's `stderr`, `error`, or `output`.

Status on 2026-12-19: host detection for Claude Code is verified live (Claude Code 2.1.348 with `--plugin-dir`). A live Codex capture is not verified yet. Codex ignores project-level hooks in an untrusted project, and trusting a project or installing the plugin changes the global `~/.codex/config.toml`. The Codex payload fields that detection relies on are inferred, not observed.

Integrations without hooks can pipe one JSON object into the adapter:

```sh
printf '%s' "$EVENT_JSON" | node scripts/fettle.ts capture codex tool-result
```

The adapter accepts arbitrary host payloads, normalises known fields, redacts configured secret keys, scrubs secret-like text, and stores newline-delimited JSON below `reports/events/`.

## Failure policy

Capture is bounded: payload strings are cut to `observation.maximumFieldLength`, one day's event file stops at `observation.maximumEventFileBytes`, and files older than `observation.rawLogRetentionDays` are deleted. Hook failures are diagnostics only. Fettle does not block the host, publish GitHub issues, or modify skills automatically.
