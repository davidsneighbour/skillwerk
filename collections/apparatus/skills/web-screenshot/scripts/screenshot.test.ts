import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, describe, test } from "node:test";
import {
  applicableDefaults,
  assertOutputDir,
  calculateAspectHeight,
  type ScreenshotDefaults,
} from "./screenshot.ts";
import { bundledSchema, schemaDefaults } from "./skillwerk-config.ts";

describe("calculateAspectHeight", () => {
  test("returns undefined when no aspect ratio is given", () => {
    assert.equal(calculateAspectHeight(1200, undefined), undefined);
  });

  test("computes height from a W:H ratio", () => {
    assert.equal(calculateAspectHeight(1920, "16:9"), 1080);
  });

  test("rounds fractional results", () => {
    assert.equal(calculateAspectHeight(1000, "3:1"), 333);
  });

  test("accepts decimal ratio components", () => {
    assert.equal(calculateAspectHeight(1000, "2.5:1"), 400);
  });

  test("rejects a malformed ratio", () => {
    assert.throws(
      () => calculateAspectHeight(1200, "wide"),
      /Invalid aspect ratio/,
    );
  });

  test("rejects a zero or negative ratio component", () => {
    assert.throws(() => calculateAspectHeight(1200, "0:9"), /greater than 0/);
    assert.throws(() => calculateAspectHeight(1200, "16:0"), /greater than 0/);
  });
});

describe("applicableDefaults", () => {
  const defaults = {
    ...(schemaDefaults(bundledSchema())
      .web_screenshot as unknown as ScreenshotDefaults),
    quality: 80,
  };

  test("keeps configured values without conflicting options", () => {
    assert.deepEqual(
      applicableDefaults(defaults, ["--url", "https://example.com"]),
      defaults,
    );
  });

  test("a size option switches off a configured full-page capture", () => {
    const fullPage = { ...defaults, full_page: true };
    assert.equal(applicableDefaults(fullPage, []).height, undefined);
    const sized = applicableDefaults(fullPage, ["--height=600"]);
    assert.equal(sized.full_page, false);
    assert.equal(
      applicableDefaults(defaults, ["--full-page"]).height,
      undefined,
    );
    assert.equal(
      applicableDefaults(defaults, ["--aspect", "16:9"]).height,
      undefined,
    );
  });

  test("PNG drops the configured quality", () => {
    for (const argv of [["--format=png"], ["--format", "png"]])
      assert.equal(applicableDefaults(defaults, argv).quality, undefined);
    assert.equal(
      applicableDefaults({ ...defaults, format: "png" }, ["--format", "jpg"])
        .quality,
      80,
    );
  });
});

describe("assertOutputDir", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "screenshot-")));
  const site = join(root, "site");
  mkdirSync(join(site, "real"), { recursive: true });
  mkdirSync(join(root, "outside"));
  symlinkSync("../outside", join(site, "link"));
  symlinkSync("real", join(site, "inner"));
  symlinkSync(site, join(root, "alias"));
  after(() => rmSync(root, { recursive: true, force: true }));

  const check = (
    output_dir: string,
    source: "project" | "global" | "default",
    { cwd = site, argv = [] as string[] } = {},
  ) =>
    assertOutputDir(
      {
        collection: "apparatus",
        // The loader returns absolute paths.
        values: { web_screenshot: { output_dir: resolve(cwd, output_dir) } },
        provenance: { "web_screenshot.output_dir": source },
        origins: { "web_screenshot.output_dir": join(cwd, ".apparatus.toml") },
        files: [],
        warnings: [],
      },
      argv,
      cwd,
    );

  test("keeps a local file inside the current folder", () => {
    for (const path of ["shots", "./a/../shots", "..shots", join(site, "x")])
      assert.doesNotThrow(() => check(path, "project"), path);
    for (const path of ["..", "../shots", "a/../../shots", root])
      assert.throws(() => check(path, "project"), /is not allowed/, path);
  });

  test("follows symbolic links before it accepts a folder", () => {
    for (const source of ["project", "default"] as const) {
      for (const path of ["link", "link/new/folder"])
        assert.throws(() => check(path, source), /symbolic link/, source);
      assert.doesNotThrow(() => check("inner/new", source));
      assert.doesNotThrow(() =>
        check("new", source, { cwd: join(root, "alias") }),
      );
    }
  });

  test("lets the command line select a linked folder", () => {
    for (const argv of [
      ["--output-dir", "link"],
      ["--output-dir=link"],
      ["--outputDir=link"],
      ["--output", "link/a.png"],
    ])
      assert.doesNotThrow(() => check("link", "default", { argv }));
    assert.throws(() => check("link", "default", { argv: ["--url", "x"] }));
  });

  test("lets the global file select any folder", () => {
    for (const path of [
      join(root, "outside"),
      "../outside",
      join(site, "link"),
    ])
      assert.doesNotThrow(() => check(path, "global"), path);
  });
});
