import { readFile } from "node:fs/promises";
import { isIP } from "node:net";
import { resolve } from "node:path";
import {
  asRecord,
  type CommonDirectConfig,
  expandHomePath,
  getConfiguredEnvValue,
  loadDirectRuntimeConfig,
  printJson,
  readMessage,
  requireConfiguredEnvValue,
} from "./direct-api-utils.ts";

export type MetaNetwork = "facebook" | "instagram";
export const META_ENV = {
  facebook: {
    access_token: "FACEBOOK_PAGE_ACCESS_TOKEN",
    page_id: "FACEBOOK_PAGE_ID",
    api_version: "META_GRAPH_API_VERSION",
  },
  instagram: {
    access_token: "FACEBOOK_PAGE_ACCESS_TOKEN",
    page_id: "FACEBOOK_PAGE_ID",
    user_id: "INSTAGRAM_USER_ID",
    api_version: "META_GRAPH_API_VERSION",
  },
};
export const META_API_VERSION = "v27.0";
type Request = typeof fetch;
export interface MetaCredentials {
  access_token: string;
  page_id: string;
  user_id?: string;
  api_version?: string;
}
export interface MetaImage {
  image?: string;
  imageUrl?: string;
  imageAlt?: string;
}
interface MetaCli extends CommonDirectConfig, MetaImage {
  check: boolean;
  sourceUrl?: string;
}

