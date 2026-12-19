import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { collections, pluginOnlyCollections } from "./collections.ts";

const validator = fileURLToPath(
  new URL("./validate-all-skills.ts", import.meta.url),
);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "skillwerk-validation-"));
  const write = (path: string, content: string) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const collection = (name: string, skills: string[]) => {
    const base = `collections/${name}`;
    mkdirSync(join(root, base, "skills"), { recursive: true });
    write(`${base}/package.json`, JSON.stringify({ name: `@test/${name}` }));
    // A plugin-only collection has its own plugin.json and no skills.sh.json.
    const pluginOnly = (pluginOnlyCollections as readonly string[]).includes(
      name,
    );
    if (pluginOnly)
      write(`${base}/.claude-plugin/plugin.json`, JSON.stringify({ name }));
    else
      write(
        `${base}/skills.sh.json`,
        JSON.stringify({ groupings: [{ skills }] }),
      );
    write(
      `${base}/.claude-plugin/marketplace.json`,
      JSON.stringify({
        plugins: [
          {
            name,
            source: "./",
            ...(pluginOnly ? {} : { strict: false }),
            skills: skills.map((skill) => `./skills/${skill}`),
          },
        ],
      }),
    );
    for (const skill of skills) {
      write(
        `${base}/skills/${skill}/SKILL.md`,
        `---\nname: ${skill}\ndescription: Check an example document.\nmetadata:\n  version: "1.0.0"\n---\n\nCheck the requested document.\n`,
      );
      write(
        `${base}/skills/${skill}/agents/openai.yaml`,
        `interface:\n  display_name: "Example"\n  short_description: "Check an example document for errors"\n  default_prompt: "Use $${skill} to check this document."\n${name === "posthaste" ? "policy:\n  allow_implicit_invocation: false\n" : ""}`,
      );
    }
  };
  for (const name of collections) {
    collection(name, name === "posthaste" ? ["refresh-token"] : []);
  }
  return {
    root,
    collection,
    run: (...args: string[]) =>
      spawnSync(process.execPath, [validator, ...args], {
        cwd: root,
        encoding: "utf8",
      }),
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

test("scoped validation ignores an incomplete unrelated skill", () => {
  const setup = fixture();
  try {
    mkdirSync(join(setup.root, "collections/posthaste/skills/incomplete"));
    const result = setup.run("--collection", "idiolect");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /collections\/idiolect: 0 skill\(s\) valid/);
    assert.doesNotMatch(result.stdout + result.stderr, /posthaste/);
  } finally {
    setup.cleanup();
  }
});

test("full validation rejects cross-collection duplicate names while scoped validation passes", () => {
  const setup = fixture();
  try {
    setup.collection("idiolect", ["example"]);
    const baseline = setup.run();
    assert.equal(baseline.status, 0, baseline.stderr);
    setup.collection("gallimaufry", ["example"]);
    const scoped = setup.run("--collection", "idiolect");
    assert.equal(scoped.status, 0, scoped.stderr);
    const full = setup.run();
    assert.equal(full.status, 1, full.stderr);
    assert.match(full.stderr, /Duplicate skill name example/);
    assert.match(
      full.stderr,
      /collections\/idiolect\/skills\/example\/SKILL.md/,
    );
    assert.match(
      full.stderr,
      /collections\/gallimaufry\/skills\/example\/SKILL.md/,
    );
  } finally {
    setup.cleanup();
  }
});

for (const field of ["id", "type", "title"]) {
  test(`reject legacy skill frontmatter field ${field} without rejecting resource metadata in the body`, () => {
    const setup = fixture();
    try {
      setup.collection("idiolect", ["example"]);
      const path = join(
        setup.root,
        "collections/idiolect/skills/example/SKILL.md",
      );
      const source = readFileSync(path, "utf8");
      writeFileSync(
        path,
        source +
          "\nResource example:\n\n```yaml\nid: RULE001\ntype: rule\ntitle: Resource title\n```\n",
      );
      const baseline = setup.run("--collection", "idiolect");
      assert.equal(baseline.status, 0, baseline.stderr);
      writeFileSync(
        path,
        readFileSync(path, "utf8").replace("---\n", `---\n${field}: legacy\n`),
      );
      const result = setup.run("--collection", "idiolect");
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        new RegExp(`Legacy skill frontmatter field .*${field}`),
      );
    } finally {
      setup.cleanup();
    }
  });
}

test("non-strict marketplace entries are refused when the plugin has plugin.json", () => {
  const setup = fixture();
  try {
    setup.collection("fettle", []);
    const accepted = setup.run("--collection", "fettle");
    assert.equal(accepted.status, 0, accepted.stderr);
    const marketplace = join(
      setup.root,
      "collections/fettle/.claude-plugin/marketplace.json",
    );
    const manifest = JSON.parse(readFileSync(marketplace, "utf8"));
    manifest.plugins[0].strict = false;
    writeFileSync(marketplace, JSON.stringify(manifest));
    const refused = setup.run("--collection", "fettle");
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /must not set `strict` to false/);
  } finally {
    setup.cleanup();
  }
});

test("a plugin-only collection must not offer the skills CLI route", () => {
  const setup = fixture();
  try {
    const accepted = setup.run("--collection", "fettle");
    assert.equal(accepted.status, 0, accepted.stderr);
    writeFileSync(
      join(setup.root, "collections/fettle/skills.sh.json"),
      JSON.stringify({ groupings: [{ skills: [] }] }),
    );
    rmSync(join(setup.root, "collections/fettle/.claude-plugin/plugin.json"));
    const refused = setup.run("--collection", "fettle");
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /must not offer the skills CLI route/);
    assert.match(refused.stderr, /needs its own plugin manifest/);
  } finally {
    setup.cleanup();
  }
});

test("a collection must not have its own package-lock.json", () => {
  const setup = fixture();
  try {
    writeFileSync(
      join(setup.root, "collections/apparatus/package-lock.json"),
      JSON.stringify({ lockfileVersion: 3 }),
    );
    const refused = setup.run("--collection", "apparatus");
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /must not have its own lockfile/);
  } finally {
    setup.cleanup();
  }
});
