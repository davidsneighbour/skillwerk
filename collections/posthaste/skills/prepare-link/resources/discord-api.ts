/**
 * Discord webhook requests. Checked on 2026-12-26 against
 * https://docs.discord.com/developers/resources/webhook.
 *
 * The webhook URL is the credential: anyone who has it can post. Errors name
 * the HTTP status and the Discord error code only, never the URL.
 */
import { detectFormat } from "./image-rules.ts";

export const DISCORD_ENV = { webhook_url: "DISCORD_WEBHOOK_URL" };

const USER_AGENT =
  "DiscordBot (https://github.com/davidsneighbour/skillwerk, 1)";
/** Message flag: no link previews. Attachments stay visible. */
const SUPPRESS_EMBEDS = 1 << 2;
const WEBHOOK_URL =
  /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d+)\/([\w-]+)\/?$/u;

export interface DiscordWebhook {
  id: string;
  /** API address on discord.com. Contains the secret token. */
  endpoint: string;
}

/** Read the ID and token, and build the address on the fixed Discord host. */
export function parseWebhookUrl(value: string): DiscordWebhook | undefined {
  const [, id, token] = WEBHOOK_URL.exec(value.trim()) ?? [];
  return id && token
    ? { id, endpoint: `https://discord.com/api/v10/webhooks/${id}/${token}` }
    : undefined;
}

export const DISCORD_HEADERS = { "User-Agent": USER_AGENT };

export interface DiscordPost {
  webhookUrl: string;
  message: string;
  image?: { data: Uint8Array; alt: string };
}

export interface DiscordResult {
  network: "discord";
  /** Link to the message, or `unknown`. */
  url: string;
  id?: string;
  warnings: string[];
}

function requestBody({ message, image }: DiscordPost): FormData {
  const form = new FormData();
  const payload: Record<string, unknown> = {
    content: message,
    // A page title or draft with @everyone must never notify a server.
    allowed_mentions: { parse: [] },
  };
  if (image) {
    const format = detectFormat(image.data);
    if (format === "other")
      throw new Error("Discord image must be a JPEG, PNG, GIF, or WebP file.");
    const filename = `image.${format === "jpeg" ? "jpg" : format}`;
    payload.attachments = [{ id: 0, filename, description: image.alt }];
    // The link preview usually shows the same article image a second time.
    payload.flags = SUPPRESS_EMBEDS;
    form.append(
      "files[0]",
      new Blob([Buffer.from(image.data)], { type: `image/${format}` }),
      filename,
    );
  }
  form.append("payload_json", JSON.stringify(payload));
  return form;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => undefined);
  return body && typeof body === "object"
    ? (body as Record<string, unknown>)
    : {};
}

/** The server ID, which the link to a message needs. */
async function guildId(
  endpoint: string,
  request: typeof fetch,
): Promise<string | undefined> {
  try {
    const response = await request(endpoint, {
      headers: DISCORD_HEADERS,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return undefined;
    const { guild_id } = await readJson(response);
    return typeof guild_id === "string" ? guild_id : undefined;
  } catch {
    return undefined;
  }
}

/** Post once. A failed or unclear request is never repeated. */
export async function publishDiscord(
  post: DiscordPost,
  request: typeof fetch = fetch,
): Promise<DiscordResult> {
  const webhook = parseWebhookUrl(post.webhookUrl);
  if (!webhook) throw new Error("Discord webhook URL has the wrong format.");
  const body = requestBody(post);
  let response: Response;
  try {
    // With wait=true, Discord confirms that the message is stored.
    response = await request(`${webhook.endpoint}?wait=true`, {
      method: "POST",
      headers: DISCORD_HEADERS,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new Error(
      "Discord gave no answer (fetch failed or timeout). The message can still be published: check the channel before you retry.",
    );
  }
  const reply = await readJson(response);
  if (!response.ok)
    throw new Error(
      `Discord message failed: HTTP ${response.status}${typeof reply.code === "number" ? `, code ${reply.code}` : ""}`,
    );
  const id = typeof reply.id === "string" ? reply.id : undefined;
  const channel =
    typeof reply.channel_id === "string" ? reply.channel_id : undefined;
  const guild =
    id && channel ? await guildId(webhook.endpoint, request) : undefined;
  return {
    network: "discord",
    url: guild
      ? `https://discord.com/channels/${guild}/${channel}/${id}`
      : "unknown",
    ...(id ? { id } : {}),
    warnings: guild
      ? []
      : ["the message is published, but its link could not be read."],
  };
}
