import assert from "node:assert/strict";
import test from "node:test";
import {
  detectFormat,
  IMAGE_RULES,
  imageIssues,
  planAspectFit,
} from "./image-rules.ts";

const instagram = IMAGE_RULES.instagram;
if (!instagram) throw new Error("missing instagram rule");

test("detectFormat reads magic bytes", () => {
  assert.equal(detectFormat(Buffer.from([0xff, 0xd8, 0xff])), "jpeg");
  assert.equal(
    detectFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    "png",
  );
  assert.equal(detectFormat(Buffer.from("GIF89a")), "gif");
  assert.equal(detectFormat(Buffer.from("RIFF0000WEBP")), "webp");
  assert.equal(detectFormat(Buffer.from("hello")), "other");
});

test("imageIssues reports format, bytes, aspect ratio, and pixels", () => {
  assert.deepEqual(
    imageIssues(
      { format: "jpeg", bytes: 1000, width: 1080, height: 1080 },
      instagram,
    ),
    [],
  );
  const issues = imageIssues(
    { format: "png", bytes: 9_000_000, width: 1774, height: 887 },
    instagram,
  );
  assert.equal(issues.length, 3);
  assert.match(issues.join(" "), /JPEG/u);
  assert.match(issues.join(" "), /at most 1\.91/u);

  const linkedin = IMAGE_RULES.linkedin;
  if (!linkedin) throw new Error("missing linkedin rule");
  assert.match(
    imageIssues(
      { format: "jpeg", bytes: 1, width: 7000, height: 6000 },
      linkedin,
    ).join(" "),
    /fewer than 36152320 pixels/u,
  );
});

test("Bluesky uses the verified 2,000,000-byte blob limit", () => {
  const bluesky = IMAGE_RULES.bluesky;
  if (!bluesky) throw new Error("missing bluesky rule");
  assert.equal(bluesky.maxBytes, 2_000_000);
  assert.equal(
    imageIssues({ format: "jpeg", bytes: 2_000_001 }, bluesky).length,
    1,
  );
});

test("crop keeps the largest box with the nearest allowed ratio", () => {
  const wide = planAspectFit(1774, 887, instagram, "crop");
  assert.deepEqual(wide, {
    crop: { left: 40, top: 0, width: 1694, height: 887 },
    width: 1694,
    height: 887,
  });
  assert.ok(1694 / 887 <= 1.91);

  const tall = planAspectFit(1000, 2000, instagram, "crop", "top");
  assert.deepEqual(tall?.crop, { left: 0, top: 0, width: 1000, height: 1250 });
  assert.ok(1000 / 1250 >= 0.8);
});

test("pad adds the fewest border pixels and keeps every source pixel", () => {
  const wide = planAspectFit(1774, 887, instagram, "pad");
  assert.deepEqual(wide, {
    pad: { top: 21, bottom: 21, left: 0, right: 0 },
    width: 1774,
    height: 929,
  });
  assert.ok(1774 / 929 <= 1.91);

  const tall = planAspectFit(1000, 2000, instagram, "pad");
  assert.equal(tall?.width, 1600);
  assert.equal(tall?.height, 2000);
});

test("an image inside the range needs no plan", () => {
  assert.equal(planAspectFit(1080, 1350, instagram, "crop"), undefined);
  assert.equal(planAspectFit(1910, 1000, instagram, "pad"), undefined);
});
