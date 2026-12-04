#!/usr/bin/env node

// cspell:ignore Colourspace
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { Sharp, SharpOptions } from "sharp";
import {
  CHECKED_ON,
  type CropPosition,
  detectFormat,
  type FitMode,
  type FitPlan,
  IMAGE_RULES,
  type ImageFacts,
  type ImageFormat,
  type ImageRule,
  imageIssues,
  planAspectFit,
} from "./image-rules.ts";

type SharpFactory = (
  input?: Buffer | SharpOptions,
  options?: SharpOptions,
) => Sharp;

interface CliConfig {
  input?: string;
  networks: string[];
  write: boolean;
  outDir?: string;
  slug?: string;
  fit: FitMode;
  position: CropPosition;
  padColour: string;
  alt?: string;
  credit?: string;
  approve: boolean;
  manifest?: string;
}

export interface VariantRecord {
  network: string;
  path: string;
  sha256: string;
  format: ImageFormat;
  width: number;
  height: number;
  bytes: number;
  operations: string[];
  /** True when the pixels were re-encoded with a lossy encoder. */
  lossy: boolean;
  approved: boolean;
  approvedAt?: string;
}

export interface ImageManifest {
  source: {
    path: string;
    sha256: string;
    format: ImageFormat | "other";
    width: number;
    height: number;
    bytes: number;
  };
  alt?: string;
  credit?: string;
  rulesCheckedOn: string;
  /** Networks that can use the source file unchanged. */
  sourceFits: string[];
  variants: VariantRecord[];
  updatedAt: string;
}

const JPEG_QUALITIES = [90, 85, 80, 75, 70];
const MAX_DOWNSCALE_STEPS = 10;
const DEFAULT_PAD_COLOUR = "#ffffff";

function printHelp(): void {
  console.log(`
Check an image against each network's requirements and, on request, write
a version for each network that needs one. The source file is never changed.

Usage:
  node prepare-image.ts --input <image> --to instagram,bluesky
  node prepare-image.ts --input <image> --to instagram --write --out-dir .posthaste/prepare-link --slug <slug>
  node prepare-image.ts --approve --manifest .posthaste/prepare-link/<slug>.images.json --to instagram

Options:
  --input <path>          Local source image.
  --to <networks>         Comma-separated networks. Default: every network with image rules.
  --write                 Write versions for networks that need them, and the manifest.
  --out-dir <dir>         Directory for versions and the manifest (with --write).
  --slug <slug>           File name stem: <slug>.<network>.<ext>, <slug>.images.json.
  --fit <crop|pad>        How to fix the aspect ratio. Default: crop.
  --position <pos>        Crop position: centre, top, bottom, left, right. Default: centre.
  --pad-colour <#rrggbb>  Border colour for --fit pad and for flattening transparency. Default: ${DEFAULT_PAD_COLOUR}.
  --alt <text>            Alt text to record in the manifest.
  --credit <text>         Image credit to record in the manifest.
  --approve               Mark versions as approved after the user has seen them.
  --manifest <path>       Manifest to update (with --approve).
  --help                  Show this help text.

Without --write, nothing is written. Versions are written as JPEG (quality 90,
4:4:4 chroma), or in the source format when it is allowed and only the aspect
ratio changes. EXIF orientation is applied, colours are converted to sRGB, and
metadata such as GPS location is removed. Rules checked on ${CHECKED_ON}.

Requires the sharp package in the current project: npm install --save-dev sharp
`);
}

