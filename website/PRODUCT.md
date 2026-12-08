# Skillwerk documentation

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Serve beginners and experienced coding-assistant users equally. Beginners need clear setup guidance and explanations; experienced users need to find a suitable collection, check a skill's scope, and reach its instructions quickly.

## Product purpose

This is the documentation site for the skills in the Skillwerk repository. Help readers understand the collections, find the right skill, install what they need, and use it. Success means readers can move from a task to the relevant skill and its documented workflow.

## Positioning

Organise skills around the work readers do, through independently installable collections. Combine a repository-backed skill catalogue with collection introductions and practical guides. Posthaste has a more detailed handbook for setup, drafting, reviewing, and publishing social content.

## Operating context

Readers browse collections, filter the skill index, follow installation guidance, and open full skill instructions on GitHub. They use the skills in their chosen assistant; command prefixes can differ between assistants.

The site is a static Astro application in the repository's `website/` npm workspace. Development, checking, and building use the root `docs:dev`, `docs:check`, and `docs:build` commands. See `README.md` for local development and deployment procedures.

## Capabilities and constraints

* Keep the eight collections: Apparatus, Clerkwork, Fettle, Gallimaufry, Gazetteer, Idiolect, Patternbook, and Posthaste. Each collection remains independently installable.
* Use direct public `collections/*/skills/*/SKILL.md` entry points as the source for skill names, descriptions, versions, and release states. `src/data/catalogue.ts` builds the catalogue from these files.
* Keep skill references linked to the full source instructions on GitHub. The website summarises metadata rather than reproducing bundled operating instructions.
* Keep private configuration, credentials, personal voice profiles, and local workspaces out of published content.
* Generate the site from a full repository checkout, using the collection sources and canonical artwork. Do not require a runtime backend for documentation.
* Let readers keep an installation ledger in browser-local storage for whole collections or individual skills, with the assistant, project or global scope, and an optional project label. Records are entered by the reader; they do not prove that software is installed. Keep the ledger on the device, with no server submission or cross-device synchronisation.
* Preserve unfinished ledger notes within the current tab, offer recovery for the last removal, and require an explicit choice when another tab changes an edited record. Let readers restore and share skill-index filters through the URL.

## Brand commitments

Skillwerk's name, collection identities, canonical artwork, Victorian design, and Victorian language are required parts of the project identity. Preserve them in future design and content work. The owner explicitly identifies this identity as part of the project's CI/CD; this record establishes the requirement without claiming that automated enforcement exists.

Keep the existing collection artwork and book-and-quill brand assets as canonical sources. Preserve the Victorian language while keeping setup steps and technical instructions clear for both audiences. `DESIGN.md` records the existing visual system; this product record does not replace it.

## Evidence on hand

* `../README.md` documents the repository and collection scope.
* `src/data/catalogue.ts` provides the catalogue and collection guidance.
* `src/pages/` contains the documentation and Posthaste walkthroughs.
* `../.github/assets/images/skillwerk/` contains collection artwork and canonical brand assets.
* `DESIGN.md` records the incumbent design, components, and asset usage.

Do not invent testimonials, customer claims, benchmarks, or product capabilities.

## Product principles

1. Give beginners a clear starting point and experienced users a direct route to the right skill.
2. Document the skills that exist in this repository, with public source files as the authority.
3. Preserve collection independence and make collection boundaries clear.
4. Preserve Skillwerk's artwork, Victorian identity, and language as the documentation grows.
5. Keep private working material out of public documentation.

## Open decisions

No additional product-specific accessibility standard or user requirement has been confirmed. Existing documented accessibility behaviour remains part of the incumbent implementation.
