export type Outcome = "success" | "failure" | "unknown";

import type { RuleId } from "./rules.ts";

export type { RuleId };

export interface FettleConfig {
  version: 1;
  collections: string[];
  reportsDirectory: string;
  scenariosDirectory: string;
  observation: {
    enabled: boolean;
    rawLogRetentionDays: number;
    maximumEvents: number;
    maximumEventFileBytes: number;
    maximumFieldLength: number;
    redactKeys: string[];
  };
  detection: {
    repetitionThreshold: number;
    overheadToolCallThreshold: number;
    overlapThreshold: number;
  };
  inspection: {
    maximumLines: number;
    maximumEstimatedTokens: number;
  };
  github: {
    publication: "local" | "propose" | "automatic";
    /** `owner/name`. Required for automatic publication. */
    repository?: string;
    labels?: string[];
    automatic?: {
      minimumOccurrences?: number;
      causality?: Array<Finding["causality"]>;
      rules?: RuleId[];
    };
  };
  automaticSkillModification: false;
}

export interface FettleEvent {
  id: string;
  timestamp: string;
  host: string;
  executionId: string;
  kind: string;
  outcome: Outcome;
  operation: string;
  skill?: string;
  error?: string;
  tags?: string[];
  /** Tags that a Fettle heuristic added; findings that rest only on them are hypotheses. */
  heuristicTags?: string[];
  /** Set when correlation attributed the skill from an earlier skill invocation. */
  skillAttributed?: boolean;
  durationMs?: number;
  /** Time the capture hook took until it stored the event, including Node.js start-up. */
  captureMs?: number;
  data: Record<string, unknown>;
}

/** `invalid` marks a false positive; it feeds detector precision and is never reopened by detection. */
export type FindingStatus = "open" | "resolved" | "invalid";
/** `review` marks findings that an agent recorded after a contextual review. */
export type FindingSource =
  | "observer"
  | "inspector"
  | "steward"
  | "review"
  | "manual";

export interface FindingChange {
  at: string;
  action:
    | "opened"
    | "recurred"
    | "resolved"
    | "reopened"
    | "regressed"
    | "invalidated";
  reason?: string;
  reference?: string;
}

export interface Finding {
  id: string;
  fingerprint: string;
  rule: RuleId;
  /** The rule that first detected the finding, kept when a regression turns it into FTL07. */
  originalRule?: RuleId;
  source?: FindingSource;
  title: string;
  status: FindingStatus;
  resolution?: { at: string; reason: string; reference?: string };
  history?: FindingChange[];
  issue?: {
    url: string;
    number: number;
    repository: string;
    publishedAt: string;
    updatedAt: string;
    /** Occurrences that the issue and its comments already report. */
    reportedOccurrences: number;
  };
  causality: "established" | "hypothesis" | "unknown";
  affectedSkill?: string;
  firstSeen: string;
  lastSeen: string;
  occurrences: number;
  evidence: string[];
  summary: string;
  suspectedCause?: string;
  proposedInvestigation: string;
  acceptanceCriteria: string[];
}

export interface InspectionProblem {
  rule: RuleId;
  severity: "error" | "warning";
  message: string;
  /** File path relative to the inspected skill directory. */
  file: string;
  line?: number;
}

export interface Inspection {
  path: string;
  name: string;
  /** `<collection>/<skill-directory>`, the identity that findings use. */
  skill: string;
  version?: string;
  valid: boolean;
  /** Messages of all problems, kept for readers of earlier reports. */
  issues: string[];
  problems: InspectionProblem[];
  references: string[];
  lineCount: number;
  estimatedTokens: number;
}
