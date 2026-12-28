# Changelog

## [3.7.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.6.0...clerkwork%2Fv3.7.0) (2026-12-28)

### Feat

* **dnbhq-configs:** audit Secretlint for the .gitignore gap ([9296e70](https://github.com/davidsneighbour/skillwerk/commit/9296e708050be2765e896c3cfd1cd92e6a24cca1)), closes [#254](https://github.com/davidsneighbour/skillwerk/issues/254)

### Fix

* **configurator:** scan tracked files that .gitignore matches ([22c229f](https://github.com/davidsneighbour/skillwerk/commit/22c229f94af48234c909ecc9eb1975c01609fb06)), references [#253](https://github.com/davidsneighbour/skillwerk/issues/253)
* **dependency-maintenance:** close the .gitignore gap in the secret guard ([fdae794](https://github.com/davidsneighbour/skillwerk/commit/fdae79465df1a3acb57018fd5a87a8913fe0788e)), closes [#253](https://github.com/davidsneighbour/skillwerk/issues/253)

## [3.6.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.5.0...clerkwork%2Fv3.6.0) (2026-12-26)

### Feat

* **dependency-maintenance:** check all GitHub security sources ([fb64787](https://github.com/davidsneighbour/skillwerk/commit/fb64787d8f02b334744292c4ebc875fb3e5e8fde)), closes [#252](https://github.com/davidsneighbour/skillwerk/issues/252)

## [3.5.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.4.0...clerkwork%2Fv3.5.0) (2026-12-24)

### Feat

* **bias-check:** add a skill that finds cognitive biases in a text ([5666790](https://github.com/davidsneighbour/skillwerk/commit/5666790df16066eb16fc92a7747f40c0e8f336c8)), closes [#223](https://github.com/davidsneighbour/skillwerk/issues/223)
* **config:** add one configuration system for all collections ([2caf4f4](https://github.com/davidsneighbour/skillwerk/commit/2caf4f4f5aa0b563d9f35970888188ae01f58343)), closes [#224](https://github.com/davidsneighbour/skillwerk/issues/224)

### Docs

* **config:** move the option lists to the website ([70fc1d8](https://github.com/davidsneighbour/skillwerk/commit/70fc1d8e429cfc80e425696a0f2133938c48ec77)), closes [#228](https://github.com/davidsneighbour/skillwerk/issues/228)

## [3.4.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.3.0...clerkwork%2Fv3.4.0) (2026-12-21)

### Feat

* **configurator:** add a tool-specific configuration skill ([6d0022a](https://github.com/davidsneighbour/skillwerk/commit/6d0022a39c2119a76ba99f2cac9bf3dc01eb7ec7)), closes [#218](https://github.com/davidsneighbour/skillwerk/issues/218)

## [3.3.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.2.0...clerkwork%2Fv3.3.0) (2026-12-19)

### Feat

* **distil:** merge interrogate-source into distil with quick and deep modes ([2b2f447](https://github.com/davidsneighbour/skillwerk/commit/2b2f4470b72319df2254267f4dbe6b9ef0c6c81d)), closes [#17](https://github.com/davidsneighbour/skillwerk/issues/17)

### Docs

* correct the collection READMEs for the monorepo ([6bedf20](https://github.com/davidsneighbour/skillwerk/commit/6bedf2096f7c91f26dfb59564aa4a44ee19960fb)), closes [#207](https://github.com/davidsneighbour/skillwerk/issues/207)

## [3.2.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.1.0...clerkwork%2Fv3.2.0) (2026-12-19)

### Feat

* **design-md-audit:** add a DESIGN.md audit and migration skill ([cf7dcd5](https://github.com/davidsneighbour/skillwerk/commit/cf7dcd56a1a09a76ec9f8c82e3522e5a42cf3b10)), references [#205](https://github.com/davidsneighbour/skillwerk/issues/205)
* **foreman:** track one-time repository upgrades ([f17613b](https://github.com/davidsneighbour/skillwerk/commit/f17613bcd8b4b12a9abd9f6f703bd44f0a08fe83)), closes [#185](https://github.com/davidsneighbour/skillwerk/issues/185)

## [3.1.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv3.0.0...clerkwork%2Fv3.1.0) (2026-12-08)

### Feat

* **skills:** add experimental and beta state badges ([fabd551](https://github.com/davidsneighbour/skillwerk/commit/fabd5518faa3ab1623d81b56a61d24df796551f0)), closes [#172](https://github.com/davidsneighbour/skillwerk/issues/172)

## [3.0.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.10.0...clerkwork%2Fv3.0.0) (2026-12-07)

### ⚠ BREAKING CHANGES

* **posthaste-config:** publishing, credential checks, and token helpers stop
  in projects without a .posthaste.toml that sets
  [credentials].use_global, and the global ~/.env loads only with
  use_global = true.

### Feat

* **posthaste-config:** require per-project setup and credential source ([14fe5ea](https://github.com/davidsneighbour/skillwerk/commit/14fe5eae8ba8663056dda9504f11fad7c9968dd8)), closes [#154](https://github.com/davidsneighbour/skillwerk/issues/154)
* **posthaste:** add a doctor command that checks system and project requirements ([d9705d8](https://github.com/davidsneighbour/skillwerk/commit/d9705d866066e78a864d6d4d7864362156a90989)), closes [#157](https://github.com/davidsneighbour/skillwerk/issues/157)
* **posthaste:** show profile links and OAuth callback in info ([e9efe2b](https://github.com/davidsneighbour/skillwerk/commit/e9efe2bf3294e82ed725d1526b23c9ff407c8d9d)), closes [#153](https://github.com/davidsneighbour/skillwerk/issues/153)

### Refactor

* **refresh-token:** merge network token helpers into one skill ([9647306](https://github.com/davidsneighbour/skillwerk/commit/964730603c068232aa05a81a422208c16813515c)), closes [#152](https://github.com/davidsneighbour/skillwerk/issues/152)

## [2.10.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.9.0...clerkwork%2Fv2.10.0) (2026-12-04)

### Feat

* **prepare-link:** use the article image by default ([43c6483](https://github.com/davidsneighbour/skillwerk/commit/43c6483687c83cbb5d611191a9088197f2eec2f5)), closes [#134](https://github.com/davidsneighbour/skillwerk/issues/134), references [#133](https://github.com/davidsneighbour/skillwerk/issues/133)

## [2.9.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.8.0...clerkwork%2Fv2.9.0) (2026-11-11)

### Feat

* **clerkwork:** consolidate commit and issue guidance ([0e21276](https://github.com/davidsneighbour/skillwerk/commit/0e21276f765f5063070d9eec9ec5cdeb4e13cde2)), closes [#94](https://github.com/davidsneighbour/skillwerk/issues/94)
* **coadjutor:** route across all collections ([b81c44a](https://github.com/davidsneighbour/skillwerk/commit/b81c44a9519dc69b7c22be5d4dc166c0f30340e6)), closes [#103](https://github.com/davidsneighbour/skillwerk/issues/103)
* **repo:** add GitHub repository management ([ea638f9](https://github.com/davidsneighbour/skillwerk/commit/ea638f9a1501fd8ba051680e95f865b51645cbc8)), closes [#98](https://github.com/davidsneighbour/skillwerk/issues/98)

### Refactor

* **skills:** remove legacy frontmatter fields ([800e6d0](https://github.com/davidsneighbour/skillwerk/commit/800e6d0e33de319e41c5cfb6af0d319a177d9717)), closes [#105](https://github.com/davidsneighbour/skillwerk/issues/105)

### Chore

* **posthaste:** park unfinished skill drafts ([0c8bfd6](https://github.com/davidsneighbour/skillwerk/commit/0c8bfd66ef0bec62b5a323b27524c431dabf6b49)), closes [#104](https://github.com/davidsneighbour/skillwerk/issues/104)

## [2.8.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.7.1...clerkwork%2Fv2.8.0) (2026-11-04)

### Feat

* **scratchpad:** add cross-repository scratch notes ([1feb055](https://github.com/davidsneighbour/skillwerk/commit/1feb055281182e5cd69e026dc08bd5b85c497ab5)), closes [#89](https://github.com/davidsneighbour/skillwerk/issues/89)
* **whatsapp:** add scoped customer communication ([8558676](https://github.com/davidsneighbour/skillwerk/commit/855867619007ea544476c6ecd67ddf7250ecd00b)), closes [#82](https://github.com/davidsneighbour/skillwerk/issues/82)

## [2.7.1](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.7.0...clerkwork%2Fv2.7.1) (2026-10-27)

## [2.7.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.6.0...clerkwork%2Fv2.7.0) (2026-10-26)

### Feat

* **accessibility-review:** add accessible frontend guidance ([c4de8c1](https://github.com/davidsneighbour/skillwerk/commit/c4de8c108dc4608f818cc5d3d96a615f66183bfd)), closes [#66](https://github.com/davidsneighbour/skillwerk/issues/66)
* **accessibility-review:** complete accessibility guidance ([3b826d5](https://github.com/davidsneighbour/skillwerk/commit/3b826d5037791e1198cb6350317684a57a820c9a)), closes [#74](https://github.com/davidsneighbour/skillwerk/issues/74)
* **accessible-design:** extend verified accessibility guidance ([1b3b344](https://github.com/davidsneighbour/skillwerk/commit/1b3b344cda20c6fc183d3fc987234401fae01d58)), closes [#71](https://github.com/davidsneighbour/skillwerk/issues/71)
* enforce semantic versions for individual skill commits ([9a98684](https://github.com/davidsneighbour/skillwerk/commit/9a9868491df41232d7ea6b010c3f3c39a8462c1e)), closes [#72](https://github.com/davidsneighbour/skillwerk/issues/72)
* **janitor:** add evidence-backed codebase simplification ([b374edc](https://github.com/davidsneighbour/skillwerk/commit/b374edc45fd6512422546806f432b5aedcc2daa4)), closes [#70](https://github.com/davidsneighbour/skillwerk/issues/70)

## [2.6.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.5.0...clerkwork%2Fv2.6.0) (2026-10-17)

### Feat

* **foreman:** add repository onboarding procedure ([fb88593](https://github.com/davidsneighbour/skillwerk/commit/fb88593aa86f2b8fa38015716a60f72bf4a64185)), closes [#57](https://github.com/davidsneighbour/skillwerk/issues/57)
* **mcp-setup:** add curated server setup workflow ([ca4759f](https://github.com/davidsneighbour/skillwerk/commit/ca4759f1841612e9a1bf3afd00a69e668b139981)), closes [#58](https://github.com/davidsneighbour/skillwerk/issues/58)

## [2.5.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.4.0...clerkwork%2Fv2.5.0) (2026-10-16)

### Feat

* **agent-align:** add repository onboarding checklist ([0af1b3f](https://github.com/davidsneighbour/skillwerk/commit/0af1b3fc2181aaf635196b9d16a8c0a9cdbcffea)), closes [#37](https://github.com/davidsneighbour/skillwerk/issues/37)

## [2.4.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.3.0...clerkwork%2Fv2.4.0) (2026-10-16)

### Feat

* **foreman:** integrate repository workflow procedures ([de0a888](https://github.com/davidsneighbour/skillwerk/commit/de0a88813705f3764b486e7d00aa9ab032e5e51f)), closes [#35](https://github.com/davidsneighbour/skillwerk/issues/35)

## [2.3.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.2.0...clerkwork%2Fv2.3.0) (2026-10-15)

### Feat

* **cspell-inline:** add inline document settings skill ([50e9974](https://github.com/davidsneighbour/skillwerk/commit/50e997491945950823458600bd129d17feda3c1f)), closes [#34](https://github.com/davidsneighbour/skillwerk/issues/34)

## [2.2.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.1.0...clerkwork%2Fv2.2.0) (2026-10-12)

### Feat

* **dependency-maintenance:** add packages workflow ([0a7fd3d](https://github.com/davidsneighbour/skillwerk/commit/0a7fd3d534741cda24314a545021e70514015c09)), closes [#33](https://github.com/davidsneighbour/skillwerk/issues/33)

## [2.1.0](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.0.2...clerkwork%2Fv2.1.0) (2026-10-11)

### Feat

* **foreman:** apply shared vocabulary across Clerkwork ([14fcf2e](https://github.com/davidsneighbour/skillwerk/commit/14fcf2e5d8cdf447b2f0cf47194ca77385c38adc)), closes [#26](https://github.com/davidsneighbour/skillwerk/issues/26)

### Docs

* consolidate repository agent instructions ([1a47d4e](https://github.com/davidsneighbour/skillwerk/commit/1a47d4e3ec9a6233af78a6ec88e3d32e2edf2e4a)), closes [#28](https://github.com/davidsneighbour/skillwerk/issues/28)

## [2.0.2](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.0.1...clerkwork%2Fv2.0.2) (2026-09-30)

### Build

* **release:** update root lockfile on each collection release ([9e3a0cc](https://github.com/davidsneighbour/skillwerk/commit/9e3a0cc85f25394f2b1fc57f1f7b3781ef1dfdaf))

## [2.0.1](https://github.com/davidsneighbour/skillwerk/compare/clerkwork%2Fv2.0.0...clerkwork%2Fv2.0.1) (2026-09-30)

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


## [1.2.0](https://github.com/davidsneighbour/clerkwork/compare/v1.1.0...v1.2.0) (2026-09-19)

### Feat

* **agent-align:** use Claude native AGENTS.md support ([9c20dda](https://github.com/davidsneighbour/clerkwork/commit/9c20dda4f5eaefb275823d5bb8e71b6af4da352f)), closes [#7](https://github.com/davidsneighbour/clerkwork/issues/7)
* **apparatus:** add Apparatus to the skill collection ([61ebf70](https://github.com/davidsneighbour/clerkwork/commit/61ebf703428ea344e49186e63942e974679c953d))
* **clerkwork-agent-instructions-audit:** add instruction context audit ([fab5051](https://github.com/davidsneighbour/clerkwork/commit/fab5051055a61b1671afaa1339ff11669add13c2)), closes [#5](https://github.com/davidsneighbour/clerkwork/issues/5)
* **foreman:** simplify Clerkwork skill discovery ([ac75825](https://github.com/davidsneighbour/clerkwork/commit/ac7582545c2a89c33d51287b9ac14c3d7c83f9a9)), closes [#6](https://github.com/davidsneighbour/clerkwork/issues/6)
* **issues:** unify GitHub issue workflows ([7d7edf1](https://github.com/davidsneighbour/clerkwork/commit/7d7edf11887566340280b303a71439cf57886c94)), closes [#8](https://github.com/davidsneighbour/clerkwork/issues/8)
* **skills:** merge commit drafts and rename github-label-classifier to labels ([040e861](https://github.com/davidsneighbour/clerkwork/commit/040e86162aebeba10b16bfdf889dc8af8437ce5a))

### Fix

* proper project file maintenance and fix workspace configuration format ([51670a1](https://github.com/davidsneighbour/clerkwork/commit/51670a1418944e004efc823cdd0e7017c477a84f)), closes [#1](https://github.com/davidsneighbour/clerkwork/issues/1)
* **skills:** add OpenAI metadata files ([dbdddc5](https://github.com/davidsneighbour/clerkwork/commit/dbdddc53c6510d8d8058ded57fa2335acec268d5)), closes [#2](https://github.com/davidsneighbour/clerkwork/issues/2), references [#2](https://github.com/davidsneighbour/clerkwork/issues/2)
* **skills:** drop dnb- prefix from behaviour-spec and quality-gate-organisation ([90c943a](https://github.com/davidsneighbour/clerkwork/commit/90c943a938d93ba537930323a4cb9019155efda8))
* **skills:** keep PROJECT.md forward-only in project-task-triage ([429395b](https://github.com/davidsneighbour/clerkwork/commit/429395bb6d86577dd6ee6b68ffb48449b4091e64))
* **skills:** rename clerkwork-shared-configurations to dnbhq-configs ([d03af70](https://github.com/davidsneighbour/clerkwork/commit/d03af70d4022cb385df4907d73a6d64a4f97937c))

## [1.1.0](https://github.com/davidsneighbour/clerkwork/compare/v1.0.2...v1.1.0) (2026-09-03)

### Feat

* **clerkwork-agent-align:** add agent alignment skill ([016fa96](https://github.com/davidsneighbour/clerkwork/commit/016fa969b20bb25d6c87e84c012ca6b066c4ceaf)), closes [#3](https://github.com/davidsneighbour/clerkwork/issues/3)

### Fix

* cleanup CITATION.cff ([7ec00b0](https://github.com/davidsneighbour/clerkwork/commit/7ec00b0bff4e3b16f848d02795217a9b295129af))
* **foreman:** add argument hints ([841bda4](https://github.com/davidsneighbour/clerkwork/commit/841bda46365ddb61642e93a3fd2246405f179608))

### Build

* **deps:** update dependencies ([d363c89](https://github.com/davidsneighbour/clerkwork/commit/d363c897b8b13cef52043d8a492deb6d3a2c9701))

### Chore

* **project:** commit triage snapshot ([e225890](https://github.com/davidsneighbour/clerkwork/commit/e225890083b15ba27b7c1041215c97a419a31c48)), closes [#4](https://github.com/davidsneighbour/clerkwork/issues/4)

## [1.0.2](https://github.com/davidsneighbour/clerkwork/compare/v1.0.1...v1.0.2) (2026-08-23)

### Build

* **deps:** update dependencies ([fd0d5e0](https://github.com/davidsneighbour/clerkwork/commit/fd0d5e07392d922040f4747623851e97d73d7215))

## [1.0.1](https://github.com/davidsneighbour/clerkwork/compare/v1.0.0...v1.0.1) (2026-08-23)

### Docs

* update cabinet ([61742c3](https://github.com/davidsneighbour/clerkwork/commit/61742c3505a6683eebab97184e60265f23a97b55))

### Build

* **deps:** update dependencies ([8a6828f](https://github.com/davidsneighbour/clerkwork/commit/8a6828f916d3a1a61595538f2d81913bb74c1532))
* **vscode:** update workspace configuration ([b74f8fd](https://github.com/davidsneighbour/clerkwork/commit/b74f8fd5dd22039d99edf9ea0adedb1bd94f19fa))

### Chore

* update social image setup ([f8cf796](https://github.com/davidsneighbour/clerkwork/commit/f8cf7969b5abee9aad60e27844d7565c899aa26a))

## 1.0.0 (2026-08-19)

### Feat

* update repo configuration and structures ([111a49a](https://github.com/davidsneighbour/clerkwork/commit/111a49aefea99ea517c08326a3a32774f461d687))

### Fix

* **deps:** resolve npm audit and Dependabot vulnerabilities ([dbf5e56](https://github.com/davidsneighbour/clerkwork/commit/dbf5e568022977e8af0b9c0e4162ec9ca59f8f42)), closes [#2](https://github.com/davidsneighbour/clerkwork/issues/2) [#4](https://github.com/davidsneighbour/clerkwork/issues/4) [#5](https://github.com/davidsneighbour/clerkwork/issues/5)

### Docs

* update README.md ([8e14a5a](https://github.com/davidsneighbour/clerkwork/commit/8e14a5a527de6fc4f9bff470651ed7a090aea849))

### Build

* **deps:** update dependencies ([c49d682](https://github.com/davidsneighbour/clerkwork/commit/c49d682db48d6571fe9318cac21a6bb6db74a21f))

### Chore

* initial commit, reposetup ([b73d891](https://github.com/davidsneighbour/clerkwork/commit/b73d89146d667dd3f00eb0f318f9c932519f9baf))