function parseArgs(argv: string[]): CliConfig {
  const config: CliConfig = {
    networks: [],
    write: false,
    fit: "crop",
    position: "centre",
    padColour: DEFAULT_PAD_COLOUR,
    approve: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = (): string => {
      const value = argv[++index];
      if (!value) throw new Error(`${arg} needs a value.`);
      return value;
    };

    switch (arg) {
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;
      case "--input":
        config.input = next();
        break;
      case "--to":
        config.networks = next()
          .split(",")
          .map((n) => n.trim().toLowerCase())
          .filter(Boolean);
        break;
      case "--write":
        config.write = true;
        break;
      case "--out-dir":
        config.outDir = next();
        break;
      case "--slug":
        config.slug = next();
        break;
      case "--fit": {
        const value = next();
        if (value !== "crop" && value !== "pad")
          throw new Error("--fit must be crop or pad.");
        config.fit = value;
        break;
      }
      case "--position": {
        const value = next();
        if (!["centre", "top", "bottom", "left", "right"].includes(value))
          throw new Error(
            "--position must be centre, top, bottom, left, or right.",
          );
        config.position = value as CropPosition;
        break;
      }
      case "--pad-colour": {
        const value = next();
        if (!/^#[0-9a-f]{6}$/iu.test(value))
          throw new Error("--pad-colour must be #rrggbb.");
        config.padColour = value;
        break;
      }
      case "--alt":
        config.alt = next();
        break;
      case "--credit":
        config.credit = next();
        break;
      case "--approve":
        config.approve = true;
        break;
      case "--manifest":
        config.manifest = next();
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  const unknown = config.networks.filter((n) => !IMAGE_RULES[n]);
  if (unknown.length > 0) {
    throw new Error(
      `No image rules for: ${unknown.join(", ")}. Known: ${Object.keys(IMAGE_RULES).join(", ")}.`,
    );
  }
  if (config.networks.length === 0) config.networks = Object.keys(IMAGE_RULES);

  if (config.approve) {
    if (!config.manifest) throw new Error("--approve needs --manifest.");
    return config;
  }
  if (!config.input) throw new Error("--input is required.");
  if (config.write && (!config.outDir || !config.slug)) {
    throw new Error("--write needs --out-dir and --slug.");
  }
  return config;
}

export async function loadSharp(): Promise<SharpFactory> {
  try {
    const module = await import("sharp");
    return module.default as unknown as SharpFactory;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND") {
      throw new Error(
        "sharp is not installed in this project. Run `npm install --save-dev sharp` here, then rerun this command.",
      );
    }
    throw error;
  }
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

interface DecodedImage {
  data: Buffer;
  width: number;
  height: number;
  channels: 1 | 2 | 3 | 4;
  hasAlpha: boolean;
}

/** Decode once, losslessly, with EXIF orientation applied and sRGB colours. */
async function decode(
  sharp: SharpFactory,
  bytes: Buffer,
): Promise<DecodedImage> {
  const { data, info } = await sharp(bytes)
    .rotate()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data,
    width: info.width,
    height: info.height,
    channels: info.channels,
    hasAlpha: info.channels === 4 || info.channels === 2,
  };
}

function fromRaw(sharp: SharpFactory, image: DecodedImage): Sharp {
  return sharp(image.data, {
    raw: { width: image.width, height: image.height, channels: image.channels },
  });
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function chooseFormat(
  sourceFormat: ImageFormat | "other",
  rule: ImageRule,
  byteProblem: boolean,
): "jpeg" | "png" {
  if (sourceFormat === "png" && rule.formats.includes("png") && !byteProblem) {
    return "png";
  }
  return rule.formats.includes("jpeg") ? "jpeg" : "png";
}

async function encode(
  pipeline: Sharp,
  format: "jpeg" | "png",
  quality: number,
): Promise<Buffer> {
  return format === "jpeg"
    ? pipeline.clone().jpeg({ quality, chromaSubsampling: "4:4:4" }).toBuffer()
    : pipeline.clone().png({ compressionLevel: 9 }).toBuffer();
}

export interface VariantResult {
  bytes: Buffer;
  format: "jpeg" | "png";
  width: number;
  height: number;
  operations: string[];
  lossy: boolean;
}

/** Build the version of the image that fits the rule. */
export async function buildVariant(
  sharp: SharpFactory,
  source: Buffer,
  rule: ImageRule,
  options: { fit: FitMode; position: CropPosition; padColour: string },
): Promise<VariantResult> {
  const image = await decode(sharp, source);
  const sourceFormat = detectFormat(source);
  const operations: string[] = [];
  let width = image.width;
  let height = image.height;
  let pipeline = fromRaw(sharp, image);
  const background = { ...hexToRgb(options.padColour), alpha: 1 };

  const plan: FitPlan | undefined = planAspectFit(
    width,
    height,
    rule,
    options.fit,
    options.position,
  );
  if (plan?.crop) {
    pipeline = fromRaw(sharp, image).extract(plan.crop);
    operations.push(
      `crop ${plan.crop.width}x${plan.crop.height} at ${plan.crop.left},${plan.crop.top} (${options.position})`,
    );
  } else if (plan?.pad) {
    pipeline = fromRaw(sharp, image).extend({ ...plan.pad, background });
    operations.push(
      `pad top ${plan.pad.top}, bottom ${plan.pad.bottom}, left ${plan.pad.left}, right ${plan.pad.right} with ${options.padColour}`,
    );
  }
  if (plan) {
    width = plan.width;
    height = plan.height;
    // Materialise so later resizes act on the fitted image.
    const fitted = await pipeline.raw().toBuffer({ resolveWithObject: true });
    pipeline = sharp(fitted.data, {
      raw: {
        width: fitted.info.width,
        height: fitted.info.height,
        channels: fitted.info.channels,
      },
    });
  }

  if (rule.maxPixels !== undefined && width * height >= rule.maxPixels) {
    const scale = Math.sqrt((rule.maxPixels - 1) / (width * height));
    width = Math.floor(width * scale);
    height = Math.floor(height * scale);
    pipeline = pipeline.resize(width, height);
    operations.push(`resize to ${width}x${height} (pixel limit)`);
  }

  const byteProblem = source.length > rule.maxBytes;
  const format = chooseFormat(sourceFormat, rule, byteProblem);
  if (format === "jpeg" && image.hasAlpha) {
    pipeline = pipeline.flatten({ background: options.padColour });
    operations.push(`flatten transparency onto ${options.padColour}`);
  }

  let bytes = await encode(pipeline, format, JPEG_QUALITIES[0] as number);
  let quality = JPEG_QUALITIES[0] as number;
  if (format === "jpeg") {
    for (const next of JPEG_QUALITIES.slice(1)) {
      if (bytes.length <= rule.maxBytes) break;
      quality = next;
      bytes = await encode(pipeline, format, quality);
    }
  }

  let downscaled = false;
  for (
    let step = 0;
    bytes.length > rule.maxBytes && step < MAX_DOWNSCALE_STEPS;
    step += 1
  ) {
    width = Math.floor(width * 0.9);
    height = Math.floor(height * 0.9);
    bytes = await encode(
      pipeline.clone().resize(width, height),
      format,
      quality,
    );
    downscaled = true;
  }
  if (downscaled) operations.push(`resize to ${width}x${height} (byte limit)`);

  if (bytes.length > rule.maxBytes) {
    throw new Error(
      `${rule.network}: could not bring the image under ${rule.maxBytes} bytes.`,
    );
  }

  operations.push(
    format === "jpeg"
      ? `encode JPEG quality ${quality}, 4:4:4 chroma`
      : "encode PNG (lossless)",
  );

  return {
    bytes,
    format,
    width,
    height,
    operations,
    lossy: format === "jpeg",
  };
}

async function readManifest(path: string): Promise<ImageManifest | undefined> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as ImageManifest;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

async function approve(config: CliConfig): Promise<void> {
  const manifestPath = resolve(config.manifest as string);
  const manifest = await readManifest(manifestPath);
  if (!manifest) throw new Error(`Manifest not found: ${manifestPath}`);
  const approved: string[] = [];

  for (const variant of manifest.variants) {
    if (!config.networks.includes(variant.network)) continue;
    const bytes = await readFile(resolve(dirname(manifestPath), variant.path));
    if (sha256(bytes) !== variant.sha256) {
      throw new Error(
        `${variant.network}: ${variant.path} changed after it was written. Write it again and show it to the user before approval.`,
      );
    }
    variant.approved = true;
    variant.approvedAt = new Date().toISOString();
    approved.push(variant.network);
  }

  manifest.updatedAt = new Date().toISOString();
  await writeFile(
    manifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  console.log(JSON.stringify({ approved, manifest: manifestPath }, null, 2));
}

async function main(): Promise<void> {
  const config = parseArgs(process.argv.slice(2));

  if (config.approve) {
    await approve(config);
    return;
  }

  const sharp = await loadSharp();
  const inputPath = resolve(config.input as string);
  const source = await readFile(inputPath);
  const decoded = await decode(sharp, source);
  const facts: ImageFacts = {
    format: detectFormat(source),
    bytes: source.length,
    width: decoded.width,
    height: decoded.height,
  };
  const checks = config.networks.map((network) => {
    const rule = IMAGE_RULES[network] as ImageRule;
    return {
      network,
      issues: imageIssues(facts, rule),
      helperAttachesImages: rule.helperAttachesImages,
      ruleVerified: rule.verified,
    };
  });

  if (!config.write) {
    console.log(
      JSON.stringify(
        {
          source: { path: inputPath, ...facts },
          rulesCheckedOn: CHECKED_ON,
          checks,
        },
        null,
        2,
      ),
    );
    return;
  }

  const outDir = resolve(config.outDir as string);
  await mkdir(outDir, { recursive: true });
  const manifestPath = join(outDir, `${config.slug}.images.json`);
  const previous = await readManifest(manifestPath);
  const sourceSha = sha256(source);
  const keep =
    previous && previous.source.sha256 === sourceSha
      ? previous.variants.filter((v) => !config.networks.includes(v.network))
      : [];
  const variants: VariantRecord[] = [...keep];
  const sourceFits: string[] =
    previous && previous.source.sha256 === sourceSha
      ? previous.sourceFits.filter((n) => !config.networks.includes(n))
      : [];

  for (const check of checks) {
    if (check.issues.length === 0) {
      sourceFits.push(check.network);
      continue;
    }
    const rule = IMAGE_RULES[check.network] as ImageRule;
    const result = await buildVariant(sharp, source, rule, config);
    const fileName = `${config.slug}.${check.network}.${result.format === "jpeg" ? "jpg" : "png"}`;
    await writeFile(join(outDir, fileName), result.bytes);
    const remaining = imageIssues(
      {
        format: result.format,
        bytes: result.bytes.length,
        width: result.width,
        height: result.height,
      },
      rule,
    );
    if (remaining.length > 0) {
      throw new Error(
        `${check.network}: version still fails: ${remaining.join(" ")}`,
      );
    }
    variants.push({
      network: check.network,
      path: fileName,
      sha256: sha256(result.bytes),
      format: result.format,
      width: result.width,
      height: result.height,
      bytes: result.bytes.length,
      operations: result.operations,
      lossy: result.lossy,
      approved: false,
    });
  }

  const manifest: ImageManifest = {
    source: {
      path: inputPath,
      sha256: sourceSha,
      format: facts.format,
      width: decoded.width,
      height: decoded.height,
      bytes: source.length,
    },
    alt:
      config.alt ??
      (previous?.source.sha256 === sourceSha ? previous.alt : undefined),
    credit:
      config.credit ??
      (previous?.source.sha256 === sourceSha ? previous.credit : undefined),
    rulesCheckedOn: CHECKED_ON,
    sourceFits: [...new Set(sourceFits)].sort(),
    variants: variants.sort((a, b) => a.network.localeCompare(b.network)),
    updatedAt: new Date().toISOString(),
  };
  await writeFile(
    manifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  console.log(
    JSON.stringify(
      {
        manifest: manifestPath,
        sourceFits: manifest.sourceFits,
        variants: manifest.variants,
        checks,
      },
      null,
      2,
    ),
  );
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  });
}
