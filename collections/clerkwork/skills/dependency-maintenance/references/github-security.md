# GitHub security checks

Use this reference for the repository security part of a maintenance run. It covers the five pages below `https://github.com/OWNER/REPO/security`. Replace `OWNER/REPO` with the verified repository and `BRANCH` with its default branch.

## Read every source

| Page | Command |
| --- | --- |
| `/malware` | `gh api --paginate 'repos/OWNER/REPO/dependabot/alerts?state=open&classification=malware&per_page=100'` |
| `/dependabot` | `gh api --paginate 'repos/OWNER/REPO/dependabot/alerts?state=open&classification=general&per_page=100'` |
| `/code-scanning` | `gh api --paginate 'repos/OWNER/REPO/code-scanning/alerts?state=open&ref=refs/heads/BRANCH&per_page=100'` |
| `/secret-scanning` | `gh api --paginate 'repos/OWNER/REPO/secret-scanning/alerts?state=open&hide_secret=true&per_page=100' --jq '.[] \| {number, secret_type, validity, publicly_leaked, push_protection_bypassed, created_at, html_url}'` |
| `/advisories` | `gh api --paginate 'repos/OWNER/REPO/security-advisories?per_page=100' --jq '.[] \| select(.state != "published") \| {ghsa_id, state, severity, summary, html_url}'` |

In the table, `\|` is an escaped pipe; type a plain `|` in the shell.

Record one result for each source: a count of open items, `disabled`, or `unavailable` with the reason. A 403 or 404 response is never zero findings. When a feature is disabled, report it and recommend that the user enables it; do not change repository security settings without approval.

## Malware

A malware alert means that a dependency version contains malicious code. Treat it as an incident, not as a version update.

1. Do not run `npm install`, `npm ci`, or package scripts while the affected version is in a manifest or lockfile.
2. Find the dependency path from the manifests and lockfile, and check whether the affected version was installed locally or in CI.
3. Stop the run and report the package, version, path, and possible exposure. Recommend removal or a verified clean version, and rotation of each credential that the install environment could read.
4. Continue only after the user approves the remediation.

## Code scanning

Read each alert's rule, severity, message, and location, then read the affected code before deciding.

* **Small finding:** the correction is local, keeps the intended behaviour, and can be validated. This includes code smells. On a complete run, fix it in a dedicated commit for each finding or for each group with the same rule and cause. Keep these commits separate from dependency updates.
* **Larger finding:** the correction changes behaviour, an interface, architecture, or several components, or its effect is uncertain. Explain the finding, the options, and a recommendation. Do not change the code without explicit approval.
* **Possible false positive:** give the evidence and ask. Do not dismiss the alert or add a suppression without approval.

## Secret scanning

An open secret scanning alert is a blocker. Do not commit or push anything, including finished dependency updates, until the user decides what to do.

Never print a secret, or copy it into a command argument, issue, commit, or report. Use the alert number, secret type, file, and commit instead. Get the locations from `repos/OWNER/REPO/secret-scanning/alerts/NUMBER/locations`.

Show the alerts, then ask the user what to do. Recommend this order:

1. The user revokes or rotates the credential at its provider. Do this first: a pushed secret is compromised, and removing it from Git does not make it safe.
2. Remove the secret from the current files and load it from the project's approved secret store or environment.
3. Remove the secret from the Git history, for example with `git filter-repo --replace-text`. Prefer removing the secret from the affected commits over dropping commits that contain other work.
4. Force-push the rewritten branches and tags.
5. Correct the secret guard that let the secret through, as described below.
6. Resolve the alert with the correct resolution.

Each of steps 3, 4, and 6 needs its own explicit manual approval. No invocation, including `foreman packages latest`, gives it. Before asking for step 3, list the affected branches, tags, open PRs, and releases, and make a backup outside the repository. State that commit hashes change, that every clone must be replaced, and that forks, pull request refs, and GitHub's cached views can still contain the secret until GitHub Support removes them.

## Secret guard

It must not be possible to commit a secret through the normal workflow. Check this on every run, not only when an alert exists. An alert is evidence that the guard is missing, incomplete, or was bypassed; find out which one.

Git tracking decides what is scanned, not `.gitignore`: scan each staged or tracked file, but do not scan private ignored files that are not tracked.

The required setup is:

* `@dnbhq/secretlint-config`, `lint-staged`, and `simple-git-hooks` are development dependencies.
* A `pre-commit` hook runs `lint-staged`.
* `lint-staged` runs `dnb-secretlint --no-glob --no-gitignore --maskSecrets` on every staged file, including dotfiles and files without an extension. Without `--no-gitignore`, Secretlint 13 and later skips a file that was added with `git add -f` and exits with status 0. Treat an existing guard without this flag as incomplete, unless the source of the installed `dnb-secretlint` wrapper shows that it adds the flag itself. Plain `secretlint` without a configuration can exit with status 0 when a file contains a secret, so a project that uses it needs a configuration with active rules.
* An npm lifecycle script installs the hooks after `npm install`. Use `postinstall` in private projects. Use `prepare` in packages that are published to npm, because `postinstall` would also run for the consumers of the package. If the script exists already, extend it. `npm install PACKAGE` does not run these root scripts, so run `npm install` without arguments after the setup.
* `lint:secrets` scans the files that match `"**/*"`, and then the tracked files that `.gitignore` matches, because the glob scan skips them. Do not add `--no-gitignore` to the glob scan: it would also read private files that are not tracked.
* CI runs `lint:secrets` on pull requests, because `--no-verify` and disabled lifecycle scripts bypass local hooks.

