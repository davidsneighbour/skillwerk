import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { reportsPath, writeJsonAtomic } from "./storage.ts";
import type { FettleConfig, FettleEvent, Finding } from "./types.ts";

/**
 * One day of observation, kept beyond raw-log retention. It holds counts only,
 * never payloads, so it is safe to keep.
 */
export interface DaySummary {
  date: string;
  events: number;
  failures: number;
  /** Median capture time in milliseconds for the events of the day that recorded it. */
  captureMedianMs?: number;
  /** Occurrences per finding fingerprint on this day. */
  findings: Record<string, number>;
}

const day = (timestamp: string): string => timestamp.slice(0, 10);

function historyPath(config: FettleConfig): string {
  return join(reportsPath(config), "history.json");
}

export async function readHistory(config: FettleConfig): Promise<DaySummary[]> {
  try {
    const parsed = JSON.parse(
      await readFile(historyPath(config), "utf8"),
    ) as unknown;
    return Array.isArray(parsed) ? (parsed as DaySummary[]) : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export function percentile(
  values: number[],
  share: number,
): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(share * sorted.length) - 1),
  );
  return sorted[index];
}

/** Builds one summary per day from the retained events and the findings that cite them. */
export function summariseDays(
  events: FettleEvent[],
  findings: Finding[],
): DaySummary[] {
  const days = new Map<string, DaySummary>();
  const times = new Map<string, number[]>();
  const byId = new Map<string, FettleEvent>();
  for (const event of events) {
    byId.set(event.id, event);
    const date = day(event.timestamp);
    const summary = days.get(date) ?? {
      date,
      events: 0,
      failures: 0,
      findings: {},
    };
    summary.events += 1;
    if (event.outcome === "failure") summary.failures += 1;
    days.set(date, summary);
    if (typeof event.captureMs === "number")
      times.set(date, [...(times.get(date) ?? []), event.captureMs]);
  }
  for (const finding of findings) {
    for (const id of finding.evidence) {
      const event = byId.get(id);
      if (!event) continue;
      const summary = days.get(day(event.timestamp));
      if (!summary) continue;
      summary.findings[finding.fingerprint] =
        (summary.findings[finding.fingerprint] ?? 0) + 1;
    }
  }
  for (const [date, values] of times) {
    const summary = days.get(date);
    const median = percentile(values, 0.5);
    if (summary && median !== undefined) summary.captureMedianMs = median;
  }
  return [...days.values()];
}

/**
 * Stores the new day summaries. A day that is still in the raw logs is
 * replaced, because the new summary sees at least as many events; a day whose
 * raw logs have expired keeps its earlier summary.
 */
