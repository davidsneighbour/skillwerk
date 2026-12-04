import assert from "node:assert/strict";
import test from "node:test";
import { extractMetaTags, selectPageImage } from "./fetch-link-metadata.ts";

const BASE = "https://example.com/blog/post/";

test("og:image wins and keeps its own alt text", () => {
  const metas = extractMetaTags(`
    <meta name="twitter:image" content="https://example.com/twitter.jpg">
    <meta property="og:image" content="https://example.com/og.jpg">
    <meta property="og:image:alt" content="Title card of the post">`);
  assert.deepEqual(selectPageImage(metas, BASE), {
    url: "https://example.com/og.jpg",
    alt: "Title card of the post",
    source: "og:image",
  });
});

test("twitter:image is the fallback and relative URLs are resolved", () => {
  const metas = extractMetaTags(
    `<meta name="twitter:image" content="../cover.png">`,
  );
  const image = selectPageImage(metas, BASE);
  assert.equal(image.url, "https://example.com/blog/cover.png");
  assert.equal(image.source, "twitter:image");
  assert.equal(image.alt, undefined);
});

test("non-http image values are skipped", () => {
  const metas = extractMetaTags(`
    <meta property="og:image" content="data:image/png;base64,AAAA">
    <meta name="twitter:image" content="https://example.com/ok.jpg">`);
  assert.equal(selectPageImage(metas, BASE).url, "https://example.com/ok.jpg");
});

test("a page without image tags returns nothing", () => {
  assert.deepEqual(
    selectPageImage(extractMetaTags("<title>x</title>"), BASE),
    {},
  );
});
