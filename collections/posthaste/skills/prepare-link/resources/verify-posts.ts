/**
 * Read back published posts from the posted log and check the account, the
 * article link, and image alt text. Reads only: it never publishes, retries,
 * or removes a record. Checked on 2026-12-04:
 * - Mastodon GET /api/v1/statuses/:id
 * - Bluesky public.api.bsky.app getPosts (needs a DID; resolveHandle first)
 * - Threads GET /{media-id} fields such as owner, link_attachment_url, alt_text
 * - Tumblr GET /v2/blog/{blog}/posts/{id} (NPF content, alt_text)
 * - Reddit GET oauth.reddit.com/api/info (needs the read scope; HTTP 403 without)
 * - Facebook GET /{post-id}?fields=permalink_url,message,from and /attachments
 * - Instagram GET /{media-id}?fields=caption,media_type,permalink,owner,alt_text
 * - Nostr REQ by event ID on the relays
 * Checked on 2026-12-26:
 * - Discord GET /webhooks/{id}/{token}/messages/{message}
 */
// cspell:ignore EOSE nsec unshimmed Bech rkey selftext
import { createECDH } from "node:crypto";
import { type RelayConnect, requiredRedditScopes } from "./credential-check.ts";
import { DISCORD_HEADERS, parseWebhookUrl } from "./discord-api.ts";
import { graphBase } from "./meta-api.ts";
import { checkNostrPrivateKey, decodeBech32 } from "./nostr-key.ts";
import {
  type NetworkPostRecord,
  type NetworkVerification,
  type PostedRecord,
  recordMatchesUrl,
} from "./posted-log.ts";

export interface LoggedPost {
  network: string;
  record: NetworkPostRecord;
}

/**
 * The latest logged post per network for an article. Old records that have
 * only `mastodonUrl` count as Mastodon posts.
 */
export function latestPosts(
  records: PostedRecord[],
  articleUrls: string[],
  networks?: readonly string[],
): LoggedPost[] {
  const latest = new Map<string, NetworkPostRecord>();
  for (const record of records) {
    if (!articleUrls.some((url) => recordMatchesUrl(record, url))) continue;
    for (const [network, post] of Object.entries(record.networks ?? {}))
      latest.set(network, post);
    if (record.mastodonUrl && !record.networks?.mastodon)
      latest.set("mastodon", {
        url: record.mastodonUrl,
        postedAt: record.postedAt ?? "",
      });
  }
  return [...latest]
    .filter(([network]) => !networks || networks.includes(network))
    .map(([network, record]) => ({ network, record }));
}

/**
 * A log line for the verification results. It has no `networks` key, so the
 * duplicate check ignores it.
 */
export function verificationRecord(
  url: string,
  canonicalUrl: string | undefined,
  results: VerifyResult[],
  checkedAt = new Date().toISOString(),
): PostedRecord {
  return {
    url,
    ...(canonicalUrl ? { canonicalUrl } : {}),
    verifiedAt: checkedAt,
    verification: Object.fromEntries(
      results.map(({ network, status, postUrl, publicUrl, reasons }) => [
        network,
        {
          status,
          postUrl,
          ...(publicUrl ? { publicUrl } : {}),
          checkedAt,
          reasons,
        },
      ]),
    ),
  };
}

export type VerifyStatus = NetworkVerification["status"];

export interface Observation {
  /** true: the intended account; false: another account; undefined: unknown. */
  account?: boolean;
  /** true: the article link is in the post; false: it is not; undefined: unknown. */
  link?: boolean;
  images?: number;
  imagesWithoutAlt?: number;
  publicUrl?: string;
  notes?: string[];
}

export interface VerifyResult {
  network: string;
  status: VerifyStatus;
  postUrl: string;
  publicUrl?: string;
  account?: boolean;
  link?: boolean;
  images?: number;
  imagesWithoutAlt?: number;
  reasons: string[];
}

export interface VerifyContext {
  record: NetworkPostRecord;
  /** Source and canonical URL of the article. */
  articleUrls: string[];
  credentials: Record<string, string>;
  request: typeof fetch;
  connect?: RelayConnect;
}

class ReadError extends Error {}
const NOT_FOUND = Symbol("not found");
const notFound = (): typeof NOT_FOUND => NOT_FOUND;
type Reader = (
  context: VerifyContext,
) => Promise<Observation | typeof NOT_FOUND>;

