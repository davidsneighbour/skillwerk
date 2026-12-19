---
name: fettle-engineer
description: Convert an existing evidence-backed Fettle finding into a specific skill improvement or GitHub issue proposal with affected files, benefits, authority constraints, and regression criteria.
metadata:
  version: "1.1.0"
  state: "experimental"
---

# Fettle engineer

Start from an existing finding. Do not invent evidence to complete a proposal.

1. Load the finding with `node scripts/fettle.ts engineer <finding-id>` when available.
2. Confirm that the proposed change follows `dogma > rule > instruction`. Report conflicts instead of resolving them silently.
3. Identify the smallest affected file set and explain how each change addresses the evidence.
4. Include expected benefit, risks, applicable rules, and deterministic regression criteria.
5. Prefer clarification or error handling over adding broad rules for one isolated incident.
6. Write the regression fixture with `node scripts/fettle.ts engineer <finding-id> --write-fixture`. It writes a draft scenario and scrubbed events; the user reviews the draft before it becomes active.
7. Store the proposal from the context's template with `node scripts/fettle.ts engineer <finding-id> --store < proposal.json`. Fettle rejects evidence that is not in the finding and changes that cite no evidence. A new store makes a new revision.
8. Draft an issue with `node scripts/fettle.ts issue <finding-id>`. Show the draft and the planned action (create or comment) to the user. Run `issue <finding-id> --publish --approved` only after the user explicitly approves that publication.

The output is a proposal. Permission to draft or publish an issue does not grant permission to edit a skill. Follow [governance](../../resources/governance.md).
