---
name: fettle-observe
description: Analyse agent execution events and historical logs to find recurring failures, incorrect skill use, repeated corrections, regressions, and excessive work. Use for runtime evidence, not static construction audits.
metadata:
  version: "1.1.0"
  state: "experimental"
---

# Fettle observer

Analyse only evidence that the host exposes and the user permits.

1. Select a bounded time range. Use `node scripts/fettle.ts observe --since <duration>` when the Fettle runtime is available. Add `--transcripts` to find unknown-skill errors, which only the Claude Code transcripts contain.
2. Correlate repeated events by operation, error, execution, and affected skill. Do not convert one failed execution into a defective-skill claim.
3. Apply the deterministic rules in [detection rules](../../resources/detection-rules.md). State when required evidence is unavailable.
4. Distinguish observation, correlation, and causation. Label a suspected cause as a hypothesis unless direct evidence establishes it. When the user confirms a cause, record it with `node scripts/fettle.ts tag <event-id> <tag> --reason <text>`; a tagged finding is `established`.
5. Deduplicate against open findings and retain the original finding identity for recurrences. Fettle reopens a resolved finding as an FTL07 regression with the same ID when newer evidence appears.
6. Manage findings with `node scripts/fettle.ts finding list|show|resolve|reopen|invalidate|delete`. Every change needs `--reason`; give the fixing change as `--ref`. Use `invalidate` for a false positive, so that detector precision stays measurable.
7. Use `node scripts/fettle.ts metrics` for history, precision per rule, and hook overhead, and `metrics <finding-id>` to compare occurrence rates before and after a change. Report that comparison as a correlation, never as proof that the change caused the difference.

Follow the [governance and privacy policy](../../resources/governance.md). Do not publish findings or modify a skill without separate authority.