async function getJson(
  request: typeof fetch,
  url: string,
  init: RequestInit = {},
): Promise<Record<string, unknown> | typeof NOT_FOUND> {
  let response: Response;
  try {
    response = await request(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ReadError("the read request failed (network or timeout)");
  }
  if (response.status === 404 || response.status === 410) return NOT_FOUND;
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = text.trim() ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new ReadError(`HTTP ${response.status} with a non-JSON reply`);
  }
  const error = body.error as Record<string, unknown> | undefined;
  // Graph API: a deleted or unknown object is code 100, subcode 33.
  if (error && error.code === 100 && error.error_subcode === 33)
    return NOT_FOUND;
  // HTTP 401, or Graph API code 190, means an expired or revoked token.
  if (response.status === 401 || error?.code === 190)
    throw new ReadError(
      `the access token is expired or revoked (HTTP ${response.status}). Run post-crosspost.ts --ready to see how to renew it`,
    );
  if (!response.ok) throw new ReadError(`HTTP ${response.status}`);
  return body;
}

const lower = (value: unknown) => String(value ?? "").toLowerCase();
const stripSlash = (value: string) =>
  value.trim().replace(/\/+$/u, "").toLowerCase();

/** True when any text contains one of the article URLs. */
export function containsArticle(
  articleUrls: string[],
  ...texts: unknown[]
): boolean {
  const wanted = articleUrls.map(stripSlash).filter(Boolean);
  return texts.some((text) => {
    const haystack = lower(text);
    return wanted.some((url) => haystack.includes(url));
  });
}

const lastNumber = (url: string) => /(\d+)\/?(?:[?#].*)?$/u.exec(url)?.[1];

const mastodon: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const id = record.id ?? lastNumber(record.url);
  if (!id || !credentials.host) throw new ReadError("no status ID or host");
  const auth = {
    headers: { Authorization: `Bearer ${credentials.access_token}` },
  };
  const status = await getJson(
    request,
    `https://${credentials.host}/api/v1/statuses/${encodeURIComponent(id)}`,
    auth,
  );
  if (status === NOT_FOUND) return NOT_FOUND;
  const me = await getJson(
    request,
    `https://${credentials.host}/api/v1/accounts/verify_credentials`,
    auth,
  ).catch(notFound);
  const media =
    (status.media_attachments as {
      type?: string;
      description?: string | null;
    }[]) ?? [];
  const images = media.filter((item) => item.type === "image");
  const card = status.card as { url?: string } | null | undefined;
  return {
    account:
      me === NOT_FOUND
        ? undefined
        : (status.account as { id?: string })?.id === me.id,
    link: containsArticle(articleUrls, status.content, card?.url),
    images: images.length,
    imagesWithoutAlt: images.filter((item) => !item.description?.trim()).length,
    publicUrl: typeof status.url === "string" ? status.url : undefined,
  };
};

async function resolveDid(
  request: typeof fetch,
  actor: string,
): Promise<string | undefined> {
  if (actor.startsWith("did:")) return actor;
  if (actor.includes("@")) return undefined;
  const result = await getJson(
    request,
    `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`,
  ).catch(notFound);
  return result !== NOT_FOUND && typeof result.did === "string"
    ? result.did
    : undefined;
}

const bluesky: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const match = /\/profile\/([^/]+)\/post\/([^/?#]+)/u.exec(record.url);
  if (!match)
    throw new ReadError("the recorded URL is not a bsky.app post URL");
  const [, actor, rkey] = match as unknown as [string, string, string];
  const did = await resolveDid(request, decodeURIComponent(actor));
  if (!did)
    throw new ReadError(
      "the recorded URL names the account by e-mail or an unknown handle, so the post cannot be found; use the handle as BLUESKY_IDENTIFIER",
    );
  const result = await getJson(
    request,
    `https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?uris=${encodeURIComponent(`at://${did}/app.bsky.feed.post/${rkey}`)}`,
  );
  if (result === NOT_FOUND) return NOT_FOUND;
  const post = (result.posts as Record<string, unknown>[] | undefined)?.[0];
  if (!post) return NOT_FOUND;
  const embed = (post.embed ?? {}) as Record<string, unknown>;
  const images = (embed.images ??
    (embed.media as Record<string, unknown> | undefined)?.images ??
    []) as { alt?: string }[];
  const postRecord = (post.record ?? {}) as Record<string, unknown>;
  const facetLinks = (
    (postRecord.facets ?? []) as { features?: { uri?: string }[] }[]
  )
    .flatMap((facet) => facet.features ?? [])
    .map((feature) => feature.uri);
  const expected = credentials.identifier
    ? await resolveDid(request, credentials.identifier)
    : undefined;
  return {
    account:
      expected === undefined
        ? undefined
        : (post.author as { did?: string })?.did === expected,
    link: containsArticle(
      articleUrls,
      postRecord.text,
      (embed.external as { uri?: string } | undefined)?.uri,
      ...facetLinks,
    ),
    images: images.length,
    imagesWithoutAlt: images.filter((image) => !image.alt?.trim()).length,
  };
};

const threads: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const id = record.id ?? lastNumber(record.url);
  if (!id) throw new ReadError("no Threads media ID in the log");
  const media = await getJson(
    request,
    `https://graph.threads.net/v1.0/${encodeURIComponent(id)}?fields=id,permalink,text,media_type,owner,link_attachment_url,alt_text&access_token=${encodeURIComponent(credentials.access_token ?? "")}`,
  );
  if (media === NOT_FOUND) return NOT_FOUND;
  const image = media.media_type === "IMAGE";
  const owner = (media.owner as { id?: string } | undefined)?.id;
  return {
    account:
      owner && credentials.user_id ? owner === credentials.user_id : undefined,
    link: containsArticle(articleUrls, media.text, media.link_attachment_url),
    images: image ? 1 : 0,
    imagesWithoutAlt: image && !lower(media.alt_text).trim() ? 1 : 0,
    publicUrl:
      typeof media.permalink === "string" ? media.permalink : undefined,
  };
};

const tumblr: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const id = record.id ?? lastNumber(record.url);
  if (!id || !credentials.blog_identifier)
    throw new ReadError("no post ID or blog identifier");
  const result = await getJson(
    request,
    `https://api.tumblr.com/v2/blog/${encodeURIComponent(credentials.blog_identifier)}/posts/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Bearer ${credentials.access_token}` } },
  );
  if (result === NOT_FOUND) return NOT_FOUND;
  const response = (result.response ?? {}) as Record<string, unknown>;
  // The documentation does not show whether the post is wrapped in "post".
  const post = (response.post ?? response) as Record<string, unknown>;
  const blocks = (post.content ?? []) as {
    type?: string;
    text?: string;
    url?: string;
    alt_text?: string;
  }[];
  const images = blocks.filter((block) => block.type === "image");
  return {
    // The post was read from the configured blog, so it belongs to it.
    account: true,
    link: containsArticle(
      articleUrls,
      ...blocks.map((block) => block.text),
      ...blocks
        .filter((block) => block.type === "link")
        .map((block) => block.url),
    ),
    images: images.length,
    imagesWithoutAlt: images.filter((block) => !block.alt_text?.trim()).length,
  };
};

