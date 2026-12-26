# Changelog

## [3.0.1](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv3.0.0...gazetteer%2Fv3.0.1) (2026-12-26)

### Build

* **deps-dev:** bump @biomejs/biome from 2.6.10 to 2.6.11 ([8fb064a](https://github.com/davidsneighbour/skillwerk/commit/8fb064a91e149e568427cbdc819ac0289cfd8fe1)), closes [#249](https://github.com/davidsneighbour/skillwerk/issues/249)

## [3.0.0](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.3.1...gazetteer%2Fv3.0.0) (2026-12-24)

### ⚠ BREAKING CHANGES

* **config:** a relative path in a global configuration file starts at
  the folder of that file, not at the project.
* **config:** unknown configuration keys are errors. The blog skills
  read [publishing] from .gazetteer.toml instead of [dnb.publishing] from
  config.toml. baseline-modernise reads [baseline] from .gallimaufry.toml
  instead of patternbook.json.

### Feat

* **config:** add the format version to the schema address ([dc3470e](https://github.com/davidsneighbour/skillwerk/commit/dc3470e31c289566baf9768c6c998ce7eeffc895)), closes [#235](https://github.com/davidsneighbour/skillwerk/issues/235)
* **config:** resolve paths from the place where they are written ([ea97227](https://github.com/davidsneighbour/skillwerk/commit/ea972270744f185eb1850bcc8c2d40690b6de4dd)), closes [#233](https://github.com/davidsneighbour/skillwerk/issues/233)
* **config:** use the Skillwerk configuration in three collections ([a3ee9c5](https://github.com/davidsneighbour/skillwerk/commit/a3ee9c5dd1f15f1f749a65f546f9b0e995f4ae30)), references [#224](https://github.com/davidsneighbour/skillwerk/issues/224)

### Fix

* **config:** harden the shared loader and its consumers ([5d7c78d](https://github.com/davidsneighbour/skillwerk/commit/5d7c78da67451c042bd1b67faf9cf4df7da69e81)), closes [#225](https://github.com/davidsneighbour/skillwerk/issues/225)
* **gazetteer:** run Crosspost outside the project folder ([d65b9a9](https://github.com/davidsneighbour/skillwerk/commit/d65b9a96863632236854a0afd460d1fac47448af)), closes [#234](https://github.com/davidsneighbour/skillwerk/issues/234)

### Docs

* **config:** move the option lists to the website ([70fc1d8](https://github.com/davidsneighbour/skillwerk/commit/70fc1d8e429cfc80e425696a0f2133938c48ec77)), closes [#228](https://github.com/davidsneighbour/skillwerk/issues/228)

## [2.3.1](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.3.0...gazetteer%2Fv2.3.1) (2026-12-19)

### Docs

* correct the collection READMEs for the monorepo ([6bedf20](https://github.com/davidsneighbour/skillwerk/commit/6bedf2096f7c91f26dfb59564aa4a44ee19960fb)), closes [#207](https://github.com/davidsneighbour/skillwerk/issues/207)

## [2.3.0](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.2.0...gazetteer%2Fv2.3.0) (2026-12-08)

### Feat

* **skills:** add experimental and beta state badges ([fabd551](https://github.com/davidsneighbour/skillwerk/commit/fabd5518faa3ab1623d81b56a61d24df796551f0)), closes [#172](https://github.com/davidsneighbour/skillwerk/issues/172)

## [2.2.0](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.1.0...gazetteer%2Fv2.2.0) (2026-11-11)

### Feat

* **markdown-formatting:** consolidate Markdown guidance ([f7761f0](https://github.com/davidsneighbour/skillwerk/commit/f7761f09cac8cc5efd57c95e3b502e69e853d354)), closes [#95](https://github.com/davidsneighbour/skillwerk/issues/95)

### Refactor

* **skills:** remove legacy frontmatter fields ([800e6d0](https://github.com/davidsneighbour/skillwerk/commit/800e6d0e33de319e41c5cfb6af0d319a177d9717)), closes [#105](https://github.com/davidsneighbour/skillwerk/issues/105)

## [2.1.0](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.0.3...gazetteer%2Fv2.1.0) (2026-11-04)

### Feat

* **gazetteer:** add Schema.org structured data skill ([496e81e](https://github.com/davidsneighbour/skillwerk/commit/496e81e277c708896b124a24f24632de78ac56ef))
* **gazetteer:** prepare restored skills for release ([435c4a1](https://github.com/davidsneighbour/skillwerk/commit/435c4a1c81a6e773dba51141d8e2c10bc6a79e57)), closes [#77](https://github.com/davidsneighbour/skillwerk/issues/77)

### Fix

* **config:** repair Biome and Markdown checks ([d2b7c81](https://github.com/davidsneighbour/skillwerk/commit/d2b7c816e25ab96984340f68b9db1f37bb4321d4)), closes [#88](https://github.com/davidsneighbour/skillwerk/issues/88)

## [2.0.3](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.0.2...gazetteer%2Fv2.0.3) (2026-10-11)

### Fix

* align collection manifests with existing skills ([bbd90cc](https://github.com/davidsneighbour/skillwerk/commit/bbd90ccd6134d1b76a2d6a9d38f3ad40fe246bfc)), closes [#27](https://github.com/davidsneighbour/skillwerk/issues/27)

### Docs

* consolidate repository agent instructions ([1a47d4e](https://github.com/davidsneighbour/skillwerk/commit/1a47d4e3ec9a6233af78a6ec88e3d32e2edf2e4a)), closes [#28](https://github.com/davidsneighbour/skillwerk/issues/28)

## [2.0.2](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.0.1...gazetteer%2Fv2.0.2) (2026-09-30)

### Build

* **release:** update root lockfile on each collection release ([9e3a0cc](https://github.com/davidsneighbour/skillwerk/commit/9e3a0cc85f25394f2b1fc57f1f7b3781ef1dfdaf))

## [2.0.1](https://github.com/davidsneighbour/skillwerk/compare/gazetteer%2Fv2.0.0...gazetteer%2Fv2.0.1) (2026-09-30)

### Fix

* add versioning meta frontmatter to skills ([1a16ae2](https://github.com/davidsneighbour/skillwerk/commit/1a16ae240c9f59338ed5f67177ffb5eea9a7735e))
* **release:** point collections to skillwerk ([636aae9](https://github.com/davidsneighbour/skillwerk/commit/636aae9c18d70a507795a6c83181052317da4951))
* **release:** scope tags, release notes, and changelogs per collection ([777046c](https://github.com/davidsneighbour/skillwerk/commit/777046cab0fd0e28bdf439d611af4dcab9c53a9f)), references [#6](https://github.com/davidsneighbour/skillwerk/issues/6)
* **synchwork:** update skill to new truths ([dbf840e](https://github.com/davidsneighbour/skillwerk/commit/dbf840eac3e36d84c2d98625bce600cd58681928))

### Docs

* **fix:** clean up collection images ([b34f933](https://github.com/davidsneighbour/skillwerk/commit/b34f933a866dca2f2d9919fe03952457ae9a6fc5))
* resolve Markdown lint findings across collections ([c2f0d60](https://github.com/davidsneighbour/skillwerk/commit/c2f0d603bec09b5745b653f926cc63538562bdad)), references [#7](https://github.com/davidsneighbour/skillwerk/issues/7)
* resolve spelling findings across collections ([9dabfc0](https://github.com/davidsneighbour/skillwerk/commit/9dabfc0935dd418e464e4905dd25df12ab762205)), references [#7](https://github.com/davidsneighbour/skillwerk/issues/7)

### Style

* resolve Biome findings across collections ([97b76b3](https://github.com/davidsneighbour/skillwerk/commit/97b76b3a726d0697ce2806c428f4869f36751838)), references [#7](https://github.com/davidsneighbour/skillwerk/issues/7)

### Build

* centralise repository tooling ([5e6d29c](https://github.com/davidsneighbour/skillwerk/commit/5e6d29cf7cd24d775a46bc0bf6769a29e9dfd862))

## 2.0.0 (2026-09-25)

* Initial Skillwerk monorepo cutover.
* Preserve the collection as an independently versioned and installable release.


## 1.0.0 (2026-08-23)

### Chore

* cleanup and repo structure ([9bef3e6](https://github.com/davidsneighbour/gazetteer/commit/9bef3e62a52a0f8a3858c20a58bb4a1f0f916bf7))
* initial commit ([a85c0ab](https://github.com/davidsneighbour/gazetteer/commit/a85c0ab0b31396dfc30a237fee8bf0142154f238))
