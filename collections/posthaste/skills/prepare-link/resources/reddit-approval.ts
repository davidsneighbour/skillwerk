// cspell:words modposts
import { asRecord } from "./direct-api-utils.ts";

export interface RedditApprovalSession {
  token: string;
  userAgent: string;
  subreddit: string;
  author: string;
}

type Transport = typeof fetch;

async function request(
  session: Omit<RedditApprovalSession, "author">,
  path: string,
  transport: Transport,
  body?: URLSearchParams,
): Promise<Record<string, unknown>> {
  const response = await transport(`https://oauth.reddit.com${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${session.token}`,
      "User-Agent": session.userAgent,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok)
    throw new Error(
      `Reddit approval check failed: HTTP ${response.status}. Requires identity, read, and modposts scopes and moderator posts permission.`,
    );
  const text = await response.text();
  let json: Record<string, unknown>;
  try {
    json = text.trim() ? asRecord(JSON.parse(text)) : {};
  } catch {
    throw new Error("Reddit approval returned invalid JSON.");
  }
  if (
    json.error ||
    (Array.isArray(asRecord(json.json).errors) &&
      (asRecord(json.json).errors as unknown[]).length)
  ) {
    throw new Error("Reddit approval returned an API error.");
  }
  return json;
}

export function redditAutoApproval(value: string | undefined): boolean {
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("Reddit auto_approve must be true or false.");
}

export async function prepareRedditApproval(
  input: Omit<RedditApprovalSession, "author">,
  transport: Transport = fetch,
): Promise<RedditApprovalSession> {
  if (!/^[A-Za-z0-9_]{2,21}$/u.test(input.subreddit))
    throw new Error("Reddit approval requires a plain subreddit name.");
  const me = await request(input, "/api/v1/me", transport);
  if (typeof me.name !== "string" || !me.name)
    throw new Error("Reddit approval could not verify the publishing account.");
  const session = { ...input, author: me.name };
  const moderators = await request(
    session,
    `/r/${input.subreddit}/about/moderators`,
    transport,
  );
  const children = asRecord(moderators.data).children;
  if (
    !Array.isArray(children) ||
    !children.some((value) => {
      const mod = asRecord(value);
      const permissions = mod.mod_permissions;
      return (
        typeof mod.name === "string" &&
        mod.name.toLowerCase() === session.author.toLowerCase() &&
        Array.isArray(permissions) &&
        (permissions.includes("all") || permissions.includes("posts"))
      );
    })
  )
    throw new Error(
      "Reddit publishing account lacks moderator posts permission in the configured subreddit.",
    );
  return session;
}

export async function approveOwnRedditPost(
  session: RedditApprovalSession,
  fullname: string | undefined,
  transport: Transport = fetch,
): Promise<void> {
  if (!fullname || !/^t3_[a-z0-9]+$/u.test(fullname))
    throw new Error("Reddit approval requires the newly submitted post ID.");
  const result = await request(
    session,
    `/api/info?id=${encodeURIComponent(fullname)}`,
    transport,
  );
  const children = asRecord(result.data).children;
  const post =
    Array.isArray(children) && children.length === 1
      ? asRecord(children[0])
      : {};
  const data = asRecord(post.data);
  if (
    post.kind !== "t3" ||
    data.name !== fullname ||
    typeof data.author !== "string" ||
    data.author.toLowerCase() !== session.author.toLowerCase() ||
    typeof data.subreddit !== "string" ||
    data.subreddit.toLowerCase() !== session.subreddit.toLowerCase()
  ) {
    throw new Error(
      "Reddit approval refused: post ID, author, or subreddit did not match.",
    );
  }
  await request(
    session,
    "/api/approve",
    transport,
    new URLSearchParams({ id: fullname }),
  );
}
