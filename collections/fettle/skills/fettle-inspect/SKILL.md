---
name: fettle-inspect
description: Inspect one or more agent skills for structural correctness, clarity, conflicts, dead resources, duplication, portability, and unnecessary context. Use for static skill audits, not runtime behaviour analysis.
metadata:
  version: "1.1.1"
  state: "experimental"
---

# Fettle inspector

Inspect the requested skill or collection without changing it.

1. Identify the applicable instruction hierarchy and collection conventions.
2. Run `node <fettle>/scripts/fettle.ts inspect <path>`, `inspect <collection>/<skill>`, or `inspect --all` for every configured collection, where `<fettle>` is the Fettle folder. A relative path starts at the directory where the command runs, so run it from the user's project, or give an absolute path. If Fettle reports `No skills found`, the path is wrong: correct it, and never report that run as a clean inspection. Inspector findings for problems that are fixed resolve automatically on the next run of the same scope.
3. Review semantic concerns that deterministic checks cannot establish: unclear authority, contradictory requirements, duplicated responsibility, portability assumptions, and excessive context.
4. Separate verified defects from hypotheses. A structural smell is not proof of a runtime failure.
5. Return affected files, evidence, impact, and a testable remediation proposal. Do not modify the skill unless the user separately authorises implementation.
6. Record each verified semantic defect as a finding with `node scripts/fettle.ts record < finding.json`. The finding needs `rule` (usually one of the contextual rules FTL02, FTL18, FTL19, or FTL23), `affectedSkill` as `<collection>/<skill>`, `summary`, and `evidence` (file and line references). Do not record a hypothesis as a defect.

Use the shared [detection rules](../../resources/detection-rules.md) and [governance policy](../../resources/governance.md). Store machine-readable output in `reports/inspector/` when operating inside Fettle.
