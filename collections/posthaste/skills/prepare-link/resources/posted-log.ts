/**
 * The shared "Posthaste posted" log: one JSON object per line. Used by the
 * publisher, the duplicate check, and the manual-post recorder, so that all
 * three read and write the same format.
 */
import { appendFile, mkdir, readFile } from "node:fs/promises";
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

export async function appendRecord(
  logPath: string,
  record: PostedRecord,
): Promise<void> {
  await mkdir(dirname(logPath), { recursive: true });
  await appendFile(logPath, `${JSON.stringify(record)}\n`, "utf8");
}
