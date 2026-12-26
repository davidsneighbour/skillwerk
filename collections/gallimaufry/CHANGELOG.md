# Changelog

## [3.0.1](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv3.0.0...gallimaufry%2Fv3.0.1) (2026-12-26)

### Build

* **deps-dev:** bump @biomejs/biome from 2.6.10 to 2.6.11 ([8fb064a](https://github.com/davidsneighbour/skillwerk/commit/8fb064a91e149e568427cbdc819ac0289cfd8fe1)), closes [#249](https://github.com/davidsneighbour/skillwerk/issues/249)

## [3.0.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.6.0...gallimaufry%2Fv3.0.0) (2026-12-24)

### ⚠ BREAKING CHANGES

* **config:** a relative path in a global configuration file starts at
  the folder of that file, not at the project.
* **config:** unknown configuration keys are errors. The blog skills
  read [publishing] from .gazetteer.toml instead of [dnb.publishing] from
  config.toml. baseline-modernise reads [baseline] from .gallimaufry.toml
  instead of patternbook.json.

### Feat

* **bias-check:** add a skill that finds cognitive biases in a text ([5666790](https://github.com/davidsneighbour/skillwerk/commit/5666790df16066eb16fc92a7747f40c0e8f336c8)), closes [#223](https://github.com/davidsneighbour/skillwerk/issues/223)
* **config:** add the format version to the schema address ([dc3470e](https://github.com/davidsneighbour/skillwerk/commit/dc3470e31c289566baf9768c6c998ce7eeffc895)), closes [#235](https://github.com/davidsneighbour/skillwerk/issues/235)
* **config:** resolve paths from the place where they are written ([ea97227](https://github.com/davidsneighbour/skillwerk/commit/ea972270744f185eb1850bcc8c2d40690b6de4dd)), closes [#233](https://github.com/davidsneighbour/skillwerk/issues/233)
* **config:** use the Skillwerk configuration in three collections ([a3ee9c5](https://github.com/davidsneighbour/skillwerk/commit/a3ee9c5dd1f15f1f749a65f546f9b0e995f4ae30)), references [#224](https://github.com/davidsneighbour/skillwerk/issues/224)

### Fix

* **config:** harden the shared loader and its consumers ([5d7c78d](https://github.com/davidsneighbour/skillwerk/commit/5d7c78da67451c042bd1b67faf9cf4df7da69e81)), closes [#225](https://github.com/davidsneighbour/skillwerk/issues/225)

### Docs

* **config:** move the option lists to the website ([70fc1d8](https://github.com/davidsneighbour/skillwerk/commit/70fc1d8e429cfc80e425696a0f2133938c48ec77)), closes [#228](https://github.com/davidsneighbour/skillwerk/issues/228)

## [2.6.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.5.0...gallimaufry%2Fv2.6.0) (2026-12-19)

### Feat

* **distil:** merge interrogate-source into distil with quick and deep modes ([2b2f447](https://github.com/davidsneighbour/skillwerk/commit/2b2f4470b72319df2254267f4dbe6b9ef0c6c81d)), closes [#17](https://github.com/davidsneighbour/skillwerk/issues/17)

### Docs

* correct the collection READMEs for the monorepo ([6bedf20](https://github.com/davidsneighbour/skillwerk/commit/6bedf2096f7c91f26dfb59564aa4a44ee19960fb)), closes [#207](https://github.com/davidsneighbour/skillwerk/issues/207)

## [2.5.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.4.0...gallimaufry%2Fv2.5.0) (2026-12-08)

### Feat

* **skills:** add experimental and beta state badges ([fabd551](https://github.com/davidsneighbour/skillwerk/commit/fabd5518faa3ab1623d81b56a61d24df796551f0)), closes [#172](https://github.com/davidsneighbour/skillwerk/issues/172)

## [2.4.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.3.0...gallimaufry%2Fv2.4.0) (2026-11-11)

### Feat

* **explain:** add audience-aware explanations and routing ([5b1fa61](https://github.com/davidsneighbour/skillwerk/commit/5b1fa610d6112ffc4361508db159ee0395493edd)), closes [#92](https://github.com/davidsneighbour/skillwerk/issues/92)

### Refactor

* **skills:** remove legacy frontmatter fields ([800e6d0](https://github.com/davidsneighbour/skillwerk/commit/800e6d0e33de319e41c5cfb6af0d319a177d9717)), closes [#105](https://github.com/davidsneighbour/skillwerk/issues/105)

## [2.3.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.2.0...gallimaufry%2Fv2.3.0) (2026-11-04)

### Feat

* **astro:** unify development and migration workflows ([f2dfa2b](https://github.com/davidsneighbour/skillwerk/commit/f2dfa2b5ba8ffabcad4e3cffa6c1616b3eea6977)), closes [#78](https://github.com/davidsneighbour/skillwerk/issues/78)
* **baseline-modernise:** add static candidate audits ([052160e](https://github.com/davidsneighbour/skillwerk/commit/052160eb0d88c84e0e10b7d08c49d4efafd208f3)), closes [#80](https://github.com/davidsneighbour/skillwerk/issues/80)

## [2.2.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.1.0...gallimaufry%2Fv2.2.0) (2026-10-11)

### Feat

* **scqa-rewrite:** prepare skill for publishing ([c627815](https://github.com/davidsneighbour/skillwerk/commit/c6278154c16cf69eb2e64d0883ac44f68da67b7d)), closes [#25](https://github.com/davidsneighbour/skillwerk/issues/25)

### Docs

* consolidate repository agent instructions ([1a47d4e](https://github.com/davidsneighbour/skillwerk/commit/1a47d4e3ec9a6233af78a6ec88e3d32e2edf2e4a)), closes [#28](https://github.com/davidsneighbour/skillwerk/issues/28)

## [2.1.0](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.0.2...gallimaufry%2Fv2.1.0) (2026-10-11)

### Feat

* **distil:** add the distil skill to Gallimaufry ([32834e0](https://github.com/davidsneighbour/skillwerk/commit/32834e063e17cd4351fe38ca78e110623d56843b)), closes [#16](https://github.com/davidsneighbour/skillwerk/issues/16)

### Fix

* **gallimaufry:** remove manifest entries for unreviewed skills ([a77be1a](https://github.com/davidsneighbour/skillwerk/commit/a77be1a9b2c4fb116eb0edff60a59a764e72c076)), closes [#15](https://github.com/davidsneighbour/skillwerk/issues/15)

## [2.0.2](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.0.1...gallimaufry%2Fv2.0.2) (2026-09-30)

### Fix

* **gallimaufry:** remove manifest entries for missing web-screenshot-2 skill ([c28b991](https://github.com/davidsneighbour/skillwerk/commit/c28b9913a645b93b863dc4c10c3c0319c0c51d46))

### Build

* **release:** update root lockfile on each collection release ([9e3a0cc](https://github.com/davidsneighbour/skillwerk/commit/9e3a0cc85f25394f2b1fc57f1f7b3781ef1dfdaf))

## [2.0.1](https://github.com/davidsneighbour/skillwerk/compare/gallimaufry%2Fv2.0.0...gallimaufry%2Fv2.0.1) (2026-09-30)

### Fix

* add versioning meta frontmatter to skills ([1a16ae2](https://github.com/davidsneighbour/skillwerk/commit/1a16ae240c9f59338ed5f67177ffb5eea9a7735e))
* **release:** point collections to skillwerk ([636aae9](https://github.com/davidsneighbour/skillwerk/commit/636aae9c18d70a507795a6c83181052317da4951))
* **release:** scope tags, release notes, and changelogs per collection ([777046c](https://github.com/davidsneighbour/skillwerk/commit/777046cab0fd0e28bdf439d611af4dcab9c53a9f)), references [#6](https://github.com/davidsneighbour/skillwerk/issues/6)
* **synchwork:** update skill to new truths ([dbf840e](https://github.com/davidsneighbour/skillwerk/commit/dbf840eac3e36d84c2d98625bce600cd58681928))

### Docs

* **fix:** clean up collection images ([b34f933](https://github.com/davidsneighbour/skillwerk/commit/b34f933a866dca2f2d9919fe03952457ae9a6fc5))
* resolve Markdown lint findings across collections ([c2f0d60](https://github.com/davidsneighbour/skillwerk/commit/c2f0d603bec09b5745b653f926cc63538562bdad)), references [#7](https://github.com/davidsneighbour/skillwerk/issues/7)

### Style

* resolve Biome findings across collections ([97b76b3](https://github.com/davidsneighbour/skillwerk/commit/97b76b3a726d0697ce2806c428f4869f36751838)), references [#7](https://github.com/davidsneighbour/skillwerk/issues/7)

### Build

* centralise repository tooling ([5e6d29c](https://github.com/davidsneighbour/skillwerk/commit/5e6d29cf7cd24d775a46bc0bf6769a29e9dfd862))

## 2.0.0 (2026-09-25)

* Initial Skillwerk monorepo cutover.
* Preserve the collection as an independently versioned and installable release.


## 0.2.0 (2026-09-20)

### Feat

* **interrogate-source:** add source interrogation skill ([305289b](https://github.com/davidsneighbour/gallimaufry/commit/305289b6a8b550349278250e4213b4c7cfcabe9b)), closes [#1](https://github.com/davidsneighbour/gallimaufry/issues/1)

### Fix

* add apparatus to the repo setup ([ed2e73a](https://github.com/davidsneighbour/gallimaufry/commit/ed2e73a1123a605883bcd00307fb5adb314b97c9))
* cleanup CITATION.cff ([486e9ef](https://github.com/davidsneighbour/gallimaufry/commit/486e9ef0997fb0c921cc8de3898698a93b744ca3))

### Docs

* document draft stash inspection ([7cf206f](https://github.com/davidsneighbour/gallimaufry/commit/7cf206f37c06691cf2cb69d4db24b55456cda7b1)), references [#1](https://github.com/davidsneighbour/gallimaufry/issues/1)

### Chore

* initial commit ([0889daf](https://github.com/davidsneighbour/gallimaufry/commit/0889dafc6e9d6da4a71a20a867bcba57ad0f5509))