function readScopeHint(credentials: Record<string, string>): string {
  const scopes = [
    ...new Set([...requiredRedditScopes(credentials.auto_approve), "read"]),
  ];
  return `Reddit refused the read (HTTP 403): the grant probably has no read scope. Run refresh-token --network reddit again with --scope "${scopes.join(" ")}"`;
}

const reddit: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const id =
    record.id?.replace(/^t3_/u, "") ??
    /\/comments\/([a-z0-9]+)/iu.exec(record.url)?.[1];
  if (!id) throw new ReadError("no Reddit post ID");
  let token = credentials.access_token;
  // A stored access token expires after an hour, so prefer a fresh one.
  if (credentials.refresh_token && credentials.client_id) {
    const session = await getJson(
      request,
      "https://www.reddit.com/api/v1/access_token",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${credentials.client_id}:${credentials.client_secret ?? ""}`).toString("base64")}`,
          "User-Agent": credentials.user_agent ?? "",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: credentials.refresh_token,
        }),
      },
    );
    if (session === NOT_FOUND || typeof session.access_token !== "string")
      throw new ReadError("the token refresh failed");
    const scopes = String(session.scope ?? "").split(/[\s,]+/u);
    if (
      session.scope !== undefined &&
      !scopes.includes("read") &&
      !scopes.includes("*")
    )
      throw new ReadError(readScopeHint(credentials));
    token = session.access_token;
  }
  if (!token) throw new ReadError("no Reddit access token or refresh token");
  const headers = {
    Authorization: `Bearer ${token}`,
    "User-Agent": credentials.user_agent ?? "",
  };
  const listing = await getJson(
    request,
    `https://oauth.reddit.com/api/info?id=t3_${id}`,
    {
      headers,
    },
  ).catch((error: unknown) => {
    if (error instanceof ReadError && error.message === "HTTP 403")
      throw new ReadError(readScopeHint(credentials));
    throw error;
  });
  if (listing === NOT_FOUND) return NOT_FOUND;
  const post = (
    listing.data as { children?: { data?: Record<string, unknown> }[] }
  )?.children?.[0]?.data;
  if (!post) return NOT_FOUND;
  const me = await getJson(request, "https://oauth.reddit.com/api/v1/me", {
    headers,
  }).catch(notFound);
  const notes: string[] = [];
  if (post.removed_by_category)
    notes.push(`removed (${lower(post.removed_by_category)})`);
  const subredditOk =
    !credentials.subreddit ||
    lower(post.subreddit) === lower(credentials.subreddit);
  return {
    account:
      me === NOT_FOUND
        ? undefined
        : lower(post.author) === lower(me.name) && subredditOk,
    link: containsArticle(articleUrls, post.url, post.selftext),
    publicUrl:
      typeof post.permalink === "string"
        ? `https://www.reddit.com${post.permalink}`
        : undefined,
    notes,
  };
};