export async function updateHistory(
  config: FettleConfig,
  summaries: DaySummary[],
): Promise<DaySummary[]> {
  const history = new Map(
    (await readHistory(config)).map((item) => [item.date, item]),
  );
  for (const summary of summaries) history.set(summary.date, summary);
  const result = [...history.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  await writeJsonAtomic(historyPath(config), result);
  return result;
}

export interface RulePrecision {
  rule: string;
  findings: number;
  invalid: number;
  /** Share of judged findings that were not false positives; undefined until a finding is judged. */
  precision?: number;
}

/**
 * Detector precision per rule. A finding counts as judged when it is resolved
 * or invalid; open findings are not judged yet.
 */
export function precision(findings: Finding[]): RulePrecision[] {
  const rules = new Map<
    string,
    { findings: number; invalid: number; judged: number }
  >();
  for (const finding of findings) {
    const rule = finding.originalRule ?? finding.rule;
    const entry = rules.get(rule) ?? { findings: 0, invalid: 0, judged: 0 };
    entry.findings += 1;
    if (finding.status === "invalid") entry.invalid += 1;
    if (finding.status !== "open") entry.judged += 1;
    rules.set(rule, entry);
  }
  return [...rules.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([rule, entry]) => ({
      rule,
      findings: entry.findings,
      invalid: entry.invalid,
      ...(entry.judged > 0
        ? {
            precision:
              Math.round(
                ((entry.judged - entry.invalid) / entry.judged) * 100,
              ) / 100,
          }
        : {}),
    }));
}

export interface Overhead {
  samples: number;
  medianMs?: number;
  p95Ms?: number;
  maximumMs?: number;
}

/** Fettle's own hook overhead, from the capture times of the retained events. */
export function overhead(events: FettleEvent[]): Overhead {
  const values = events
    .map((event) => event.captureMs)
    .filter((item): item is number => typeof item === "number");
  return {
    samples: values.length,
    ...(values.length > 0
      ? {
          medianMs: percentile(values, 0.5),
          p95Ms: percentile(values, 0.95),
          maximumMs: Math.max(...values),
        }
      : {}),
  };
}

export interface Window {
  /** First day in the window. */
  from: string;
  /** Last day in the window; when it is before `from`, the window is empty. */
  to: string;
  /** Days in the window with a summary; days without one were not observed. */
  observedDays: number;
  occurrences: number;
  perDay?: number;
}

export interface Comparison {
  finding: string;
  change: { at: string; reference?: string };
  before: Window;
  after: Window;
  verdict: "fewer" | "more" | "unchanged" | "insufficient data";
  statement: string;
}

const millisecondsPerDay = 86_400_000;

function window(
  history: DaySummary[],
  fingerprint: string,
  from: Date,
  to: Date,
): Window {
  const first = day(from.toISOString());
  const last = day(to.toISOString());
  const days = history.filter((item) => item.date >= first && item.date < last);
  const occurrences = days.reduce(
    (sum, item) => sum + (item.findings[fingerprint] ?? 0),
    0,
  );
  return {
    from: first,
    to: day(new Date(to.getTime() - millisecondsPerDay).toISOString()),
    observedDays: days.length,
    occurrences,
    ...(days.length > 0
      ? { perDay: Math.round((occurrences / days.length) * 100) / 100 }
      : {}),
  };
}

/**
 * Compares how often a finding occurred per observed day in equal windows
 * before and after a change. The change day itself belongs to neither window.
 * The result states a correlation only: Fettle does not control for other
 * changes, so it never claims that the change caused the difference.
 */
export function compare(
  finding: Finding,
  history: DaySummary[],
  change: { at: string; reference?: string },
  days: number,
  now = new Date(),
): Comparison {
  const at = new Date(change.at);
  if (Number.isNaN(at.getTime()))
    throw new Error(`Invalid change time: ${change.at}`);
  const changeDay = new Date(`${day(at.toISOString())}T00:00:00.000Z`);
  const afterStart = new Date(changeDay.getTime() + millisecondsPerDay);
  const before = window(
    history,
    finding.fingerprint,
    new Date(changeDay.getTime() - days * millisecondsPerDay),
    changeDay,
  );
  const afterEnd = new Date(
    Math.min(
      afterStart.getTime() + days * millisecondsPerDay,
      new Date(`${day(now.toISOString())}T00:00:00.000Z`).getTime() +
        millisecondsPerDay,
    ),
  );
  const after = window(history, finding.fingerprint, afterStart, afterEnd);
  const label = change.reference ?? `the change on ${day(at.toISOString())}`;
  if (before.perDay === undefined || after.perDay === undefined) {
    return {
      finding: finding.id,
      change,
      before,
      after,
      verdict: "insufficient data",
      statement: `Not enough observed days to compare ${finding.id} before and after ${label}: ${before.observedDays} day(s) before, ${after.observedDays} day(s) after.`,
    };
  }
  const verdict =
    after.perDay < before.perDay
      ? "fewer"
      : after.perDay > before.perDay
        ? "more"
        : "unchanged";
  const movement =
    verdict === "unchanged"
      ? `stayed at ${after.perDay} per observed day`
      : `went from ${before.perDay} to ${after.perDay} per observed day`;
  return {
    finding: finding.id,
    change,
    before,
    after,
    verdict,
    statement: `${finding.id} ${movement} after ${label} (${before.observedDays} observed day(s) before, ${after.observedDays} after). This is a correlation. It does not show that ${label} caused the difference.`,
  };
}