A minimal `package.json` for a private project contains:

```json
{
  "scripts": {
    "lint:secrets": "dnb-secretlint --maskSecrets \"**/*\" && npm run lint:secrets:ignored",
    "lint:secrets:ignored": "git rev-parse --git-dir > /dev/null && git ls-files -z -ci --exclude-standard | xargs -0 -r dnb-secretlint --no-glob --no-gitignore --maskSecrets",
    "postinstall": "simple-git-hooks"
  },
  "simple-git-hooks": {
    "pre-commit": "npx lint-staged"
  },
  "lint-staged": {
    "*": "dnb-secretlint --no-glob --no-gitignore --maskSecrets"
  }
}
```

The `lint:secrets:ignored` script needs a POSIX shell and `xargs`. The `git rev-parse` command makes the script fail when Git cannot read the repository; without it, the empty file list would pass. `.secretlintignore` still applies to all of these scans, so check that it does not exclude tracked files without a reason.

On installation, `simple-git-hooks` deletes each hook that its configuration does not list. Before the setup, list the hooks in the directory that `git rev-parse --git-path hooks` returns, and keep a copy of them outside the repository. Keep each unmanaged hook with `"preserveUnused": ["<hook>"]` in the `simple-git-hooks` configuration. If a `pre-commit` hook exists already, include its commands in the new one. Compare the hooks again after the installation.

Extend existing hook and `lint-staged` configuration instead of replacing it. Use the `configurator` skill for the Secretlint setup when it is available; it is not required. When the project uses another hook manager, add the scan there and ask before migrating. On a complete run, repair a missing or incomplete guard in a dedicated commit. On an inspection-only run, report the gap.

Verify the guard; configuration alone is not proof:

1. Check that the installed `pre-commit` hook exists in the directory that `git rev-parse --git-path hooks` returns, and that it runs `lint-staged`.
2. Create a temporary Git repository outside the project. Set its local `core.hooksPath` to its own `.git/hooks`, so that a global setting cannot redirect the test to shared hooks. Copy the installed `pre-commit` hook, `package.json`, and the `lint-staged` and Secretlint configuration into it, and link the project's `node_modules`.
3. In the temporary repository, add `node_modules` and the name of a test file to `.gitignore`. Write a randomly generated, invalid token to the test file, in a format that the rules detect, such as `ghp_` and 36 letters or digits. Build the token at run time, and never print it.
4. Add the test file with `git add -f` and commit it through the hook. The commit must fail, and the output must contain a masked Secretlint finding for that file. A failure for another reason proves nothing.
5. While the test file is still staged, run `npm run lint:secrets`. It must also fail with a finding for that file.
6. Delete the temporary repository. Never put a test token in the project repository, not even in an ignored or unstaged file.

## Repository advisories

List each advisory that is not published, especially those in `triage` and `draft`. Triage means that a reporter waits for an answer. Report the identifier, state, severity, and age, and recommend the next action: accept, request details, prepare a fix, publish, or close.

Do not publish, close, edit, or comment on an advisory without approval. Unpublished advisories are private: do not mention their details in public issues, commits, branches, or pull requests.

## Start new scans

Start new scans after the local updates are pushed, and before deciding which findings remain open. Inspection-only runs do not start scans.

* **Code scanning:** a push to the default branch normally starts CodeQL. Find the run for the pushed commit with `gh run list --repo OWNER/REPO --workflow CodeQL --commit SHA --json databaseId,status,conclusion,createdAt`, using the actual workflow name. If there is no run for the commit and the workflow supports `workflow_dispatch`, start it with `gh workflow run`. When nothing was pushed, use `gh run rerun RUN_ID` for the last completed run of the current commit. A rerun scans its original commit, so never rerun a run for an older commit.
* **Dependabot and malware:** a push that changes manifests or lockfiles updates the dependency graph and the alerts. The REST API has no command to start a new evaluation. The user can start a version update check in the repository's Dependabot settings, but that does not prove that alerts are current.
* **Secret scanning:** GitHub scans pushes. The REST API has no command to rescan the repository for its default patterns. Run the local `lint:secrets` script for a new result on the current files, and state that it does not scan the Git history.
* **Advisories:** these are records, not scan results. Read them again.

Wait for the code scanning run within the same time limit as the other CI checks. Before using its result, confirm that `repos/OWNER/REPO/code-scanning/analyses?ref=refs/heads/BRANCH` contains an analysis for the exact commit without an `error` value. Then read all five sources again and compare them with the first results. Report a result that has not arrived as pending, not as fixed.
