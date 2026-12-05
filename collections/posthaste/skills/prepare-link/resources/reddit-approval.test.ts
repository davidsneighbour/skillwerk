import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  approveOwnRedditPost,
  prepareRedditApproval,
  redditAutoApproval,
} from "./reddit-approval.ts";

const input = {
  token: "private-test-token",
  userAgent: "fixture",
  subreddit: "example",
};
const session = { ...input, author: "publisher" };
const post = {
  kind: "t3",
  data: { name: "t3_abc123", author: "publisher", subreddit: "example" },
};
function fixture(responses: unknown[], status = 200) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const transport: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(responses.shift()), { status });
  };
  return { calls, transport };
}

test("approval is opt-in and rejects ambiguous settings", () => {
  assert.equal(redditAutoApproval(undefined), false);
  assert.equal(redditAutoApproval("false"), false);
  assert.equal(redditAutoApproval("true"), true);
  assert.throws(() => redditAutoApproval("yes"));
});

test("preflight verifies account and moderator posts permission", async () => {
  for (const permission of ["posts", "all"]) {
    const f = fixture([
      { name: "publisher" },
      {
        data: {
          children: [{ name: "PUBLISHER", mod_permissions: [permission] }],
        },
      },
    ]);
    assert.deepEqual(await prepareRedditApproval(input, f.transport), session);
    assert.equal(f.calls.length, 2);
    assert.ok(
      f.calls.every(
        (call) =>
          call.init?.method === "GET" &&
          call.init.redirect === "error" &&
          call.init.signal,
      ),
    );
  }
});

test("preflight refuses absent identity, other moderators, and limited permissions", async () => {
  for (const responses of [
    [{}],
    [
      { name: "publisher" },
      {
        data: {
          children: [{ name: "someone_else", mod_permissions: ["all"] }],
        },
      },
    ],
    [
      { name: "publisher" },
      {
        data: { children: [{ name: "publisher", mod_permissions: ["mail"] }] },
      },
    ],
  ]) {
    const f = fixture(responses);
    await assert.rejects(prepareRedditApproval(input, f.transport));
    assert.ok(f.calls.every((call) => call.init?.method === "GET"));
  }
});

test("approval checks the exact new post and only approves that fullname", async () => {
  const f = fixture([{ data: { children: [post] } }, {}]);
  await approveOwnRedditPost(session, "t3_abc123", f.transport);
  assert.deepEqual(
    f.calls.map((call) => call.url),
    [
      "https://oauth.reddit.com/api/info?id=t3_abc123",
      "https://oauth.reddit.com/api/approve",
    ],
  );
  assert.equal(String(f.calls[1]?.init?.body), "id=t3_abc123");
  assert.equal(f.calls[1]?.init?.method, "POST");
});

test("approval refuses other authors, subreddits, IDs, comments, and ambiguous listings", async () => {
  for (const children of [
    [{ ...post, data: { ...post.data, author: "someone_else" } }],
    [{ ...post, data: { ...post.data, subreddit: "another" } }],
    [{ ...post, data: { ...post.data, name: "t3_other" } }],
    [{ ...post, kind: "t1" }],
    [],
    [post, post],
  ]) {
    const f = fixture([{ data: { children } }]);
    await assert.rejects(
      approveOwnRedditPost(session, "t3_abc123", f.transport),
    );
    assert.equal(f.calls.length, 1);
  }
  for (const id of [undefined, "t1_abc", "t3_abc&other=value", ""]) {
    const f = fixture([]);
    await assert.rejects(approveOwnRedditPost(session, id, f.transport));
    assert.equal(f.calls.length, 0);
  }
});

test("HTTP and API failures stop without retry or response-body disclosure", async () => {
  const f = fixture([{ secret: input.token }], 403);
  await assert.rejects(
    approveOwnRedditPost(session, "t3_abc123", f.transport),
    (error: Error) =>
      !error.message.includes(input.token) && error.message.includes("403"),
  );
  assert.equal(f.calls.length, 1);
  const api = fixture([
    { data: { children: [post] } },
    { json: { errors: [["DENIED", input.token]] } },
  ]);
  await assert.rejects(
    approveOwnRedditPost(session, "t3_abc123", api.transport),
    (error: Error) => !error.message.includes(input.token),
  );
  assert.equal(api.calls.length, 2);
});

test("publisher records submission when approval or follow-up commenting fails", () => {
  const directory = mkdtempSync(join(tmpdir(), "reddit-publisher-test-"));
  writeFileSync(
    join(directory, ".posthaste.toml"),
    "[credentials]\nuse_global = false\n",
  );
  try {
    const responses = [
      { name: "publisher" },
      { data: { children: [{ name: "publisher", mod_permissions: ["all"] }] } },
      {
        json: {
          data: {
            name: "t3_abc123",
            url: "https://www.reddit.com/r/example/comments/abc123/",
          },
        },
      },
      { data: { children: [post] } },
    ];
    const mock = `const responses = ${JSON.stringify(responses)}; globalThis.fetch = async (url) => { if (String(url).endsWith('/api/approve') || String(url).endsWith('/api/comment')) return new Response('{}', {status:403}); if (!responses.length) throw new Error('Unexpected request'); return new Response(JSON.stringify(responses.shift())); };`;
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        `data:text/javascript,${encodeURIComponent(mock)}`,
        new URL("./post-reddit.ts", import.meta.url).pathname,
        "--message",
        "Approved draft",
        "--source-url",
        "https://example.com/article",
      ],
      {
        cwd: directory,
        encoding: "utf8",
        env: {
          HOME: directory,
          PATH: process.env.PATH ?? "",
          REDDIT_ACCESS_TOKEN: input.token,
          REDDIT_SUBREDDIT: input.subreddit,
          REDDIT_USER_AGENT: input.userAgent,
          REDDIT_AUTO_APPROVE: "true",
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(
      output.url,
      "https://www.reddit.com/r/example/comments/abc123/",
    );
    assert.equal(output.approval, "failed");
    assert.match(output.approvalError, /do not resubmit/iu);
    assert.match(output.commentError, /do not resubmit/iu);
    assert.ok(!result.stdout.includes(input.token));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
