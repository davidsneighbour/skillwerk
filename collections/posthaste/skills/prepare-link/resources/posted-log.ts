/**
 * The shared "Posthaste posted" log: one JSON object per line. Used by the
 * publisher, the duplicate check, and the manual-post recorder, so that all
 * three read and write the same format.
 *
 * New publications are social activity events, schema version 1
 * (activity-event.v1.schema.json). Older lines keep the legacy format and are
 * never rewritten. The reader turns both into `PostedRecord`.
 */
// cspell:ignore uuidv
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { appendFile, mkdir, open, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type HooksConfig,
  runEventHook,
} from "../../posthaste-config/resources/hooks.ts";

export interface NetworkPostRecord {
  url: string;
  /** Platform post ID, kept apart from the public URL. */
  id?: string;
  postedAt: string;
  /** True when a person published the post and it was recorded afterwards. */
  manual?: boolean;
}

export interface PostedRecord {
  url: string;
  canonicalUrl?: string;
  mastodonUrl?: string;
  postedAt?: string;
  message?: string;
  networks?: Record<string, NetworkPostRecord>;
  messages?: Record<string, string>;
  /** Read-back results from `--verify --record`; never used for deduplication. */
  verifiedAt?: string;
  verification?: Record<string, NetworkVerification>;
}

export interface NetworkVerification {
  status: "verified" | "ambiguous" | "unverified" | "submitted";
  postUrl: string;
  publicUrl?: string;
  checkedAt: string;
  reasons: string[];
}

export function normaliseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "").toLowerCase();
}

export interface PublicationPart {
  role: "comment" | "thread-segment";
  url?: string;
  remoteId?: string;
}

export interface Publication {
  network: string;
  url?: string;
  remoteId?: string;
  parts?: PublicationPart[];
}

export type FailureCode =
  | "auth"
  | "rate-limit"
  | "network"
  | "validation"
  | "rejected"
  | "unknown";

/** One activity event, schema version 1. */
export interface ActivityEvent {
  schemaVersion: 1;
  id: string;
  type: "publication.created" | "publication.failed";
  occurredAt: string;
  producer: { name: "posthaste"; version?: string };
  runId?: string;
  source: { url: string; canonicalUrl?: string };
  publication: Publication;
  content?: { text?: string; sha256: string; length: number };
  failure?: { message: string; code: FailureCode };
  extensions?: { posthaste: PosthasteExtension };
}

interface PosthasteExtension {
  /** True when a person published the post and it was recorded afterwards. */
  manual?: boolean;
  /** Address of the post when it is not an http URL, such as `nostr:note1...`. */
  uri?: string;
}

/** How many lines of each kind the log has. */
export interface LogCounts {
  legacy: number;
  /** Version 1 events by type. */
  events: Record<string, number>;
  /** Events with a schema version above 1. */
  newerVersion: number;
  /** Lines that are not valid JSON or not a known record. */
  skipped: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

/**
 * The posted record of a `publication.created` event. It uses only fields that
 * keep their meaning in later schema versions as required input.
 */
function recordFromEvent(
  event: Record<string, unknown>,
): PostedRecord | undefined {
  if (event.type !== "publication.created") return undefined;
  const source = isObject(event.source) ? event.source : {};
  const publication = isObject(event.publication) ? event.publication : {};
  const canonicalUrl = text(source.canonicalUrl);
  const url = text(source.url) ?? canonicalUrl;
  const network = text(publication.network);
  if (!url || !network) return undefined;

  const extensions = isObject(event.extensions) ? event.extensions : {};
  const extension = isObject(extensions.posthaste) ? extensions.posthaste : {};
  const content = isObject(event.content) ? event.content : {};
  const id = text(publication.remoteId);
  const message = text(content.text);
  const postedAt = text(event.occurredAt) ?? "";
  return {
    url,
    ...(canonicalUrl ? { canonicalUrl } : {}),
    postedAt,
    ...(message ? { message } : {}),
    networks: {
      [network]: {
        url: text(publication.url) ?? text(extension.uri) ?? "unknown",
        ...(id ? { id } : {}),
        postedAt,
        ...(extension.manual === true ? { manual: true } : {}),
      },
    },
  };
}

/** Legacy fields with a wrong type must not stop the duplicate check. */
function legacyRecord(
  value: Record<string, unknown>,
): PostedRecord | undefined {
  if (typeof value.url !== "string") return undefined;
  const record = { ...value };
  if (typeof record.canonicalUrl !== "string") delete record.canonicalUrl;
  if (!isObject(record.networks)) delete record.networks;
  return record as unknown as PostedRecord;
}

/** Parse log content. It never throws: unusable lines are skipped and counted. */
export function parseLog(content: string): {
  records: PostedRecord[];
  counts: LogCounts;
} {
  const records: PostedRecord[] = [];
  const counts: LogCounts = {
    legacy: 0,
    events: {},
    newerVersion: 0,
    skipped: 0,
  };
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let value: unknown;
    try {
      value = JSON.parse(trimmed);
    } catch {
      counts.skipped += 1;
      continue;
    }
    if (!isObject(value)) {
      counts.skipped += 1;
      continue;
    }

    let record: PostedRecord | undefined;
    if (!("schemaVersion" in value)) {
      record = legacyRecord(value);
      if (record) counts.legacy += 1;
      else counts.skipped += 1;
    } else {
      const version = value.schemaVersion;
      const type = text(value.type);
      if (typeof version !== "number" || version < 1 || !type) {
        counts.skipped += 1;
        continue;
      }
      record = recordFromEvent(value);
      if (version > 1) counts.newerVersion += 1;
      else counts.events[type] = (counts.events[type] ?? 0) + 1;
    }
    if (record) records.push(record);
  }
  return { records, counts };
}

