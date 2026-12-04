import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { IMAGE_RULES, type ImageRule } from "./image-rules.ts";
import { buildVariant, loadSharp } from "./prepare-image.ts";

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  "prepare-image.ts",
);
const sharp = await loadSharp();
const rule = (network: string): ImageRule => {
  const value = IMAGE_RULES[network];
  if (!value) throw new Error(`missing rule ${network}`);
  return value;
};
const options = {
  fit: "crop" as const,
  position: "centre" as const,
  padColour: "#ffffff",
};

async function solid(
  width: number,
  height: number,
  format: "jpeg" | "png",
  alpha = false,
): Promise<Buffer> {
  const image = sharp({
    create: {
      width,
      height,
      channels: alpha ? 4 : 3,
      background: alpha
        ? { r: 200, g: 30, b: 30, alpha: 0.5 }
        : { r: 200, g: 30, b: 30 },
    },
  });
  return format === "jpeg" ? image.jpeg().toBuffer() : image.png().toBuffer();
}

test("crop makes an Instagram JPEG inside the aspect range", async () => {
  const source = await solid(1774, 887, "jpeg");
  const result = await buildVariant(sharp, source, rule("instagram"), options);
  assert.equal(result.format, "jpeg");
  assert.equal(result.width, 1694);
  assert.equal(result.height, 887);
  const meta = await sharp(result.bytes).metadata();
  assert.equal(meta.width, 1694);
  assert.match(result.operations.join(" "), /crop 1694x887/u);
});

test("pad keeps the whole image and adds borders", async () => {
  const source = await solid(1774, 887, "jpeg");
  const result = await buildVariant(sharp, source, rule("instagram"), {
    ...options,
    fit: "pad",
  });
  assert.equal(result.width, 1774);
  assert.equal(result.height, 929);
  assert.match(result.operations.join(" "), /pad top 21, bottom 21/u);
});

test("transparent PNG becomes a flattened JPEG for Instagram", async () => {
  const source = await solid(1000, 1000, "png", true);
  const result = await buildVariant(sharp, source, rule("instagram"), options);
  assert.equal(result.format, "jpeg");
  assert.match(result.operations.join(" "), /flatten transparency/u);
  assert.equal(result.lossy, true);
});

test("a PNG that only needs a new aspect ratio stays PNG where allowed", async () => {
  const source = await solid(400, 4500, "png");
  const result = await buildVariant(sharp, source, rule("threads"), options);
  assert.equal(result.format, "png");
  assert.equal(result.lossy, false);
  assert.equal(result.height, 4000);
});

test("a large noisy image is brought under the Bluesky byte limit", async () => {
  const width = 1600;
  const height = 1200;
  const noise = await sharp(randomBytes(width * height * 3), {
    raw: { width, height, channels: 3 },
  })
    .png()
    .toBuffer();
  assert.ok(noise.length > 2_000_000);
  const result = await buildVariant(sharp, noise, rule("bluesky"), options);
  assert.ok(result.bytes.length <= 2_000_000);
  assert.equal(result.format, "jpeg");
});

test("CLI writes versions, a manifest, and approves only unchanged files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "prepare-image-"));
  const input = join(dir, "source.jpg");
  await writeFile(input, await solid(1774, 887, "jpeg"));
  const run = (args: string[]) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: dir,
      encoding: "utf8",
    });

  const check = run(["--input", input, "--to", "instagram,mastodon"]);
  assert.equal(check.status, 0, check.stderr);
  const report = JSON.parse(check.stdout);
  assert.equal(report.checks[0].issues.length, 1);
  assert.equal(report.checks[1].issues.length, 0);

  const write = run([
    "--input",
    input,
    "--to",
    "instagram,mastodon",
    "--write",
    "--out-dir",
    dir,
    "--slug",
    "post",
    "--alt",
    "A red rectangle",
  ]);
  assert.equal(write.status, 0, write.stderr);
  const manifestPath = join(dir, "post.images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.deepEqual(manifest.sourceFits, ["mastodon"]);
  assert.equal(manifest.variants.length, 1);
  assert.equal(manifest.variants[0].path, "post.instagram.jpg");
  assert.equal(manifest.variants[0].approved, false);
  assert.equal(manifest.alt, "A red rectangle");

  const approved = run([
    "--approve",
    "--manifest",
    manifestPath,
    "--to",
    "instagram",
  ]);
  assert.equal(approved.status, 0, approved.stderr);
  const after = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.equal(after.variants[0].approved, true);

  await writeFile(join(dir, "post.instagram.jpg"), "changed");
  const refused = run([
    "--approve",
    "--manifest",
    manifestPath,
    "--to",
    "instagram",
  ]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /changed after it was written/u);
});
