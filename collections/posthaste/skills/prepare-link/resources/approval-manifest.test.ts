import assert from "node:assert/strict";
import test from "node:test";
import {
  approvedRunNetworks,
  buildApprovalManifest,
  compareWithApproval,
  parseApprovalManifest,
  pendingNetworks,
  sameArticle,
  sha256Hex,
} from "./approval-manifest.ts";

const IMAGE = new Uint8Array([1, 2, 3, 4]);
const OTHER_IMAGE = new Uint8Array([4, 3, 2, 1]);

function manifest() {
  return buildApprovalManifest({
    canonicalUrl: "https://example.com/post/",
    content: {
      mastodon: {
        file: ".posthaste/prepare-link/post.md",
        text: "Long text https://example.com/post/",
        image: { source: "file", location: "post.jpg", data: IMAGE },
      },
      nostr: { text: "Short https://example.com/post/" },
    },
    imageAlt: "A title card.",
    approvedAt: new Date("2026-12-05T10:00:00Z"),
  });
}

test("buildApprovalManifest records hashes, networks, and alt text", () => {
  const built = manifest();
  assert.deepEqual(built.networks, ["mastodon", "nostr"]);
  assert.equal(
    built.drafts.mastodon?.sha256,
    sha256Hex("Long text https://example.com/post/"),
  );
  assert.equal(built.drafts.mastodon?.file, ".posthaste/prepare-link/post.md");
  assert.equal(built.drafts.nostr?.file, undefined);
  assert.equal(built.images.mastodon?.sha256, sha256Hex(IMAGE));
  assert.equal(built.images.mastodon?.bytes, 4);
  assert.equal(built.images.nostr, undefined);
  assert.equal(built.imageAlt, "A title card.");
  assert.equal(built.approvedAt, "2026-12-05T10:00:00.000Z");
});

test("parseApprovalManifest accepts its own output and rejects broken files", () => {
  const json = JSON.stringify(manifest());
  assert.deepEqual(parseApprovalManifest(json, "a.json"), manifest());
  assert.throws(
    () => parseApprovalManifest("{", "a.json"),
    /a\.json is not valid JSON/u,
  );
  assert.throws(
    () => parseApprovalManifest(JSON.stringify({ version: 2 }), "a.json"),
    /unknown version 2/u,
  );
  const broken = manifest();
  broken.drafts.nostr = { sha256: "abc", characters: 1 };
  assert.throws(
    () => parseApprovalManifest(JSON.stringify(broken), "a.json"),
    /bad draft hash for nostr/u,
  );
});

test("approvedRunNetworks uses all approved networks or an approved subset", () => {
  const approved = { networks: ["mastodon", "bluesky", "nostr"] };
  assert.deepEqual(approvedRunNetworks(approved, []), {
    networks: ["mastodon", "bluesky", "nostr"],
    notApproved: [],
  });
  assert.deepEqual(approvedRunNetworks(approved, ["bluesky", "linkedin"]), {
    networks: ["bluesky"],
    notApproved: ["linkedin"],
  });
});

test("pendingNetworks lists approved networks outside the run that are not posted", () => {
  assert.deepEqual(
    pendingNetworks(
      { networks: ["mastodon", "bluesky", "nostr", "threads"] },
      ["mastodon"],
      ["bluesky"],
    ),
    ["nostr", "threads"],
  );
});

test("sameArticle ignores only a trailing slash", () => {
  assert.ok(
    sameArticle("https://example.com/post/", "https://example.com/post"),
  );
  assert.ok(
    !sameArticle("https://example.com/post", "https://example.com/other"),
  );
});

test("compareWithApproval finds no problem when nothing changed", () => {
  const result = compareWithApproval(
    manifest(),
    {
      mastodon: {
        text: "Long text https://example.com/post/",
        imageSha256: sha256Hex(IMAGE),
      },
      nostr: { text: "Short https://example.com/post/", imageSha256: null },
    },
    "A title card.",
  );
  assert.deepEqual(result, { problems: [], unchecked: [] });
});

test("compareWithApproval names each changed item", () => {
  const { problems } = compareWithApproval(
    manifest(),
    {
      mastodon: {
        file: "post.md",
        text: "Edited text",
        imageSha256: sha256Hex(OTHER_IMAGE),
      },
      nostr: {
        text: "Short https://example.com/post/",
        imageSha256: sha256Hex(IMAGE),
      },
      linkedin: { text: "Not approved", imageSha256: null },
    },
    "Another description.",
  );
  assert.deepEqual(problems, [
    "mastodon: the text changed after approval (post.md).",
    "mastodon: the image changed after approval.",
    "nostr: an image was added after approval.",
    "linkedin: no approved draft.",
    "The alt text changed after approval.",
  ]);
});

test("compareWithApproval reports a missing image and an unchecked URL", () => {
  const missing = compareWithApproval(
    manifest(),
    {
      mastodon: {
        text: "Long text https://example.com/post/",
        imageSha256: null,
      },
    },
    "A title card.",
  );
  assert.deepEqual(missing.problems, [
    "mastodon: the approved image is missing.",
  ]);

  const dryRun = compareWithApproval(
    manifest(),
    {
      mastodon: {
        text: "Long text https://example.com/post/",
        imageSha256: undefined,
      },
    },
    "A title card.",
  );
  assert.deepEqual(dryRun, { problems: [], unchecked: ["mastodon"] });
});
