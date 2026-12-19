import { createHash } from "node:crypto";
import {
  appendFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { projectRoot } from "./config.ts";
import type { FettleConfig, FettleEvent, Finding } from "./types.ts";

function reportsPath(config: FettleConfig, ...parts: string[]): string {
  return resolve(projectRoot, config.reportsDirectory, ...parts);
}

export function fingerprint(...parts: Array<string | undefined>): string {
  return createHash("sha256")
    .update(parts.filter(Boolean).join("\0"))
    .digest("hex")
    .slice(0, 20);
}

const eventFilePattern = /^(\d{4}-\d{2}-\d{2})\.ndjson$/;
const dayInMilliseconds = 86_400_000;

/** The oldest day (YYYY-MM-DD, UTC) whose raw event file is still retained. */
export function retentionCutoff(
  config: FettleConfig,
  now = new Date(),
): string {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return new Date(
    today - config.observation.rawLogRetentionDays * dayInMilliseconds,
  )
    .toISOString()
    .slice(0, 10);
}

async function fileSize(path: string): Promise<number | undefined> {
  try {
    return (await stat(path)).size;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

/**
 * Deletes raw event files older than observation.rawLogRetentionDays and
 * returns the names of the deleted files. Other files are left alone.
 */
export async function pruneEvents(
  config: FettleConfig,
  now = new Date(),
): Promise<string[]> {
  const directory = reportsPath(config, "events");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const cutoff = retentionCutoff(config, now);
  const expired = names.filter((name) => {
    const day = name.match(eventFilePattern)?.[1];
    return day !== undefined && day < cutoff;
  });
  for (const name of expired)
    await rm(resolve(directory, name), { force: true });
  return expired.sort();
}

/**
 * Appends one event to the file of its day. The first event of a new day
 * also prunes expired files, so capture stays cheap. A day file stops growing
 * at observation.maximumEventFileBytes: the event that would cross the limit
 * is replaced by one capture-limit marker, and later events of that day are
 * dropped. Returns false when the event was not stored.
 */
export async function appendEvent(
  config: FettleConfig,
  event: FettleEvent,
  now = new Date(),
): Promise<boolean> {
  const path = reportsPath(
    config,
    "events",
    `${event.timestamp.slice(0, 10)}.ndjson`,
  );
  await mkdir(dirname(path), { recursive: true });
  const size = await fileSize(path);
  if (size === undefined) await pruneEvents(config, now);
  const limit = config.observation.maximumEventFileBytes;
  if ((size ?? 0) >= limit) return false;
  let line = `${JSON.stringify(event)}\n`;
  let stored = true;
  if ((size ?? 0) + Buffer.byteLength(line) > limit) {
    const marker: FettleEvent = {
      id: `${event.id}-limit`,
      timestamp: event.timestamp,
      host: event.host,
      executionId: event.executionId,
      kind: "capture-limit",
      outcome: "unknown",
      operation: "capture-limit",
      data: { maximumEventFileBytes: limit },
    };
    line = `${JSON.stringify(marker)}\n`;
    stored = false;
  }
  await appendFile(path, line, { encoding: "utf8", mode: 0o600 });
  return stored;
}

/**
 * Reads retained events, oldest first. Files older than the retention period
 * and lines that are not valid JSON (for example a write that a killed hook
 * left incomplete) are skipped. Returns at most observation.maximumEvents
 * events, keeping the newest.
 */
export async function readEvents(
  config: FettleConfig,
  since?: Date,
  now = new Date(),
): Promise<FettleEvent[]> {
  const directory = reportsPath(config, "events");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const cutoff = retentionCutoff(config, now);
  const events: FettleEvent[] = [];
  for (const name of names.sort()) {
    const day = name.match(eventFilePattern)?.[1];
    if (day === undefined || day < cutoff) continue;
    const lines = (await readFile(resolve(directory, name), "utf8"))
      .split("\n")
      .filter(Boolean);
    for (const line of lines) {
      let event: FettleEvent;
      try {
        event = JSON.parse(line) as FettleEvent;
      } catch {
        continue;
      }
      if (!since || new Date(event.timestamp) >= since) events.push(event);
    }
  }
  return events.slice(-config.observation.maximumEvents);
}

export async function readFindings(config: FettleConfig): Promise<Finding[]> {
  try {
    return JSON.parse(
      await readFile(reportsPath(config, "findings.json"), "utf8"),
    ) as Finding[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function mergeFindings(
  config: FettleConfig,
  detected: Finding[],
): Promise<Finding[]> {
  const existing = await readFindings(config);
  let nextNumber =
    existing.reduce(
      (maximum, finding) => Math.max(maximum, Number(finding.id.slice(4))),
      0,
    ) + 1;
  for (const candidate of detected) {
    const match = existing.find(
      (finding) =>
        finding.fingerprint === candidate.fingerprint &&
        finding.status === "open",
    );
    if (match) {
      match.lastSeen = candidate.lastSeen;
      match.occurrences = Math.max(match.occurrences, candidate.occurrences);
      match.evidence = [...new Set([...match.evidence, ...candidate.evidence])];
    } else {
      candidate.id = `FTL-${String(nextNumber).padStart(4, "0")}`;
      nextNumber += 1;
      existing.push(candidate);
    }
  }
  const path = reportsPath(config, "findings.json");
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(existing, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  await rename(temporary, path);
  return existing;
}

export async function writeReport(
  config: FettleConfig,
  persona: string,
  report: object,
): Promise<string> {
  const directory = reportsPath(config, persona);
  await mkdir(directory, { recursive: true });
  const path = resolve(
    directory,
    `${new Date().toISOString().replaceAll(":", "-")}.json`,
  );
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  return path;
}
