import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inspectWorkspace } from "./workspace.ts";

async function repository(gitignore?: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "posthaste-workspace-"));
  const init = spawnSync("git", ["init", "-q"], { cwd: root });
  assert.equal(init.status, 0);
  if (gitignore !== undefined) {
    await writeFile(join(root, ".gitignore"), gitignore, "utf8");
  }
  return root;
}

test("an ignored workspace that exists has no problems", async () => {
  const cwd = await repository(".posthaste/\n");
  await mkdir(join(cwd, ".posthaste"));
  const result = await inspectWorkspace({
    cwd,
    configuredPath: ".posthaste",
    commitAllowed: false,
  });
  assert.equal(result.exists, true);
  assert.equal(result.git, "ignored");
  assert.deepEqual(result.problems, []);
});

test("a directory rule matches before the workspace exists", async () => {
  const cwd = await repository(".posthaste/\n");
  const result = await inspectWorkspace({
    cwd,
    configuredPath: ".posthaste",
    commitAllowed: false,
  });
  assert.equal(result.git, "ignored");
  assert.equal(result.exists, false);
  assert.equal(result.problems.length, 1);
  assert.match(result.problems[0] ?? "", /does not exist/u);
});

test("a workspace that Git does not ignore is a problem unless commits are allowed", async () => {
  const cwd = await repository();
  await mkdir(join(cwd, ".posthaste"));
  const blocked = await inspectWorkspace({
    cwd,
    configuredPath: ".posthaste",
    commitAllowed: false,
  });
  assert.equal(blocked.git, "not-ignored");
  assert.match(blocked.problems.join(" "), /\.gitignore/u);

  const allowed = await inspectWorkspace({
    cwd,
    configuredPath: ".posthaste",
    commitAllowed: true,
  });
  assert.deepEqual(allowed.problems, []);
});

test("tracked workspace files are reported with a keep-local fix", async () => {
  const cwd = await repository(".posthaste/\n");
  await mkdir(join(cwd, ".posthaste"));
  await writeFile(join(cwd, ".posthaste", "draft.md"), "draft", "utf8");
  const add = spawnSync("git", ["add", "-f", ".posthaste/draft.md"], { cwd });
  assert.equal(add.status, 0);
  const result = await inspectWorkspace({
    cwd,
    configuredPath: ".posthaste",
    commitAllowed: false,
  });
  assert.equal(result.trackedFiles, 1);
  assert.match(result.problems.join(" "), /git rm -r --cached/u);
});

test("outside a repository the Git state is reported without problems", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "posthaste-no-repo-"));
  await mkdir(join(cwd, ".posthaste"));
  const result = await inspectWorkspace({
    cwd,
    configuredPath: ".posthaste",
    commitAllowed: false,
    runGit: () => ({ status: 128 }),
  });
  assert.equal(result.git, "no-repository");
  assert.deepEqual(result.problems, []);
});
