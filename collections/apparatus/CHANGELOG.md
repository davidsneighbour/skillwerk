# Changelog

## [3.0.1](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv3.0.0...apparatus%2Fv3.0.1) (2026-12-26)

### Build

* **deps-dev:** bump @biomejs/biome from 2.6.10 to 2.6.11 ([8fb064a](https://github.com/davidsneighbour/skillwerk/commit/8fb064a91e149e568427cbdc819ac0289cfd8fe1)), closes [#249](https://github.com/davidsneighbour/skillwerk/issues/249)

## [3.0.0](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.1.1...apparatus%2Fv3.0.0) (2026-12-24)

### ⚠ BREAKING CHANGES

* **config:** a relative path in a global configuration file starts at
  the folder of that file, not at the project.

### Feat

* **config:** add one configuration system for all collections ([2caf4f4](https://github.com/davidsneighbour/skillwerk/commit/2caf4f4f5aa0b563d9f35970888188ae01f58343)), closes [#224](https://github.com/davidsneighbour/skillwerk/issues/224)
* **config:** add the format version to the schema address ([dc3470e](https://github.com/davidsneighbour/skillwerk/commit/dc3470e31c289566baf9768c6c998ce7eeffc895)), closes [#235](https://github.com/davidsneighbour/skillwerk/issues/235)
* **config:** resolve paths from the place where they are written ([ea97227](https://github.com/davidsneighbour/skillwerk/commit/ea972270744f185eb1850bcc8c2d40690b6de4dd)), closes [#233](https://github.com/davidsneighbour/skillwerk/issues/233)
* **web-screenshot:** check the default folder for symbolic links ([dfbe758](https://github.com/davidsneighbour/skillwerk/commit/dfbe758185ee9f4c15331460ed8f0eb365c82244)), closes [#227](https://github.com/davidsneighbour/skillwerk/issues/227)

### Fix

* **config:** harden the shared loader and its consumers ([5d7c78d](https://github.com/davidsneighbour/skillwerk/commit/5d7c78da67451c042bd1b67faf9cf4df7da69e81)), closes [#225](https://github.com/davidsneighbour/skillwerk/issues/225)
* **web-screenshot:** do not write through symbolic links ([7a235c1](https://github.com/davidsneighbour/skillwerk/commit/7a235c1aadd659820b42dc29bf3d779002c1e053)), closes [#226](https://github.com/davidsneighbour/skillwerk/issues/226)
* **web-screenshot:** load packages in a standalone installation ([584b08c](https://github.com/davidsneighbour/skillwerk/commit/584b08c16659f10dafbda741467d1cad3025c388)), closes [#230](https://github.com/davidsneighbour/skillwerk/issues/230)

### Docs

* **config:** move the option lists to the website ([70fc1d8](https://github.com/davidsneighbour/skillwerk/commit/70fc1d8e429cfc80e425696a0f2133938c48ec77)), closes [#228](https://github.com/davidsneighbour/skillwerk/issues/228)

## [2.1.1](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.1.0...apparatus%2Fv2.1.1) (2026-12-19)

### Docs

* correct the collection READMEs for the monorepo ([6bedf20](https://github.com/davidsneighbour/skillwerk/commit/6bedf2096f7c91f26dfb59564aa4a44ee19960fb)), closes [#207](https://github.com/davidsneighbour/skillwerk/issues/207)

## [2.1.0](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.0.4...apparatus%2Fv2.1.0) (2026-12-08)

### Feat

* **skills:** add experimental and beta state badges ([fabd551](https://github.com/davidsneighbour/skillwerk/commit/fabd5518faa3ab1623d81b56a61d24df796551f0)), closes [#172](https://github.com/davidsneighbour/skillwerk/issues/172)

## [2.0.4](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.0.3...apparatus%2Fv2.0.4) (2026-11-11)

### Refactor

* **skills:** remove legacy frontmatter fields ([800e6d0](https://github.com/davidsneighbour/skillwerk/commit/800e6d0e33de319e41c5cfb6af0d319a177d9717)), closes [#105](https://github.com/davidsneighbour/skillwerk/issues/105)

## [2.0.3](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.0.2...apparatus%2Fv2.0.3) (2026-10-11)

### Docs

* consolidate repository agent instructions ([1a47d4e](https://github.com/davidsneighbour/skillwerk/commit/1a47d4e3ec9a6233af78a6ec88e3d32e2edf2e4a)), closes [#28](https://github.com/davidsneighbour/skillwerk/issues/28)

## [2.0.2](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.0.1...apparatus%2Fv2.0.2) (2026-09-30)

### Build

* **release:** update root lockfile on each collection release ([9e3a0cc](https://github.com/davidsneighbour/skillwerk/commit/9e3a0cc85f25394f2b1fc57f1f7b3781ef1dfdaf))

## [2.0.1](https://github.com/davidsneighbour/skillwerk/compare/apparatus%2Fv2.0.0...apparatus%2Fv2.0.1) (2026-09-30)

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