const facebook: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const id = record.id ?? /\/posts\/([\d_]+)/u.exec(record.url)?.[1];
  if (!id) throw new ReadError("no Facebook post ID in the log");
  const base = graphBase(credentials.api_version);
  const token = `access_token=${encodeURIComponent(credentials.access_token ?? "")}`;
  const post = await getJson(
    request,
    `${base}/${encodeURIComponent(id)}?fields=permalink_url,message,from&${token}`,
  );
  if (post === NOT_FOUND) return NOT_FOUND;
  const attachments = await getJson(
    request,
    `${base}/${encodeURIComponent(id)}/attachments?${token}`,
  ).catch(notFound);
  const items =
    attachments === NOT_FOUND
      ? []
      : ((attachments.data ?? []) as {
          media_type?: string;
          url?: string;
          unshimmed_url?: string;
        }[]);
  return {
    account: credentials.page_id
      ? (post.from as { id?: string } | undefined)?.id === credentials.page_id
      : undefined,
    link: containsArticle(
      articleUrls,
      post.message,
      ...items.flatMap((item) => [item.unshimmed_url, item.url]),
    ),
    images: items.filter((item) => item.media_type === "photo").length,
    publicUrl:
      typeof post.permalink_url === "string" ? post.permalink_url : undefined,
  };
};

const instagram: Reader = async ({ record, credentials, request }) => {
  if (!record.id) throw new ReadError("no Instagram media ID in the log");
  const media = await getJson(
    request,
    `${graphBase(credentials.api_version)}/${encodeURIComponent(record.id)}?fields=media_type,permalink,owner,alt_text&access_token=${encodeURIComponent(credentials.access_token ?? "")}`,
  );
  if (media === NOT_FOUND) return NOT_FOUND;
  const owner = (media.owner as { id?: string } | undefined)?.id;
  const image = media.media_type === "IMAGE";
  return {
    account:
      owner && credentials.user_id ? owner === credentials.user_id : undefined,
    // Instagram captions have no clickable links, so the link is not checked.
    images: image ? 1 : 0,
    imagesWithoutAlt: image && !lower(media.alt_text).trim() ? 1 : 0,
    publicUrl:
      typeof media.permalink === "string" ? media.permalink : undefined,
    notes: [
      "Instagram captions have no clickable links; the link was not checked.",
    ],
  };
};

/** x-only public key (hex) of a Nostr private key. */
function nostrPublicKey(privateKey: string): string | undefined {
  const key = checkNostrPrivateKey(privateKey);
  if (!key.ok) return undefined;
  const ecdh = createECDH("secp256k1");
  ecdh.setPrivateKey(Buffer.from(key.hex, "hex"));
  return ecdh.getPublicKey("hex", "compressed").slice(2);
}

const nostr: Reader = async ({ record, articleUrls, credentials, connect }) => {
  const note = /note1[0-9a-z]+/u.exec(record.url)?.[0];
  const decoded = note ? decodeBech32(note) : undefined;
  if (decoded?.prefix !== "note" || decoded.bytes.length !== 32)
    throw new ReadError("no nostr:note1 ID in the log");
  const id = Buffer.from(decoded.bytes).toString("hex");
  const relays = (credentials.relays ?? "")
    .split(",")
    .map((relay) => relay.trim())
    .filter(Boolean);
  const open = connect ?? ((url: string) => new WebSocket(url));
  const events = await Promise.all(
    relays.map(
      (relay) =>
        new Promise<Record<string, unknown> | undefined>((resolveEvent) => {
          let socket: WebSocket | undefined;
          const done = (event?: Record<string, unknown>) => {
            clearTimeout(timer);
            try {
              socket?.close();
            } catch {
              // Ignore close errors.
            }
            resolveEvent(event);
          };
          const timer = setTimeout(() => done(), 15_000);
          try {
            socket = open(relay);
          } catch {
            done();
            return;
          }
          socket.onopen = () =>
            socket?.send(
              JSON.stringify([
                "REQ",
                "posthaste-verify",
                { ids: [id], limit: 1 },
              ]),
            );
          socket.onerror = () => done();
          socket.onmessage = (message) => {
            try {
              const data = JSON.parse(String(message.data)) as unknown[];
              if (data[0] === "EVENT" && data[1] === "posthaste-verify")
                done(data[2] as Record<string, unknown>);
              else if (data[0] === "EOSE" || data[0] === "CLOSED") done();
            } catch {
              done();
            }
          };
        }),
    ),
  );
  const event = events.find((found) => found?.id === id);
  if (!event) return NOT_FOUND;
  const expected = nostrPublicKey(credentials.private_key ?? "");
  const found = events.filter((found) => found?.id === id).length;
  return {
    account: expected ? event.pubkey === expected : undefined,
    link: containsArticle(articleUrls, event.content),
    notes: [`found on ${found} of ${relays.length} relays`],
  };
};