/** An empty version means that the optional variable is not set. */
export function graphBase(version?: string): string {
  const selected = version || META_API_VERSION;
  if (!/^v\d+\.0$/u.test(selected))
    throw new Error("Meta API version must have the form v27.0.");
  return `https://graph.facebook.com/${selected}`;
}
export function requireMetaId(value: string, label: string): void {
  if (!/^\d+$/u.test(value))
    throw new Error(`${label} must be a numeric string.`);
}
export async function metaJson(
  path: string,
  credentials: MetaCredentials,
  init: RequestInit = {},
  request: Request = fetch,
): Promise<Record<string, unknown>> {
  const response = await request(
    `${graphBase(credentials.api_version)}/${path}`,
    {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${credentials.access_token}`,
      },
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    },
  );
  let value: Record<string, unknown>;
  try {
    value = asRecord(await response.json());
  } catch {
    throw new Error(`Meta returned non-JSON data (HTTP ${response.status}).`);
  }
  const error = asRecord(value.error);
  if (!response.ok || value.error) {
    const code = typeof error.code === "number" ? error.code : "unknown";
    const hint =
      code === 190
        ? "Renew the Meta Page access token."
        : "Check account access, permissions, and media requirements.";
    throw new Error(
      `Meta request failed (HTTP ${response.status}, code ${code}). ${hint}`,
    );
  }
  return value;
}
export async function checkMetaAccount(
  network: MetaNetwork,
  credentials: MetaCredentials,
  request: Request = fetch,
): Promise<Record<string, unknown>> {
  requireMetaId(credentials.page_id, "Facebook Page ID");
  const fields =
    network === "instagram" ? "id,name,instagram_business_account" : "id,name";
  const page = await metaJson(`me?fields=${fields}`, credentials, {}, request);
  if (page.id !== credentials.page_id)
    throw new Error("403 Meta token returned a different Facebook Page.");
  if (network === "facebook") return page;
  requireMetaId(credentials.user_id ?? "", "Instagram account ID");
  if (asRecord(page.instagram_business_account).id !== credentials.user_id)
    throw new Error(
      "403 Instagram account is not linked to the configured Facebook Page.",
    );
  // The IG User node of the Facebook Login API has no account_type field;
  // requesting it fails. Only a professional (Business or Creator) account
  // can be returned as the Page's instagram_business_account, so the link
  // above already establishes the account type.
  const account = await metaJson(
    `${credentials.user_id}?fields=id,username`,
    credentials,
    {},
    request,
  );
  if (account.id !== credentials.user_id)
    throw new Error(
      "403 Instagram identity is not the configured professional account.",
    );
  return account;
}
export function publicImageUrl(input: string): string {
  const url = new URL(input);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    isIP(url.hostname) ||
    url.hostname.startsWith("[") ||
    url.hostname === "localhost" ||
    /\.(?:localhost|local)$/iu.test(url.hostname)
  ) {
    throw new Error(
      "Meta image URL must be public HTTPS without credentials or a local/IP host.",
    );
  }
  return url.href;
}
export function validateInstagramJpeg(bytes: Uint8Array): {
  width: number;
  height: number;
} {
  const buffer = Buffer.from(bytes);
  if (buffer.length > 8_000_000)
    throw new Error("Instagram JPEG exceeds the conservative 8 MB budget.");
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8)
    throw new Error("Instagram single-image posts require JPEG data.");
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset++] !== 0xff) throw new Error("Invalid JPEG marker.");
    while (buffer[offset] === 0xff) offset++;
    const marker = buffer[offset++];
    if (marker === undefined || marker === 0xda || marker === 0xd9) break;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) break;
    if (
      [
        0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
        0xcf,
      ].includes(marker) &&
      length >= 8
    ) {
      const height = buffer.readUInt16BE(offset + 3),
        width = buffer.readUInt16BE(offset + 5);
      if (!height || !width || width / height < 0.8 || width / height > 1.91)
        throw new Error(
          "Instagram image aspect ratio must be between 4:5 and 1.91:1. Prepare and approve a suitable image; no automatic crop is applied.",
        );
      return { width, height };
    }
    offset += length;
  }
  throw new Error("JPEG dimensions could not be read.");
}
export async function validateInstagramImage(
  image: MetaImage,
  dryRun: boolean,
  request: Request = fetch,
): Promise<void> {
  if (!image.imageUrl)
    throw new Error(
      "Instagram requires a public HTTPS JPEG URL; a local file alone cannot be published.",
    );
  publicImageUrl(image.imageUrl);
  if (!image.imageAlt?.trim())
    throw new Error("Instagram image alt text is required.");
  const reference = image.image
    ? await readFile(resolve(expandHomePath(image.image)))
    : undefined;
  if (reference) validateInstagramJpeg(reference);
  if (dryRun) return;
  const response = await request(image.imageUrl, {
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (!response.ok || !response.body)
    throw new Error(
      `Instagram image download failed (HTTP ${response.status}).`,
    );
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 8_000_000)
      throw new Error("Instagram image exceeds the conservative 8 MB budget.");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  validateInstagramJpeg(bytes);
  if (reference && !reference.equals(bytes))
    throw new Error(
      "Public Instagram image differs from the approved local file.",
    );
}
export async function validateFacebookImage(image: MetaImage): Promise<void> {
  if (!image.image && !image.imageUrl) return;
  if (image.image && image.imageUrl)
    throw new Error("Facebook accepts a local image or image URL, not both.");
  if (!image.imageAlt?.trim())
    throw new Error("Facebook image alt text is required.");
  if (image.imageUrl) publicImageUrl(image.imageUrl);
  if (image.image) {
    const bytes = await readFile(resolve(expandHomePath(image.image)));
    if (bytes.length > 4_000_000)
      throw new Error("Facebook photo exceeds the conservative 4 MB budget.");
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const png = bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const gif = ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6));
    if (!jpeg && !png && !gif)
      throw new Error("Facebook local photos must be JPEG, PNG, or GIF.");
  }
}

async function permalink(
  network: MetaNetwork,
  id: string,
  credentials: MetaCredentials,
  request: Request,
): Promise<string | undefined> {
  try {
    const result = await metaJson(
      `${id}?fields=${network === "instagram" ? "permalink" : "permalink_url"}`,
      credentials,
      {},
      request,
    );
    return typeof result.permalink === "string"
      ? result.permalink
      : typeof result.permalink_url === "string"
        ? result.permalink_url
        : undefined;
  } catch {
    return undefined;
  }
}
export async function publishMeta(
  network: MetaNetwork,
  credentials: MetaCredentials,
  message: string,
  image: MetaImage,
  sourceUrl?: string,
  request: Request = fetch,
  pause = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<Record<string, unknown>> {
  await checkMetaAccount(network, credentials, request);
  if (network === "facebook") {
    await validateFacebookImage(image);
    const photo = Boolean(image.image || image.imageUrl);
    let body: URLSearchParams | FormData;
    if (image.image) {
      const bytes = await readFile(resolve(expandHomePath(image.image)));
      if (bytes.length > 4_000_000)
        throw new Error("Facebook photo exceeds the conservative 4 MB budget.");
      const type =
        bytes[0] === 0xff && bytes[1] === 0xd8
          ? "image/jpeg"
          : bytes[0] === 0x89 && bytes[1] === 0x50
            ? "image/png"
            : bytes.toString("ascii", 0, 3) === "GIF"
              ? "image/gif"
              : undefined;
      if (!type)
        throw new Error("Facebook local photos must be JPEG, PNG, or GIF.");
      body = new FormData();
      body.set("source", new Blob([bytes], { type }), "image");
    } else {
      body = new URLSearchParams();
      if (image.imageUrl) body.set("url", publicImageUrl(image.imageUrl));
    }
    if (photo && !image.imageAlt?.trim())
      throw new Error("Facebook image alt text is required.");
    body.set(photo ? "caption" : "message", message);
    if (photo) {
      body.set("published", "true");
      body.set("alt_text_custom", image.imageAlt ?? "");
    } else if (sourceUrl) body.set("link", new URL(sourceUrl).href);
    const result = await metaJson(
      `${credentials.page_id}/${photo ? "photos" : "feed"}`,
      credentials,
      { method: "POST", body },
      request,
    );
    const id =
      typeof result.post_id === "string"
        ? result.post_id
        : typeof result.id === "string"
          ? result.id
          : undefined;
    if (!id)
      throw new Error(
        "Facebook publish response omitted the ID; verify the Page before retrying.",
      );
    return {
      id,
      url:
        (await permalink(network, id, credentials, request)) ??
        `https://www.facebook.com/${id}`,
    };
  }
  await validateInstagramImage(image, false, request);
  const body = new URLSearchParams({
    image_url: image.imageUrl ?? "",
    caption: message,
    alt_text: image.imageAlt ?? "",
  });
  const container = await metaJson(
    `${credentials.user_id}/media`,
    credentials,
    { method: "POST", body },
    request,
  );
  if (typeof container.id !== "string")
    throw new Error("Instagram container response omitted its ID.");
  let ready = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const status = await metaJson(
      `${container.id}?fields=status_code`,
      credentials,
      {},
      request,
    );
    if (status.status_code === "FINISHED") {
      ready = true;
      break;
    }
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED")
      throw new Error(
        `Instagram container ${container.id} failed processing; nothing published.`,
      );
    await pause(2000);
  }
  if (!ready)
    throw new Error(
      `Instagram container ${container.id} is not ready; nothing published.`,
    );
  const result = await metaJson(
    `${credentials.user_id}/media_publish`,
    credentials,
    {
      method: "POST",
      body: new URLSearchParams({ creation_id: container.id }),
    },
    request,
  );
  if (typeof result.id !== "string")
    throw new Error(
      "Instagram publish response omitted the media ID; verify the account before retrying.",
    );
  return {
    id: result.id,
    containerId: container.id,
    url:
      (await permalink(network, result.id, credentials, request)) ?? "unknown",
  };
}
export async function runMetaCli(
  network: MetaNetwork,
  args = process.argv.slice(2),
): Promise<void> {
  const config: MetaCli = {
    dotenvPath: "~/.env",
    explicitDotenvPath: false,
    dryRun: false,
    check: false,
  };
  const options: Record<string, keyof MetaCli> = {
    "--message": "message",
    "--message-file": "messageFile",
    "--dotenv": "dotenvPath",
    "--config": "configPath",
    "--image": "image",
    "--image-url": "imageUrl",
    "--image-alt": "imageAlt",
    "--source-url": "sourceUrl",
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--help" || arg === "-h") {
      console.log(
        `Usage: node post-${network}.ts --message-file <file> [--image <file>] [--image-url <public HTTPS JPEG>] [--image-alt <text>] [--source-url <url>] [--dotenv <file>] [--config <file>] [--dry-run|--check]\nInstagram needs --image-url; --image optionally verifies the approved local copy. Dry runs never make network requests or publish.`,
      );
      return;
    }
    if (arg === "--check") {
      config.check = true;
      continue;
    }
    if (arg === "--dry-run") {
      config.dryRun = true;
      continue;
    }
    const key = options[arg];
    const value = args[++i];
    if (!key || !value)
      throw new Error(`Unknown option or missing value: ${arg}`);
    Object.assign(config, { [key]: value });
    if (arg === "--dotenv") config.explicitDotenvPath = true;
  }
  if (config.check && config.dryRun)
    throw new Error("Use --check or --dry-run, not both.");
  const runtime = await loadDirectRuntimeConfig(config, network, {
    enabled: true,
    env: META_ENV[network],
  });
  const defaultEnv: Record<string, string> = META_ENV[network];
  const value = (key: string) =>
    requireConfiguredEnvValue(
      runtime.config,
      network,
      key,
      defaultEnv[key] ?? key,
      runtime.dotenvValues,
    );
  const credentials: MetaCredentials = {
    access_token: value("access_token"),
    page_id: value("page_id"),
    api_version:
      getConfiguredEnvValue(
        runtime.config,
        network,
        "api_version",
        "META_GRAPH_API_VERSION",
        runtime.dotenvValues,
      ) ?? META_API_VERSION,
  };
  graphBase(credentials.api_version);
  requireMetaId(credentials.page_id, "Facebook Page ID");
  if (network === "instagram") {
    credentials.user_id = value("user_id");
    requireMetaId(credentials.user_id, "Instagram account ID");
  }
  if (config.check) {
    const account = await checkMetaAccount(network, credentials);
    printJson({ network, checked: true, account });
    return;
  }
  const message = await readMessage(config);
  if (!message || [...message].length > (network === "instagram" ? 2200 : 3000))
    throw new Error(
      `${network} message is empty or exceeds the helper's conservative character budget.`,
    );
  if (config.image && config.imageUrl && network === "facebook")
    throw new Error("Facebook accepts --image or --image-url, not both.");
  if ((config.image || config.imageUrl) && !config.imageAlt?.trim())
    throw new Error("Image alt text is required.");
  if (config.imageUrl) publicImageUrl(config.imageUrl);
  if (network === "instagram") await validateInstagramImage(config, true);
  else await validateFacebookImage(config);
  if (config.dryRun) {
    printJson({
      network,
      dryRun: true,
      message,
      sourceUrl: config.sourceUrl,
      image: config.image,
      imageUrl: config.imageUrl,
      imageAlt: config.imageAlt,
      remoteImageCheckPending: network === "instagram",
      pageId: credentials.page_id,
      userId: credentials.user_id,
    });
    return;
  }
  printJson({
    network,
    ...(await publishMeta(
      network,
      credentials,
      message,
      config,
      config.sourceUrl,
    )),
  });
}
