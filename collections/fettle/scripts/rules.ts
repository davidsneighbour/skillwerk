// The catalogue of Fettle rules. resources/detection-rules.md describes the
// evidence that each rule needs; keep both in step.

export const rules = {
  FTL01: { title: "Repeated tool failure", persona: "observer" },
  FTL02: { title: "Instruction conflict", persona: "observer" },
  FTL03: { title: "Missing prerequisite", persona: "observer" },
  FTL04: { title: "Repeated user correction", persona: "observer" },
  FTL05: { title: "Skill invocation failure", persona: "observer" },
  FTL06: { title: "Unnecessary interaction", persona: "observer" },
  FTL07: { title: "Regression", persona: "observer" },
  FTL08: { title: "Excessive execution overhead", persona: "observer" },
  FTL11: { title: "Invalid skill frontmatter", persona: "inspector" },
  FTL12: { title: "Missing or invalid skill version", persona: "inspector" },
  FTL13: { title: "Dead reference", persona: "inspector" },
  FTL14: { title: "Reference outside the skill", persona: "inspector" },
  FTL15: { title: "Missing referenced script", persona: "inspector" },
  FTL16: { title: "Excessive skill context", persona: "inspector" },
  FTL17: { title: "Unfinished placeholder", persona: "inspector" },
  FTL18: { title: "Unclear or conflicting instructions", persona: "inspector" },
  FTL19: { title: "Authority hierarchy conflict", persona: "inspector" },
  FTL21: { title: "Duplicate skill name", persona: "steward" },
  FTL22: { title: "Cross-collection dependency", persona: "steward" },
  FTL23: { title: "Overlapping skill responsibility", persona: "steward" },
  FTL24: { title: "Orphan resource", persona: "steward" },
  FTL25: { title: "Unregistered or obsolete skill", persona: "steward" },
} as const;

export type RuleId = keyof typeof rules;

export function isRuleId(value: unknown): value is RuleId {
  return typeof value === "string" && Object.hasOwn(rules, value);
}

/** Rules that the agent records after a contextual review, not a deterministic check. */
export const contextualRules: RuleId[] = ["FTL02", "FTL18", "FTL19", "FTL23"];
