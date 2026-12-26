/**
 * Image requirements for each network, as this helper publishes to it.
 *
 * Values were checked against the linked sources on CHECKED_ON. `verified`
 * is false where no official number was found and the value is a
 * conservative helper budget. Formats are those that the publishing path
 * accepts: Crosspost networks accept only PNG, JPEG, and GIF, even when the
 * network itself accepts more.
 */

export type ImageFormat = "jpeg" | "png" | "gif" | "webp";

export interface ImageRule {
  network: string;
  formats: ImageFormat[];
  /** Largest file in bytes. */
  maxBytes: number;
  /** Width divided by height. */
  minAspect?: number;
  maxAspect?: number;
  /** The image must have fewer pixels than this. */
  maxPixels?: number;
  /** False when the helper does not attach images to this network yet. */
  helperAttachesImages: boolean;
  verified: boolean;
  sources: string[];
  notes: string;
}

export const CHECKED_ON = "2026-12-04";

/** Crosspost downloads --image-url files only up to 20 MB. */
const CROSSPOST_MAX_BYTES = 20 * 1024 * 1024;

export const IMAGE_RULES: Record<string, ImageRule> = {
  mastodon: {
    network: "mastodon",
    formats: ["jpeg", "png", "gif"],
    maxBytes: 16 * 1024 * 1024,
    helperAttachesImages: true,
    verified: true,
    sources: [
      "https://docs.joinmastodon.org/user/posting/",
      "https://docs.joinmastodon.org/entities/Instance/",
    ],
    notes:
      "Default server limit 16 MiB; each instance can set its own (GET /api/v2/instance). Mastodon downscales large images itself. GIFs must be smaller than 1280x720.",
  },
  bluesky: {
    network: "bluesky",
    formats: ["jpeg", "png", "gif"],
    maxBytes: 2_000_000,
    helperAttachesImages: true,
    verified: true,
    sources: [
      "https://github.com/bluesky-social/atproto/blob/main/packages/api/lexicons/app/bsky/embed/images.json",
    ],
    notes:
      "app.bsky.embed.images image blob maxSize is 2,000,000 bytes (formerly 1 MB). Link card thumbnails stay at 1,000,000 bytes.",
  },
  linkedin: {
    network: "linkedin",
    formats: ["jpeg", "png", "gif"],
    maxBytes: CROSSPOST_MAX_BYTES,
    maxPixels: 36_152_320,
    helperAttachesImages: true,
    verified: true,
    sources: [
      "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api",
    ],
    notes:
      "Fewer than 36,152,320 pixels; GIF up to 250 frames. No byte limit is documented, so the Crosspost download limit applies.",
  },
  tumblr: {
    network: "tumblr",
    formats: ["jpeg", "png", "gif", "webp"],
    maxBytes: 10 * 1024 * 1024,
    helperAttachesImages: true,
    verified: false,
    sources: ["https://github.com/tumblr/docs/blob/master/npf-spec.md"],
    notes:
      "No official upload size limit was found; 10 MB is a conservative helper budget from older Tumblr guidance.",
  },
  threads: {
    network: "threads",
    formats: ["jpeg", "png"],
    maxBytes: 8_000_000,
    minAspect: 1 / 10,
    maxAspect: 10,
    helperAttachesImages: true,
    verified: true,
    sources: ["https://developers.facebook.com/documentation/threads/posts"],
    notes:
      "Up to 8 MB, aspect ratio limit 10:1, width scaled to 320-1440 px, converted to sRGB. Needs a public image URL (--threads-image-url or --image-url); without one, the helper posts text with a link card.",
  },
  facebook: {
    network: "facebook",
    formats: ["jpeg", "png", "gif"],
    maxBytes: 4_000_000,
    helperAttachesImages: true,
    verified: false,
    sources: [
      "https://developers.facebook.com/docs/graph-api/reference/page/photos",
    ],
    notes: "Conservative helper budget of 4 MB for Page photos.",
  },
  instagram: {
    network: "instagram",
    formats: ["jpeg"],
    maxBytes: 8_000_000,
    minAspect: 0.8,
    maxAspect: 1.91,
    helperAttachesImages: true,
    verified: true,
    sources: [
      "https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media",
    ],
    notes:
      "JPEG only, up to 8 MB, aspect ratio 4:5 to 1.91:1. Needs a public HTTPS copy of the exact approved file.",
  },
  discord: {
    network: "discord",
    formats: ["jpeg", "png", "gif", "webp"],
    maxBytes: 20 * 1024 * 1024,
    helperAttachesImages: true,
    verified: true,
    sources: ["https://docs.discord.com/developers/reference#uploading-files"],
    notes:
      "Default upload limit 20 MiB for each file. Checked on 2026-12-26. A message with an image has no link preview.",
  },
};

