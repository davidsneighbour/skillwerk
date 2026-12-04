/**
 * The shared "Posthaste posted" log: one JSON object per line. Used by the
 * publisher, the duplicate check, and the manual-post recorder, so that all
 * three read and write the same format.
 */
import { appendFile, mkdir, open, readFile } from "node:fs/promises";
import { dirname } from "node:path";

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

/** Read the log. A missing file is an empty log; malformed lines are skipped. */
export async function readLog(logPath: string): Promise<PostedRecord[]> {
  let content: string;
  try {
    content = await readFile(logPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const records: PostedRecord[] = [];
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      records.push(JSON.parse(trimmed) as PostedRecord);
    } catch {
      // Skip a malformed line; the log is append-only and must stay usable.
    }
  }
  return records;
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

export async function appendRecord(
  logPath: string,
  record: PostedRecord,
): Promise<void> {
  await mkdir(dirname(logPath), { recursive: true });
  // A log edited by hand can lack the final newline; do not join two records.
  const separator = (await endsWithNewline(logPath)) ? "" : "\n";
  await appendFile(logPath, `${separator}${JSON.stringify(record)}\n`, "utf8");
}
