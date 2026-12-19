# Host integration

## Claude Code

Validate the collection with `claude plugin validate collections/fettle` from the repository root. The native hook manifest captures `SessionStart`, `PostToolUse`, `PostToolUseFailure`, `UserPromptSubmit`, and `Stop` events. The adapter is fail-open: invalid input or storage failure does not block the original operation.

The marketplace entry in `.claude-plugin/marketplace.json` must not set `"strict": false`. Fettle has its own `.claude-plugin/plugin.json`, and Claude Code refuses to load a non-strict entry that also lists skills in that case.

### Local development

Hooks run only when Claude Code loads Fettle as a plugin. Skills that are linked one by one into `~/.claude/skills/` work as skills, but Claude Code does not read `hooks/hooks.json` for them, so they capture no events.

Load the working copy so that changes apply without a new installation. All three ways below read the files in the repository. Changes apply at the next session start, or at once with `/reload-plugins`. Events go to `reports/events/` in the working copy.

* For every session, set an environment variable in your shell profile (Claude Code 2.1.280 or later). Project and local settings cannot set it.

  ```sh
  export CLAUDE_CODE_PLUGIN_DIRS=/path/to/skillwerk/collections/fettle
  ```

  Claude Code lists the plugin as `fettle@inline` (checked with 2.1.348).

* For one session, pass the folder on the command line:

  ```sh
  claude --plugin-dir /path/to/skillwerk/collections/fettle
  ```

* For a local plugin installation, add the working copy as a local marketplace and install from it. This also tests `.claude-plugin/marketplace.json`. According to the Claude Code documentation, a plugin with a relative `source` (Fettle's is `./`) from a local marketplace loads from its folder, not from a copy in the plugin cache.

  ```sh
  claude plugin marketplace add /path/to/skillwerk/collections/fettle
  claude plugin install fettle@fettle
  ```

Use only one of these ways at a time, and do not also have a released Fettle installed, so that each skill is offered only once. An installed plugin supplies the skills with the `fettle:` prefix. Remove linked copies from `~/.claude/skills/`.

#### Codex

Codex does not work well with a local plugin. It has no `--plugin-dir` option, and it copies a plugin into `~/.codex/plugins/cache/<marketplace>/<plugin>/<version>/` when you install it, also from a local marketplace. After a change, remove the plugin and add it again (`codex plugin remove`, `codex plugin add fettle@fettle`).

For hooks and commands, you can point Codex at the working copy instead. Put a hooks file in the Claude Code format in `~/.codex/hooks.json`, or in `.codex/hooks.json` of a trusted project. Use the commands from `hooks/hooks.json` with the absolute path of the working copy in place of `${CLAUDE_PLUGIN_ROOT}`:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node /path/to/skillwerk/collections/fettle/scripts/fettle.ts capture auto tool-result",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

Add the other events in the same way. Codex asks you to trust the hooks once. Events go to `reports/events/` in the working copy. Run the analysis from the working copy, with `--transcripts` for Codex failures:

```sh
node /path/to/skillwerk/collections/fettle/scripts/fettle.ts observe --transcripts
```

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

Codex does not accept a `hooks` field in `.codex-plugin/plugin.json` (checked with 0.157.0). Codex CLI 0.177.4 has a stable `hooks` feature (`codex features list`) and reads hooks files in the Claude Code format: from a trusted project's `.codex/hooks.json` and, judging by the hook trust entries in `~/.codex/config.toml`, from the `hooks/hooks.json` of installed plugins. Codex asks you to trust each hook before it runs it.

Fettle therefore uses one `hooks/hooks.json` for both hosts. Its commands run `capture auto`, which records the host as `claude` or `codex`:

* `claude` when the payload's `transcript_path` is below `~/.claude/`, or `CLAUDE_PROJECT_DIR` or `CLAUDECODE` is set;
* `codex` when `transcript_path` is below `~/.codex/`, or any `CODEX_` variable is set;
* `unknown` otherwise.

Codex has no failure event, and its `tool_response` is the plain command output without an exit code. Capture still treats a response with a non-zero `exit_code`, `success: false`, or `is_error: true` as a failure, but a Codex hook event cannot show one. Run `observe --transcripts`: it reads the failed commands from the Codex session file in `transcript_path` and marks the matching hook events as failures.

### Live check

Checked on 2026-12-20 with Codex CLI 0.177.4. A temporary project held a copy of `hooks/hooks.json` as `.codex/hooks.json`, with each command replaced by a wrapper that kept the raw payload and then ran `capture auto`. Codex ran with `codex exec --trust --dangerously-bypass-hook-trust`.

* Codex ran the `SessionStart`, `UserPromptSubmit`, `PostToolUse`, and `Stop` hooks. It accepted the `PostToolUseFailure` key without a warning and never ran it.
* Every payload has `session_id`, `transcript_path` (`~/.codex/sessions/<date>/rollout-<time>-<id>.jsonl`), `cwd`, `hook_event_name`, `model`, and `permission_mode`. Tool events add `turn_id`, `tool_name` (`Bash` for shell commands, `apply_patch` for edits), `tool_input.command`, `tool_response` (a string), and `tool_use_id`.
* Codex set no `CODEX_` variable that identifies a session (only `CODEX_MANAGED_BY_NPM` and `CODEX_MANAGED_PACKAGE_ROOT`, from the npm installation). `transcript_path` identified the host, and all events were recorded as `codex`.
* A failed `ls ./missing-directory` arrived as a `PostToolUse` event without an exit code. The session file recorded it as a `CommandExecution` with status `failed` and exit code 2. After two runs, `observe --transcripts` read both failures and opened FTL01 with two occurrences.
* Codex's memory feature started its own background session after a run, and the project hooks recorded it too. Events can therefore include Codex's internal sessions.
* Capture took 54 ms (median) and 66 ms (95th percentile) over 18 events.

Not checked: Codex running Fettle's hooks from an installed plugin with `${CLAUDE_PLUGIN_ROOT}`, because that needs the plugin installed in Codex.

Integrations without hooks can pipe one JSON object into the adapter:

```sh
printf '%s' "$EVENT_JSON" | node scripts/fettle.ts capture codex tool-result
```

The adapter accepts arbitrary host payloads, normalises known fields, redacts configured secret keys, scrubs secret-like text, and stores newline-delimited JSON below `reports/events/`.

## Failure policy

Capture is bounded: payload strings are cut to `observation.maximumFieldLength`, one day's event file stops at `observation.maximumEventFileBytes`, and files older than `observation.rawLogRetentionDays` are deleted. Hook failures are diagnostics only. Fettle does not block the host, publish GitHub issues, or modify skills automatically.