export interface ImageFacts {
  format: ImageFormat | "other";
  bytes: number;
  width?: number;
  height?: number;
}

/** Detect the image format from its first bytes. */
export function detectFormat(bytes: Uint8Array): ImageFormat | "other" {
  const b = Buffer.from(bytes.subarray(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (
    b
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "png";
  if (["GIF87a", "GIF89a"].includes(b.toString("ascii", 0, 6))) return "gif";
  if (
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  return "other";
}

/** List every way the image breaks the rule. An empty list means it fits. */
export function imageIssues(facts: ImageFacts, rule: ImageRule): string[] {
  const issues: string[] = [];

  if (facts.format === "other" || !rule.formats.includes(facts.format)) {
    issues.push(
      `${rule.network} accepts ${rule.formats.map((f) => f.toUpperCase()).join(", ")}, not ${facts.format.toUpperCase()}.`,
    );
  }

  if (facts.bytes > rule.maxBytes) {
    issues.push(
      `${rule.network} accepts at most ${rule.maxBytes} bytes; the image has ${facts.bytes}.`,
    );
  }

  if (facts.width && facts.height) {
    const aspect = facts.width / facts.height;
    if (rule.minAspect !== undefined && aspect < rule.minAspect) {
      issues.push(
        `${rule.network} needs an aspect ratio of at least ${rule.minAspect.toFixed(2)}; the image is ${aspect.toFixed(3)} (${facts.width}x${facts.height}).`,
      );
    }
    if (rule.maxAspect !== undefined && aspect > rule.maxAspect) {
      issues.push(
        `${rule.network} needs an aspect ratio of at most ${rule.maxAspect.toFixed(2)}; the image is ${aspect.toFixed(3)} (${facts.width}x${facts.height}).`,
      );
    }
    if (
      rule.maxPixels !== undefined &&
      facts.width * facts.height >= rule.maxPixels
    ) {
      issues.push(
        `${rule.network} needs fewer than ${rule.maxPixels} pixels; the image has ${facts.width * facts.height}.`,
      );
    }
  }

  return issues;
}

export type FitMode = "crop" | "pad";

export interface FitPlan {
  /** Crop box in source pixels, when cropping. */
  crop?: { left: number; top: number; width: number; height: number };
  /** Borders to add, when padding. */
  pad?: { top: number; bottom: number; left: number; right: number };
  width: number;
  height: number;
}

export type CropPosition = "centre" | "top" | "bottom" | "left" | "right";

/**
 * Plan the smallest change that brings the aspect ratio into the rule's
 * range. Cropping keeps the largest box with the nearest allowed ratio;
 * padding adds the fewest border pixels. Returns undefined when the ratio
 * already fits.
 */
export function planAspectFit(
  width: number,
  height: number,
  rule: Pick<ImageRule, "minAspect" | "maxAspect">,
  mode: FitMode,
  position: CropPosition = "centre",
): FitPlan | undefined {
  const aspect = width / height;
  const tooWide = rule.maxAspect !== undefined && aspect > rule.maxAspect;
  const tooTall = rule.minAspect !== undefined && aspect < rule.minAspect;

  if (!tooWide && !tooTall) return undefined;

  if (mode === "crop") {
    if (tooWide) {
      const newWidth = Math.floor(height * (rule.maxAspect as number));
      const spare = width - newWidth;
      const left =
        position === "left"
          ? 0
          : position === "right"
            ? spare
            : Math.floor(spare / 2);
      return {
        crop: { left, top: 0, width: newWidth, height },
        width: newWidth,
        height,
      };
    }
    const newHeight = Math.floor(width / (rule.minAspect as number));
    const spare = height - newHeight;
    const top =
      position === "top"
        ? 0
        : position === "bottom"
          ? spare
          : Math.floor(spare / 2);
    return {
      crop: { left: 0, top, width, height: newHeight },
      width,
      height: newHeight,
    };
  }

  if (tooWide) {
    const newHeight = Math.ceil(width / (rule.maxAspect as number));
    const extra = newHeight - height;
    const top = Math.floor(extra / 2);
    return {
      pad: { top, bottom: extra - top, left: 0, right: 0 },
      width,
      height: newHeight,
    };
  }

  const newWidth = Math.ceil(height * (rule.minAspect as number));
  const extra = newWidth - width;
  const left = Math.floor(extra / 2);
  return {
    pad: { top: 0, bottom: 0, left, right: extra - left },
    width: newWidth,
    height,
  };
}
