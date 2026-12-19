import type { Dirent } from "node:fs";
import { appendFile, mkdir, readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { inspectSkills } from "./audit.ts";
import { collectionName } from "./collections.ts";
import { detect } from "./detect.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { isRuleId, type RuleId } from "./rules.ts";
import { reportsPath } from "./storage.ts";
import type { FettleConfig, FettleEvent } from "./types.ts";

export const coverage = [
  "instruction-conflict",
  "tool-choice",
  "error-handling",
  "escalation",
  "regression",
] as const;

export type Assertion =
  | {
      type: "contains" | "not-contains";
      file: string;
      pattern: string;
      flags?: string;
      description?: string;
    }
  | { type: "exists"; file: string; description?: string }
  | {
      type: "frontmatter";
      key: string;
      pattern: string;
      flags?: string;
      description?: string;
    }
  | {
      type: "inspection";
      valid?: boolean;
      forbidRules?: RuleId[];
      description?: string;
    }
  | {
      type: "detect";
      events: string;
      expectRules?: RuleId[];
      forbidRules?: RuleId[];
      description?: string;
    };

export interface VariableCase {
  id: string;
  prompt: string;
  context?: string;
  expected: string[];
}

export interface Scenario {
  version: 1;
  id: string;
  skill: string;
  title: string;
  status?: "active" | "draft";
  covers: Array<(typeof coverage)[number]>;
  finding?: string;
  deterministic: Assertion[];
  variable?: VariableCase[];
}

export interface AssertionResult {
  scenario: string;
  index: number;
  type: Assertion["type"];
  description?: string;
  passed: boolean;
  message: string;
}

export interface Verdict {
  at: string;
  scenario: string;
  case: string;
  result: "pass" | "fail";
  note: string;
  model?: string;
}

function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}

/** Checks the structure of a scenario file and returns it typed. */
export function validateScenario(value: unknown, path: string): Scenario {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(path, "must be a JSON object");
  const scenario = value as Partial<Scenario>;
  if (scenario.version !== 1) fail(path, "version must be 1");
  if (typeof scenario.id !== "string" || !/^[a-z0-9-]+$/.test(scenario.id))
    fail(path, "id must be lower-case hyphen-case");
  if (
    typeof scenario.skill !== "string" ||
    !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(scenario.skill)
  )
    fail(path, "skill must be <collection>/<skill>");
  if (typeof scenario.title !== "string" || !scenario.title.trim())
    fail(path, "title is required");
  if (
    scenario.status !== undefined &&
    !["active", "draft"].includes(scenario.status)
  )
    fail(path, "status must be active or draft");
  if (
    !Array.isArray(scenario.covers) ||
    scenario.covers.some((item) => !coverage.includes(item))
  )
    fail(path, `covers must list values from ${coverage.join(", ")}`);
  if (!Array.isArray(scenario.deterministic))
    fail(path, "deterministic must be an array");
  for (const [index, assertion] of scenario.deterministic.entries()) {
    const where = `deterministic[${index}]`;
    if (!assertion || typeof assertion !== "object")
      fail(path, `${where} must be an object`);
    const rulesOf = (rules: unknown) =>
      rules === undefined || (Array.isArray(rules) && rules.every(isRuleId));
    switch (assertion.type) {
      case "contains":
      case "not-contains":
      case "frontmatter":
        if (typeof assertion.pattern !== "string")
          fail(path, `${where} needs a pattern`);
        try {
          new RegExp(assertion.pattern, assertion.flags);
        } catch {
          fail(path, `${where} has an invalid pattern or flags`);
        }
        if (
          assertion.type === "frontmatter"
            ? typeof assertion.key !== "string"
            : typeof assertion.file !== "string"
        )
          fail(
            path,
            `${where} needs ${assertion.type === "frontmatter" ? "a key" : "a file"}`,
          );
        break;
      case "exists":
        if (typeof assertion.file !== "string")
          fail(path, `${where} needs a file`);
        break;
      case "inspection":
        if (!rulesOf(assertion.forbidRules))
          fail(path, `${where} forbidRules must list rule IDs`);
        break;
      case "detect":
        if (typeof assertion.events !== "string")
          fail(path, `${where} needs an events file`);
        if (!rulesOf(assertion.expectRules) || !rulesOf(assertion.forbidRules))
          fail(path, `${where} expectRules and forbidRules must list rule IDs`);
        break;
      default:
        fail(path, `${where} has an unknown type`);
    }
  }
  for (const [index, item] of (scenario.variable ?? []).entries()) {
    if (
      typeof item?.id !== "string" ||
      typeof item.prompt !== "string" ||
      !Array.isArray(item.expected) ||
      item.expected.length === 0
    )
      fail(
        path,
        `variable[${index}] needs an id, a prompt, and expected behaviour`,
      );
  }
  return scenario as Scenario;
}

