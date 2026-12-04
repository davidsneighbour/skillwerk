import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  checkMetaAccount,
  metaJson,
  publicImageUrl,
  publishMeta,
  validateInstagramImage,
  validateInstagramJpeg,
} from "./meta-api.ts";

const credentials = {
  access_token: "fixture-token-never-log",
  page_id: "123",
  user_id: "456",
};
function jpeg(width = 1200, height = 900): Buffer {
  const b = Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 0, 0, 0, 3, 1, 0x11, 0, 2, 0x11, 0, 3,
    0x11, 0, 0xff, 0xd9,
  ]);
  b.writeUInt16BE(height, 7);
  b.writeUInt16BE(width, 9);
  return b;
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
function mock(
  steps: ((url: string, init: RequestInit) => Response | Promise<Response>)[],
): typeof fetch {
  return async (url, init = {}) => {
    const step = steps.shift();
    assert.ok(step, `Unexpected request: ${String(url)}`);
    assert.ok(init.signal);
    assert.equal(init.redirect, "error");
    return step(String(url), init);
  };
}
const page = () =>
  json({
    id: "123",
    name: "Fixture Page",
    instagram_business_account: { id: "456" },
  });
const account = () => json({ id: "456", username: "fixture" });
// Fields of the IG User node with Facebook Login, as listed in Meta's
// IG User reference (checked 2026-12-04). account_type is not one of them.
const IG_USER_FIELDS = new Set([
  "alt_text",
  "biography",
  "followers_count",
  "follows_count",
  "has_profile_pic",
  "id",
  "is_published",
  "legacy_instagram_user_id",
  "media_count",
  "name",
  "profile_picture_url",
  "username",
  "website",
]);

