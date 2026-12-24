import assert from "node:assert/strict";
import test from "node:test";
import type { RelayConnect } from "./credential-check.ts";
import { extractPostUrl } from "./post-crosspost.ts";
import type { NetworkPostRecord, PostedRecord } from "./posted-log.ts";
import {
  latestPosts,
  type VerifyContext,
  verificationRecord,
  verifyPost,
} from "./verify-posts.ts";

// cspell:ignore EOSE bech polymod unshimmed

const ARTICLE = "https://example.com/article";
const SECRET = "fixture-secret-value-do-not-print";

type Route = [RegExp, number, unknown];

/** A fetch stub: the first route whose pattern matches the URL answers. */
function fakeFetch(routes: Route[], seen: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    const route = routes.find(([pattern]) => pattern.test(url));
    if (!route) return new Response("{}", { status: 500 });
    return new Response(JSON.stringify(route[2]), { status: route[1] });
  }) as typeof fetch;
}

function context(
  record: Partial<NetworkPostRecord>,
  credentials: Record<string, string>,
  routes: Route[],
  extra: Partial<VerifyContext> = {},
): VerifyContext {
  return {
    record: { url: "unknown", postedAt: "2026-12-04T00:00:00Z", ...record },
    articleUrls: [ARTICLE],
    credentials,
    request: fakeFetch(routes),
    ...extra,
  };
}

test("Mastodon: the right account, link, and alt text give verified", async () => {
  const result = await verifyPost(
    "mastodon",
    context(
      { url: "https://mas.to/@me/111", id: "111" },
      { host: "mas.to", access_token: SECRET },
      [
        [/verify_credentials/u, 200, { id: "7" }],
        [
          /statuses\/111/u,
          200,
          {
            url: "https://mas.to/@me/111",
            account: { id: "7" },
            content: `<p>New post <a href="${ARTICLE}/">link</a></p>`,
            media_attachments: [{ type: "image", description: "A chart" }],
          },
        ],
      ],
    ),
  );
  assert.equal(result.status, "verified");
  assert.equal(result.account, true);
  assert.equal(result.link, true);
  assert.equal(result.images, 1);
  assert.equal(result.imagesWithoutAlt, 0);
  assert.ok(!JSON.stringify(result).includes(SECRET));
});

test("Mastodon: another account or missing alt text is ambiguous", async () => {
  const result = await verifyPost(
    "mastodon",
    context(
      { url: "https://mas.to/@me/111" },
      { host: "mas.to", access_token: SECRET },
      [
        [/verify_credentials/u, 200, { id: "7" }],
        [
          /statuses\/111/u,
          200,
          {
            account: { id: "8" },
            content: "no link",
            media_attachments: [{ type: "image", description: "" }],
          },
        ],
      ],
    ),
  );
  assert.equal(result.status, "ambiguous");
  assert.match(result.reasons.join(" "), /another account/u);
  assert.match(result.reasons.join(" "), /article link is not/u);
  assert.match(result.reasons.join(" "), /1 image\(s\) have no alt text/u);
});

test("a deleted post is ambiguous and a failed read is unverified", async () => {
  const gone = await verifyPost(
    "mastodon",
    context({ url: "https://mas.to/@me/111" }, { host: "mas.to" }, [
      [/statuses/u, 404, {}],
    ]),
  );
  assert.equal(gone.status, "ambiguous");
  assert.match(gone.reasons[0] ?? "", /not found/u);

  const failed = await verifyPost(
    "mastodon",
    context({ url: "https://mas.to/@me/111" }, { host: "mas.to" }, [
      [/statuses/u, 502, {}],
    ]),
  );
  assert.equal(failed.status, "unverified");
  assert.match(failed.reasons[0] ?? "", /HTTP 502/u);

  const expired = await verifyPost(
    "threads",
    context({ url: "https://www.threads.com/@me/post/X", id: "55" }, {}, [
      [/graph\.threads\.net/u, 400, { error: { code: 190, message: "x" } }],
    ]),
  );
  assert.equal(expired.status, "unverified");
  assert.match(expired.reasons[0] ?? "", /expired or revoked \(HTTP 400\)/u);
});

