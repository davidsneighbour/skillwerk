/**
 * Threads publishing: container creation, status polling, publishing, and
 * permalink lookup. Checked against the Threads API documentation on
 * 2026-12-04:
 * https://developers.facebook.com/documentation/threads/posts
 * https://developers.facebook.com/documentation/threads/troubleshooting
 * https://developers.facebook.com/documentation/threads/retrieve-and-discover-posts/retrieve-posts
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expandHomePath, redactSecrets } from "./direct-api-utils.ts";
import { detectFormat, IMAGE_RULES, imageIssues } from "./image-rules.ts";
import { publicImageUrl } from "./meta-api.ts";

export const THREADS_GRAPH = "https://graph.threads.net/v1.0";

/** Waits between container status reads. The total stays under 5 minutes. */
export const CONTAINER_POLL_DELAYS_MS = [
  3_000, 5_000, 5_000, 10_000, 10_000, 15_000, 15_000, 30_000, 30_000, 30_000,
  30_000, 30_000, 30_000, 30_000,
];

export interface ThreadsPost {
  userId: string;
  accessToken: string;
  message: string;
  linkAttachment?: string;
  imageUrl?: string;
  imageAlt?: string;
}

export interface ThreadsDeps {
  request: typeof fetch;
  pause: (ms: number) => Promise<void>;
  /** Values that must never appear in an error message. */
  secrets: Record<string, string>;
}

export interface ThreadsResult {
  network: "threads";
  id: string;
  containerId: string;
  /** Public permalink from the API, or "unknown" when the lookup failed. */
  url: string;
  mediaType: "TEXT" | "IMAGE";
  warnings: string[];
}

const pauseDefault = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, ms));

export const defaultDeps = (secrets: Record<string, string>): ThreadsDeps => ({
  request: fetch,
  pause: pauseDefault,
  secrets,
});

/** API text without secrets or long tokens, at most 200 characters. */
function safeApiText(text: string, secrets: Record<string, string>): string {
  return redactSecrets(text, secrets)
    .replace(/[A-Za-z0-9_-]{40,}/gu, "[redacted]")
    .slice(0, 200);
}

/** Safe summary of a Graph API error body: status, code, subcode, message. */
export function graphErrorDetail(
  status: number,
  body: string,
  secrets: Record<string, string>,
): string {
  const parts = [`HTTP ${status}`];
  try {
    const error = (JSON.parse(body) as { error?: Record<string, unknown> })
      .error;
    if (error) {
      if (typeof error.code === "number" || typeof error.code === "string")
        parts.push(`code ${error.code}`);
      if (
        typeof error.error_subcode === "number" ||
        typeof error.error_subcode === "string"
      )
        parts.push(`subcode ${error.error_subcode}`);
      if (typeof error.message === "string")
        parts.push(safeApiText(error.message, secrets));
    }
  } catch {
    // Not JSON: report only the HTTP status.
  }
  return parts.join(", ");
}

async function threadsJson(
  deps: ThreadsDeps,
  label: string,
  path: string,
  init: RequestInit = {},
): Promise<Record<string, unknown>> {
  const response = await deps.request(`${THREADS_GRAPH}/${path}`, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.text();
  if (!response.ok)
    throw new Error(
      `Threads ${label} failed: ${graphErrorDetail(response.status, body, deps.secrets)}`,
    );
  try {
    const parsed: unknown = body.trim() ? JSON.parse(body) : {};
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    throw new Error(`Threads ${label} returned a non-JSON response.`);
  }
}

const form = (values: Record<string, string | undefined>) => {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined) body.set(key, value);
  return {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  };
};

/** Poll a container until it is FINISHED. ERROR, EXPIRED, and timeout throw. */
export async function waitForContainer(
  containerId: string,
  accessToken: string,
  deps: ThreadsDeps,
): Promise<void> {
  for (const delay of CONTAINER_POLL_DELAYS_MS) {
    await deps.pause(delay);
    const status = await threadsJson(
      deps,
      "container status",
      `${encodeURIComponent(containerId)}?fields=status,error_message&access_token=${encodeURIComponent(accessToken)}`,
    );
    if (status.status === "FINISHED") return;
    if (status.status === "ERROR" || status.status === "EXPIRED") {
      const reason =
        typeof status.error_message === "string"
          ? ` (${safeApiText(status.error_message, deps.secrets)})`
          : "";
      throw new Error(
        `Threads container ${status.status}${reason}. Nothing was published.`,
      );
    }
    if (status.status === "PUBLISHED")
      throw new Error(
        "Threads container is already published. Check the profile before you retry.",
      );
  }
  throw new Error(
    "Threads container was not ready after about 5 minutes. Nothing was published; run the post again later.",
  );
}

