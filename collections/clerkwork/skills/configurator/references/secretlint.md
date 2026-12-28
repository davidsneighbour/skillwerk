# Secretlint

Configure read-only secret scanning for npm projects. Prefer the shared DNBHQ baseline unless the project deliberately uses standalone Secretlint or the user requests it. Do not assume every project requires npm or migrate another package manager without permission.

## Authoritative documentation

* [DNBHQ shared configuration and CLI](https://github.com/dnbhq/secretlint-config)
* [Secretlint](https://github.com/secretlint/secretlint)
* [Secretlint configuration](https://github.com/secretlint/secretlint/blob/main/docs/configuration.md)

Check the installed package README, package metadata, exports and locally installed CLI help; read upstream documentation for the intended version if installing or updating. The examples below follow the DNBHQ wrapper in version 0.1.1 and Secretlint 13. Verify compatibility with the target project before applying them.

## Inspect

* Find `@dnbhq/secretlint-config`, `secretlint`, rule packages and their versions in manifests and lockfiles, including the relevant workspace. Check Node.js and npm requirements.
* Find `.secretlintrc.*`, inline config arguments, `.secretlintignore`, inherited or nested configuration and Git ignore behaviour. List tracked files that `.gitignore` matches with `git ls-files -ci --exclude-standard`; a normal glob scan skips them. Record the effective config selected by each invocation, not just the presence of files.
* Inspect `lint:secrets`, aggregate checks, lint-staged, Git hooks and CI jobs. Check whether a staged-file scan exists and passes `--no-glob --no-gitignore`. Look for duplicate scans, unmasked output, unnecessarily narrow patterns and disabled rules. Do not dump credentials, environment files or secret matches.
* Check for other secret scanners. Keep independent controls unless the user explicitly requests removal and equivalent coverage is proven.

## Install and configure

The preferred npm development dependency is `@dnbhq/secretlint-config`. In the documented wrapper version it brings the scanner and recommended preset as direct dependencies, so do not install them separately just to use the wrapper.

For an authorised installation, select a compatible version according to the project's policy and run the appropriate npm install command at the owning package or workspace. The unpinned example below is suitable only when the project's version policy permits it.

```bash
npm install --save-dev @dnbhq/secretlint-config
```

For a clean setup the wrapper supplies the central rules automatically. Do not create a redundant `.secretlintrc.json` or assume Secretlint supports an `extends` field. Add the following script to the existing package scripts rather than overwriting them:

```json
{
  "scripts": {
    "lint:secrets": "dnb-secretlint --maskSecrets \"**/*\" && npm run lint:secrets:ignored",
    "lint:secrets:ignored": "git rev-parse --git-dir > /dev/null && git ls-files -z -ci --exclude-standard | xargs -0 -r dnb-secretlint --no-glob --no-gitignore --maskSecrets"
  }
}
```

The second script scans the tracked files that `.gitignore` matches, because the glob scan skips them. It needs a POSIX shell and `xargs`. The `git rev-parse` command makes it fail when Git cannot read the repository; without it, the empty file list would pass. Use the project's package manager in place of `npm run` where necessary.

Add the scan to the existing non-mutating lint or check chain once, preserving its order and other checks. If the project intentionally uses standalone Secretlint, preserve that approach: select compatible scanner and rule packages, use its documented configuration and adapt the same integration rules.

## Local overrides and migration

The wrapper injects its bundled config unless an explicit `--secretlintrc` or `--secretlintrcJSON` argument is present. Merely adding a local rc file does not activate it. When preserving an existing custom ruleset or applying an explicit rule override, use a supported config format and point **every** relevant wrapper invocation at it, including staged-file and CI scans.

For example, with a required local JSON configuration:

```json
{
  "scripts": {
    "lint:secrets": "dnb-secretlint --secretlintrc .secretlintrc.json --maskSecrets \"**/*\" && npm run lint:secrets:ignored",
    "lint:secrets:ignored": "git rev-parse --git-dir > /dev/null && git ls-files -z -ci --exclude-standard | xargs -0 -r dnb-secretlint --secretlintrc .secretlintrc.json --no-glob --no-gitignore --maskSecrets"
  }
}
```

Compare the complete central and local rulesets, including options, severity, additional packages and exceptions. Prefer the shared config without a local copy when equivalent. For a custom config, retain the central baseline's effective coverage and add only necessary changes. Check whether custom rule packages must be direct dependencies of the consuming project. Only remove a redundant config or dependency after demonstrating coverage and confirming nothing else references it. Do not silently discard a stricter rule, replace an intentionally standalone installation, or weaken detection.

## Ignore policy

Use a project-local `.secretlintignore` for approved exclusions. Preserve meaningful existing patterns. Exclude dependency directories, Git internals and reproducibly generated or vendored artefacts only where appropriate to the project. Do not blanket-ignore source, documentation, lockfiles, configuration, environment files or fixtures. Respect mandatory project exclusions and required coverage without copying exclusions from unrelated repositories.

Git tracking decides what is scanned, not `.gitignore`. Secretlint 13 and later respects Git ignore files by default, also for literal paths, so it skips a file that was added with `git add -f` and reports success. Separate these cases:

* **Staged or tracked files:** pass literal paths with `--no-glob --no-gitignore`. This is required.
* **Glob scans:** do not add `--no-gitignore`. It would also read private ignored files that are not tracked.
* **Deliberate exceptions:** use a narrow `.secretlintignore` entry that the user has approved. It still applies with `--no-gitignore`, as do the built-in exclusions, such as `node_modules`.

If a user requests a new ignore, confirm the precise path, purpose and effect on coverage. Narrow generated-fixture exclusions to the relevant files; ask before ignoring tracked or potentially secret-bearing content.

When an explicit ignore file is needed, use the supported option consistently:

```json
{
  "scripts": {
    "lint:secrets": "dnb-secretlint --secretlintignore .secretlintignore --maskSecrets \"**/*\" && npm run lint:secrets:ignored",
    "lint:secrets:ignored": "git rev-parse --git-dir > /dev/null && git ls-files -z -ci --exclude-standard | xargs -0 -r dnb-secretlint --secretlintignore .secretlintignore --no-glob --no-gitignore --maskSecrets"
  }
}
```

## Git hooks and CI

If lint-staged is already used, add a read-only scanner to the existing staged-file configuration, with the pattern `*`, so that dotfiles and files without an extension are included. The command must contain `--no-glob --no-gitignore`: the first treats the paths as literal, and the second includes staged files that `.gitignore` matches. Supply the same explicit configuration and ignore options as the full scan when applicable. Preserve unrelated tasks and required project exclusions. Do not add a second pre-commit framework or replace existing hooks without approval.

```json
{
  "lint-staged": {
    "*": "dnb-secretlint --no-glob --no-gitignore --maskSecrets"
  }
}
```

If the project does not use lint-staged, do not install it without approval. Report that no staged-file scan exists, unless another tool provides one, and offer these options:

1. **Recommended:** add lint-staged and a pre-commit hook. This checks the staged content.
2. **Alternative:** scan the tracked files in a pre-commit hook with `lint:secrets`. This reads the working tree, so it misses a secret that is staged and then removed only from the working tree.
3. **CI only:** this detects a secret only after the push, when it is already exposed.

Recommend a CI scan in every case, because `git commit --no-verify` bypasses local hooks.

If the approved hook manager is `simple-git-hooks`, inspect the existing hooks first: on installation, it deletes each hook that its configuration does not list. Keep them with `"preserveUnused": ["<hook>"]` in its configuration, and compare the hooks after the installation.

Prefer calling the existing aggregate check in CI if it covers `lint:secrets`. Otherwise add the existing npm script to an appropriate validation job when requested. Ensure the job installs locked dependencies, runs in the owning workspace, fails on findings, and does not expose raw secrets. Do not add a duplicate scan merely because CI already runs the aggregate gate.

## Validate and report

* Check the installed command's `--help`, config paths, dependency resolution and effective rule set. Use the package script for the read-only scan, with masking enabled (the default in Secretlint 13). Never use `--no-maskSecrets` or a formatter that returns raw file content. For a version without default masking, verify its documented masking option before running.
* Verify exit status using the installed version's contract. Secretlint 13 reports success as 0, findings as 1, and fatal errors as 2. Do not send results to an output file in validation mode, as that can change exit-status semantics.
* For a local config or hook change, also test representative literal paths and confirm the same rule and ignore options are forwarded. Use harmless fixtures outside tracked project files when testing; do not introduce real credentials.
* Run `git ls-files -ci --exclude-standard` and confirm that `lint:secrets` covers each listed file. Report files that `.secretlintignore` excludes.
* Test a staged-file scan in a temporary Git repository outside the project. Set its local `core.hooksPath` to its own `.git/hooks`, copy the installed hook and the relevant configuration, and link the project's `node_modules`. Force-add an ignored file that contains a random, invalid token built at run time, such as `ghp_` and 36 letters or digits, and commit it through the hook. The commit must fail with a masked Secretlint finding for that file. Never print the token, and delete the repository afterwards.
* If findings already exist, keep them separate from configuration errors. Report only counts, redacted paths or rule identifiers as safe, and remediation guidance. Never bypass a finding by disabling the rule, rewriting a file automatically or committing secrets.
* Compare the final diff with the requested configuration. A second setup should leave an equivalent working baseline untouched. Report any unverified hooks or CI runs rather than claiming success.