const discord: Reader = async ({
  record,
  articleUrls,
  credentials,
  request,
}) => {
  const webhook = parseWebhookUrl(credentials.webhook_url ?? "");
  const id = record.id ?? lastNumber(record.url);
  if (!webhook || !id) throw new ReadError("no message ID or webhook URL");
  const init = { headers: DISCORD_HEADERS };
  // A deleted webhook also answers 404, so check it before the message.
  if ((await getJson(request, webhook.endpoint, init)) === NOT_FOUND)
    throw new ReadError("the webhook does not exist any more");
  const message = await getJson(
    request,
    `${webhook.endpoint}/messages/${encodeURIComponent(id)}`,
    init,
  );
  if (message === NOT_FOUND) return NOT_FOUND;
  const images = (
    (message.attachments as {
      content_type?: string;
      description?: string;
    }[]) ?? []
  ).filter((item) => item.content_type?.startsWith("image/"));
  return {
    account:
      message.webhook_id === undefined
        ? undefined
        : message.webhook_id === webhook.id,
    link: containsArticle(articleUrls, message.content),
    images: images.length,
    imagesWithoutAlt: images.filter((item) => !item.description?.trim()).length,
  };
};

const READERS: Record<string, Reader> = {
  mastodon,
  bluesky,
  threads,
  tumblr,
  reddit,
  facebook,
  instagram,
  nostr,
  discord,
};

const NO_READ_BACK: Record<string, string> = {
  linkedin:
    "LinkedIn allows reading member posts only to approved partners, so the post was not read back.",
  x: "Recorded by hand; X is not read back.",
  patreon: "Recorded by hand; Patreon is not read back.",
};

/** Turn an observation into a status. Missing alt text or a wrong account is ambiguous. */
export function judge(
  network: string,
  record: NetworkPostRecord,
  observation: Observation | typeof NOT_FOUND,
): VerifyResult {
  const base = { network, postUrl: record.url };
  if (observation === NOT_FOUND)
    return {
      ...base,
      status: "ambiguous",
      reasons: [
        "The post was not found: it was deleted, is not public, or the logged ID is wrong. Check the account; do not post again before you know.",
      ],
    };
  const reasons = [...(observation.notes ?? [])];
  if (observation.account === false)
    reasons.push("The post belongs to another account.");
  if (observation.link === false)
    reasons.push("The article link is not in the post.");
  if (observation.imagesWithoutAlt)
    reasons.push(`${observation.imagesWithoutAlt} image(s) have no alt text.`);
  const problem =
    observation.account === false ||
    observation.link === false ||
    Boolean(observation.imagesWithoutAlt);
  return {
    ...base,
    status: problem ? "ambiguous" : "verified",
    publicUrl: observation.publicUrl,
    account: observation.account,
    link: observation.link,
    images: observation.images,
    imagesWithoutAlt: observation.imagesWithoutAlt,
    reasons,
  };
}

export async function verifyPost(
  network: string,
  context: VerifyContext,
): Promise<VerifyResult> {
  const base = { network, postUrl: context.record.url };
  if (context.record.url === "unknown")
    return {
      ...base,
      status: "submitted",
      reasons: ["The log has no post URL, so the post cannot be read back."],
    };
  const reader = READERS[network];
  if (!reader)
    return {
      ...base,
      status: "submitted",
      reasons: [NO_READ_BACK[network] ?? "No read-back for this network."],
    };
  try {
    return judge(network, context.record, await reader(context));
  } catch (error) {
    return {
      ...base,
      status: "unverified",
      reasons: [
        error instanceof ReadError
          ? `Read-back failed: ${error.message}.`
          : "Read-back failed with an unexpected error.",
      ],
    };
  }
}
