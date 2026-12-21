# Secretlint

Configure read-only secret scanning for npm projects. Prefer the shared DNBHQ baseline unless the project deliberately uses standalone Secretlint or the user requests it. Do not assume every project requires npm or migrate another package manager without permission.

## Authoritative documentation

* [DNBHQ shared configuration and CLI](https://github.com/dnbhq/secretlint-config)
* [Secretlint](https://github.com/secretlint/secretlint)
* [Secretlint configuration](https://github.com/secretlint/secretlint/blob/main/docs/configuration.md)

Check the installed package README, package metadata, exports and locally installed CLI help; read upstream documentation for the intended version if installing or updating. The examples below follow the DNBHQ wrapper in version 0.1.1 and Secretlint 13. Verify compatibility with the target project before applying them.

## Inspect

* Find `@dnbhq/secretlint-config`, `secretlint`, rule packages and their versions in manifests and lockfiles, including the relevant workspace. Check Node.js and npm requirements.
* Find `.secretlintrc.*`, inline config arguments, `.secretlintignore`, inherited or nested configuration and Git ignore behaviour. Record the effective config selected by each invocation, not just the presence of files.
* Inspect `lint:secrets`, aggregate checks, lint-staged, Git hooks and CI jobs. Look for duplicate scans, unmasked output, unnecessarily narrow patterns and disabled rules. Do not dump credentials, environment files or secret matches.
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
    "lint:secrets": "dnb-secretlint \"**/*\""
  }
}
```

Add the scan to the existing non-mutating lint or check chain once, preserving its order and other checks. If the project intentionally uses standalone Secretlint, preserve that approach: select compatible scanner and rule packages, use its documented configuration and adapt the same integration rules.

## Local overrides and migration

The wrapper injects its bundled config unless an explicit `--secretlintrc` or `--secretlintrcJSON` argument is present. Merely adding a local rc file does not activate it. When preserving an existing custom ruleset or applying an explicit rule override, use a supported config format and point **every** relevant wrapper invocation at it, including staged-file and CI scans.

For example, with a required local JSON configuration:

```json
{
  "scripts": {
    "lint:secrets": "dnb-secretlint --secretlintrc .secretlintrc.json \"**/*\""
  }
}
```

Compare the complete central and local rulesets, including options, severity, additional packages and exceptions. Prefer the shared config without a local copy when equivalent. For a custom config, retain the central baseline's effective coverage and add only necessary changes. Check whether custom rule packages must be direct dependencies of the consuming project. Only remove a redundant config or dependency after demonstrating coverage and confirming nothing else references it. Do not silently discard a stricter rule, replace an intentionally standalone installation, or weaken detection.

## Ignore policy

Use a project-local `.secretlintignore` for approved exclusions. Preserve meaningful existing patterns. Exclude dependency directories, Git internals and reproducibly generated or vendored artefacts only where appropriate to the project. Do not blanket-ignore source, documentation, lockfiles, configuration, environment files or fixtures. Respect mandatory project exclusions and required coverage without copying exclusions from unrelated repositories.

Secretlint 13 respects Git ignore files by default; verify the installed version and report any resulting coverage gaps. Do not silently turn off Git ignore handling or include private ignored files. If a user requests a new ignore, confirm the precise path, purpose and effect on coverage. Narrow generated-fixture exclusions to the relevant files; ask before ignoring tracked or potentially secret-bearing content.

When an explicit ignore file is needed, use the supported option consistently:

```json
{
  "scripts": {
    "lint:secrets": "dnb-secretlint --secretlintignore .secretlintignore \"**/*\""
  }
}
```

## Git hooks and CI

If lint-staged is already used, add a read-only scanner to the existing staged-file configuration, including all relevant tracked text files rather than only one language. Use `--no-glob` for literal file paths passed by lint-staged; supply the same explicit configuration and ignore options as the full scan when applicable. Preserve unrelated tasks and required project exclusions. Do not add a second pre-commit framework or replace existing hooks without approval.

Prefer calling the existing aggregate check in CI if it covers `lint:secrets`. Otherwise add the existing npm script to an appropriate validation job when requested. Ensure the job installs locked dependencies, runs in the owning workspace, fails on findings, and does not expose raw secrets. Do not add a duplicate scan merely because CI already runs the aggregate gate.

## Validate and report

* Check the installed command's `--help`, config paths, dependency resolution and effective rule set. Use the package script for the read-only scan, with masking enabled (the default in Secretlint 13). Never use `--no-maskSecrets` or a formatter that returns raw file content. For a version without default masking, verify its documented masking option before running.
* Verify exit status using the installed version's contract. Secretlint 13 reports success as 0, findings as 1, and fatal errors as 2. Do not send results to an output file in validation mode, as that can change exit-status semantics.
* For a local config or hook change, also test representative literal paths and confirm the same rule and ignore options are forwarded. Use harmless fixtures outside tracked project files when testing; do not introduce real credentials.
* If findings already exist, keep them separate from configuration errors. Report only counts, redacted paths or rule identifiers as safe, and remediation guidance. Never bypass a finding by disabling the rule, rewriting a file automatically or committing secrets.
* Compare the final diff with the requested configuration. A second setup should leave an equivalent working baseline untouched. Report any unverified hooks or CI runs rather than claiming success.