/** Read the log with its line counts. A missing file is an empty log. */
export async function readLogWithCounts(
  logPath: string,
): Promise<ReturnType<typeof parseLog>> {
  let content = "";
  try {
    content = await readFile(logPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return parseLog(content);
}

export async function readLog(logPath: string): Promise<PostedRecord[]> {
  return (await readLogWithCounts(logPath)).records;
}

export function recordMatchesUrl(record: PostedRecord, url: string): boolean {
  const target = normaliseUrl(url);
  return (
    normaliseUrl(record.url) === target ||
    (record.canonicalUrl !== undefined &&
      normaliseUrl(record.canonicalUrl) === target)
  );
}

export function hasPostedNetwork(
  record: PostedRecord,
  network: string,
): boolean {
  if (record.networks?.[network]) return true;
  return network === "mastodon" && Boolean(record.mastodonUrl);
}

/** Networks from `networks` that the log already has for `url`. */
export function alreadyPostedNetworks<T extends string>(
  records: PostedRecord[],
  url: string | undefined,
  networks: readonly T[],
): T[] {
  if (!url) return [];
  return networks.filter((network) =>
    records.some(
      (record) =>
        recordMatchesUrl(record, url) && hasPostedNetwork(record, network),
    ),
  );
}

/** True for a missing or empty file, or one whose last byte is a newline. */
async function endsWithNewline(logPath: string): Promise<boolean> {
  let file: Awaited<ReturnType<typeof open>>;
  try {
    file = await open(logPath, "r");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return true;
    throw error;
  }
  try {
    const { size } = await file.stat();
    if (size === 0) return true;
    const last = Buffer.alloc(1);
    await file.read(last, 0, 1, size - 1);
    return last[0] === 0x0a;
  } finally {
    await file.close();
  }
}

/** Append one line. An existing line is never changed. */
export async function appendRecord(
  logPath: string,
  record: PostedRecord | ActivityEvent,
): Promise<void> {
  await mkdir(dirname(logPath), { recursive: true });
  // A log edited by hand can lack the final newline; do not join two records.
  const separator = (await endsWithNewline(logPath)) ? "" : "\n";
  await appendFile(logPath, `${separator}${JSON.stringify(record)}\n`, "utf8");
}

/**
 * Append an event, then give it to the `[hooks].after_event` program of the
 * global configuration. Only a log that cannot be written is an error.
 */
export async function recordEvent(
  logPath: string,
  event: ActivityEvent,
  hooks: HooksConfig | undefined,
): Promise<void> {
  await appendRecord(logPath, event);
  const warning = await runEventHook(hooks?.after_event, event);
  if (warning) console.error(warning);
}

/** Show that hooks from a project or explicit file do not run. */
export function warnIgnoredHooks(warnings: readonly string[]): void {
  for (const warning of warnings) {
    if (warning.startsWith("Setting hooks "))
      console.error(`Warning: ${warning}`);
  }
}

/** A time-ordered UUID, version 7 (RFC 9562). */
export function uuidv7(now = Date.now()): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(now, 0, 6);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  return bytes
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/u, "$1-$2-$3-$4-$5");
}

/**
 * The Posthaste release, from the collection's package.json. Undefined when
 * the skill is installed without its collection.
 */
function producerVersion(): string | undefined {
  try {
    const path = join(
      dirname(fileURLToPath(import.meta.url)),
      "../../../package.json",
    );
    const json = JSON.parse(readFileSync(path, "utf8")) as {
      name?: unknown;
      version?: unknown;
    };
    return json.name === "@davidsneighbour/posthaste"
      ? text(json.version)
      : undefined;
  } catch {
    return undefined;
  }
}

export interface EventInput {
  sourceUrl: string;
  canonicalUrl?: string;
  runId?: string;
  publication: Publication;
  /** The complete text. */
  message?: string;
  /** False when the text is not public; then only its hash is stored. */
  messagePublished?: boolean;
  /** Present for a failed attempt. */
  failure?: { message: string; code: FailureCode };
  extension?: PosthasteExtension;
}

const MAX_FAILURE_LENGTH = 1000;

/** Build a `publication.created` event, or `publication.failed` with `failure`. */
export function publicationEvent(input: EventInput): ActivityEvent {
  const { canonicalUrl, extension, failure, message, runId } = input;
  const version = producerVersion();
  // The log can be public: text that no network shows must not be in it.
  const publicText = !failure && input.messagePublished !== false;
  return {
    schemaVersion: 1,
    id: uuidv7(),
    type: failure ? "publication.failed" : "publication.created",
    occurredAt: new Date().toISOString(),
    producer: { name: "posthaste", ...(version ? { version } : {}) },
    ...(runId ? { runId } : {}),
    source: { url: input.sourceUrl, ...(canonicalUrl ? { canonicalUrl } : {}) },
    publication: input.publication,
    ...(message !== undefined
      ? {
          content: {
            ...(publicText ? { text: message } : {}),
            sha256: createHash("sha256").update(message, "utf8").digest("hex"),
            length: [...message].length,
          },
        }
      : {}),
    ...(failure
      ? {
          failure: {
            message: [...failure.message].slice(0, MAX_FAILURE_LENGTH).join(""),
            code: failure.code,
          },
        }
      : {}),
    ...(extension && Object.keys(extension).length > 0
      ? { extensions: { posthaste: extension } }
      : {}),
  };
}
