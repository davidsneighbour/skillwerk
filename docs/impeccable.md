# Impeccable repository tooling

[Impeccable](https://github.com/pbakaus/impeccable) is installed here for work on Skillwerk's own interface. It is repository development tooling, separate from the eight independently distributed skill collections.

## Imported files

* `.agents/skills/impeccable/` contains the Codex skill, reference files, launchers, browser helpers, font catalogue, and bundled agent definitions.
* `.claude/skills/impeccable/` contains the Claude variant. Its command paths and invocation syntax differ from the Codex variant, so retain both installations.
* `.claude/agents/impeccable-*.md` contains the Claude agent definitions.
* `.codex/hooks.json` calls the repository-local launcher for design checks.

The imported skill reports version `4.13.2`, and the launcher pins engine `0.1.36` in `scripts/VERSION`. The launcher finds or downloads that engine and checks downloaded binaries against its bundled checksum manifest. No downloaded engine binary, account state, or browser session is committed.

Preserve upstream file contents when updating the import. Repository formatting, Markdown, spelling, and Vale checks exclude only these imported skill and agent paths. Secret scanning still includes them. The hook configuration and this document remain subject to the normal repository checks.

Timestamped critique snapshots are generated output and are excluded from prose checks. Shared surface briefs and the optional `critique/ignore.md` remain subject to the normal checks.

Each skill directory includes the upstream [Apache 2.0 licence](https://github.com/pbakaus/impeccable/blob/main/LICENSE) and [third-party notices](https://github.com/pbakaus/impeccable/blob/main/NOTICE.md), retrieved on 8 December 2026. Their Git blob identifiers are `bb3f6d23b1f8025514a62a12b51b47d73e3c9aa9` and `03538a22d990f52223c976eba9d80dc1ff9e422f`, respectively. These identifiers identify the attribution files, not the original revision of every installed skill file.

## Project context

The documentation website's confirmed product record and visual authority are `website/PRODUCT.md` and `website/DESIGN.md`. Shared workflow settings and surface briefs live in `website/.impeccable/`. Machine-local settings, downloaded engines, screenshots, and review sessions remain local.