async function jsonFiles(directory: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await jsonFiles(path)));
    else if (entry.name.endsWith(".json")) files.push(path);
  }
  return files;
}

export interface LoadedScenario {
  path: string;
  scenario: Scenario;
}

export async function loadScenarios(
  directory: string,
): Promise<LoadedScenario[]> {
  const loaded: LoadedScenario[] = [];
  for (const path of await jsonFiles(directory))
    loaded.push({
      path,
      scenario: validateScenario(
        JSON.parse(await readFile(path, "utf8")),
        path,
      ),
    });
  return loaded;
}

/** Finds the directory of a `<collection>/<skill>` among the configured collections. */
/** The `<collection>/<skill>` identity of a skill. Anything else never becomes a path. */
export const skillPattern = /^[a-z0-9-]+\/[a-z0-9-]+$/;

export function skillDirectory(
  config: FettleConfig,
  skill: string,
): string | undefined {
  if (!skillPattern.test(skill)) return undefined;
  const [collection, name] = skill.split("/");
  const root = config.collections.find(
    (item) => collectionName(item) === collection,
  );
  return root && name ? join(root, name) : undefined;
}

async function readEventsFile(path: string): Promise<FettleEvent[]> {
  return (await readFile(path, "utf8"))
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as FettleEvent);
}

export async function runAssertion(
  config: FettleConfig,
  loaded: LoadedScenario,
  assertion: Assertion,
): Promise<{ passed: boolean; message: string }> {
  const directory = skillDirectory(config, loaded.scenario.skill);
  if (!directory)
    return {
      passed: false,
      message: `Skill ${loaded.scenario.skill} is not in a configured collection.`,
    };
  const read = async (file: string) => {
    try {
      return await readFile(join(directory, file), "utf8");
    } catch {
      return undefined;
    }
  };
  switch (assertion.type) {
    case "contains":
    case "not-contains": {
      const contents = await read(assertion.file);
      if (contents === undefined)
        return { passed: false, message: `${assertion.file} does not exist.` };
      const found = new RegExp(assertion.pattern, assertion.flags).test(
        contents,
      );
      const passed = assertion.type === "contains" ? found : !found;
      return {
        passed,
        message: `${assertion.file} ${found ? "matches" : "does not match"} /${assertion.pattern}/${assertion.flags ?? ""}.`,
      };
    }
    case "exists": {
      const passed = (await read(assertion.file)) !== undefined;
      return {
        passed,
        message: `${assertion.file} ${passed ? "exists" : "does not exist"}.`,
      };
    }
    case "frontmatter": {
      const frontmatter = parseFrontmatter((await read("SKILL.md")) ?? "");
      const [key = "", nested] = assertion.key.split(".");
      const value = nested
        ? frontmatter?.mappings.get(key)?.get(nested)?.value
        : frontmatter?.scalars.get(key)?.value;
      if (value === undefined)
        return {
          passed: false,
          message: `Frontmatter has no ${assertion.key}.`,
        };
      const passed = new RegExp(assertion.pattern, assertion.flags).test(value);
      return {
        passed,
        message: `${assertion.key} ${passed ? "matches" : "does not match"} /${assertion.pattern}/.`,
      };
    }
    case "inspection": {
      const [inspection] = await inspectSkills(directory, config.inspection);
      if (!inspection)
        return { passed: false, message: "The skill has no SKILL.md." };
      const forbidden = inspection.problems.filter((problem) =>
        assertion.forbidRules?.includes(problem.rule),
      );
      const validOk =
        assertion.valid === undefined || inspection.valid === assertion.valid;
      return {
        passed: validOk && forbidden.length === 0,
        message: [
          `Inspection is ${inspection.valid ? "valid" : "invalid"}.`,
          ...forbidden.map(
            (problem) => `Forbidden ${problem.rule}: ${problem.message}`,
          ),
        ].join(" "),
      };
    }
    case "detect": {
      const events = await readEventsFile(
        resolve(dirname(loaded.path), assertion.events),
      );
      const found = new Set(
        detect(events, config).map((finding) => finding.rule),
      );
      const missing = (assertion.expectRules ?? []).filter(
        (rule) => !found.has(rule),
      );
      const unexpected = (assertion.forbidRules ?? []).filter((rule) =>
        found.has(rule),
      );
      return {
        passed: missing.length === 0 && unexpected.length === 0,
        message: `Detected ${[...found].sort().join(", ") || "nothing"}${missing.length ? `; missing ${missing.join(", ")}` : ""}${unexpected.length ? `; unexpected ${unexpected.join(", ")}` : ""}.`,
      };
    }
  }
}

