import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { explainFailure } from "./credential-check.ts";
import {
  CONTAINER_POLL_DELAYS_MS,
  graphErrorDetail,
  publishThreads,
  type ThreadsDeps,
  validateThreadsImage,
} from "./threads-api.ts";

const TOKEN = "fixture-token-value-123456";

interface Call {
  url: string;
  method: string;
  body: URLSearchParams | undefined;
}

function mockDeps(
  statuses: string[],
  options: { permalink?: boolean; errorMessage?: string } = {},
) {
  const calls: Call[] = [];
  const pauses: number[] = [];
  let poll = 0;
  const request: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = init?.body instanceof URLSearchParams ? init.body : undefined;
    calls.push({ url, method: init?.method ?? "GET", body });
    const json = (value: unknown, status = 200) =>
      new Response(JSON.stringify(value), {
        status,
        headers: { "content-type": "application/json" },
      });
    if (url.endsWith("/threads")) return json({ id: "container-1" });
    if (url.includes("container-1?fields=status")) {
      const status = statuses[Math.min(poll, statuses.length - 1)];
      poll += 1;
      return json({ status, error_message: options.errorMessage });
    }
    if (url.endsWith("/threads_publish")) return json({ id: "post-1" });
    if (url.includes("post-1?fields=permalink"))
      return options.permalink === false
        ? json({ error: { message: "nope" } }, 500)
        : json({ permalink: "https://www.threads.com/@someone/post/AbC123" });
    return json({}, 404);
  };
  const deps: ThreadsDeps = {
    request,
    pause: async (ms) => {
      pauses.push(ms);
    },
    secrets: { THREADS_ACCESS_TOKEN: TOKEN },
  };
  return { deps, calls, pauses };
}

const post = {
  userId: "42",
  accessToken: TOKEN,
  message: "Read this https://example.com/post",
  linkAttachment: "https://example.com/post",
};

test("text post waits for FINISHED, publishes once, and uses the API permalink", async () => {
  const { deps, calls } = mockDeps(["IN_PROGRESS", "IN_PROGRESS", "FINISHED"]);
  const result = await publishThreads(post, deps);
  assert.equal(result.url, "https://www.threads.com/@someone/post/AbC123");
  assert.equal(result.id, "post-1");
  assert.equal(result.mediaType, "TEXT");
  assert.deepEqual(result.warnings, []);
  const create = calls[0]?.body;
  assert.equal(create?.get("media_type"), "TEXT");
  assert.equal(create?.get("link_attachment"), "https://example.com/post");
  assert.equal(create?.get("image_url"), null);
  assert.equal(calls.filter((c) => c.url.includes("fields=status")).length, 3);
  assert.equal(
    calls.filter((c) => c.url.endsWith("threads_publish")).length,
    1,
  );
});

test("image post sends image_url and alt_text, and no link card", async () => {
  const { deps, calls } = mockDeps(["FINISHED"]);
  const result = await publishThreads(
    {
      ...post,
      message: "No link in this text",
      imageUrl: "https://cdn.example/image.jpg",
      imageAlt: "A red rectangle",
    },
    deps,
  );
  const create = calls[0]?.body;
  assert.equal(create?.get("media_type"), "IMAGE");
  assert.equal(create?.get("image_url"), "https://cdn.example/image.jpg");
  assert.equal(create?.get("alt_text"), "A red rectangle");
  assert.equal(create?.get("link_attachment"), null);
  assert.match(result.warnings.join(" "), /cannot have a link card/u);
});

test("a container in ERROR is never published", async () => {
  const { deps, calls } = mockDeps(["IN_PROGRESS", "ERROR"], {
    errorMessage: "UNKNOWN",
  });
  await assert.rejects(
    publishThreads(post, deps),
    /Threads container ERROR \(UNKNOWN\)\. Nothing was published/u,
  );
  assert.equal(
    calls.filter((c) => c.url.endsWith("threads_publish")).length,
    0,
  );
});

test("a container error message is redacted and shortened", async () => {
  const { deps } = mockDeps(["ERROR"], {
    errorMessage: `Bad ${"k".repeat(60)} ${"word ".repeat(100)}`,
  });
  await assert.rejects(publishThreads(post, deps), (error: Error) => {
    assert.match(error.message, /Bad \[redacted\] word/u);
    assert.ok(error.message.length < 300);
    return true;
  });
});

test("a container that never finishes times out without publishing", async () => {
  const { deps, calls, pauses } = mockDeps(["IN_PROGRESS"]);
  await assert.rejects(
    publishThreads(post, deps),
    /not ready after about 5 minutes/u,
  );
  assert.equal(
    calls.filter((c) => c.url.endsWith("threads_publish")).length,
    0,
  );
  assert.deepEqual(pauses, CONTAINER_POLL_DELAYS_MS);
  assert.ok(pauses.reduce((a, b) => a + b, 0) < 300_000);
});

test("a failed permalink lookup keeps the post ID and never builds a URL", async () => {
  const { deps } = mockDeps(["FINISHED"], { permalink: false });
  const result = await publishThreads(post, deps);
  assert.equal(result.url, "unknown");
  assert.equal(result.id, "post-1");
  assert.match(result.warnings.join(" "), /Do not post again/u);
});

test("Graph API errors show code, subcode, and message without the token", () => {
  const detail = graphErrorDetail(
    400,
    JSON.stringify({
      error: {
        code: 100,
        error_subcode: 2207052,
        message: `Invalid parameter for ${TOKEN}`,
      },
    }),
    { THREADS_ACCESS_TOKEN: TOKEN },
  );
  assert.equal(
    detail,
    "HTTP 400, code 100, subcode 2207052, Invalid parameter for [redacted]",
  );
  assert.equal(graphErrorDetail(502, "<html>", {}), "HTTP 502");
  assert.match(
    explainFailure(
      "threads",
      `Error: Threads container creation failed: ${detail}`,
    ),
    /Detail: Threads container creation failed: HTTP 400, code 100/u,
  );
});

test("validateThreadsImage checks URL, alt text, format, and identical bytes", async () => {
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(64, 1),
  ]);
  const dir = await mkdtemp(join(tmpdir(), "threads-image-"));
  const local = join(dir, "approved.png");
  await writeFile(local, png);
  const serve =
    (bytes: Buffer): typeof fetch =>
    async () =>
      new Response(new Uint8Array(bytes));

  await assert.rejects(
    validateThreadsImage(
      { imageUrl: "http://cdn.example/a.png", imageAlt: "x" },
      false,
    ),
    /public HTTPS/u,
  );
  await assert.rejects(
    validateThreadsImage({ imageUrl: "https://cdn.example/a.png" }, false),
    /alt text is required/u,
  );
  await validateThreadsImage(
    { image: local, imageUrl: "https://cdn.example/a.png", imageAlt: "x" },
    false,
    serve(png),
  );
  await assert.rejects(
    validateThreadsImage(
      { image: local, imageUrl: "https://cdn.example/a.png", imageAlt: "x" },
      false,
      serve(Buffer.concat([png, Buffer.from([2])])),
    ),
    /differs from the approved local file/u,
  );
  await assert.rejects(
    validateThreadsImage(
      { imageUrl: "https://cdn.example/a.gif", imageAlt: "x" },
      false,
      serve(Buffer.from("GIF89a-----")),
    ),
    /Public Threads image/u,
  );
});
