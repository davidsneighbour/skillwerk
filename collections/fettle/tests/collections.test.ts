import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { collectionName, unlistedCollections } from "../scripts/collections.ts";
import { testConfig } from "./helpers.ts";

test("collection names come from the skills directory", () => {
  assert.equal(
    collectionName("/repo/collections/clerkwork/skills"),
    "clerkwork",
  );
  assert.equal(collectionName("/repo/custom-skills"), "custom-skills");
});

test("sibling collections that are not configured are reported", async () => {
  const root = await mkdtemp(join(tmpdir(), "fettle-collections-"));
  try {
    const parent = join(root, "collections");
    for (const name of ["fettle", "alpha", "beta"])
      await mkdir(join(parent, name, "skills"), { recursive: true });
    await mkdir(join(parent, "no-skills"), { recursive: true });
    const config = testConfig({
      collections: [
        join(parent, "alpha", "skills"),
        join(parent, "fettle", "skills"),
      ],
    });
    assert.deepEqual(
      await unlistedCollections(config, join(parent, "fettle")),
      ["beta"],
    );
    assert.deepEqual(
      await unlistedCollections(config, join(root, "elsewhere")),
      [],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("fettle.json configures every Skillwerk collection", async () => {
  const fettleRoot = resolve(import.meta.dirname, "..");
  const file = JSON.parse(
    await readFile(join(fettleRoot, "fettle.json"), "utf8"),
  ) as {
    collections: string[];
  };
  const config = testConfig({
    collections: file.collections.map((entry) => resolve(fettleRoot, entry)),
  });
  assert.deepEqual(await unlistedCollections(config, fettleRoot), []);
});