test("Bluesky resolves the handle and reads the post by DID", async () => {
  const seen: string[] = [];
  const result = await verifyPost("bluesky", {
    record: {
      url: "https://bsky.app/profile/me.example/post/3abc",
      postedAt: "",
    },
    articleUrls: [ARTICLE],
    credentials: { identifier: "me.example" },
    request: fakeFetch(
      [
        [/resolveHandle/u, 200, { did: "did:plc:me" }],
        [
          /getPosts/u,
          200,
          {
            posts: [
              {
                author: { did: "did:plc:me" },
                record: {
                  text: "Read it",
                  facets: [{ features: [{ uri: ARTICLE }] }],
                },
                embed: { images: [{ alt: "A photo" }] },
              },
            ],
          },
        ],
      ],
      seen,
    ),
  });
  assert.equal(result.status, "verified");
  assert.ok(
    seen.some((url) =>
      url.includes(
        encodeURIComponent("at://did:plc:me/app.bsky.feed.post/3abc"),
      ),
    ),
  );
});

test("Threads, Tumblr, Facebook, and Instagram readers check owner and alt text", async () => {
  const threads = await verifyPost(
    "threads",
    context(
      { url: "https://www.threads.com/@me/post/X", id: "55" },
      { access_token: SECRET, user_id: "9" },
      [
        [
          /graph\.threads\.net\/v1\.0\/55/u,
          200,
          {
            owner: { id: "9" },
            media_type: "IMAGE",
            alt_text: "",
            text: "x",
            link_attachment_url: null,
            permalink: "https://www.threads.com/@me/post/X",
          },
        ],
      ],
    ),
  );
  assert.equal(threads.status, "ambiguous");
  assert.equal(threads.imagesWithoutAlt, 1);
  assert.equal(threads.link, false);

  const tumblr = await verifyPost(
    "tumblr",
    context(
      { url: "https://me.tumblr.com/post/77", id: "77" },
      { access_token: SECRET, blog_identifier: "me.tumblr.com" },
      [
        [
          /\/v2\/blog\/me\.tumblr\.com\/posts\/77/u,
          200,
          {
            response: {
              content: [
                { type: "image", alt_text: "A chart" },
                { type: "text", text: `See ${ARTICLE}` },
              ],
            },
          },
        ],
      ],
    ),
  );
  assert.equal(tumblr.status, "verified");

  const facebook = await verifyPost(
    "facebook",
    context(
      { url: "https://www.facebook.com/1/posts/2", id: "1_2" },
      { access_token: SECRET, page_id: "1", api_version: "" },
      [
        [
          /1_2\/attachments/u,
          200,
          { data: [{ media_type: "link", unshimmed_url: ARTICLE }] },
        ],
        [
          /1_2\?fields/u,
          200,
          { from: { id: "1" }, message: "New", permalink_url: "https://fb/p" },
        ],
      ],
    ),
  );
  assert.equal(facebook.status, "verified");
  assert.equal(facebook.publicUrl, "https://fb/p");

  const instagram = await verifyPost(
    "instagram",
    context(
      { url: "https://www.instagram.com/p/A/", id: "88" },
      { access_token: SECRET, user_id: "5", api_version: "" },
      [
        [
          /\/88\?fields/u,
          200,
          { owner: { id: "5" }, media_type: "IMAGE", alt_text: "A chart" },
        ],
      ],
    ),
  );
  assert.equal(instagram.status, "verified");
  assert.equal(instagram.link, undefined);
});

test("Graph API code 100 subcode 33 means the post is gone", async () => {
  const result = await verifyPost(
    "facebook",
    context({ url: "https://fb/p", id: "1_2" }, { access_token: SECRET }, [
      [
        /1_2/u,
        400,
        { error: { code: 100, error_subcode: 33, message: "gone" } },
      ],
    ]),
  );
  assert.equal(result.status, "ambiguous");
  assert.match(result.reasons[0] ?? "", /not found/u);
});

