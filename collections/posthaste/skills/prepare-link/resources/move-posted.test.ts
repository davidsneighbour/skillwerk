import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { localDate, movePosted } from "./move-posted.ts";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "move-posted.ts");

async function draft(workspace: string, slug: string): Promise<void> {
  const folder = join(workspace, "draft", slug);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, `${slug}.md`), "Text", "utf8");
  await writeFile(join(folder, `${slug}.approval.json`), "{}", "utf8");
}

test("a posted folder keeps all files and gets the date", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "move-posted-"));
  await draft(workspace, "article");
  await draft(workspace, "other-article");
  const options = { workspace, slug: "article", date: "2026-12-24" };
  const to = join(workspace, "posted", "2026-12-24-article");

  const dryRun = await movePosted({ ...options, dryRun: true });
  assert.equal(dryRun.moved, false);
  assert.equal(dryRun.to, to);
  assert.deepEqual(await readdir(workspace), ["draft"]);

  assert.equal((await movePosted(options)).moved, true);
  assert.deepEqual((await readdir(to)).sort(), [
    "article.approval.json",
    "article.md",
  ]);
  assert.deepEqual(await readdir(join(workspace, "draft")), ["other-article"]);

  // A later run for more networks keeps the folder and its first date.
  const again = await movePosted({ ...options, date: "2026-12-30" });
  assert.deepEqual(again, { moved: false, dryRun: false, to });
});

test("a folder is never overwritten and bad input is refused", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "move-posted-"));
  const options = { workspace, slug: "article", date: "2026-12-24" };
  await assert.rejects(movePosted(options), /Draft folder not found/u);
  await draft(workspace, "article");
  await mkdir(join(workspace, "posted", "2026-12-24-article"), {
    recursive: true,
  });
  await assert.rejects(movePosted(options), /already exists/u);
  assert.deepEqual(await readdir(join(workspace, "draft")), ["article"]);
  for (const slug of ["..", "../article", "a/b", ""])
    await assert.rejects(movePosted({ ...options, slug }), /--slug/u);
  for (const date of ["2026-02-30", "24-12-2026", "today"])
    await assert.rejects(movePosted({ ...options, date }), /--date/u);
});

test("the command uses the configured workspace", async () => {
  const root = await mkdtemp(join(tmpdir(), "move-posted-"));
  const cwd = join(root, "project");
  const home = join(root, "home");
  await mkdir(home);
  await draft(join(cwd, "social"), "article");
  await writeFile(
    join(cwd, ".posthaste.toml"),
    'version = 1\n[credentials]\nuse_global = false\n[workspace]\npath = "social"\n',
    "utf8",
  );
  const result = spawnSync(process.execPath, [SCRIPT, "--slug", "article"], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: home },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).moved, true);
  assert.match(
    (await readdir(join(cwd, "social", "posted"))).join(),
    /^\d{4}-\d{2}-\d{2}-article$/u,
  );
});

test("the default date is the local calendar date", () => {
  assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});
