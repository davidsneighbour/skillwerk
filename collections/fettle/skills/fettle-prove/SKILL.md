---
name: fettle-prove
description: Test whether an agent skill behaves as intended with deterministic fixtures and explicitly labelled variable agent-behaviour scenarios. Use for regression validation and instruction-conflict scenarios.
metadata:
  version: "1.1.1"
  state: "experimental"
---

# Fettle prover

Choose the least variable test that can establish the claim.

1. Run `node <fettle>/scripts/fettle.ts prove <collection>/<skill>`, `prove <path>`, or `prove --all`, where `<fettle>` is the Fettle folder. A relative path starts at the directory where the command runs; a `<collection>/<skill>` name works from any directory. It checks skill structure and runs the deterministic assertions of the scenarios in `scenarios/<collection>/<skill>/`. Draft scenarios are listed, not run; a person reviews a draft and sets its `status` to `active`.
2. Reproduce a finding with an isolated fixture when event evidence is involved.
3. Separate deterministic results from variable agent-behaviour evaluations. Do not represent a single model run as proof of general behaviour.
4. Cover tool choice, error handling, escalation, instruction conflicts, and known regressions where relevant.
5. Record the tested version, inputs, observable result, and pass criteria. For a variable scenario case, record the judged result with `node scripts/fettle.ts verdict <scenario-id> <case-id> pass|fail --note <text> [--model <name>]`.

Do not weaken an assertion only to obtain a passing result. Use [detection rules](../../resources/detection-rules.md) for evidence requirements.
