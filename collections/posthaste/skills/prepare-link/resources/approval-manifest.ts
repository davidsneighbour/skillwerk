/**
 * Approval manifest for one article: what the user approved, recorded as
 * hashes, so that a later publish can prove it sends the same text, image,
 * and alt text to the same networks.
 */

import { createHash } from "node:crypto";

export const APPROVAL_MANIFEST_VERSION = 1;

export interface ApprovedText {
  /** The draft file as it was given, for people only. Not compared. */
  file?: string;
  /** SHA-256 of the exact text that is sent (trimmed, like the coordinator). */
  sha256: string;
  characters: number;
}

export interface ApprovedImage {
  source: "file" | "url";
  /** Path or URL as it was given, for people only. Not compared. */
  location: string;
  /** SHA-256 of the image bytes (for a URL, of the downloaded bytes). */
  sha256: string;
  bytes: number;
}

export interface ApprovalManifest {
  version: typeof APPROVAL_MANIFEST_VERSION;
  canonicalUrl: string;
  approvedAt: string;
  /** The networks the drafts are for. A run may publish to a subset. */
  networks: string[];
  drafts: Record<string, ApprovedText>;
  images: Record<string, ApprovedImage>;
  imageAlt?: string;
}

export interface ImageContent {
  source: "file" | "url";
  location: string;
  data: Uint8Array;
}

/** What one network would receive now. */
export interface NetworkContent {
  file?: string;
  text: string;
  image?: ImageContent;
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function approvedText(content: NetworkContent): ApprovedText {
  return {
    ...(content.file ? { file: content.file } : {}),
    sha256: sha256Hex(content.text),
    characters: [...content.text].length,
  };
}

export function approvedImage(image: ImageContent): ApprovedImage {
  return {
    source: image.source,
    location: image.location,
    sha256: sha256Hex(image.data),
    bytes: image.data.length,
  };
}

export function buildApprovalManifest(input: {
  canonicalUrl: string;
  content: Record<string, NetworkContent>;
  imageAlt?: string;
  approvedAt?: Date;
}): ApprovalManifest {
  const networks = Object.keys(input.content);
  if (networks.length === 0) {
    throw new Error("An approval needs at least one network.");
  }
  const drafts: Record<string, ApprovedText> = {};
  const images: Record<string, ApprovedImage> = {};
  for (const [network, content] of Object.entries(input.content)) {
    drafts[network] = approvedText(content);
    if (content.image) images[network] = approvedImage(content.image);
  }
  const imageAlt = input.imageAlt?.trim();
  return {
    version: APPROVAL_MANIFEST_VERSION,
    canonicalUrl: input.canonicalUrl,
    approvedAt: (input.approvedAt ?? new Date()).toISOString(),
    networks,
    drafts,
    images,
    ...(Object.keys(images).length > 0 && imageAlt ? { imageAlt } : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const SHA256 = /^[a-f0-9]{64}$/u;

/** Parse and check a manifest. The error names the file, never its content. */
export function parseApprovalManifest(
  json: string,
  path: string,
): ApprovalManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error(`Approval manifest ${path} is not valid JSON.`);
  }
  const invalid = (reason: string): Error =>
    new Error(
      `Approval manifest ${path} is not usable: ${reason}. Record the approval again with --record-approval after the user approves the post.`,
    );
  if (!isRecord(parsed)) throw invalid("not a JSON object");
  if (parsed.version !== APPROVAL_MANIFEST_VERSION)
    throw invalid(`unknown version ${String(parsed.version)}`);
  if (typeof parsed.canonicalUrl !== "string" || !parsed.canonicalUrl)
    throw invalid("no canonicalUrl");
  if (
    !Array.isArray(parsed.networks) ||
    parsed.networks.length === 0 ||
    !parsed.networks.every((network) => typeof network === "string")
  )
    throw invalid("no networks");
  if (!isRecord(parsed.drafts) || !isRecord(parsed.images))
    throw invalid("no drafts or images");
  for (const network of parsed.networks as string[]) {
    const draft = parsed.drafts[network];
    if (!isRecord(draft) || typeof draft.sha256 !== "string")
      throw invalid(`no draft hash for ${network}`);
    if (!SHA256.test(draft.sha256))
      throw invalid(`bad draft hash for ${network}`);
  }
  for (const [network, image] of Object.entries(parsed.images)) {
    if (
      !isRecord(image) ||
      typeof image.sha256 !== "string" ||
      !SHA256.test(image.sha256)
    )
      throw invalid(`bad image hash for ${network}`);
  }
  if (parsed.imageAlt !== undefined && typeof parsed.imageAlt !== "string")
    throw invalid("imageAlt is not text");
  return parsed as unknown as ApprovalManifest;
}

/**
 * Split the networks requested for this run into approved and not approved.
 * An empty request means "every approved network".
 */
export function approvedRunNetworks(
  manifest: Pick<ApprovalManifest, "networks">,
  requested: string[],
): { networks: string[]; notApproved: string[] } {
  if (requested.length === 0) {
    return { networks: [...manifest.networks], notApproved: [] };
  }
  return {
    networks: requested.filter((network) =>
      manifest.networks.includes(network),
    ),
    notApproved: requested.filter(
      (network) => !manifest.networks.includes(network),
    ),
  };
}

/** Approved networks that are not in this run and not posted yet. */
export function pendingNetworks(
  manifest: Pick<ApprovalManifest, "networks">,
  runNetworks: string[],
  postedNetworks: string[],
): string[] {
  return manifest.networks.filter(
    (network) =>
      !runNetworks.includes(network) && !postedNetworks.includes(network),
  );
}

/** Compare two canonical URLs, ignoring a trailing slash difference only. */
export function sameArticle(approved: string, current: string): boolean {
  const normalise = (value: string): string =>
    value.trim().replace(/\/+$/u, "");
  return normalise(approved) === normalise(current);
}

/**
 * Compare what each network would receive now with the approval. Returns one
 * line for each difference; an empty list means the content is unchanged.
 * Pass `undefined` as an image hash when it cannot be checked (a URL in a dry
 * run); that network's image is then reported in `unchecked`.
 */
export function compareWithApproval(
  manifest: ApprovalManifest,
  current: Record<
    string,
    { file?: string; text: string; imageSha256?: string | null }
  >,
  imageAlt: string | undefined,
): { problems: string[]; unchecked: string[] } {
  const problems: string[] = [];
  const unchecked: string[] = [];
  let anyImage = false;

  for (const [network, content] of Object.entries(current)) {
    const draft = manifest.drafts[network];
    if (!draft) {
      problems.push(`${network}: no approved draft.`);
      continue;
    }
    if (sha256Hex(content.text) !== draft.sha256) {
      problems.push(
        `${network}: the text changed after approval${content.file ? ` (${content.file})` : ""}.`,
      );
    }

    const approved = manifest.images[network];
    if (approved) anyImage = true;
    if (content.imageSha256 === undefined) {
      if (approved) unchecked.push(network);
      continue;
    }
    if (content.imageSha256 !== null) anyImage = true;
    if (approved && content.imageSha256 === null) {
      problems.push(`${network}: the approved image is missing.`);
    } else if (!approved && content.imageSha256 !== null) {
      problems.push(`${network}: an image was added after approval.`);
    } else if (approved && content.imageSha256 !== approved.sha256) {
      problems.push(`${network}: the image changed after approval.`);
    }
  }

  if (anyImage && (imageAlt?.trim() ?? "") !== (manifest.imageAlt ?? "")) {
    problems.push("The alt text changed after approval.");
  }

  return { problems, unchecked };
}
