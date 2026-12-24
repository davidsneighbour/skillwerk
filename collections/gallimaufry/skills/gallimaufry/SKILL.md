---
name: gallimaufry
description: Route Gallimaufry requests to skills for audience-aware explanations, Astro development, frontend modernisation, source analysis, bias checks, reference frontmatter, and SCQA message rewrites.
metadata:
  version: "1.1.0"
  state: "experimental"
---

Route the request to the most specific skill below. Read only the selected entry point. These links require the selected skill to be installed; if it is missing, identify it and ask the user to install it. Do not claim to have followed an unavailable skill. Routing does not authorise sending, publishing, or other external changes.

## Routing

* [explain](../explain/SKILL.md): Explain topics, code, documents, or errors for a stated age, knowledge level, or audience, including ELI5 requests.
* [astro](../astro/SKILL.md): Build and review Astro components and architecture, or guide website migrations.
* [baseline-modernise](../baseline-modernise/SKILL.md): Scan frontend source for modern Web Platform candidates with Baseline evidence and separate runtime verification.
* [bias-check](../bias-check/SKILL.md): Find, quote, name, and explain cognitive biases in a text or at a URL, with an unbiased version where possible.
* [distil](../distil/SKILL.md): Extract, critically assess, or interrogate the useful core of source material, including deep analysis and reusable frameworks.
* [dnb-reference](../dnb-reference/SKILL.md): Add or update strict reference frontmatter from supplied HTTP or HTTPS URLs.
* [scqa-rewrite](../scqa-rewrite/SKILL.md): Rewrite emails and messages with Situation, Complication, Question, and Answer while preserving meaning and tone.

Use Explain for understanding a topic and SCQA rewrite for restructuring an existing message. A request merely to message someone does not select Explain. Use Distil for critical extraction, deeper analysis, and reusable frameworks from a source, and Bias check when the request is about bias, one-sided reasoning, or slanted wording. For multi-step requests, load each needed skill when its step begins.

If no route fits, state the coverage gap. Ask for clarification only when it is needed to select a workflow.