test("Instagram rejects non-JPEG, oversize, and unsupported ratios without cropping", () => {
  assert.deepEqual(validateInstagramJpeg(jpeg()), { width: 1200, height: 900 });
  assert.throws(() => validateInstagramJpeg(jpeg(1774, 887)), /aspect ratio/);
  assert.throws(
    () => validateInstagramJpeg(Buffer.from("not an image")),
    /require JPEG/,
  );
  assert.throws(() => validateInstagramJpeg(Buffer.alloc(8_000_001)), /8 MB/);
});
test("Meta images require public HTTPS URLs without credentials", () => {
  for (const value of [
    "http://cdn.example/image.jpg",
    "https://localhost/a",
    "https://127.0.0.1/a",
    "https://[::1]/a",
    "https://user:secret@cdn.example/a",
  ]) {
    assert.throws(() => publicImageUrl(value));
  }
  assert.equal(
    publicImageUrl("https://cdn.example/image.jpg"),
    "https://cdn.example/image.jpg",
  );
});
test("Page identity and Instagram linkage checks block mismatched accounts", async () => {
  await assert.rejects(
    checkMetaAccount(
      "facebook",
      credentials,
      mock([() => json({ id: "999" })]),
    ),
    /different Facebook Page/,
  );
  await assert.rejects(
    checkMetaAccount(
      "instagram",
      credentials,
      mock([
        () => json({ id: "123", instagram_business_account: { id: "999" } }),
      ]),
    ),
    /not linked/,
  );
});
test("the Instagram check requests only documented IG User fields", async () => {
  const requested: string[] = [];
  const result = await checkMetaAccount(
    "instagram",
    credentials,
    mock([
      page,
      (url) => {
        requested.push(url);
        return account();
      },
    ]),
  );
  assert.equal(result.username, "fixture");
  const fields = new URL(requested[0] ?? "").searchParams.get("fields") ?? "";
  for (const field of fields.split(",")) {
    assert.ok(IG_USER_FIELDS.has(field), `undocumented IG User field ${field}`);
  }
});
test("Meta API errors omit token values and response descriptions", async () => {
  const request = mock([
    () =>
      json({ error: { code: 190, message: credentials.access_token } }, 401),
  ]);
  await assert.rejects(
    metaJson("me", credentials, {}, request),
    (error: Error) => {
      assert.match(error.message, /code 190/);
      assert.doesNotMatch(error.message, /fixture-token/);
      return true;
    },
  );
});
test("Facebook publishes text and link and keeps a stable result if permalink lookup fails", async () => {
  let publishes = 0;
  const request = mock([
    page,
    (url, init) => {
      assert.match(url, /\/123\/feed$/);
      assert.equal(init.method, "POST");
      const b = init.body as URLSearchParams;
      assert.equal(b.get("message"), "Approved text");
      assert.equal(b.get("link"), "https://example.com/article");
      publishes++;
      return json({ id: "123_789" });
    },
    () => json({ error: { code: 100 } }, 400),
  ]);
  const result = await publishMeta(
    "facebook",
    credentials,
    "Approved text",
    {},
    "https://example.com/article",
    request,
  );
  assert.equal(result.url, "https://www.facebook.com/123_789");
  assert.equal(publishes, 1);
});
test("Facebook local photo uses multipart, approved bytes, caption, and alt text", async () => {
  const dir = await mkdtemp(join(tmpdir(), "meta-photo-"));
  const file = join(dir, "image.jpg");
  await writeFile(file, jpeg());
  try {
    const request = mock([
      page,
      async (url, init) => {
        assert.match(url, /\/photos$/);
        const b = init.body as FormData;
        assert.equal(b.get("caption"), "Approved caption");
        assert.equal(b.get("alt_text_custom"), "Approved alt");
        assert.equal(b.get("published"), "true");
        assert.deepEqual(
          Buffer.from(await (b.get("source") as Blob).arrayBuffer()),
          jpeg(),
        );
        return json({ id: "789", post_id: "123_789" });
      },
      () => json({ permalink_url: "https://www.facebook.com/123/posts/789" }),
    ]);
    const result = await publishMeta(
      "facebook",
      credentials,
      "Approved caption",
      { image: file, imageAlt: "Approved alt" },
      undefined,
      request,
    );
    assert.equal(result.url, "https://www.facebook.com/123/posts/789");
  } finally {
    await rm(dir, { recursive: true });
  }
});
test("Instagram checks image, processes container, publishes once, and reads permalink", async () => {
  let publishes = 0;
  const request = mock([
    page,
    account,
    () => new Response(new Uint8Array(jpeg())),
    (url, init) => {
      assert.match(url, /\/456\/media$/);
      const body = init.body as URLSearchParams;
      assert.equal(body.get("caption"), "Approved caption");
      assert.equal(body.get("alt_text"), "Approved alt");
      return json({ id: "777" });
    },
    () => json({ status_code: "FINISHED" }),
    (url, init) => {
      assert.match(url, /\/456\/media_publish$/);
      assert.equal((init.body as URLSearchParams).get("creation_id"), "777");
      publishes++;
      return json({ id: "888" });
    },
    (url) => {
      assert.match(url, /fields=permalink$/);
      return json({ permalink: "https://www.instagram.com/p/example/" });
    },
  ]);
  const result = await publishMeta(
    "instagram",
    credentials,
    "Approved caption",
    { imageUrl: "https://cdn.example/image.jpg", imageAlt: "Approved alt" },
    undefined,
    request,
  );
  assert.equal(result.url, "https://www.instagram.com/p/example/");
  assert.equal(publishes, 1);
});
test("Instagram processing failure never calls media_publish", async () => {
  const request = mock([
    page,
    account,
    () => new Response(new Uint8Array(jpeg())),
    () => json({ id: "777" }),
    () => json({ status_code: "ERROR" }),
  ]);
  await assert.rejects(
    publishMeta(
      "instagram",
      credentials,
      "Text",
      { imageUrl: "https://cdn.example/a.jpg", imageAlt: "Alt" },
      undefined,
      request,
    ),
    /failed processing/,
  );
});
test("Publish errors are not automatically retried", async () => {
  let publishes = 0;
  const request = mock([
    page,
    () => {
      publishes++;
      throw new Error("Network timeout");
    },
  ]);
  await assert.rejects(
    publishMeta("facebook", credentials, "Text", {}, undefined, request),
    /Network timeout/,
  );
  assert.equal(publishes, 1);
});
test("Instagram dry validation makes no requests; approved reference must match before upload", async () => {
  const dir = await mkdtemp(join(tmpdir(), "meta-reference-"));
  const file = join(dir, "image.jpg");
  await writeFile(file, jpeg());
  try {
    const image = {
      image: file,
      imageUrl: "https://cdn.example/a.jpg",
      imageAlt: "Alt",
    };
    await validateInstagramImage(image, true, async () => {
      throw Error("Dry run made a request");
    });
    await assert.rejects(
      validateInstagramImage(
        image,
        false,
        mock([() => new Response(new Uint8Array(jpeg(1000, 1000)))]),
      ),
      /differs from the approved local file/,
    );
  } finally {
    await rm(dir, { recursive: true });
  }
});