test("Reddit refreshes the token and explains a missing read scope", async () => {
  const credentials = {
    client_id: "id",
    client_secret: SECRET,
    refresh_token: SECRET,
    user_agent: "test",
    subreddit: "mine",
  };
  const ok = await verifyPost(
    "reddit",
    context(
      { url: "https://www.reddit.com/r/mine/comments/abc/x/" },
      credentials,
      [
        [
          /access_token/u,
          200,
          { access_token: "t", scope: "identity submit read" },
        ],
        [/api\/v1\/me/u, 200, { name: "Me" }],
        [
          /api\/info\?id=t3_abc/u,
          200,
          {
            data: {
              children: [
                {
                  data: {
                    author: "me",
                    subreddit: "Mine",
                    url: ARTICLE,
                    permalink: "/r/mine/comments/abc/x/",
                  },
                },
              ],
            },
          },
        ],
      ],
    ),
  );
  assert.equal(ok.status, "verified");
  assert.equal(ok.publicUrl, "https://www.reddit.com/r/mine/comments/abc/x/");

  const noScope = await verifyPost(
    "reddit",
    context(
      { url: "https://www.reddit.com/r/mine/comments/abc/x/" },
      credentials,
      [[/access_token/u, 200, { access_token: "t", scope: "identity submit" }]],
    ),
  );
  assert.equal(noScope.status, "unverified");
  assert.match(noScope.reasons[0] ?? "", /--scope "identity submit read"/u);

  const forbidden = await verifyPost(
    "reddit",
    context(
      { url: "https://www.reddit.com/r/mine/comments/abc/x/" },
      credentials,
      [
        [/access_token/u, 200, { access_token: "t" }],
        [/api\/info/u, 403, {}],
      ],
    ),
  );
  assert.equal(forbidden.status, "unverified");
  assert.match(forbidden.reasons[0] ?? "", /HTTP 403/u);
  assert.ok(!JSON.stringify([ok, noScope, forbidden]).includes(SECRET));
});

