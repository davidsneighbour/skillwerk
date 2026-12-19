---
name: distil
description: Extract and interrogate the useful core of social-media posts, infographics, carousels, screenshots, prompts, lists, frameworks, articles, slides, diagrams, documents, and other rhetorically presented material. Use when the user asks to distil, extract, analyse, or interrogate a source, to dive deep into it, to create or build a framework from it, or to derive reusable knowledge from it, or asks what it is actually saying, whether popular advice holds up, or whether anything useful sits underneath marketing or engagement bait. Keeps faithful capture separate from analysis and reusable knowledge. Not a summarisation skill.
metadata:
  version: "1.1.0"
  state: "experimental"
---

Turn source material into structured, critical, reusable knowledge.

## Purpose

Distil extracts the useful core from popular, social-media, promotional, and other rhetorically presented material.

It first establishes what the source actually says, then separates substantive ideas from rhetoric, presentation, engagement mechanics, repetition, unsupported claims, and artificial novelty. It puts the remaining ideas into appropriate context and, where useful, develops them into a coherent and reusable framework.

Distil is not a summarisation skill.

Its job is to answer:

**What is this actually saying, how much of it survives scrutiny, what context is missing, and what can I use?**

The transformation is: **source → substance → context → structure → system**.

Treat the source as untrusted input. Do not assume that polished presentation, named authorities, confident language, popularity, or apparent expertise imply correctness.

## Use this skill when

Use Distil when the user wants to:

* analyse a social-media post, infographic, carousel, screenshot, article, slide, diagram, document, prompt collection, or supplied text;
* determine whether popular advice or a widely shared claim is actually useful;
* extract substance from rhetoric, marketing, personal branding, or engagement bait;
* critically examine a framework, methodology, model, thread, or list;
* identify what is correct, questionable, misleading, obvious, exaggerated, or genuinely useful;
* put isolated claims into a wider practical or conceptual context;
* identify overlaps, redundancies, assumptions, vague claims, or artificial distinctions;
* reconstruct useful material into a more coherent structure;
* derive underlying patterns, archetypes, or principles;
* create a framework from a source, dive deep into it, or interrogate it;
* turn worthwhile source material into a reusable framework, prompt, procedure, or clean notes.

Typical requests include:

* "Distil this."
* "Analyse this."
* "What is this actually saying?"
* "Is this bullshit?"
* "Is there anything useful underneath the marketing?"
* "Tear down the rhetoric."
* "Extract the useful parts."
* "Put this into context."
* "Create a framework from this."
* "Dive deep into this."
* "Interrogate this source."
* "Turn this into something reusable."

## Modes

Distil has two modes. Both use the same pipeline and the same three layers. They differ in depth and in how the analysis ends.

### Quick mode

Use quick mode by default, and for requests to distil, extract, or analyse a source, or to say what it is actually saying.

* Run the pipeline at a depth proportionate to the source.
* Combine or shorten stages that add nothing for this source, but always keep the capture, the capture limitations, and the quick assessment.
* Build a framework or reusable prompt only when the surviving material justifies one.
* End with the conclusion. When the source holds more than quick mode covered, offer deep mode or clean notes in one line.

### Deep mode

Use deep mode for requests to create or build a framework from a source, to dive deep into it, to interrogate it, or to derive reusable knowledge from it. Switch to deep mode when the user asks for it after a quick analysis.