async function permalink(
  mediaId: string,
  accessToken: string,
  deps: ThreadsDeps,
): Promise<string | undefined> {
  for (const delay of [0, 2_000]) {
    if (delay) await deps.pause(delay);
    try {
      const media = await threadsJson(
        deps,
        "permalink lookup",
        `${encodeURIComponent(mediaId)}?fields=permalink&access_token=${encodeURIComponent(accessToken)}`,
      );
      if (typeof media.permalink === "string" && media.permalink)
        return media.permalink;
    } catch {
      // The post exists; a missing permalink must not turn into a retry.
    }
  }
  return undefined;
}

/** Create a container, wait until it is ready, publish once, and read the permalink. */
export async function publishThreads(
  post: ThreadsPost,
  deps: ThreadsDeps,
): Promise<ThreadsResult> {
  const warnings: string[] = [];
  const mediaType = post.imageUrl ? "IMAGE" : "TEXT";
  if (
    post.imageUrl &&
    post.linkAttachment &&
    !post.message.includes(post.linkAttachment)
  )
    warnings.push(
      "Threads image posts cannot have a link card, and the text does not contain the link.",
    );
  const created = await threadsJson(
    deps,
    "container creation",
    `${encodeURIComponent(post.userId)}/threads`,
    form({
      access_token: post.accessToken,
      media_type: mediaType,
      text: post.message,
      link_attachment: post.imageUrl ? undefined : post.linkAttachment,
      image_url: post.imageUrl,
      alt_text: post.imageUrl ? post.imageAlt : undefined,
    }),
  );
  const containerId = typeof created.id === "string" ? created.id : undefined;
  if (!containerId)
    throw new Error("Threads container creation did not return an ID.");

  await waitForContainer(containerId, post.accessToken, deps);

  const published = await threadsJson(
    deps,
    "publish",
    `${encodeURIComponent(post.userId)}/threads_publish`,
    form({ access_token: post.accessToken, creation_id: containerId }),
  );
  const id = typeof published.id === "string" ? published.id : undefined;
  if (!id)
    throw new Error(
      "Threads publish did not return a post ID. Check the profile before you retry.",
    );

  const url = await permalink(id, post.accessToken, deps);
  if (!url)
    warnings.push(
      `Published, but the permalink lookup failed. Post ID: ${id}. Do not post again.`,
    );
  return {
    network: "threads",
    id,
    containerId,
    url: url ?? "unknown",
    mediaType,
    warnings,
  };
}

/**
 * Check a Threads image before anything is published: public HTTPS URL, alt
 * text, format and size, and (when an approved local file is given) the same
 * bytes at the public URL.
 */
export async function validateThreadsImage(
  image: { image?: string; imageUrl?: string; imageAlt?: string },
  dryRun: boolean,
  request: typeof fetch = fetch,
): Promise<void> {
  if (!image.imageUrl) return;
  const rule = IMAGE_RULES.threads;
  if (!rule) throw new Error("Missing Threads image rule.");
  try {
    publicImageUrl(image.imageUrl);
  } catch {
    throw new Error(
      "Threads image URL must be public HTTPS without credentials or a local/IP host.",
    );
  }
  if (!image.imageAlt?.trim())
    throw new Error("Threads image alt text is required.");
  const check = (bytes: Buffer, what: string) => {
    const issues = imageIssues(
      { format: detectFormat(bytes), bytes: bytes.length },
      rule,
    );
    if (issues.length > 0) throw new Error(`${what}: ${issues.join(" ")}`);
  };
  const reference = image.image
    ? await readFile(resolve(expandHomePath(image.image)))
    : undefined;
  if (reference) check(reference, "Approved Threads image");
  if (dryRun) return;
  const response = await request(image.imageUrl, {
    signal: AbortSignal.timeout(15_000),
    redirect: "error",
  });
  if (!response.ok || !response.body)
    throw new Error(`Threads image download failed (HTTP ${response.status}).`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > rule.maxBytes)
      throw new Error("Threads image exceeds the 8 MB limit.");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  check(bytes, "Public Threads image");
  if (reference && !reference.equals(bytes))
    throw new Error(
      "Public Threads image differs from the approved local file.",
    );
}