// Minimal bech32 encoder for the test, so that no fixture note ID is needed.
function bech32(prefix: string, bytes: Uint8Array): string {
  const charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"; // cspell:disable-line
  const generator = [
    0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3,
  ];
  const polymod = (values: number[]) => {
    let checksum = 1;
    for (const value of values) {
      const top = checksum >>> 25;
      checksum = ((checksum & 0x1ffffff) << 5) ^ value;
      for (let bit = 0; bit < 5; bit += 1)
        if ((top >>> bit) & 1) checksum ^= generator[bit] ?? 0;
    }
    return checksum;
  };
  const data: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const byte of bytes) {
    accumulator = (accumulator << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      data.push((accumulator >> bits) & 31);
    }
  }
  if (bits > 0) data.push((accumulator << (5 - bits)) & 31);
  const expanded = [
    ...[...prefix].map((char) => char.charCodeAt(0) >> 5),
    0,
    ...[...prefix].map((char) => char.charCodeAt(0) & 31),
  ];
  const mod = polymod([...expanded, ...data, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum = [0, 1, 2, 3, 4, 5].map((i) => (mod >> (5 * (5 - i))) & 31);
  return `${prefix}1${[...data, ...checksum].map((v) => charset[v]).join("")}`;
}

test("Nostr finds the event on a relay and checks the author key", async () => {
  const id = "ab".repeat(32);
  const note = bech32("note", Buffer.from(id, "hex"));
  // Private key 1: its public key is the x coordinate of the generator point.
  const privateKey = `${"0".repeat(63)}1`;
  const pubkey =
    "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798";
  const sockets: string[] = [];
  const connect: RelayConnect = (url) => {
    sockets.push(url);
    const socket = {
      onopen: undefined as undefined | (() => void),
      onmessage: undefined as undefined | ((message: { data: string }) => void),
      onerror: undefined as undefined | (() => void),
      send(raw: string) {
        const [, subscription, filter] = JSON.parse(raw);
        const reply = (data: unknown[]) =>
          setTimeout(() => socket.onmessage?.({ data: JSON.stringify(data) }));
        if (url.includes("has") && filter.ids[0] === id)
          reply([
            "EVENT",
            subscription,
            { id, pubkey, content: `New post ${ARTICLE}` },
          ]);
        else reply(["EOSE", subscription]);
      },
      close() {},
    };
    setTimeout(() => socket.onopen?.());
    return socket as unknown as WebSocket;
  };
  const result = await verifyPost("nostr", {
    record: { url: `nostr:${note}`, postedAt: "" },
    articleUrls: [ARTICLE],
    credentials: {
      private_key: privateKey,
      relays: "wss://has.example,wss://empty.example",
    },
    request: fakeFetch([]),
    connect,
  });
  assert.equal(result.status, "verified");
  assert.equal(result.account, true);
  assert.match(result.reasons.join(" "), /found on 1 of 2 relays/u);
  assert.equal(sockets.length, 2);
});

test("networks without read-back and unknown URLs are submitted", async () => {
  for (const network of ["linkedin", "x", "patreon"]) {
    const result = await verifyPost(
      network,
      context({ url: "https://example.org/post/1" }, {}, []),
    );
    assert.equal(result.status, "submitted");
  }
  const unknown = await verifyPost(
    "nostr",
    context({ url: "unknown" }, {}, []),
  );
  assert.equal(unknown.status, "submitted");
});

test("latestPosts takes the newest record per network, including old Mastodon records", () => {
  const records: PostedRecord[] = [
    { url: `${ARTICLE}/`, mastodonUrl: "https://mas.to/@me/1", postedAt: "a" },
    {
      url: "https://other.example/",
      networks: { bluesky: { url: "https://bsky.app/x", postedAt: "b" } },
    },
    {
      url: ARTICLE,
      networks: {
        x: { url: "https://x.com/me/status/1", postedAt: "c", manual: true },
      },
    },
    {
      url: "https://source.example/",
      canonicalUrl: ARTICLE,
      networks: { x: { url: "https://x.com/me/status/2", postedAt: "d" } },
    },
    { url: ARTICLE, verifiedAt: "e", verification: {} },
  ];
  const posts = latestPosts(records, [ARTICLE]);
  assert.deepEqual(
    posts.map(({ network, record }) => [network, record.url]),
    [
      ["mastodon", "https://mas.to/@me/1"],
      ["x", "https://x.com/me/status/2"],
    ],
  );
  assert.deepEqual(
    latestPosts(records, [ARTICLE], ["x"]).map(({ network }) => network),
    ["x"],
  );
});

test("verificationRecord has no networks key", () => {
  const record = verificationRecord(
    ARTICLE,
    undefined,
    [
      {
        network: "x",
        status: "submitted",
        postUrl: "https://x.com/me/status/1",
        reasons: ["Recorded by hand"],
      },
    ],
    "2026-12-04T00:00:00Z",
  );
  assert.equal(record.networks, undefined);
  assert.deepEqual(record.verification?.x, {
    status: "submitted",
    postUrl: "https://x.com/me/status/1",
    checkedAt: "2026-12-04T00:00:00Z",
    reasons: ["Recorded by hand"],
  });
});

test("extractPostUrl reads nostr:note1 IDs from Crosspost output", () => {
  assert.equal(
    extractPostUrl("nostr", "Posted to nostr: nostr:note1qqqsyqcyq5rqwzqf\n"), // cspell:disable-line
    "nostr:note1qqqsyqcyq5rqwzqf", // cspell:disable-line
  );
  assert.equal(
    extractPostUrl("mastodon", "Posted https://mas.to/@me/1 ok"),
    "https://mas.to/@me/1",
  );
  assert.equal(extractPostUrl("nostr", "no id"), undefined);
});