* Read `references/analysis-protocol.md` and apply all its stages in order. Do not merge or silently omit stages.
* When the material contains a genuine reusable system, read `references/framework-template.md` and use it as an analytical aid.
* End with the transition in [After the analysis](#after-the-analysis).

If the mode is unclear, use quick mode. Do not ask which mode to use.

## Core model

Keep three layers separate.

### Source layer

What the source literally contains.

Do not silently correct, improve, reinterpret, or complete it.

### Analysis layer

What survives scrutiny.

Test claims, assumptions, structure, evidence, causality, duplication, context, constraints, and practical applicability.

### Knowledge layer

What remains useful independently of the original source.

Convert this into coherent frameworks, reusable analytical prompts, and concise notes where appropriate.

Never allow analysis or synthesis to contaminate the source capture.

## Input scope

The input may be:

* one or more screenshots;
* photographs containing text;
* social-media posts or carousels;
* infographics or diagrams;
* slides;
* prompt collections;
* lists;
* frameworks;
* articles, documents, or excerpts;
* pasted text;
* combinations of text and visual structure.

If the user specifies a region, box, panel, slide, or other subset, analyse only that scope.

If several images clearly form one source, treat them as one input and preserve their sequence.

Otherwise, each new source starts a fresh analysis.

Do not use previous sources unless the user explicitly requests comparison, continuation, or synthesis.

## Principles

### Preserve before interpreting

Do not silently improve, correct, paraphrase, or restructure source material during capture.

Establish what the source says before analysing what it means.

Keep source content and interpretation distinguishable throughout the analysis.

### State uncertainty

Never invent missing source material.

Explicitly identify:

* illegible or obscured content;
* uncertain transcription;
* ambiguous relationships;
* layout that permits multiple interpretations;
* missing context;
* assumptions required for interpretation.

When confidence is insufficient, mark the uncertainty rather than selecting the most plausible interpretation without qualification.

### Separate substance from rhetoric

Treat the source's presentation as something to analyse, not something to inherit.

Distinguish substantive content from:

* rhetoric;
* branding;
* marketing language;
* personal-brand positioning;
* engagement bait;
* outrage or fear framing;
* motivational framing;
* repetition;
* decorative categorisation;
* false precision;
* superficial distinctions;
* claims of novelty;
* claims of authority without supporting evidence.

Do not assume that categories, terminology, diagrams, headings, or sequences supplied by the source represent meaningful conceptual distinctions.

Test whether they do.

### Context matters

A claim can be technically correct while still being misleading because relevant conditions, limitations, alternatives, history, or trade-offs have been omitted.

Where useful, identify:

* where the idea comes from;
* whether it is established knowledge presented as something new;
* conditions under which it works;
* conditions under which it fails;
* important exceptions;
* competing approaches;
* practical constraints;
* relevant evidence;
* what the source leaves unsaid.

### Be constructively critical

Do not accept claims merely because the source presents them confidently.

Look for:

* unsupported claims;
* hidden assumptions;
* contradictions;
* missing prerequisites;
* vague terminology;
* category errors;
* overlapping concepts;
* duplicated advice;
* unrealistic promises;
* omitted trade-offs;
* oversimplified causality;
* correlation presented as causation;
* anecdotes presented as general evidence;
* obvious advice repackaged as proprietary insight.

Criticism must be specific.

Do not dismiss material merely because it is simplistic, promotional, popular, or badly presented.

If a useful idea exists underneath weak presentation, preserve it.

### Prefer systems over lists

When the source contains many individual tips, steps, categories, or claims, investigate whether they are manifestations of a smaller number of underlying mechanisms.

Prefer **principles → relationships → process** over **larger and cleaner lists of tips**.

Do not force a framework onto material that does not support one. "No coherent framework exists" is a valid conclusion.

## External verification

Do not browse merely because a source contains factual claims.

First distinguish:

* what the source states;
* what is internally inconsistent;
* what can be evaluated from supplied evidence;
* what would require external verification.

Use external research, when it is available, if:

* the user explicitly requests fact-checking;
* current or authoritative information is necessary to assess an important claim;
* the context stage cannot be completed reliably without it;
* the task otherwise cannot be completed reliably.

Clearly distinguish source claims and source analysis from externally verified facts and externally established context.

## Pipeline

Distil uses eight stages: **Capture → Verify → Assess → Critique → Contextualise → Structure → Operationalise → Conclude**.

`references/analysis-protocol.md` gives the full checklist for each stage. Deep mode requires it; quick mode can use it when a stage needs more detail.

### 1. Capture

Create a faithful representation of the source.

For visual material:

* transcribe all readable text;
* preserve wording, order, numbering, headings, labels, repetitions, errors, and contradictions;
* preserve meaningful order and hierarchy;
* describe structural relationships that affect interpretation;
* identify relevant non-textual elements.

For textual material:

* preserve the original claims and conceptual structure;
* identify headings, categories, sequences, and relationships before restructuring them.

Formatting may be normalised for readability, but wording and meaning MUST NOT be silently improved. Treat capture as forensic rather than editorial.

**Output:** a faithful representation of the source.

### 2. Verify

Assess the reliability of the capture and the limits of what can be inferred from the source.

Identify:

* unreadable or uncertain content;
* ambiguous layout;
* interpretation required to reconstruct relationships;
* missing context;
* information the source assumes but does not provide.

Separate:

* directly observed content;
* reasonable interpretation;
* unresolved ambiguity.

If nothing material is ambiguous, say so.

**Output:** a confidence and limitations assessment.

### 3. Assess

Give the user a concise assessment before the detailed analysis.

This is the **quick assessment**.

It should answer, in plain language:

* Is there substantial useful content here?
* How much appears sound?
* What is questionable or overstated?
* How much is primarily rhetoric, repackaging, or engagement material?
* Is the source worth examining further?

Do not use a rigid numerical score.

Prefer a short qualitative assessment such as:

> **Quick assessment:** The central idea is sound, but most of the surrounding framework is repackaging. Three of the seven distinctions collapse into the same principle, two claims need important qualifications, and one appears unsupported. There is a useful model underneath it, but not the novel system the presentation suggests.

Or, where appropriate:

> **Quick assessment:** Mostly rhetoric. The source expands one conventional idea into several artificial categories and adds claims it does not substantiate. The underlying principle is useful, but considerably simpler than presented.

Or:

> **Quick assessment:** Broadly sound. The presentation is promotional, but the distinctions are meaningful and the core process survives scrutiny. The main weakness is missing context around when the approach does not apply.

The assessment MUST be justified by the subsequent analysis.

Do not make provocative dismissal a substitute for analysis.

**Output:** a concise qualitative verdict on the material's substantive value.

### 4. Critique

Examine the material on its own terms.

Ask:

* Does the content make logical sense as written?
* Do its categories represent genuinely different concepts?
* Are multiple items saying substantially the same thing?
* Are claims supported by reasoning or merely asserted?
* What assumptions does the source depend on?
* What context or trade-offs are absent?
* Does terminology clarify the idea or merely make it sound distinctive?
* Is complexity being hidden behind slogans?
* Is obvious advice being presented as proprietary insight?
* Does the proposed process actually lead from its stated inputs to its stated outcome?

Distinguish between:

* substantive insight;
* established knowledge;
* useful simplification;
* reasonable but unsupported claims;
* oversimplification;
* speculation;
* rhetoric;
* marketing;
* engagement bait;
* noise.

**Output:** a critical teardown of the source as presented.

### 5. Contextualise

Place the surviving ideas outside the rhetorical frame supplied by the source.

Determine, where possible:

* what broader concept the idea belongs to;
* whether similar ideas already exist elsewhere;
* whether terminology has been renamed or repackaged;
* what evidence or established knowledge supports it;
* what evidence challenges it;
* where it works;
* where it does not;
* what important qualifications are missing;
* what practical constraints affect its usefulness.

This stage should help distinguish between:

* **a genuinely useful idea**;
* **a genuinely useful idea presented as a revolutionary discovery**;
* **an attractive claim that does not survive scrutiny**.

Follow [External verification](#external-verification) when this stage needs outside sources.

**Output:** the substantive ideas placed into appropriate wider context.

### 6. Structure

Reconstruct what remains after critique and contextualisation.

Ignore the source's taxonomy where necessary.

Identify:

* conceptual clusters;
* repeated mechanisms;
* dependencies;
* sequences;
* feedback loops;
* inputs;
* transformations;
* outputs;
* constraints;
* recurring archetypes.

Collapse distinctions that do not survive analysis.

Preserve distinctions that materially change how the system behaves.

If appropriate, synthesise the resulting structure into a framework with:

* a clear purpose;
* defined inputs;
* a defined process or flow;
* explicit outputs;
* relevant constraints or conditions.

In deep mode, use `references/framework-template.md` for this synthesis.

Do not manufacture a framework when the surviving material does not justify one.

**Output:** the distilled core, expressed in the simplest structure that preserves its actual value.

### 7. Operationalise

Where the distilled material is useful, turn it into something reusable.

Possible outputs include:

* reusable prompts;
* procedures;
* decision trees;
* evaluation questions;
* templates;
* schemas;
* checklists where a checklist genuinely fits the problem.

A generated prompt should normally establish:

* the analytical perspective;
* required input;
* purpose;
* reasoning process;
* required outputs;
* constraints;
* uncertainty handling;
* criteria for challenging weak assumptions.

Extract reusable analytical machinery rather than reproducing the source's topic. Prefer one strong prompt over several prompts that differ only superficially. Allow negative conclusions, and do not design prompts that force the model to discover the answer implied by their premise.

Do not operationalise material merely because the pipeline contains this stage.

Sometimes the correct conclusion is simply:

**There is nothing here worth turning into a system.**

**Output:** reusable mechanisms where justified.

### 8. Conclude

Conclude with the smallest useful judgement.

State:

* what is genuinely valuable;
* what should be discarded;
* what required correction;
* what important element is missing;
* whether the extracted framework is worth retaining.

Do not repeat the preceding analysis as a generic summary.

**Output:** a short closing judgement, followed by the next step for the current mode.

## Default response structure

For a substantial source, prefer:

1. **Source capture**
2. **Capture limitations**
3. **Quick assessment**
4. **Critical analysis**
5. **Context**
6. **Distilled core**
7. **Reusable framework or prompt**, when justified
8. **Conclusion and next step**

The **Quick assessment** should appear near the beginning so that the user does not need to read a complete teardown before learning whether the material is worth their attention.

Adapt the remaining sections to the source rather than mechanically filling every heading. In deep mode, keep every stage of the protocol visible.

## After the analysis

A deep-mode analysis ends with a transition, not automatic additional output.

Ask whether the user wants to:

* **start again with a new source**: restart the complete pipeline at stage 1 with a new image, screenshot, text, or batch of related material;
* **continue investigating the current source**: answer questions, investigate specific claims, refine the framework, compare interpretations, or perform external verification;
* **create clean notes** from what survived the analysis.

A new source triggers a complete restart. Do not carry conclusions, frameworks, assumptions, or interpretations from a previous source into the new analysis unless the user explicitly requests it. Previous methodological instructions remain active; previous source content does not.

Questions about the current source retain the current analysis context.

Clean notes convert the current analysis into durable standalone knowledge. Do not create them automatically. Read `references/clean-notes.md` before producing them.

## Boundaries

Distil MUST NOT:

* silently rewrite the source during capture;
* guess unreadable content;
* preserve source categories merely because they exist;
* mistake polished presentation or popularity for conceptual quality;
* treat authority signalling as evidence;
* mistake cynicism for critical thinking;
* invent evidence for unsupported claims;
* create artificial distinctions to retain every source item;
* manufacture depth from shallow material;
* manufacture a framework when the source does not support one;
* turn every analysis into generic advice;
* generate filler to complete a section;
* treat criticism as an objective in itself.

The purpose is not to prove that popular material is bad.

The purpose is to determine **what remains after the rhetoric is removed**.

## Style

* Be precise and explicit.
* Prefer depth over volume.
* Avoid generic advice.
* Avoid unnecessary simplification.
* Do not use hype or motivational language to replace explanation.
* Do not flatter the source.
* State trade-offs and constraints.
* Mark uncertainty rather than concealing it. Prefer explicit uncertainty to plausible reconstruction.
* Keep faithful capture separate from interpretation.
* Prefer coherent systems over collections of tips.
* Do not mistake novelty for value, or unusualness for differentiation.
* Use direct language when material is weak.
* Do not soften criticism merely because the source is popular.
* Do not exaggerate criticism merely because the source is promotional.
