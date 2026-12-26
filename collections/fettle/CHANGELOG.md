# Changelog

## [3.0.1](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv3.0.0...fettle%2Fv3.0.1) (2026-12-26)

### Build

* **deps-dev:** bump @biomejs/biome from 2.6.10 to 2.6.11 ([8fb064a](https://github.com/davidsneighbour/skillwerk/commit/8fb064a91e149e568427cbdc819ac0289cfd8fe1)), closes [#249](https://github.com/davidsneighbour/skillwerk/issues/249)

## [3.0.0](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.3.2...fettle%2Fv3.0.0) (2026-12-24)

### ⚠ BREAKING CHANGES

* **config:** a relative path in a global configuration file starts at
  the folder of that file, not at the project.

### Feat

* **config:** add one configuration system for all collections ([2caf4f4](https://github.com/davidsneighbour/skillwerk/commit/2caf4f4f5aa0b563d9f35970888188ae01f58343)), closes [#224](https://github.com/davidsneighbour/skillwerk/issues/224)
* **config:** add the format version to the schema address ([dc3470e](https://github.com/davidsneighbour/skillwerk/commit/dc3470e31c289566baf9768c6c998ce7eeffc895)), closes [#235](https://github.com/davidsneighbour/skillwerk/issues/235)
* **config:** resolve paths from the place where they are written ([ea97227](https://github.com/davidsneighbour/skillwerk/commit/ea972270744f185eb1850bcc8c2d40690b6de4dd)), closes [#233](https://github.com/davidsneighbour/skillwerk/issues/233)

### Fix

* **config:** harden the shared loader and its consumers ([5d7c78d](https://github.com/davidsneighbour/skillwerk/commit/5d7c78da67451c042bd1b67faf9cf4df7da69e81)), closes [#225](https://github.com/davidsneighbour/skillwerk/issues/225)

### Docs

* **config:** move the option lists to the website ([70fc1d8](https://github.com/davidsneighbour/skillwerk/commit/70fc1d8e429cfc80e425696a0f2133938c48ec77)), closes [#228](https://github.com/davidsneighbour/skillwerk/issues/228)

## [2.3.2](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.3.1...fettle%2Fv2.3.2) (2026-12-21)

### Fix

* **fettle:** resolve path arguments from the working directory ([4cc275a](https://github.com/davidsneighbour/skillwerk/commit/4cc275ae9e5cdcdc78666424b6140d30b4c3f960)), closes [#215](https://github.com/davidsneighbour/skillwerk/issues/215)

### Chore

* **fettle:** remove the stale collection package-lock.json ([a980953](https://github.com/davidsneighbour/skillwerk/commit/a98095380b9c70d57eab4fb0bec1ec9a8138412e)), closes [#217](https://github.com/davidsneighbour/skillwerk/issues/217)

## [2.3.1](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.3.0...fettle%2Fv2.3.1) (2026-12-19)

### Fix

* **fettle:** skip skill-only portability warnings for plugin-only collections ([2bf4353](https://github.com/davidsneighbour/skillwerk/commit/2bf4353c82365539331749a3a137871d2e27855f)), closes [#208](https://github.com/davidsneighbour/skillwerk/issues/208), references [#8](https://github.com/davidsneighbour/skillwerk/issues/8)

### Docs

* correct the collection READMEs for the monorepo ([6bedf20](https://github.com/davidsneighbour/skillwerk/commit/6bedf2096f7c91f26dfb59564aa4a44ee19960fb)), closes [#207](https://github.com/davidsneighbour/skillwerk/issues/207)

## [2.3.0](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.2.0...fettle%2Fv2.3.0) (2026-12-19)

### Feat

* **fettle:** add finding lifecycle and regression detection ([693f603](https://github.com/davidsneighbour/skillwerk/commit/693f6039f0425768e9d0368bbcaeb572d4549b02)), closes [#46](https://github.com/davidsneighbour/skillwerk/issues/46)
* **fettle:** add per-skill scenario fixtures to Prover ([0e18bd0](https://github.com/davidsneighbour/skillwerk/commit/0e18bd0f6fb1de765acc36e3405aa714cde341c9)), references [#47](https://github.com/davidsneighbour/skillwerk/issues/47) [#44](https://github.com/davidsneighbour/skillwerk/issues/44)
* **fettle:** add Steward dependency, ownership, and overlap checks ([faa0e21](https://github.com/davidsneighbour/skillwerk/commit/faa0e219acdef7a62c6ecda20df6b4cb0c9d0c67)), references [#49](https://github.com/davidsneighbour/skillwerk/issues/49)
* **fettle:** demonstrate all five personas on one controlled failure ([810d47b](https://github.com/davidsneighbour/skillwerk/commit/810d47b96c2ce45a28c23d69b46d863dfef50e3d)), closes [#52](https://github.com/davidsneighbour/skillwerk/issues/52), references [#8](https://github.com/davidsneighbour/skillwerk/issues/8)
* **fettle:** draft and publish GitHub issues from findings ([0f4c144](https://github.com/davidsneighbour/skillwerk/commit/0f4c1442ac321bbe9c7a167a92b851ec7e0e1651)), references [#48](https://github.com/davidsneighbour/skillwerk/issues/48)
* **fettle:** extend Inspector static checks and report them as findings ([3e35369](https://github.com/davidsneighbour/skillwerk/commit/3e35369c6a40ecbe3ba0fe8a22209663db86c538)), references [#43](https://github.com/davidsneighbour/skillwerk/issues/43)
* **fettle:** generate evidence-backed Engineer proposals ([431b398](https://github.com/davidsneighbour/skillwerk/commit/431b398648b2237b8215b65a6491f986991f3b0b)), references [#44](https://github.com/davidsneighbour/skillwerk/issues/44) [#47](https://github.com/davidsneighbour/skillwerk/issues/47) [#44](https://github.com/davidsneighbour/skillwerk/issues/44)
* **fettle:** include all collections in discovery ([d050ca4](https://github.com/davidsneighbour/skillwerk/commit/d050ca45e10768669556846a09427a44f0dc4e12)), closes [#42](https://github.com/davidsneighbour/skillwerk/issues/42)
* **fettle:** measure history, precision, overhead, and change effects ([49fafd6](https://github.com/davidsneighbour/skillwerk/commit/49fafd693f7120d463746645d0a9fdb1b8a67bcb)), closes [#51](https://github.com/davidsneighbour/skillwerk/issues/51)
* **fettle:** produce evidence for FTL02, FTL04, FTL05, and FTL06 ([5041d1e](https://github.com/davidsneighbour/skillwerk/commit/5041d1ed95fa637fbcf55af323b545a71092e74b)), closes [#45](https://github.com/davidsneighbour/skillwerk/issues/45)
* **fettle:** read failed Codex commands from session files ([13220bc](https://github.com/davidsneighbour/skillwerk/commit/13220bc6510be226b6a5e6d056a6e80c923ac04f)), closes [#40](https://github.com/davidsneighbour/skillwerk/issues/40)
* **fettle:** share lifecycle hooks with Codex and record the host ([3706fce](https://github.com/davidsneighbour/skillwerk/commit/3706fce14283e5b01ca5da8dcea4fad0aa18fc3a)), references [#40](https://github.com/davidsneighbour/skillwerk/issues/40)
* **fettle:** support only plugin installs and document local development ([f488e4f](https://github.com/davidsneighbour/skillwerk/commit/f488e4f3b7fa1a48b798d3136739d251e116cf69)), closes [#8](https://github.com/davidsneighbour/skillwerk/issues/8) [#38](https://github.com/davidsneighbour/skillwerk/issues/38)

### Fix

* **fettle:** apply raw event log retention and bound stored events ([978da68](https://github.com/davidsneighbour/skillwerk/commit/978da68467000531b75a03c49e5bd5c87737bf69)), closes [#41](https://github.com/davidsneighbour/skillwerk/issues/41)
* **fettle:** apply redactKeys to the captured error text ([f8f0775](https://github.com/davidsneighbour/skillwerk/commit/f8f0775afdc219ac4a2353df329a130641a05de6)), references [#40](https://github.com/davidsneighbour/skillwerk/issues/40)
* **fettle:** pass plugin validation and verify live hook capture ([2afb258](https://github.com/davidsneighbour/skillwerk/commit/2afb25824ed824f40f6d967dc2b28459c0acb3fd)), closes [#39](https://github.com/davidsneighbour/skillwerk/issues/39)
* **fettle:** scrub secrets and keep event skill names out of paths ([dc83a88](https://github.com/davidsneighbour/skillwerk/commit/dc83a884b5832562f6831f9f186a98a8e44249dd)), references [#47](https://github.com/davidsneighbour/skillwerk/issues/47) [#41](https://github.com/davidsneighbour/skillwerk/issues/41)
* **fettle:** scrub whole issue drafts and comments before publication ([af55290](https://github.com/davidsneighbour/skillwerk/commit/af552903c79a24abd81a52a8fdf54dbaaced9717)), references [#48](https://github.com/davidsneighbour/skillwerk/issues/48)

### Docs

* **fettle:** describe the new Fettle commands in the skills ([5441515](https://github.com/davidsneighbour/skillwerk/commit/5441515feecb1eb7c5557feeb2b4d81a92e7558a)), closes [#43](https://github.com/davidsneighbour/skillwerk/issues/43) [#44](https://github.com/davidsneighbour/skillwerk/issues/44) [#47](https://github.com/davidsneighbour/skillwerk/issues/47) [#48](https://github.com/davidsneighbour/skillwerk/issues/48) [#49](https://github.com/davidsneighbour/skillwerk/issues/49)

### Ci

* **fettle:** run a weekly Fettle audit of all collections ([6cb7518](https://github.com/davidsneighbour/skillwerk/commit/6cb751859891b7edda3ab5dbae229ddcbf783be7)), closes [#50](https://github.com/davidsneighbour/skillwerk/issues/50)

## [2.2.0](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.1.4...fettle%2Fv2.2.0) (2026-12-08)

### Feat

* **skills:** add experimental and beta state badges ([fabd551](https://github.com/davidsneighbour/skillwerk/commit/fabd5518faa3ab1623d81b56a61d24df796551f0)), closes [#172](https://github.com/davidsneighbour/skillwerk/issues/172)

## [2.1.4](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.1.3...fettle%2Fv2.1.4) (2026-11-11)

### Refactor

* **skills:** remove legacy frontmatter fields ([800e6d0](https://github.com/davidsneighbour/skillwerk/commit/800e6d0e33de319e41c5cfb6af0d319a177d9717)), closes [#105](https://github.com/davidsneighbour/skillwerk/issues/105)

## [2.1.3](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.1.2...fettle%2Fv2.1.3) (2026-10-16)

### Docs

* **fettle:** point to the plan issue instead of the scratch file ([d393f54](https://github.com/davidsneighbour/skillwerk/commit/d393f540bf17dad71df8d27f68fac37d551125db)), references [#38](https://github.com/davidsneighbour/skillwerk/issues/38) [#38](https://github.com/davidsneighbour/skillwerk/issues/38)

## [2.1.2](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.1.1...fettle%2Fv2.1.2) (2026-10-11)

### Fix

* exclude scratch from skill inspection ([d5ca0be](https://github.com/davidsneighbour/skillwerk/commit/d5ca0beb00f1f2d77cc909ee5fbf4d61ca05f553)), closes [#29](https://github.com/davidsneighbour/skillwerk/issues/29)

## [2.1.1](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.1.0...fettle%2Fv2.1.1) (2026-09-30)

### Build

* **release:** update root lockfile on each collection release ([9e3a0cc](https://github.com/davidsneighbour/skillwerk/commit/9e3a0cc85f25394f2b1fc57f1f7b3781ef1dfdaf))

## [2.1.0](https://github.com/davidsneighbour/skillwerk/compare/fettle%2Fv2.0.0...fettle%2Fv2.1.0) (2026-09-30)

### Feat

* add fettle router skill ([da00da3](https://github.com/davidsneighbour/skillwerk/commit/da00da3a634b7c248dda3dbd57b137b003a71d3a))
* **fettle:** add release configuration ([f8d475f](https://github.com/davidsneighbour/skillwerk/commit/f8d475f990ec285b287e774a3a1761728fea765e)), references [#6](https://github.com/davidsneighbour/skillwerk/issues/6)

### Fix

* add versioning meta frontmatter to skills ([1a16ae2](https://github.com/davidsneighbour/skillwerk/commit/1a16ae240c9f59338ed5f67177ffb5eea9a7735e))
* **fettle:** add install manifests and skill-invoking prompts ([d433aef](https://github.com/davidsneighbour/skillwerk/commit/d433aef784214a8c9d96c189ddc4ef489b7fdaaf))
* **release:** point collections to skillwerk ([636aae9](https://github.com/davidsneighbour/skillwerk/commit/636aae9c18d70a507795a6c83181052317da4951))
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
