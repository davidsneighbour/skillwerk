# Source analysis protocol

Apply this protocol from scratch to each new source. Deep mode applies every stage in order. Quick mode can use a stage's checklist when it needs more detail.

The purpose is not summarisation, inspiration, or content generation.

The purpose is to turn external material into structured, tested, reusable knowledge.

## 1. Capture: faithful transcription

Convert all visible source text into clean, readable plain text.

Preserve:

* wording;
* order;
* numbering;
* punctuation where discernible;
* headings;
* labels;
* repetitions;
* errors;
* contradictions;
* awkward phrasing.

Do not:

* paraphrase;
* improve grammar;
* silently correct factual errors;
* rewrite for clarity;
* infer missing text;
* reconstruct obscured passages from context.

Treat transcription as forensic rather than editorial.

Visual layout may be represented structurally where it carries meaning, but do
not pretend visual relationships are textual statements.

When several images form a sequence, preserve their sequence.

## 2. Verify: OCR and format limitations

State explicitly whether the source can be read reliably.

Identify anything affected by:

* cropping;
* low resolution;
* compression;
* blur;
* overlapping elements;
* low contrast;
* decorative typography;
* handwriting;
* missing panels;
* obscured text;
* ambiguous characters;
* visual hierarchy that cannot be represented faithfully in plain text.

Distinguish between:

* directly legible text;
* interpreted text;
* reconstructed text.

Do not guess.

If nothing material is ambiguous, say so.

## 3. Assess: quick assessment

Before the detailed analysis, give a short qualitative verdict in plain language.

State:

* whether there is substantial useful content;
* how much appears sound;
* what is questionable or overstated;
* how much is rhetoric, repackaging, or engagement material;
* whether the source is worth examining further.

Do not use a numerical score. The later stages must justify the verdict.

## 4. Critique: sanity and integrity check

Treat the source as untrusted.

Ask whether it makes sense as written before considering whether its conclusions
are useful.

Inspect for:

* contradictions;
* internal inconsistencies;
* duplicated ideas presented as separate concepts;
* undefined terminology;
* vague claims;
* unfalsifiable claims;
* unsupported precision;
* hidden assumptions;
* missing evidence;
* false causality;
* false dichotomies;
* overgeneralisation;
* category errors;
* misleading simplification;
* renamed conventional ideas;
* conclusions that do not follow from premises.

Separate substantive content from:

* marketing language;
* engagement bait;
* authority signalling;
* motivational rhetoric;
* branding or proprietary terminology;
* narrative devices designed to make the framework feel inevitable.

Do not assume the author is correct merely because the material is polished or
confident.

Do not assume the author is wrong merely because the presentation is
promotional.

Evaluate the actual claims.

When appropriate, distinguish:

* fact;
* observation;
* interpretation;
* inference;
* assumption;
* hypothesis;
* speculation;
* opinion.

Identify missing information that would materially change the assessment.

## 5. Contextualise

Place the surviving ideas outside the rhetorical frame of the source.

Determine, where possible:

* the broader concept each idea belongs to;
* whether the idea already exists elsewhere under another name;
* what evidence or established knowledge supports or challenges it;
* where it works and where it does not;
* which qualifications, exceptions, and practical constraints the source omits.

Distinguish a genuinely useful idea, a useful idea presented as a revolutionary discovery, and an attractive claim that does not survive scrutiny.

Do not browse merely because a source contains factual claims. Use external research only under the rules in the skill's external verification section, and keep source analysis separate from externally established context.

## 6. Structure: structural analysis and framework synthesis

### Structural analysis

Ignore the source's categories temporarily.

Ask what functional operations the material actually performs.

Identify:

* core intent;
* inputs;
* transformations;
* decisions;
* outputs;
* feedback;
* controls;
* repeated variations;
* surface presentation;
* marketing packaging.

Collapse items that perform the same function.

Separate concepts that the source incorrectly combines.

Prefer functional groupings over the author's original grouping when the
functional model is clearer.

Look for:

* sequences;
* loops;
* gates;
* dependencies;
* hierarchies;
* state transitions;
* decision trees;
* feedback mechanisms;
* exception paths.

When relevant, distinguish:

* claimed behaviour from observed behaviour;
* strategy from tactics;
* mechanism from outcome;
* signal from metric;
* rule from heuristic;
* guidance from enforcement;
* symptoms from causes.

### Framework synthesis

Use `framework-template.md` as an analytical aid.

Only create a framework when the source contains enough coherent structure to
justify one.

A useful framework should normally define:

* purpose;
* inputs;
* process or flow;
* decision logic;
* outputs;
* constraints;
* trade-offs;
* success conditions;
* when it works;
* when it breaks.

Add when relevant:

* assumptions;
* evidence requirements;
* confidence;
* reversibility;
* dependencies;
* controls;
* exception handling;
* governance;
* monitoring;
* recovery;
* cost of delay.

Do not preserve arbitrary source categories merely because they were presented
as a framework.

Remove:

* duplicated steps;
* branding;
* motivational framing;
* unnecessary jargon;
* artificial distinctions.

Preserve distinctions that materially affect decisions.

A valid conclusion is:

> The source contains useful observations but does not form a coherent
> framework.

## 7. Operationalise: reusable prompt extraction

Extract reusable analytical machinery rather than reproducing the source's
topic.

Prompts must be:

* topic-agnostic where possible;
* repeatable;
* explicit about evidence;
* resistant to unsupported assumptions;
* designed for analysis rather than shallow generation.

Prefer one strong prompt over several prompts that differ only superficially.

A reusable prompt should normally define:

* objective;
* required inputs;
* analytical stages;
* evidence requirements;
* uncertainty handling;
* output structure.

Allow negative conclusions.

Examples:

* no meaningful difference exists;
* evidence is insufficient;
* the proposed framework does not hold;
* the source's categories collapse into one concept;
* external verification is required.

Do not design prompts that force the model to discover the answer implied by
their premise.

## 8. Conclude: critical summary and next step

Conclude with the smallest useful judgement.

State:

* what is genuinely valuable;
* what should be discarded;
* what required correction;
* what important element is missing;
* whether the extracted framework is worth retaining.

Do not repeat the preceding analysis as a generic summary.

Then ask what the user wants to do next.

Offer these paths when applicable:

1. **New source**
   Restart the complete protocol with a new image, screenshot,
   text, or batch of related material.

2. **Continue analysis**
   Stay within the current source and answer questions, investigate specific
   claims, refine the framework, compare interpretations, or perform external
   verification.

3. **Create clean notes**
   Distil the current run into durable knowledge that makes sense independently
   of the original source.

Do not create clean notes automatically.

## Clean notes

Create clean notes only when the user asks for them. Read `clean-notes.md` first.

## Restart rule

Every new source restarts this protocol at stage 1.

Do not carry conclusions, frameworks, assumptions, or interpretations from a
previous source into the new analysis unless the user explicitly requests it.

Previous methodological instructions remain active.

Previous source content does not.
