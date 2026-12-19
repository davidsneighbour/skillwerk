import { randomUUID } from "node:crypto";
import { applyCaptureHeuristics } from "./evidence.ts";
import type { FettleConfig, FettleEvent, Outcome } from "./types.ts";

function value(payload: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) if (payload[key] !== undefined) return payload[key];
  return undefined;
}

function text(
  payload: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  const candidate = value(payload, ...keys);
  return typeof candidate === "string" && candidate.length > 0
    ? candidate
    : undefined;
}

export function redact(input: unknown, redactedKeys: string[]): unknown {
  const blocked = new Set(redactedKeys.map((key) => key.toLowerCase()));
  if (Array.isArray(input))
    return input.map((item) => redact(item, redactedKeys));
  if (input && typeof input === "object") {
    return Object.fromEntries(
      Object.entries(input).map(([key, item]) => [
        key,
        blocked.has(key.toLowerCase())
          ? "[REDACTED]"
          : redact(item, redactedKeys),
      ]),
    );
  }
  return input;
}

// cspell:ignore pousr abprs AKIA
const secretPatterns: Array<[RegExp, string]> = [
  // Credentials in URLs: https://user:password@host
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s:@/]+:[^\s@/]+@/gi, "$1[REDACTED]@"],
  // Authorization header values
  [/\b(bearer|basic|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [REDACTED]"],
  // key=value or key: value pairs with a secret-like key
  [
    /\b([A-Za-z0-9_-]*(?:token|secret|password|passwd|api[_-]?key|authorization|cookie)[A-Za-z0-9_-]*)(\s*[=:]\s*)(["']?)[^\s"'&,;]+/gi,
    "$1$2$3[REDACTED]",
  ],
  // Well-known token formats
  [
    /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,})\b/g,
    "[REDACTED]",
  ],
];

/** Replaces secret-looking substrings, such as URL credentials, bearer tokens, and API keys. */
export function scrubSecrets(text: string): string {
  return secretPatterns.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    text,
  );
}

const maximumDepth = 8;

/**
 * Bounds a payload before storage: secret-looking substrings are replaced,
 * strings longer than maximumLength are cut, and values nested deeper than
 * eight levels are replaced by a marker.
 */
export function bound(
  input: unknown,
  maximumLength: number,
  depth = 0,
): unknown {
  if (typeof input === "string") {
    const text = scrubSecrets(input);
    return text.length > maximumLength
      ? `${text.slice(0, maximumLength)}…[${text.length - maximumLength} characters removed]`
      : text;
  }
  if (input === null || typeof input !== "object") return input;
  if (depth >= maximumDepth) return "[nested too deeply]";
  if (Array.isArray(input))
    return input.map((item) => bound(item, maximumLength, depth + 1));
  return Object.fromEntries(
    Object.entries(input).map(([key, item]) => [
      key,
      bound(item, maximumLength, depth + 1),
    ]),
  );
}

export function normaliseEvent(
  host: string,
  kind: string,
  payload: Record<string, unknown>,
  config: FettleConfig,
): FettleEvent {
  const failure =
    kind.includes("failure") || value(payload, "success") === false;
  const success = kind.includes("result") || value(payload, "success") === true;
  const outcome: Outcome = failure
    ? "failure"
    : success
      ? "success"
      : "unknown";
  const tool =
    text(payload, "tool_name", "toolName", "operation", "command") ?? kind;
  const error = text(payload, "error", "error_message", "message");
  const event: FettleEvent = {
    id: text(payload, "event_id", "eventId") ?? randomUUID(),
    timestamp: text(payload, "timestamp") ?? new Date().toISOString(),
    host,
    executionId:
      text(payload, "session_id", "sessionId", "execution_id", "executionId") ??
      "unknown",
    kind,
    outcome,
    operation: scrubSecrets(tool),
    data: bound(
      redact(payload, config.observation.redactKeys),
      config.observation.maximumFieldLength,
    ) as Record<string, unknown>,
  };
  const skill = text(payload, "skill", "skill_name", "skillName");
  if (skill) event.skill = skill;
  if (error)
    event.error = scrubSecrets(error).slice(
      0,
      config.observation.maximumFieldLength,
    );
  const tags = value(payload, "tags");
  if (Array.isArray(tags) && tags.every((tag) => typeof tag === "string"))
    event.tags = tags;
  const duration = value(payload, "duration_ms", "durationMs");
  if (typeof duration === "number" && duration >= 0)
    event.durationMs = duration;
  return applyCaptureHeuristics(event, payload);
}
