# Changelog

## [4.3.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv4.2.0...posthaste%2Fv4.3.0) (2026-12-26)

### Feat

* **prepare-link:** publish to Discord through a webhook ([b32c8b3](https://github.com/davidsneighbour/skillwerk/commit/b32c8b39b3c1043b342834b8359d02a8db562c99)), closes [#251](https://github.com/davidsneighbour/skillwerk/issues/251)

### Build

* **deps-dev:** bump @biomejs/biome from 2.6.10 to 2.6.11 ([8fb064a](https://github.com/davidsneighbour/skillwerk/commit/8fb064a91e149e568427cbdc819ac0289cfd8fe1)), closes [#249](https://github.com/davidsneighbour/skillwerk/issues/249)

## [4.2.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv4.1.0...posthaste%2Fv4.2.0) (2026-12-25)

### Feat

* **posthaste:** add named network groups to the configuration ([f6a7cec](https://github.com/davidsneighbour/skillwerk/commit/f6a7cec88dffad8a7376498dfae6bc3eab759719)), closes [#239](https://github.com/davidsneighbour/skillwerk/issues/239)

## [4.1.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv4.0.1...posthaste%2Fv4.1.0) (2026-12-25)

### Feat

* **prepare-link:** keep each post in its own draft or posted folder ([8586f14](https://github.com/davidsneighbour/skillwerk/commit/8586f1468d4981ed094f5a857a98d9cefc3bf614)), closes [#238](https://github.com/davidsneighbour/skillwerk/issues/238)

## [4.0.1](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv4.0.0...posthaste%2Fv4.0.1) (2026-12-24)

### Fix

* **posthaste-config:** read escaped characters in dotenv values ([f3c212b](https://github.com/davidsneighbour/skillwerk/commit/f3c212b3f1fe95ede741705b1b07388dbfdcbbac)), closes [#237](https://github.com/davidsneighbour/skillwerk/issues/237)
* **posthaste:** use the default Meta API version when it is empty ([4f2ca12](https://github.com/davidsneighbour/skillwerk/commit/4f2ca126f808b262e352add48b663985fa5e0626)), closes [#236](https://github.com/davidsneighbour/skillwerk/issues/236)

## [4.0.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv3.2.0...posthaste%2Fv4.0.0) (2026-12-24)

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
* **posthaste:** run a program after each logged event ([2f53b8c](https://github.com/davidsneighbour/skillwerk/commit/2f53b8c0e7d46a70449b2037c2341433d007c8f5)), closes [#222](https://github.com/davidsneighbour/skillwerk/issues/222)
* **prepare-link:** log the post IDs of Bluesky, LinkedIn, and Reddit ([2aed962](https://github.com/davidsneighbour/skillwerk/commit/2aed962269da19fa3349d52473eebdc958cc6d54)), closes [#221](https://github.com/davidsneighbour/skillwerk/issues/221)
* **prepare-link:** write the posted log as version 1 activity events ([bef19c4](https://github.com/davidsneighbour/skillwerk/commit/bef19c47ed60cf5992383191fdc4fc2172d0bdd6)), closes [#219](https://github.com/davidsneighbour/skillwerk/issues/219)

### Fix

* **config:** harden the shared loader and its consumers ([5d7c78d](https://github.com/davidsneighbour/skillwerk/commit/5d7c78da67451c042bd1b67faf9cf4df7da69e81)), closes [#225](https://github.com/davidsneighbour/skillwerk/issues/225)
* **posthaste:** close remaining ways to reach credentials ([65ee9a0](https://github.com/davidsneighbour/skillwerk/commit/65ee9a0cd2f5ba01777403e6ee08b027f9e35773)), closes [#232](https://github.com/davidsneighbour/skillwerk/issues/232)
* **posthaste:** keep credentials away from hosts of a project ([256403f](https://github.com/davidsneighbour/skillwerk/commit/256403f4404c93c4d7a2b61ea05d1ff1f59e27fb)), closes [#231](https://github.com/davidsneighbour/skillwerk/issues/231)
* **posthaste:** refuse prototype keys in configuration files ([019579d](https://github.com/davidsneighbour/skillwerk/commit/019579d2b044d6bac61df4d1b33bab7021dba827)), references [#222](https://github.com/davidsneighbour/skillwerk/issues/222)
* **prepare-link:** keep network and subprocess text out of the posted log ([77228e8](https://github.com/davidsneighbour/skillwerk/commit/77228e8c76e0dce9f905d8f4fa03a6522c9058ae)), closes [#220](https://github.com/davidsneighbour/skillwerk/issues/220)

### Docs

* **config:** move the option lists to the website ([70fc1d8](https://github.com/davidsneighbour/skillwerk/commit/70fc1d8e429cfc80e425696a0f2133938c48ec77)), closes [#228](https://github.com/davidsneighbour/skillwerk/issues/228)

## [3.2.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv3.1.1...posthaste%2Fv3.2.0) (2026-12-21)

### Feat

* **posthaste:** accept an explicit config file in the runtime scripts ([21b3450](https://github.com/davidsneighbour/skillwerk/commit/21b3450e1ccdd81967080759d545d34c55aa2cb8)), closes [#12](https://github.com/davidsneighbour/skillwerk/issues/12)

### Fix

* **posthaste-config:** accept browser.launcher only from global configuration ([6ac8577](https://github.com/davidsneighbour/skillwerk/commit/6ac8577bb22105394d7ca82270bc1005ff36ff9b)), closes [#168](https://github.com/davidsneighbour/skillwerk/issues/168)
* **posthaste-config:** link the dotenv template under its real name ([19fe9a0](https://github.com/davidsneighbour/skillwerk/commit/19fe9a05f133458a72d301b6b069352000e21648)), closes [#210](https://github.com/davidsneighbour/skillwerk/issues/210)

## [3.1.1](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv3.1.0...posthaste%2Fv3.1.1) (2026-12-19)

### Fix

* declare how skill scripts load npm packages and check it ([9725b68](https://github.com/davidsneighbour/skillwerk/commit/9725b6879c39ed0ef8b97d8f6c9d03ea9dd5ebb7)), closes [#13](https://github.com/davidsneighbour/skillwerk/issues/13)
* **posthaste:** report a missing posthaste-config skill clearly ([7be1035](https://github.com/davidsneighbour/skillwerk/commit/7be103551d553059f95c8085366880b3e145bc20)), closes [#9](https://github.com/davidsneighbour/skillwerk/issues/9)

### Docs

* correct the collection READMEs for the monorepo ([6bedf20](https://github.com/davidsneighbour/skillwerk/commit/6bedf2096f7c91f26dfb59564aa4a44ee19960fb)), closes [#207](https://github.com/davidsneighbour/skillwerk/issues/207)

## [3.1.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv3.0.0...posthaste%2Fv3.1.0) (2026-12-08)

### Feat

* **skills:** add experimental and beta state badges ([fabd551](https://github.com/davidsneighbour/skillwerk/commit/fabd5518faa3ab1623d81b56a61d24df796551f0)), closes [#172](https://github.com/davidsneighbour/skillwerk/issues/172)

## [3.0.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.6.0...posthaste%2Fv3.0.0) (2026-12-07)

### ⚠ BREAKING CHANGES

* **posthaste-config:** publishing, credential checks, and token helpers stop
  in projects without a .posthaste.toml that sets
  [credentials].use_global, and the global ~/.env loads only with
  use_global = true.

### Feat

* **posthaste-config:** add an optional browser launcher adapter ([2446431](https://github.com/davidsneighbour/skillwerk/commit/24464314831080b1ce689a51aaee95addd599bc2)), references [#160](https://github.com/davidsneighbour/skillwerk/issues/160)
* **posthaste-config:** require per-project setup and credential source ([14fe5ea](https://github.com/davidsneighbour/skillwerk/commit/14fe5eae8ba8663056dda9504f11fad7c9968dd8)), closes [#154](https://github.com/davidsneighbour/skillwerk/issues/154)
* **posthaste:** add a doctor command that checks system and project requirements ([d9705d8](https://github.com/davidsneighbour/skillwerk/commit/d9705d866066e78a864d6d4d7864362156a90989)), closes [#157](https://github.com/davidsneighbour/skillwerk/issues/157)
* **posthaste:** show profile links and OAuth callback in info ([e9efe2b](https://github.com/davidsneighbour/skillwerk/commit/e9efe2bf3294e82ed725d1526b23c9ff407c8d9d)), closes [#153](https://github.com/davidsneighbour/skillwerk/issues/153)
* **prepare-link:** open X web intents through the browser launcher ([46a1bc1](https://github.com/davidsneighbour/skillwerk/commit/46a1bc10f93cc53a32a5ba473b53a7170245ac47)), references [#160](https://github.com/davidsneighbour/skillwerk/issues/160)
* **refresh-token:** open OAuth links through the browser launcher ([4c81138](https://github.com/davidsneighbour/skillwerk/commit/4c81138fe8241ffb06f3dbda197c8b3d8a99e4ea)), closes [#160](https://github.com/davidsneighbour/skillwerk/issues/160)
* **unsplash:** follow the project credential source ([234fe34](https://github.com/davidsneighbour/skillwerk/commit/234fe341f24a379278e623b453b322b9b21c8ece)), closes [#155](https://github.com/davidsneighbour/skillwerk/issues/155), references [#154](https://github.com/davidsneighbour/skillwerk/issues/154)

### Fix

* **refresh-token:** use the renamed posthaste-tokenrefresh site ([9588293](https://github.com/davidsneighbour/skillwerk/commit/9588293897035f993f65f63a7e3c3afd8a4a4eb6)), closes [#156](https://github.com/davidsneighbour/skillwerk/issues/156)
* typos and wording ([e6ae71c](https://github.com/davidsneighbour/skillwerk/commit/e6ae71c982818d4fa752c78b74341dfb96eec407))

### Refactor

* **prepare-link:** move reference material out of SKILL.md ([1c1d768](https://github.com/davidsneighbour/skillwerk/commit/1c1d768b7551dfe9e492e2985cfa4913550fc1fb)), closes [#151](https://github.com/davidsneighbour/skillwerk/issues/151)
* **refresh-token:** merge network token helpers into one skill ([9647306](https://github.com/davidsneighbour/skillwerk/commit/964730603c068232aa05a81a422208c16813515c)), closes [#152](https://github.com/davidsneighbour/skillwerk/issues/152)

## [2.6.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.5.0...posthaste%2Fv2.6.0) (2026-12-04)

### Feat

* **prepare-link:** add setup guides for every network and check Reddit scopes ([67d834b](https://github.com/davidsneighbour/skillwerk/commit/67d834bd5cd4205620ac46af4c33350da6e07db8)), closes [#138](https://github.com/davidsneighbour/skillwerk/issues/138)
* **prepare-link:** check approved drafts and images before publishing ([1e8cd93](https://github.com/davidsneighbour/skillwerk/commit/1e8cd938f60e7d68cf9ff3255e0497b9e6b98e27)), closes [#150](https://github.com/davidsneighbour/skillwerk/issues/150)
* **prepare-link:** name local failures and continue after one network fails ([43b1fc2](https://github.com/davidsneighbour/skillwerk/commit/43b1fc2b497e373623b6b5126cd49dbc9665446f)), closes [#140](https://github.com/davidsneighbour/skillwerk/issues/140)
* **prepare-link:** read published posts back after publishing ([2534321](https://github.com/davidsneighbour/skillwerk/commit/2534321c69f9908b4f60a4007e3f8a4e0492d2db)), closes [#143](https://github.com/davidsneighbour/skillwerk/issues/143)
* **prepare-link:** record manual X and Patreon posts ([f54600d](https://github.com/davidsneighbour/skillwerk/commit/f54600d8da58adcee0776d3e08532fba2011f466)), closes [#142](https://github.com/davidsneighbour/skillwerk/issues/142)
* **prepare-link:** wait for Threads containers and record real permalinks ([6cee1fc](https://github.com/davidsneighbour/skillwerk/commit/6cee1fcc931f254f3bba64a536e97507618eb74c)), closes [#139](https://github.com/davidsneighbour/skillwerk/issues/139)
* **reddit-refresh-token:** explain port conflicts and keep the redirect URI ([964daf7](https://github.com/davidsneighbour/skillwerk/commit/964daf77ad25d3fe9acec6d38f8761ed3e447862)), references [#138](https://github.com/davidsneighbour/skillwerk/issues/138)

### Fix

* **prepare-link:** add Meta setup guide and fix the Instagram check ([89ca277](https://github.com/davidsneighbour/skillwerk/commit/89ca277cdc79da8de507f21a059d2ced60c7f8da)), closes [#136](https://github.com/davidsneighbour/skillwerk/issues/136)
* **prepare-link:** check Nostr keys and relays with specific causes ([8716c69](https://github.com/davidsneighbour/skillwerk/commit/8716c69903ec96b09ea19a5bf5d6b7ac85614f31)), closes [#121](https://github.com/davidsneighbour/skillwerk/issues/121)
* **prepare-link:** use a private npm cache for each run ([d6fdd6d](https://github.com/davidsneighbour/skillwerk/commit/d6fdd6d922a3a549d8f037ecc128f0e4d0cbb7a6)), closes [#141](https://github.com/davidsneighbour/skillwerk/issues/141)

## [2.5.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.4.0...posthaste%2Fv2.5.0) (2026-12-04)

### Feat

* **posthaste:** add readiness check, setup queues, and local workspace ([62d8c16](https://github.com/davidsneighbour/skillwerk/commit/62d8c16660899916914baa896c5f1979b41e952a)), references [#133](https://github.com/davidsneighbour/skillwerk/issues/133)
* **prepare-link:** add Meta publishing adapters ([f123f50](https://github.com/davidsneighbour/skillwerk/commit/f123f5089f111cd3500eb88db55e671f6279113c)), closes [#131](https://github.com/davidsneighbour/skillwerk/issues/131)
* **prepare-link:** approve verified own Reddit submissions ([6e6a8e8](https://github.com/davidsneighbour/skillwerk/commit/6e6a8e8b03bf6a1ca31df435fc0e8bc351afb7dc)), closes [#132](https://github.com/davidsneighbour/skillwerk/issues/132)
* **prepare-link:** check images against each network and make versions ([a3d2ef1](https://github.com/davidsneighbour/skillwerk/commit/a3d2ef15cb9538cea714ed7ef6884cf6bef1b1dd)), closes [#135](https://github.com/davidsneighbour/skillwerk/issues/135) [#133](https://github.com/davidsneighbour/skillwerk/issues/133)
* **prepare-link:** use the article image by default ([43c6483](https://github.com/davidsneighbour/skillwerk/commit/43c6483687c83cbb5d611191a9088197f2eec2f5)), closes [#134](https://github.com/davidsneighbour/skillwerk/issues/134), references [#133](https://github.com/davidsneighbour/skillwerk/issues/133)

## [2.4.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.3.1...posthaste%2Fv2.4.0) (2026-11-24)

### Feat

* **prepare-link:** support Crosspost 1.1.0 --image-url ([5d3595d](https://github.com/davidsneighbour/skillwerk/commit/5d3595dfc60aa6ec4736dd8c7ae0cf28c3e46b32)), closes [#120](https://github.com/davidsneighbour/skillwerk/issues/120), references [humanwhocodes/crosspost#173](https://github.com/humanwhocodes/crosspost/issues/173)

## [2.3.1](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.3.0...posthaste%2Fv2.3.1) (2026-11-21)

### Fix

* **prepare-link:** cap Mastodon posts at 500 characters ([9f8f2dc](https://github.com/davidsneighbour/skillwerk/commit/9f8f2dc22196896182475e9a40540400d20c08ee)), closes [#119](https://github.com/davidsneighbour/skillwerk/issues/119)

## [2.3.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.2.2...posthaste%2Fv2.3.0) (2026-11-19)

### Feat

* **posthaste-config:** ask where posting logs are stored ([fd2513c](https://github.com/davidsneighbour/skillwerk/commit/fd2513c0aa52ac57b00f94d7f81a3842b6d7ec5b)), closes [#114](https://github.com/davidsneighbour/skillwerk/issues/114)

## [2.2.2](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.2.1...posthaste%2Fv2.2.2) (2026-11-11)

### Refactor

* **skills:** remove legacy frontmatter fields ([800e6d0](https://github.com/davidsneighbour/skillwerk/commit/800e6d0e33de319e41c5cfb6af0d319a177d9717)), closes [#105](https://github.com/davidsneighbour/skillwerk/issues/105)

### Build

* **deps:** update dependencies ([5ef14e4](https://github.com/davidsneighbour/skillwerk/commit/5ef14e4073ae9f8b5ab834198ebcce6c3171380f))

### Chore

* **posthaste:** park unfinished skill drafts ([0c8bfd6](https://github.com/davidsneighbour/skillwerk/commit/0c8bfd66ef0bec62b5a323b27524c431dabf6b49)), closes [#104](https://github.com/davidsneighbour/skillwerk/issues/104)

## [2.2.1](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.2.0...posthaste%2Fv2.2.1) (2026-10-27)

## [2.2.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.1.2...posthaste%2Fv2.2.0) (2026-10-26)

### Feat

* **posthaste-structure:** add structured draft workflow ([dde1d22](https://github.com/davidsneighbour/skillwerk/commit/dde1d22e2b9806254d8f36dca3529e2e3bccaad2)), closes [#67](https://github.com/davidsneighbour/skillwerk/issues/67)

### Refactor

* **posthaste:** shorten subskill names ([717db95](https://github.com/davidsneighbour/skillwerk/commit/717db95424bb85e1492388f4e645d176a823dfda)), closes [#69](https://github.com/davidsneighbour/skillwerk/issues/69)

## [2.1.2](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.1.1...posthaste%2Fv2.1.2) (2026-10-16)

### Docs

* **posthaste-prepare-link:** document smol-toml prerequisite for X intent flow ([14eb16e](https://github.com/davidsneighbour/skillwerk/commit/14eb16e9b44f807c7c1f23182ea10c9deedd283d)), closes [#36](https://github.com/davidsneighbour/skillwerk/issues/36), references [#13](https://github.com/davidsneighbour/skillwerk/issues/13)

## [2.1.1](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.1.0...posthaste%2Fv2.1.1) (2026-10-11)

### Fix

* **posthaste-prepare-link:** validate credentials before publishing ([30b8c6f](https://github.com/davidsneighbour/skillwerk/commit/30b8c6ffab05493cc659ae1f4f8bae918a8ffdec)), closes [#31](https://github.com/davidsneighbour/skillwerk/issues/31)

### Docs

* consolidate repository agent instructions ([1a47d4e](https://github.com/davidsneighbour/skillwerk/commit/1a47d4e3ec9a6233af78a6ec88e3d32e2edf2e4a)), closes [#28](https://github.com/davidsneighbour/skillwerk/issues/28)

## [2.1.0](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.0.2...posthaste%2Fv2.1.0) (2026-10-11)

### Feat

* **posthaste-config:** layer global and local dotenv files ([0744eba](https://github.com/davidsneighbour/skillwerk/commit/0744ebaae30c41dc65e35ead539ee219459ec092)), closes [#24](https://github.com/davidsneighbour/skillwerk/issues/24)
* **posthaste:** add a single hashtags skill and use it everywhere ([21342bd](https://github.com/davidsneighbour/skillwerk/commit/21342bdac867987294038772222e6a8745680c46)), closes [#14](https://github.com/davidsneighbour/skillwerk/issues/14)

### Fix

* **posthaste:** apply TOML configuration consistently in runtime scripts ([30e560d](https://github.com/davidsneighbour/skillwerk/commit/30e560de87ae3b8e841f205110de63892f793e25)), closes [#11](https://github.com/davidsneighbour/skillwerk/issues/11)

## [2.0.2](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.0.1...posthaste%2Fv2.0.2) (2026-09-30)

### Build

* **release:** update root lockfile on each collection release ([9e3a0cc](https://github.com/davidsneighbour/skillwerk/commit/9e3a0cc85f25394f2b1fc57f1f7b3781ef1dfdaf))

## [2.0.1](https://github.com/davidsneighbour/skillwerk/compare/posthaste%2Fv2.0.0...posthaste%2Fv2.0.1) (2026-09-30)

### Fix

* add versioning meta frontmatter to skills ([1a16ae2](https://github.com/davidsneighbour/skillwerk/commit/1a16ae240c9f59338ed5f67177ffb5eea9a7735e))
* **posthaste:** add .env template file ([26bce87](https://github.com/davidsneighbour/skillwerk/commit/26bce87f39399342da0882e72e2fe7e72232eb5b))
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


## [1.2.2](https://github.com/davidsneighbour/posthaste/compare/v1.2.1...v1.2.2) (2026-08-23)

### Fix

* cleanup CITATION.cff ([021dda9](https://github.com/davidsneighbour/posthaste/commit/021dda99c29df0640a16b382c9b8499d164d7913))
* **posthaste-prepare-link:** default Reddit title to the page's own title ([d9110e4](https://github.com/davidsneighbour/posthaste/commit/d9110e408c182105a6bd527f4ebd96c96859c0f1))
* **posthaste-prepare-link:** report missing twitter-text instead of crashing ([b5499e1](https://github.com/davidsneighbour/posthaste/commit/b5499e14dd7e9feb2eb7c0d59fe6a2de63e2e192))
* **posthaste-refresh-tokens:** document safe non-interactive invocation ([aee0796](https://github.com/davidsneighbour/posthaste/commit/aee0796f4ee620ae07b37d0754f7f4213b53c71a))

### Docs

* **posthaste-prepare-link:** target ~850-950 chars, not the 1000 ceiling ([c5d1d30](https://github.com/davidsneighbour/posthaste/commit/c5d1d307e3d48a316c6e87bd413b87e3f6c8b288))

### Chore

* remove skills.index.md ([30807d0](https://github.com/davidsneighbour/posthaste/commit/30807d05c524cc5ddc82ddadffa22fd1bbf1729f))

## [1.2.1](https://github.com/davidsneighbour/posthaste/compare/v1.2.0...v1.2.1) (2026-08-23)

### Fix

* rename from Posthaste! to Posthaste ([95e1a88](https://github.com/davidsneighbour/posthaste/commit/95e1a88cdd8e8f508009a3a7ff5cd77d36c6f635))
* update cabinet imagery ([38b137d](https://github.com/davidsneighbour/posthaste/commit/38b137dd931a6cdf35b273e4e1de6becef3bebb3))

### Docs

* update cabinet ([fbce69a](https://github.com/davidsneighbour/posthaste/commit/fbce69aa1ff5164f55b016f0331b2065443e5d30))
* update skills.index.md ([2df3cf2](https://github.com/davidsneighbour/posthaste/commit/2df3cf243a2decae3934d1f312fe4046473d3cde))

### Build

* **deps:** update dependencies ([1fe3e24](https://github.com/davidsneighbour/posthaste/commit/1fe3e242dcd236c0563d9244487eeebb6d9f634b))
* **vscode:** update workspace configuration ([b4819fe](https://github.com/davidsneighbour/posthaste/commit/b4819febc7aa72fcc1df6d70013a0488245d117b))

## [1.2.0](https://github.com/davidsneighbour/posthaste/compare/v1.1.0...v1.2.0) (2026-08-19)

### Feat

* **skills:** add OpenAI metadata manifests ([600b2c9](https://github.com/davidsneighbour/posthaste/commit/600b2c9d3c7e22c237c929f8dfbb188a8f32032f)), closes [#19](https://github.com/davidsneighbour/posthaste/issues/19)
* update repo configuration and structures ([9d3fd1f](https://github.com/davidsneighbour/posthaste/commit/9d3fd1fa21fd0ee55f0148263af8542151bb9a77))

### Fix

* **deps:** pin patched js-yaml, linkify-it, markdown-it via overrides ([2a8f5cc](https://github.com/davidsneighbour/posthaste/commit/2a8f5cc724ffff25312d7cbfb607751239911ea7)), closes [davidsneighbour/posthaste#21](https://github.com/davidsneighbour/posthaste/issues/21) [#5](https://github.com/davidsneighbour/posthaste/issues/5) [#4](https://github.com/davidsneighbour/posthaste/issues/4) [#2](https://github.com/davidsneighbour/posthaste/issues/2)
* **posthaste-unsplash:** prefer skill-specific Unsplash key ([9c66a12](https://github.com/davidsneighbour/posthaste/commit/9c66a12ffffbebbedcb3173174049f2f5b02dc11)), closes [#18](https://github.com/davidsneighbour/posthaste/issues/18)
* **posthaste-voice:** update resource file references ([2fe3205](https://github.com/davidsneighbour/posthaste/commit/2fe32051ea3cdcd0f0f0f5fd3a71ed3f79b6bec4)), closes [#20](https://github.com/davidsneighbour/posthaste/issues/20)

### Build

* **deps:** update dependencies ([a80af64](https://github.com/davidsneighbour/posthaste/commit/a80af64672f5b3f08c6998df65077d1ade70490f))

## [1.1.0](https://github.com/davidsneighbour/posthaste/compare/v1.0.0...v1.1.0) (2026-08-15)

### Feat

* **posthaste-unsplash:** register Unsplash skill ([8926fee](https://github.com/davidsneighbour/posthaste/commit/8926fee41ac5159c36c7f085a8f9000b5904303a)), closes [#17](https://github.com/davidsneighbour/posthaste/issues/17)

### Docs

* **fix:** readme markup fixes ([25c2043](https://github.com/davidsneighbour/posthaste/commit/25c2043b2b5614361037360b7e12c35d9091e236))
* **fix:** update README.md ([c060bf3](https://github.com/davidsneighbour/posthaste/commit/c060bf34b7b9d049a1f449f627a983fcc89b9276))

### Build

* **vscode:** update workspace configuration ([de620f2](https://github.com/davidsneighbour/posthaste/commit/de620f27b9ea78c02ec74c44fa9133fca080c5f4))

### Chore

* add claude plugin marketplace ([11a4228](https://github.com/davidsneighbour/posthaste/commit/11a42287319321cc21e18ab90ecd17d385196c73)), closes [#16](https://github.com/davidsneighbour/posthaste/issues/16)
* validate skill manifest metadata ([955d5d6](https://github.com/davidsneighbour/posthaste/commit/955d5d6766d07116a95905573de6b7cd5a9616f0)), closes [#15](https://github.com/davidsneighbour/posthaste/issues/15)

## 1.0.0 (2026-08-09)

### Feat

* **posthaste-config:** add layered TOML configuration skill ([e6f83f4](https://github.com/davidsneighbour/posthaste/commit/e6f83f44df3de4bb69835ce0b800b87298c21ff8)), closes [#4](https://github.com/davidsneighbour/posthaste/issues/4)
* **posthaste-config:** apply TOML runtime configuration ([b5a6d9c](https://github.com/davidsneighbour/posthaste/commit/b5a6d9c9a4cc718ae7f406ced1c6c6f3deddd21e)), closes [#5](https://github.com/davidsneighbour/posthaste/issues/5)
* **posthaste:** package installable skillset ([6391516](https://github.com/davidsneighbour/posthaste/commit/6391516c87e5c5ef7f8d5f100745000df74f753f)), closes [#3](https://github.com/davidsneighbour/posthaste/issues/3)

### Refactor

* **posthaste-voice:** generalise author wording ([67c175d](https://github.com/davidsneighbour/posthaste/commit/67c175d54167fc64707019babc300e0182d4db17)), closes [#8](https://github.com/davidsneighbour/posthaste/issues/8)

### Docs

* clarify skill installation and config precedence ([403e0b0](https://github.com/davidsneighbour/posthaste/commit/403e0b0c5dc0a107a474e8664544ea43b0b639cd)), closes [#13](https://github.com/davidsneighbour/posthaste/issues/13)
* document agent workflow rules ([2f7057d](https://github.com/davidsneighbour/posthaste/commit/2f7057d78ddbf8937dc14b5d7881d073212a4a4b)), closes [#1](https://github.com/davidsneighbour/posthaste/issues/1)
* document Posthaste TOML configuration ([279301c](https://github.com/davidsneighbour/posthaste/commit/279301c6af3c5ad79defed086f79d95b61c34180)), references [#4](https://github.com/davidsneighbour/posthaste/issues/4)
* document supported network setup ([d8b209a](https://github.com/davidsneighbour/posthaste/commit/d8b209a02cbde5a5abd26f3a5988dd4224b7bfad)), closes [#12](https://github.com/davidsneighbour/posthaste/issues/12)
* orient config diagram vertically ([33f7914](https://github.com/davidsneighbour/posthaste/commit/33f79149ca84f2db1e809fe45400ecbdd9a2cd8a)), closes [#14](https://github.com/davidsneighbour/posthaste/issues/14)
* **posthaste-voice:** advertise skill in maps ([fd23942](https://github.com/davidsneighbour/posthaste/commit/fd23942be63f30ee6c631d477e1134ae102e4fda)), closes [#11](https://github.com/davidsneighbour/posthaste/issues/11)
* **posthaste-voice:** align voice instructions ([99052ae](https://github.com/davidsneighbour/posthaste/commit/99052aec68b70df2cfdee03bfe4bda01d8a9df82)), closes [#10](https://github.com/davidsneighbour/posthaste/issues/10)
* **posthaste:** resolve config before workflows ([3a104b5](https://github.com/davidsneighbour/posthaste/commit/3a104b52826b4cd86eeac9db67f4b7884a9907fe)), references [#4](https://github.com/davidsneighbour/posthaste/issues/4)
* **posthaste:** route configuration requests ([40403d0](https://github.com/davidsneighbour/posthaste/commit/40403d0afd987103262fab692d9cc30adbf73fdb)), references [#4](https://github.com/davidsneighbour/posthaste/issues/4)
* require linked repository references ([720176d](https://github.com/davidsneighbour/posthaste/commit/720176d6b87ac6f090dcebf49fc4b9833adfaba7)), closes [#7](https://github.com/davidsneighbour/posthaste/issues/7)
* use Posthaste! skill-set name ([b18647e](https://github.com/davidsneighbour/posthaste/commit/b18647e3bd461f2b076f43f9ad34a4f31171e8ea)), closes [#6](https://github.com/davidsneighbour/posthaste/issues/6)

### Chore

* initial commit, reposetup ([eb5a31d](https://github.com/davidsneighbour/posthaste/commit/eb5a31defea5b405b5d225c3372be1767cd0d812))
* onboard cspell spelling checks ([9b04684](https://github.com/davidsneighbour/posthaste/commit/9b0468455455e27674d141a6621422a61f83a397)), closes [#9](https://github.com/davidsneighbour/posthaste/issues/9)
* onboard shared DNBHQ configs ([854f4c4](https://github.com/davidsneighbour/posthaste/commit/854f4c4f7ee23cdd8eaee4fa01d8007b96868098)), closes [#2](https://github.com/davidsneighbour/posthaste/issues/2)