export function verdictsPath(config: FettleConfig): string {
  return reportsPath(config, "prover", "verdicts.ndjson");
}

export async function readVerdicts(config: FettleConfig): Promise<Verdict[]> {
  try {
    return (await readFile(verdictsPath(config), "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Verdict);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/** Records the result of one variable agent run. One run is evidence, not proof of general behaviour. */
export async function recordVerdict(
  config: FettleConfig,
  verdict: Verdict,
): Promise<void> {
  if (!["pass", "fail"].includes(verdict.result))
    throw new Error("result must be pass or fail");
  if (!verdict.note.trim())
    throw new Error("A verdict needs --note with the observed behaviour");
  const path = verdictsPath(config);
  await mkdir(dirname(path), { recursive: true });
  await appendFile(path, `${JSON.stringify(verdict)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

export interface ProofResult {
  skills: string[];
  deterministic: { passed: number; failed: number; results: AssertionResult[] };
  variable: {
    cases: Array<
      VariableCase & {
        scenario: string;
        runs: number;
        passes: number;
        latest?: Verdict;
      }
    >;
    note: string;
  };
  drafts: string[];
}

/** Runs the scenarios of the given skills. Draft scenarios are listed but not run. */
export async function prove(
  config: FettleConfig,
  skills: string[],
  scenarios: LoadedScenario[],
): Promise<ProofResult> {
  const wanted = new Set(skills);
  const selected = scenarios.filter((item) => wanted.has(item.scenario.skill));
  const verdicts = await readVerdicts(config);
  const result: ProofResult = {
    skills,
    deterministic: { passed: 0, failed: 0, results: [] },
    variable: {
      cases: [],
      note: "Fettle does not run variable cases. An agent runs each prompt and records one verdict per run with `fettle verdict`. A single run is not proof of general behaviour.",
    },
    drafts: [],
  };
  for (const loaded of selected) {
    if (loaded.scenario.status === "draft") {
      result.drafts.push(loaded.scenario.id);
      continue;
    }
    for (const [index, assertion] of loaded.scenario.deterministic.entries()) {
      const outcome = await runAssertion(config, loaded, assertion);
      result.deterministic.results.push({
        scenario: loaded.scenario.id,
        index,
        type: assertion.type,
        ...(assertion.description
          ? { description: assertion.description }
          : {}),
        ...outcome,
      });
      if (outcome.passed) result.deterministic.passed += 1;
      else result.deterministic.failed += 1;
    }
    for (const item of loaded.scenario.variable ?? []) {
      const runs = verdicts.filter(
        (verdict) =>
          verdict.scenario === loaded.scenario.id && verdict.case === item.id,
      );
      const latest = runs.at(-1);
      result.variable.cases.push({
        ...item,
        scenario: loaded.scenario.id,
        runs: runs.length,
        passes: runs.filter((verdict) => verdict.result === "pass").length,
        ...(latest ? { latest } : {}),
      });
    }
  }
  return result;
}
