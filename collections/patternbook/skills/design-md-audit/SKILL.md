---
name: design-md-audit
description: Audit an existing DESIGN.md against Google's current DESIGN.md format and update or migrate it without redesigning the project. Use when a user asks to check DESIGN.md compliance, upgrade it to a new specification release, find missing sections or tokens (including motion), or fix official DESIGN.md lint findings.
metadata:
  version: "1.0.0"
  state: "experimental"
---

# Audit and update DESIGN.md

Maintain the design document, not the interface. Preserve established design decisions and their rationale. Do not create a new visual identity or change implementation files to silence document findings.

## Resolve scope and specification

1. Use the named DESIGN.md, or find the one governing the current app or project. In a monorepo, do not assume the repository root is the app root. If several candidates are equally relevant, ask which to audit. If none exists, report that this migration needs an existing document; do not silently create one.
2. For an audit, leave the file unchanged. For an explicit update, migration, or fix request, apply evidence-backed document edits after the audit. Preserve unrelated working-tree changes.
3. Resolve the requested version of the official CLI, or the current stable npm release when none is requested. Check both the [canonical upstream repository](https://github.com/google-labs-code/design.md) and [published specification](https://stitch.google.com/docs/design-md/specification) for relevant changes. A GitHub release tag, the npm package version and the document schema version need not match. Do not set the document's version to the CLI package version unless the selected specification explicitly requires it.

Use the official CLI rather than replicating its lint rules. Discover the installed package or resolve it from npm:

```bash
npm view @google/design.md version
```

Pin the resolved version for every command in this run. For example, for release 0.5.0, from the project root:

```bash
npm exec --package=@google/design.md@0.5.0 -- design.md spec --rules
npm exec --package=@google/design.md@0.5.0 -- design.md lint ./DESIGN.md
```

Replace the example version and file path with the resolved values. Check command help if the interface changes. Do not add the package to the project or bypass package installation approval. Read the complete specification and active rules from the selected release, including section order, aliases, token types, references, optional content, and handling of unknown content. Prefer a release-matched specification over unreleased changes on the main branch. When the CLI or network is unavailable, use an explicitly identified local or tagged official specification and report which checks could not run; never claim a latest-version audit without verifying the current release.

## Audit

1. Save an unmodified baseline outside the project tree. Read the complete target, preserving its token placement (front matter, interleaved YAML, or both), custom sections, references, and existing intentional omissions. Record the initial lint findings.
2. Compare every canonical category and recognised heading in the selected specification with the document. Check both prose and token coverage. A successful lint does not prove that the document is complete: some valid sections and tokens are optional. Check duplicate definitions, canonical order, token types, and resolvable aliases.
3. Inspect relevant project evidence: CSS theme variables, shared components, animation definitions, design-token files, brand guidance, PRODUCT.md if present, and representative UI states. Inspect only the target scope. Read source files, not secrets. Distinguish existing implementation from approved future decisions, and resolve conflicting evidence with the user instead of quietly choosing.
4. Classify each finding: format error, applicable but undocumented, intentional omission, optional and not applicable, or unresolved (insufficient or contradictory evidence). Include the specification rule or section and the file or source of the evidence. Do not confuse suggested names or example values with mandatory requirements. Do not treat an unknown extension as an error merely because it is not standard.

## Update

* Apply only the smallest changes necessary for the requested migration: add missing applicable prose and structured tokens, correct invalid syntax or references, and restore the canonical spelling, capitalisation, and order of recognised headings. Retain valid existing values, project terminology, comments, external references, and custom sections.
* Use actual project values, including meaningful names and supported units, not arbitrary examples from the spec. Keep each top-level token category defined once. Do not coerce unsupported units into inaccurate values: preserve those facts in prose or ask for a decision.
* For motion, for example, 0.5.0 adds purpose-named timing tokens (duration, delay, timingFunction) and motion guidance. Extract actual transition timings and curves, document where and why movement occurs and the reduced-motion behaviour. Do not introduce new animation, invent easing or convert a JavaScript animation cycle into a CSS transition. Recheck the selected specification for future changes.
* Treat voice and content guidance as prose when the selected specification does so. Derive it from product and editorial guidance, not generic UX copy.
* Preserve valid intentional omissions; if an applicable category is genuinely unused, record it with a reason only when supported by the selected schema and evidence. Do not use omissions to conceal unknown values or suppress a real issue.
* If a missing item requires a design decision, leave it unresolved and ask a focused question. Complete independent, evidenced edits first. Do not silently turn a suggestion into an established standard.
* If another tool maintains a sidecar, preserve it and report any potential drift. Do not regenerate sidecars or edit other files without separate authorisation.

## Verify and report

Run the same pinned CLI against the updated file and compare the baseline with the updated document using its diff command (check help for the selected version):

```bash
npm exec --package=@google/design.md@0.5.0 -- design.md lint ./DESIGN.md
npm exec --package=@google/design.md@0.5.0 -- design.md diff /tmp/design-before.md ./DESIGN.md
```

Use a unique actual baseline path, not the example literal. Review the textual diff as well: the CLI cannot verify the truth of prose or project values. Confirm that original design decisions remain intact, that no unexpected files changed, and that repeating the audit would not generate the same edits. Report remaining warnings, errors, intentional omissions and decisions independently of CLI exit status. Never claim compliance if errors remain or verification failed.

Report the audited path, exact CLI/package version and specification source, initial and final findings, a short table of added or corrected items and their evidence, deliberate omissions, and unresolved decisions. For audit-only mode, give the proposed changes without writing. For update mode, report the actual edits. Do not commit or publish as a side effect.
